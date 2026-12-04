/**
 * Lado servidor dos e-mails aos arquitetos: monta a fila do mês, manda a
 * revisão ao dono, aplica a aprovação por silêncio e envia o e-mail do dia.
 * Chamado pelo cron diário (/api/cron/emails-arquitetos) e pelas rotas de
 * aprovação. Regras de calendário em ./calendario.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Resend } from "resend";
import { JORNADA } from "./jornada.ts";
import { renderEmail, renderTexto, personaliza, SITE } from "./render.ts";
import { datasDoMes, dataCurta, nomeDoMes, DIA_APROVACAO_SILENCIOSA, PRIMEIRO_DIA_DE_ENVIO } from "./calendario.ts";
import { juntaDestinatarios, type Contato } from "./destinatarios.ts";
import { linkSair, linksUtil } from "./links.ts";
import { cotaDoDia, itemDaVez } from "./cota.ts";
import type { Enviador } from "./brevo.ts";

export const REMETENTE = "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>";

/** Silêncio só vale como aprovação se a revisão foi enviada há pelo menos 72 h. */
const JANELA_MINIMA_MS = 72 * 3600e3;

export interface Mes {
  mes: string;
  token: string;
  revisao_enviada_em: string | null;
  lembrete_enviado_em: string | null;
  aprovado_em: string | null;
  aprovado_por: "dono" | "silencio" | null;
}

export interface ItemFila {
  id: string;
  mes: string;
  slug: string;
  envio_em: string;
  assunto: string;
  preview: string;
  html: string;
  texto: string;
  status: "na_fila" | "retirado" | "enviando" | "enviado" | "falhou";
  enviados: number;
  falhas: number;
}

export async function lerMes(db: SupabaseClient, mes: string): Promise<Mes | null> {
  const { data, error } = await db.from("arq_email_meses").select("*").eq("mes", mes).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Mes | null;
}

export async function itensDoMes(db: SupabaseClient, mes: string): Promise<ItemFila[]> {
  const { data, error } = await db.from("arq_email_fila").select("*").eq("mes", mes).order("envio_em");
  if (error) throw new Error(error.message);
  return (data ?? []) as ItemFila[];
}

/**
 * Monta a fila de um mês: uma data de envio (ter/qui) para cada próximo
 * e-mail da jornada que ainda não saiu. Idempotente: se o mês já existe,
 * devolve o que está lá. E-mails retirados em meses anteriores voltam para a
 * jornada (o dono tirou da fila daquele mês, não da jornada).
 */
export async function montarMes(db: SupabaseClient, mes: string, aPartirDe?: string): Promise<{ mes: Mes; itens: ItemFila[]; faltaram: number }> {
  const existente = await lerMes(db, mes);
  if (existente) return { mes: existente, itens: await itensDoMes(db, mes), faltaram: 0 };

  const { error: e1 } = await db.from("arq_email_meses").insert({ mes });
  if (e1) throw new Error(e1.message);

  await db.from("arq_email_fila").delete().eq("status", "retirado").neq("mes", mes);
  const { data: usados, error: e2 } = await db.from("arq_email_fila").select("slug");
  if (e2) throw new Error(e2.message);
  const jaUsados = new Set((usados ?? []).map((u: { slug: string }) => u.slug));
  const proximos = JORNADA.filter((e) => !jaUsados.has(e.slug)).sort((a, b) => a.ordem - b.ordem);

  const datas = datasDoMes(mes, aPartirDe);
  const linhas = datas.slice(0, proximos.length).map((envio_em, i) => {
    const e = proximos[i];
    return { mes, slug: e.slug, envio_em, assunto: e.assunto, preview: e.preview, html: renderEmail(e), texto: renderTexto(e) };
  });
  if (linhas.length) {
    const { error: e3 } = await db.from("arq_email_fila").insert(linhas);
    if (e3) throw new Error(e3.message);
  }
  return { mes: (await lerMes(db, mes))!, itens: await itensDoMes(db, mes), faltaram: Math.max(0, datas.length - proximos.length) };
}

export function linkRevisao(m: Mes): string {
  return `${SITE}/api/emails-arquitetos/mes?m=${m.mes}&t=${m.token}`;
}

