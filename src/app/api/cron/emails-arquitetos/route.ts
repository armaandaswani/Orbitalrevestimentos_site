/**
 * Cron diário dos e-mails aos arquitetos (14h UTC = 10h em Manaus).
 *
 * - A partir do dia 2: monta a fila do mês e manda a revisão ao dono (uma vez).
 * - Dia 4: lembrete, se o mês ainda não foi aprovado.
 * - Segunda a sábado (fluxo contínuo, 07/12/2026): termina o e-mail que está
 *   saindo e a sobra da cota começa o próximo, só com o mês aprovado pelo dono.
 *   Domingo, feriado, 24/12 e a virada do ano (31/12 e 1/1) não mandam nada.
 * - Toda hora, inclusive domingo e feriado: lê nos logs do Brevo quem abriu e
 *   quem clicou (aberturas.ts) para a planilha do dono. Falha aqui não para o envio.
 *
 * Substitui /api/cron/weekly-campaign (aprovação semanal que nunca saía).
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getResend } from "@/lib/resend";
import { EMAIL_EMPRESA } from "@/lib/email-destinos";
import { hojeEmManaus, DIA_REVISAO, DIA_LEMBRETE } from "@/lib/emails-arquitetos/calendario.ts";
import { montarMes, htmlRevisao, destinatarios, enviarDoDia, enviadorResend, mesDe, lerMes, itensDoMes, REMETENTE } from "@/lib/emails-arquitetos/servidor.ts";
import { enviadorBrevo } from "@/lib/emails-arquitetos/brevo.ts";
import { cotaDoDia } from "@/lib/emails-arquitetos/cota.ts";
import { sincronizarAberturas } from "@/lib/emails-arquitetos/aberturas.ts";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return NextResponse.json({ error: "CRON_SECRET ausente" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const resend = getResend();
  const hoje = req.nextUrl.searchParams.get("hoje") ?? hojeEmManaus();
  const dia = Number(hoje.slice(8, 10));
  const mes = mesDe(hoje);
  const log: Record<string, unknown> = { hoje };

  // 0. Quem abriu e quem clicou (logs do Brevo). Antes de tudo e à parte: roda
  //    em dia sem envio e um erro do Brevo aqui não atrapalha o envio do dia.
  const chaveBrevo = process.env.BREVO_API_KEY;
  if (chaveBrevo) {
    try {
      log.aberturas = await sincronizarAberturas(db, chaveBrevo, hoje);
    } catch (err) {
      console.error("emails-arquitetos (aberturas):", err);
      log.aberturas = { erro: err instanceof Error ? err.message : String(err) };
    }
  }

  try {
    // 1. Revisão do mês (a partir do dia 2, uma vez).
    let m = await lerMes(db, mes);
    if (dia >= DIA_REVISAO && !m?.revisao_enviada_em) {
      const montado = await montarMes(db, mes);
      const total = (await destinatarios(db)).length;
      const { assunto, html } = htmlRevisao(montado.mes, montado.itens, total, montado.faltaram, false);
      const { error } = await resend.emails.send({ from: REMETENTE, to: EMAIL_EMPRESA, subject: assunto, html });
      if (error) throw new Error(`revisão: ${error.message}`);
      await db.from("arq_email_meses").update({ revisao_enviada_em: new Date().toISOString() }).eq("mes", mes);
      log.revisao = { itens: montado.itens.length, destinatarios: total };
      m = await lerMes(db, mes);
    }

    // 2. Lembrete no dia 4.
    if (m && dia === DIA_LEMBRETE && !m.aprovado_em && !m.lembrete_enviado_em) {
      const itens = await itensDoMes(db, mes);
      const { assunto, html } = htmlRevisao(m, itens, (await destinatarios(db)).length, 0, true);
      const { error } = await resend.emails.send({ from: REMETENTE, to: EMAIL_EMPRESA, subject: assunto, html });
      if (error) throw new Error(`lembrete: ${error.message}`);
      await db.from("arq_email_meses").update({ lembrete_enviado_em: new Date().toISOString() }).eq("mes", mes);
      log.lembrete = true;
    }

    // 3. Envio do dia.
    //    Campanha pelo Brevo grátis (300/dia, decisão do dono em 04/12/2026);
    //    sem BREVO_API_KEY volta para a Resend, com a cota menor dela.
    const brevo = process.env.BREVO_API_KEY;
    const provedor = brevo ? "brevo" : "resend";
    const enviar = brevo ? enviadorBrevo(brevo) : enviadorResend(resend);
    const envio = await enviarDoDia(db, enviar, segredo, hoje, EMAIL_EMPRESA, cotaDoDia(process.env.EMAILS_ARQ_COTA_DIA, provedor), brevo ? undefined : 1);
    const erroConta = (envio as { erroConta?: string | null }).erroConta;
    if (erroConta) console.error(`emails-arquitetos (${provedor}): rodada parada por erro da conta: ${erroConta}`);
    log.envio = { provedor, ...envio };
    return NextResponse.json(log);
  } catch (err) {
    console.error("emails-arquitetos:", err);
    return NextResponse.json({ ...log, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
