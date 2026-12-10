import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { dataValida, normaliza, type Status } from "@/lib/ste-diario.ts";

/**
 * O relatório da noite chega da VM (scripts/sim/upload-report.mjs no motor orbital-agents), dono 10/12/2026.
 * Clientes simulados: nenhum dado de cliente real. O e-mail sai às 7h pelo /api/cron/ste-diario.
 *
 * Auth: Authorization: Bearer <ATENDENTE_API_TOKEN> (o mesmo das células, sem segredo novo).
 *   POST { data: "YYYY-MM-DD", status: "ok"|"parcial"|"falhou", motivo?, json?, html? } → { ok, data, status, cenarios }
 * Reenviar o mesmo dia substitui o relatório e mantém enviado_em (o e-mail não sai de novo).
 */

export const maxDuration = 30;

function authorized(req: NextRequest): boolean {
  const token = process.env.ATENDENTE_API_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !given || token.length !== given.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(given));
}

const STATUS = new Set<Status>(["ok", "parcial", "falhou"]);
const MAX_HTML = 3_500_000;

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const data = body.data;
  const status = body.status as Status;
  if (!dataValida(data)) return NextResponse.json({ error: "data precisa ser YYYY-MM-DD." }, { status: 400 });
  if (!STATUS.has(status)) return NextResponse.json({ error: "status precisa ser ok, parcial ou falhou." }, { status: 400 });

  let json: unknown = null;
  let cenarios = 0;
  if (status !== "falhou") {
    const rel = normaliza(body.json);
    if (!rel) return NextResponse.json({ error: "json sem nenhum cenário legível." }, { status: 400 });
    json = body.json;
    cenarios = rel.cenarios.length;
  }
  const html = typeof body.html === "string" && status !== "falhou" ? body.html.slice(0, MAX_HTML) : null;
  const motivo = typeof body.motivo === "string" ? body.motivo.trim().slice(0, 500) || null : null;

  const db = supabaseAdmin();
  if (status === "falhou") {
    // Uma segunda rodada do mesmo dia que falhou não apaga o relatório bom que já chegou.
    const { data: antes } = await db.from("ste_relatorio_diario").select("status").eq("data", data).maybeSingle();
    if (antes && antes.status !== "falhou") return NextResponse.json({ ok: true, data, status: antes.status, mantido: true });
  }
  const { error } = await db
    .from("ste_relatorio_diario")
    .upsert({ data, status, motivo, json, html, atualizado_em: new Date().toISOString() }, { onConflict: "data" });
  if (error) {
    console.error("ste_relatorio_diario upsert:", error.message);
    return NextResponse.json({ error: "Falha ao gravar o relatório." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, data, status, cenarios });
}