/** E-mail de revisão do mês para o dono (dia 2) ou o lembrete (dia 4). */
export function htmlRevisao(m: Mes, itens: ItemFila[], destinatarios: number, faltaram: number, lembrete: boolean): { assunto: string; html: string } {
  const ativos = itens.filter((i) => i.status !== "retirado");
  const nome = nomeDoMes(m.mes);
  const assunto = lembrete
    ? `Lembrete: os e-mails de ${nome} aos arquitetos saem no dia ${DIA_APROVACAO_SILENCIOSA}`
    : `E-mails aos arquitetos de ${nome}: ${ativos.length} na fila`;
  const linhas = ativos
    .map(
      (i) => `<tr>
  <td style="padding:12px 0;border-bottom:1px solid #eee;font:13px Arial,sans-serif;color:#74777f;white-space:nowrap;vertical-align:top;">${dataCurta(i.envio_em)}</td>
  <td style="padding:12px 0 12px 14px;border-bottom:1px solid #eee;font:15px Arial,sans-serif;color:#0B1F45;vertical-align:top;"><strong>${i.assunto}</strong><br><span style="font-size:13px;color:#43474e;">${i.preview}</span><br>
  <a href="${SITE}/api/emails-arquitetos/ver?id=${i.id}&t=${m.token}" style="font-size:13px;color:#2347A0;">Ver o e-mail</a></td>
</tr>`,
    )
    .join("");
  const aviso = faltaram
    ? `<p style="font:14px Arial,sans-serif;color:#92400e;background:#fef3c7;padding:10px 12px;">Faltam ${faltaram} e-mail(s) escritos para completar o mês. Peça a próxima leva da jornada.</p>`
    : "";
  const html = `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#EFEDE8;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;"><tr><td style="padding:28px 30px;">
<p style="margin:0 0 6px;font:11px Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#2347A0;font-weight:700;">E-mails aos arquitetos · ${nome}</p>
<h1 style="margin:0 0 14px;font:normal 24px Georgia,serif;color:#0B1F45;">${ativos.length} e-mails na fila, para ${destinatarios} pessoas</h1>
<p style="margin:0 0 16px;font:15px/1.6 Arial,sans-serif;color:#2B2F36;">Saem às terças e quintas, às 10h. Se estiver tudo certo, aprove o mês. Se não fizer nada, a fila sai sozinha a partir do dia ${DIA_APROVACAO_SILENCIOSA}. Para tirar um e-mail, abra a revisão.</p>
${aviso}
<p style="margin:0 0 22px;"><a href="${linkRevisao(m)}" style="display:inline-block;background:#0B1F45;color:#fff;text-decoration:none;padding:13px 22px;font:700 13px Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;">Revisar e aprovar o mês</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table>
</td></tr></table></td></tr></table></body></html>`;
  return { assunto, html };
}

export async function destinatarios(db: SupabaseClient): Promise<Contato[]> {
  const [aniv, parc, extra, sairam, perm, devolvidos] = await Promise.all([
    db.from("aniversarios").select("ref, nome, email").eq("ativo", true).not("email", "is", null),
    db.from("partners").select("name, email").eq("status", "active").not("email", "is", null),
    // Profissionais sem aniversário na base (a tabela `aniversarios` exige a data).
    db.from("arq_email_contatos").select("ref, nome, email"),
    db.from("arq_email_descadastros").select("email"),
    db.from("relacionamento_permissoes").select("pessoa_ref").eq("pode_email", false),
    db.from("arq_email_devolvidos").select("email"),
  ]);
  for (const r of [aniv, parc, extra, sairam, perm, devolvidos]) if (r.error) throw new Error(r.error.message);
  const semEmail = new Set((perm.data ?? []).map((p: { pessoa_ref: string }) => p.pessoa_ref));
  const bloqueados = new Set(
    [...(sairam.data ?? []), ...(devolvidos.data ?? [])].map((s: { email: string }) => s.email.toLowerCase()),
  );
  const listaAniv = (aniv.data ?? [])
    .filter((a: { ref: string | null }) => !a.ref || !semEmail.has(a.ref))
    .map((a: { nome: string; email: string }) => ({ email: a.email, nome: a.nome }));
  const listaParc = (parc.data ?? []).map((p: { name: string; email: string }) => ({ email: p.email, nome: p.name }));
  const listaExtra = (extra.data ?? [])
    .filter((c: { ref: string | null }) => !c.ref || !semEmail.has(c.ref))
    .map((c: { nome: string | null; email: string }) => ({ email: c.email, nome: c.nome }));
  return juntaDestinatarios([listaAniv, listaParc, listaExtra], bloqueados);
}

