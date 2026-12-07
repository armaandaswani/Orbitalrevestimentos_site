/**
 * Revisão do mês (link do e-mail do dia 2): lista a fila, aprova o mês e tira
 * e-mails da fila. GET só mostra; ações vão por POST, para nenhum leitor de
 * link do provedor de e-mail aprovar sem o dono clicar.
 */
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerMes, itensDoMes, jaSaiuHoje, type Mes } from "@/lib/emails-arquitetos/servidor.ts";
import { dataCurta, nomeDoMes, hojeEmManaus, diaSemEnvio } from "@/lib/emails-arquitetos/calendario.ts";
import { cotaDoDia } from "@/lib/emails-arquitetos/cota.ts";
import { pagina, escapaHtml } from "@/lib/emails-arquitetos/paginas.ts";

async function mesValido(m: string | null, t: string | null): Promise<Mes | null> {
  if (!m || !t || !/^\d{4}-\d{2}$/.test(m)) return null;
  const mes = await lerMes(supabaseAdmin(), m);
  return mes && mes.token === t ? mes : null;
}

/** Registro de cada envio no Brevo (Transactional > Logs). */
const BREVO_LOGS = "https://app.brevo.com/transactional/email/logs";

async function contaEnvios(db: SupabaseClient, filaId: string) {
  const conta = async (status?: string) => {
    let q = db.from("arq_email_envios").select("email", { count: "exact", head: true }).eq("fila_id", filaId);
    if (status) q = q.eq("status", status);
    const { count } = await q;
    return count ?? 0;
  };
  const [total, enviados, falhas] = await Promise.all([conta(), conta("enviado"), conta("falhou")]);
  return { total, enviados, falhas };
}

/** "ainda hoje" se hoje é dia de envio, antes das 17h de Manaus e com cota; senão o próximo dia de envio. */
async function proximoDiaDeEnvio(db: SupabaseClient): Promise<string> {
  const hoje = hojeEmManaus();
  const horaManaus = (new Date().getUTCHours() + 20) % 24;
  if (!diaSemEnvio(hoje) && horaManaus < 17) {
    const { usados } = await jaSaiuHoje(db, hoje);
    if (usados < cotaDoDia(process.env.EMAILS_ARQ_COTA_DIA)) return "ainda hoje";
  }
  const d = new Date(`${hoje}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (diaSemEnvio(d.toISOString().slice(0, 10)));
  return `em ${dataCurta(d.toISOString().slice(0, 10))}`;
}

async function tela(mes: Mes, aviso = ""): Promise<Response> {
  const itens = await itensDoMes(supabaseAdmin(), mes.mes);
  const status = mes.aprovado_em
    ? `<p class="ok">Mês aprovado ${mes.aprovado_por === "silencio" ? "(sem resposta)" : "por você"}.</p>`
    : `<p>Nada sai sem a sua aprovação.</p>
       <form method="post"><input type="hidden" name="acao" value="aprovar"><button>Aprovar o mês</button></form>`;
  const db = supabaseAdmin();
  const proximo = await proximoDiaDeEnvio(db);
  const contas = await Promise.all(itens.map((i) => (["enviando", "enviado", "falhou"].includes(i.status) ? contaEnvios(db, i.id) : null)));
  const form = (acao: string, id: string, rotulo: string, classe = "leve") =>
    `<form method="post" style="margin-top:10px"><input type="hidden" name="acao" value="${acao}"><input type="hidden" name="id" value="${id}"><button class="${classe}">${rotulo}</button></form>`;
  const linhas = itens
    .map((i, k) => {
      const c = contas[k];
      let situacao = "";
      let acao = "";
      if (i.status === "retirado") {
        situacao = `<span class="espera">Esperando seu OK</span>`;
        acao = form("voltar", i.id, "Aprovar este e-mail", "");
      } else if (i.status === "na_fila") {
        situacao = `<span class="ok">Aprovado · sai a partir de ${dataCurta(i.envio_em)}</span>`;
        acao = form("retirar", i.id, "Tirar da fila");
      } else if (c) {
        const faltam = c.total - c.enviados - c.falhas;
        situacao =
          faltam > 0
            ? `<span class="ok">Enviado a ${c.enviados} de ${c.total}</span> · faltam ${faltam}, saem ${proximo}`
            : `<span class="ok">Enviado a ${c.enviados} de ${c.total}</span>`;
        if (c.falhas) situacao += ` · ${c.falhas} não saíram`;
        situacao += `<br><a href="${BREVO_LOGS}" target="_blank" rel="noopener" style="font-size:14px">Ver cada envio no Brevo</a>`;
      } else {
        situacao = escapaHtml(i.status);
      }
      return `<tr><td class="data">${dataCurta(i.envio_em)}</td><td><strong>${escapaHtml(i.assunto)}</strong><br><span style="font-size:14px;color:#74777f">${escapaHtml(i.preview)}</span><br>
        <a href="/api/emails-arquitetos/ver?id=${i.id}&t=${mes.token}" target="_blank">Ver o e-mail</a><p style="margin:10px 0 0;font-size:14px">${situacao}</p>${acao}</td></tr>`;
    })
    .join("");
  return pagina(
    `E-mails de ${nomeDoMes(mes.mes)}`,
    `<h1>E-mails aos arquitetos de ${nomeDoMes(mes.mes)}</h1>${aviso}${status}<table>${linhas}</table>
     <p style="font-size:13px;color:#74777f">Saem de segunda a sábado, entre 10h e 17h de Manaus, um atrás do outro; domingo, feriado, 24/12 e a virada do ano (31/12 e 1/1) não mandam nada. A data é quando o e-mail começa a sair. Um e-mail tirado da fila volta para a jornada no mês seguinte.</p>`,
  );
}

export async function GET(req: NextRequest) {
  const mes = await mesValido(req.nextUrl.searchParams.get("m"), req.nextUrl.searchParams.get("t"));
  if (!mes) return pagina("Link inválido", "<h1>Link inválido</h1><p>Este link de revisão não vale mais.</p>", 404);
  return tela(mes);
}

export async function POST(req: NextRequest) {
  const mes = await mesValido(req.nextUrl.searchParams.get("m"), req.nextUrl.searchParams.get("t"));
  if (!mes) return pagina("Link inválido", "<h1>Link inválido</h1>", 404);
  const form = await req.formData();
  const acao = String(form.get("acao") ?? "");
  const id = String(form.get("id") ?? "");
  const db = supabaseAdmin();
  let aviso = "";

  if (acao === "aprovar" && !mes.aprovado_em) {
    await db.from("arq_email_meses").update({ aprovado_em: new Date().toISOString(), aprovado_por: "dono" }).eq("mes", mes.mes);
    aviso = `<p class="ok">Pronto, mês aprovado.</p>`;
  } else if (acao === "retirar" && id) {
    await db.from("arq_email_fila").update({ status: "retirado" }).eq("id", id).eq("mes", mes.mes).eq("status", "na_fila");
    aviso = `<p class="ok">E-mail tirado da fila.</p>`;
  } else if (acao === "voltar" && id) {
    await db.from("arq_email_fila").update({ status: "na_fila" }).eq("id", id).eq("mes", mes.mes).eq("status", "retirado");
    aviso = `<p class="ok">Pronto, e-mail aprovado.</p>`;
  }
  return tela((await lerMes(db, mes.mes))!, aviso);
}
