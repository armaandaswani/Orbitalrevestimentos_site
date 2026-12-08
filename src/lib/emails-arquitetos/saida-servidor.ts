/**
 * Lado servidor da página /sair: confere o link assinado, acha o primeiro nome
 * da pessoa e grava a escolha (sair, 1 por mês ou voltar para a lista).
 * Usado pela página (src/app/sair) e pela API /api/emails-arquitetos/saida.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { confere, deB64url, normalizaEmail } from "./links.ts";
import { primeiroNome } from "./render.ts";
import { emailValido } from "./destinatarios.ts";
import { ORIGENS_QUE_VOLTAM, respondeuAlgo, type AcaoSaida, type RespostasSaida } from "./saida.ts";

/** E-mail do link (?e=…&t=…) se a assinatura confere; senão null. */
export function emailDoLinkSair(e: string | null | undefined, t: string | null | undefined): string | null {
  const segredo = process.env.CRON_SECRET;
  const bruto = deB64url(e ?? "");
  if (!segredo || !bruto || !t) return null;
  const email = normalizaEmail(bruto);
  if (!emailValido(email)) return null;
  return confere(segredo, t, "sair", email) ? email : null;
}

/** Padrão do ilike que só casa o próprio e-mail (`_` e `%` são curingas no LIKE). */
function exato(email: string): string {
  return email.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Primeiro nome da pessoa, nas mesmas fontes (e na mesma ordem) dos
 * destinatários: aniversarios, partners, arq_email_contatos. Sem diferenciar
 * maiúsculas. Só o primeiro nome sai daqui; escritório ou nome estranho = null.
 */
export async function primeiroNomeDe(db: SupabaseClient, email: string): Promise<string | null> {
  // "*" também é curinga no PostgREST; e-mail com asterisco fica sem nome.
  if (email.includes("*")) return null;
  const padrao = exato(email);
  const fontes = [
    db.from("aniversarios").select("nome").ilike("email", padrao).limit(1),
    db.from("partners").select("nome:name").ilike("email", padrao).limit(1),
    db.from("arq_email_contatos").select("nome").ilike("email", padrao).limit(1),
  ];
  const respostas = await Promise.all(fontes);
  for (const r of respostas) {
    if (r.error) continue;
    const nome = (r.data?.[0] as { nome?: string | null } | undefined)?.nome;
    const primeiro = primeiroNome(nome);
    if (primeiro) return primeiro;
  }
  return null;
}

/** Já está fora da lista (qualquer origem)? */
export async function jaSaiu(db: SupabaseClient, email: string): Promise<boolean> {
  const { data, error } = await db.from("arq_email_descadastros").select("email").eq("email", email).limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

export type ResultadoSaida = { ok: true } | { ok: false; status: number; erro: string };

/**
 * sair: entra em arq_email_descadastros (origem "pagina"; quem já estava fora
 * mantém a origem antiga, inclusive "reclamacao") e sai do "1 por mês".
 * mensal: fica na lista com 1 e-mail por mês. voltar: desfaz a saída feita
 * pela própria pessoa (nunca a de reclamação) e o "1 por mês".
 * As respostas ficam em arq_email_saidas (a última vale).
 *
 * O essencial vem primeiro e é o único que pode falhar o pedido: sair da lista
 * (arq_email_descadastros, que existe desde a 085) e o "1 por mês". Respostas
 * e limpezas são de melhor esforço: sem a migração 093, ou com um erro nelas,
 * a pessoa ainda sai da lista.
 */
export async function gravaSaida(db: SupabaseClient, acao: AcaoSaida, email: string, r: RespostasSaida): Promise<ResultadoSaida> {
  const agora = new Date().toISOString();
  const falha = (m: string): ResultadoSaida => ({ ok: false, status: 500, erro: m });

  if (acao === "voltar") {
    const { data: fora, error: e0 } = await db.from("arq_email_descadastros").select("origem").eq("email", email);
    if (e0) return falha(e0.message);
    if ((fora ?? []).some((f: { origem: string }) => !(ORIGENS_QUE_VOLTAM as readonly string[]).includes(f.origem))) {
      return { ok: false, status: 409, erro: "saída por reclamação não volta pela página" };
    }
    const { error: e1 } = await db.from("arq_email_descadastros").delete().eq("email", email).in("origem", [...ORIGENS_QUE_VOLTAM]);
    if (e1) return falha(e1.message);
    await melhorEsforco("tirar do 1 por mês", db.from("arq_email_mensais").delete().eq("email", email));
    return { ok: true };
  }

  if (acao === "sair") {
    const { error: eD } = await db
      .from("arq_email_descadastros")
      .upsert({ email, origem: "pagina" }, { onConflict: "email", ignoreDuplicates: true });
    if (eD) return falha(eD.message);
    await melhorEsforco("tirar do 1 por mês", db.from("arq_email_mensais").delete().eq("email", email));
  } else {
    const { error: eM } = await db.from("arq_email_mensais").upsert({ email }, { onConflict: "email", ignoreDuplicates: true });
    if (eM) return falha(eM.message);
  }

  // "Sair agora" sem nenhuma resposta não apaga respostas dadas antes.
  if (acao === "mensal" || respondeuAlgo(r)) {
    const linha = { email, ...r, escolha: acao === "sair" ? "saiu" : "mensal", atualizado_em: agora };
    await melhorEsforco("gravar as respostas", db.from("arq_email_saidas").upsert(linha, { onConflict: "email" }));
  }
  return { ok: true };
}

/** Passo que não pode impedir a saída: registra o erro e segue. */
async function melhorEsforco(oque: string, pedido: PromiseLike<{ error: { message: string } | null }>): Promise<void> {
  try {
    const { error } = await pedido;
    if (error) console.error(`[emails-arquitetos/saida] ${oque}:`, error.message);
  } catch (e) {
    console.error(`[emails-arquitetos/saida] ${oque}:`, e);
  }
}