/** O mês está liberado para enviar hoje? Aplica a aprovação por silêncio. */
export async function liberado(db: SupabaseClient, m: Mes, hoje: string, agora = new Date()): Promise<boolean> {
  if (m.aprovado_em) return true;
  const dia = Number(hoje.slice(8, 10));
  const revisaoHa = m.revisao_enviada_em ? agora.getTime() - new Date(m.revisao_enviada_em).getTime() : -1;
  if (dia >= DIA_APROVACAO_SILENCIOSA && revisaoHa >= JANELA_MINIMA_MS) {
    const { error } = await db.from("arq_email_meses").update({ aprovado_em: agora.toISOString(), aprovado_por: "silencio" }).eq("mes", m.mes).is("aprovado_em", null);
    if (error) throw new Error(error.message);
    return true;
  }
  return false;
}

/**
 * Envio pela Resend (reserva da campanha se o Brevo faltar): um por vez, com
 * pausa, porque a API da Resend aceita poucos pedidos por segundo.
 */
export function enviadorResend(resend: Resend, pausaMs = 600): Enviador {
  return async (m) => {
    await new Promise((r) => setTimeout(r, pausaMs));
    const { data, error } = await resend.emails.send({
      from: m.from,
      to: m.to,
      replyTo: m.replyTo,
      subject: m.subject,
      html: m.html,
      text: m.text,
      headers: m.headers,
    });
    if (error) {
      if (estourouCota(error)) return { erro: error.message, limite: true };
      // Só erro de validação é do destinatário; o resto (chave, domínio, servidor) para a rodada.
      return error.name === "validation_error" ? { erro: error.message } : { erro: error.message, parar: true };
    }
    return data?.id ? { id: data.id } : { erro: "resposta sem id", parar: true };
  };
}

/** Envios juntos no Brevo: rápido o bastante para 300 por dia e longe do limite da API. A Resend vai com 1. */
export const EM_PARALELO = 5;

/**
 * Envia a parte de hoje (ver ./cota.ts): termina o e-mail que já começou e,
 * se sobrar cota, começa o próximo que chegou. Na primeira vez reserva cada
 * destinatário numa linha de arq_email_envios ("reservado"); ninguém recebe
 * duas vezes se o cron rodar de novo. Limite do provedor: para e continua amanhã.
 */
export async function enviarDoDia(db: SupabaseClient, enviar: Enviador, segredo: string, hoje: string, replyTo: string, cota = cotaDoDia(process.env.EMAILS_ARQ_COTA_DIA), paralelo = EM_PARALELO) {
  const feitos: Exclude<Awaited<ReturnType<typeof enviarItem>>, { motivo: string }>[] = [];
  let resta = cota;
  const vistos = new Set<string>();
  while (resta > 0) {
    const r = await enviarItem(db, enviar, segredo, hoje, replyTo, resta, vistos, paralelo);
    if ("motivo" in r) {
      if (!feitos.length) return r;
      break;
    }
    feitos.push(r);
    resta -= r.ok + r.falhas;
    if (r.parouNaCota || r.faltam > 0) break;
  }
  const soma = (k: "ok" | "falhas") => feitos.reduce((s, f) => s + f[k], 0);
  return {
    enviado: soma("ok") > 0,
    assunto: feitos.map((f) => f.assunto).join(" | "),
    ok: soma("ok"),
    falhas: soma("falhas"),
    faltam: feitos.at(-1)?.faltam ?? 0,
    cota,
    parouNaCota: feitos.some((f) => f.parouNaCota),
    erroConta: feitos.find((f) => f.erroConta)?.erroConta ?? null,
    itens: feitos,
  };
}

