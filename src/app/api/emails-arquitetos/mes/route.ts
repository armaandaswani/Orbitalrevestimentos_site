/**
 * Revisão do mês (link do e-mail do dia 2): lista a fila, aprova o mês e tira
 * e-mails da fila. GET só mostra; ações vão por POST, para nenhum leitor de
 * link do provedor de e-mail aprovar sem o dono clicar.
 */
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { lerMes, itensDoMes, type Mes } from "@/lib/emails-arquitetos/servidor.ts";
import { dataCurta, nomeDoMes } from "@/lib/emails-arquitetos/calendario.ts";
import { pagina, escapaHtml } from "@/lib/emails-arquitetos/paginas.ts";

async function mesValido(m: string | null, t: string | null): Promise<Mes | null> {
  if (!m || !t || !/^\d{4}-\d{2}$/.test(m)) return null;
  const mes = await lerMes(supabaseAdmin(), m);
  return mes && mes.token === t ? mes : null;
}

async function tela(mes: Mes, aviso = ""): Promise<Response> {
  const itens = await itensDoMes(supabaseAdmin(), mes.mes);
  const status = mes.aprovado_em
    ? `<p class="ok">Mês aprovado ${mes.aprovado_por === "silencio" ? "(sem resposta)" : "por você"}.</p>`
    : `<p>Nada sai sem a sua aprovação.</p>
       <form method="post"><input type="hidden" name="acao" value="aprovar"><button>Aprovar o mês</button></form>`;
  const linhas = itens
    .map((i) => {
      const fora = i.status === "retirado";
      const acao =
        i.status === "na_fila"
          ? `<form method="post" style="margin-top:8px"><input type="hidden" name="acao" value="retirar"><input type="hidden" name="id" value="${i.id}"><button class="leve">Tirar da fila</button></form>`
          : fora
            ? `<form method="post" style="margin-top:8px"><input type="hidden" name="acao" value="voltar"><input type="hidden" name="id" value="${i.id}"><button class="leve">Voltar para a fila</button></form>`
            : `<span class="ok">${i.status === "enviado" ? `Enviado a ${i.enviados}` : escapaHtml(i.status)}</span>`;
      return `<tr><td class="data">${dataCurta(i.envio_em)}</td><td class="${fora ? "riscado" : ""}"><strong>${escapaHtml(i.assunto)}</strong><br><span style="font-size:14px;color:#74777f">${escapaHtml(i.preview)}</span><br>
        <a href="/api/emails-arquitetos/ver?id=${i.id}&t=${mes.token}" target="_blank">Ver o e-mail</a>${acao}</td></tr>`;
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
    aviso = `<p class="ok">E-mail de volta na fila.</p>`;
  }
  return tela((await lerMes(db, mes.mes))!, aviso);
}
