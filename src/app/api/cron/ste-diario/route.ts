import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { EMAIL_EMPRESA } from "@/lib/email-destinos";
import { steDiarioToken } from "@/lib/admin-auth";
import { assunto, emailHtml, hojeEmManaus, normaliza, resumo, type Status } from "@/lib/ste-diario.ts";

/**
 * Todo dia às 11h UTC (7h em Manaus): o e-mail do teste noturno da Ste para a caixa da empresa (a mesma do
 * e-mail de aniversários das 5h). O assunto já traz o placar; o corpo, 3 linhas e um botão para
 * /admin/ste-diario. Sai também quando o relatório não chegou da VM, para o silêncio nunca parecer "tudo certo".
 * Uma vez por dia: enviado_em é marcado antes de enviar e desfeito se o envio falhar.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const db = supabaseAdmin();
  const data = hojeEmManaus();
  const sel = "data,status,motivo,json,enviado_em";
  const lido = await db.from("ste_relatorio_diario").select(sel).eq("data", data).maybeSingle();
  let row = lido.data;
  const error = lido.error;
  if (error) {
    console.error("ste-diario read:", error.message);
    return NextResponse.json({ error: "Falha ao ler o relatório." }, { status: 500 });
  }
  if (!row) {
    // Nada chegou da VM esta noite: registra a falha e avisa.
    await db
      .from("ste_relatorio_diario")
      .upsert({ data, status: "falhou", motivo: "o relatório desta noite não chegou ao site" }, { onConflict: "data", ignoreDuplicates: true });
    ({ data: row } = await db.from("ste_relatorio_diario").select(sel).eq("data", data).maybeSingle());
  }
  if (!row) return NextResponse.json({ error: "Não foi possível registrar o dia." }, { status: 500 });

  // Trava: só quem marcar enviado_em primeiro manda o e-mail.
  const { data: claim } = await db
    .from("ste_relatorio_diario")
    .update({ enviado_em: new Date().toISOString() })
    .eq("data", data)
    .is("enviado_em", null)
    .select("data");
  if (!claim?.length) return NextResponse.json({ data, enviado: false, motivo: "o e-mail deste dia já saiu" });

  const status = row.status as Status;
  const rel = status === "falhou" ? null : normaliza(row.json);
  const r = rel ? resumo(rel) : null;
  const st: Status = rel ? status : "falhou";
  const motivo = (row.motivo as string | null) ?? "";

  try {
    const { getResend } = await import("@/lib/resend");
    const { error: e } = await getResend().emails.send({
      from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
      to: EMAIL_EMPRESA,
      subject: assunto(st, r),
      // O botão abre o dia sem login (um toque): o link assinado vale só para este dia.
      html: emailHtml(data, st, r, motivo, st === "falhou" ? "" : steDiarioToken(data)),
    });
    if (e) throw new Error(e.message);
  } catch (err) {
    console.error("Ste diário email error:", err);
    await db.from("ste_relatorio_diario").update({ enviado_em: null }).eq("data", data);
    return NextResponse.json({ error: "Falha ao enviar o e-mail do teste da Ste." }, { status: 500 });
  }

  return NextResponse.json({ data, enviado: true, status: st, cenarios: rel?.cenarios.length ?? 0 });
}