async function enviarItem(db: SupabaseClient, enviar: Enviador, segredo: string, hoje: string, replyTo: string, cota: number, vistos: Set<string>, paralelo: number) {
  const { data: candidatos, error } = await db
    .from("arq_email_fila")
    .select("*")
    .lte("envio_em", hoje)
    .in("status", ["na_fila", "enviando"]);
  if (error) throw new Error(error.message);
  const it = itemDaVez(((candidatos ?? []) as ItemFila[]).filter((i) => !vistos.has(i.id)), hoje);
  if (!it) return { enviado: false, motivo: "nada para hoje" } as const;
  vistos.add(it.id);
  const m = await lerMes(db, it.mes);
  if (!m || !(await liberado(db, m, hoje))) return { enviado: false, motivo: "mês não aprovado" } as const;

  if (it.status === "na_fila") {
    await db.from("arq_email_fila").update({ status: "enviando" }).eq("id", it.id);
    const lista = await destinatarios(db);
    const { error: eR } = await db
      .from("arq_email_envios")
      .upsert(lista.map((c) => ({ fila_id: it.id, email: c.email, nome: c.nome })), { onConflict: "fila_id,email", ignoreDuplicates: true });
    if (eR) throw new Error(eR.message);
  }

  const { data: pendentes, error: eP } = await db
    .from("arq_email_envios")
    .select("email, nome")
    .eq("fila_id", it.id)
    .eq("status", "reservado")
    .order("created_at")
    .order("email")
    .limit(cota);
  if (eP) throw new Error(eP.message);

  const fila = (pendentes ?? []) as Contato[];
  let ok = 0;
  let falhas = 0;
  let parouNaCota = false;
  let erroConta: string | null = null;
  const passo = Math.max(1, paralelo);
  for (let i = 0; i < fila.length && !parouNaCota; i += passo) {
    const lote = fila.slice(i, i + passo);
    const resultados = await Promise.all(
      lote.map((c) => {
        const sair = linkSair(segredo, c.email);
        const links = { sair, ...linksUtil(segredo, it.id, c.email) };
        return enviar({
          from: REMETENTE,
          to: c.email,
          nome: c.nome,
          replyTo,
          subject: it.assunto,
          html: personaliza(it.html, c.nome, links),
          text: personaliza(it.texto, c.nome, links),
          headers: {
            "List-Unsubscribe": `<${sair}>, <mailto:${replyTo}?subject=Sair%20da%20lista>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
      }),
    );
    await Promise.all(
      lote.map((c, k) => {
        const r = resultados[k];
        if (r.limite || r.parar) {
          // Cota do dia ou erro da conta: fica "reservado" e tenta amanhã; ninguém perde o e-mail.
          parouNaCota = true;
          if (r.parar) erroConta ??= r.erro ?? "erro da conta";
          return null;
        }
        if (r.id) {
          ok++;
          // resend_id guarda o id do provedor da vez (Brevo: messageId).
          return db.from("arq_email_envios").update({ status: "enviado", resend_id: r.id }).eq("fila_id", it.id).eq("email", c.email);
        }
        falhas++;
        return db.from("arq_email_envios").update({ status: "falhou", erro: r.erro ?? "resposta incompleta" }).eq("fila_id", it.id).eq("email", c.email);
      }),
    );
  }

  const { count: faltam, error: eF } = await db
    .from("arq_email_envios")
    .select("email", { count: "exact", head: true })
    .eq("fila_id", it.id)
    .eq("status", "reservado");
  if (eF) throw new Error(eF.message);
  const enviados = it.enviados + ok;
  const status = faltam ? "enviando" : enviados === 0 && it.falhas + falhas > 0 ? "falhou" : "enviado";
  await db
    .from("arq_email_fila")
    .update({ status, enviados, falhas: it.falhas + falhas, ...(faltam ? {} : { enviado_em: new Date().toISOString() }) })
    .eq("id", it.id);
  return { enviado: ok > 0, assunto: it.assunto, ok, falhas, faltam: faltam ?? 0, cota, parouNaCota, erroConta };
}

/** Erro da Resend de limite (cota do dia/mês ou excesso de pedidos): não é falha do destinatário. */
export function estourouCota(e: { name?: string; message?: string; statusCode?: number | null }): boolean {
  return e.statusCode === 429 || /quota|limit|rate/i.test(`${e.name ?? ""} ${e.message ?? ""}`);
}

/** Mês corrente de envio a partir de hoje ("AAAA-MM-DD" → "AAAA-MM"). */
export function mesDe(hoje: string): string {
  return hoje.slice(0, 7);
}

export { PRIMEIRO_DIA_DE_ENVIO };
