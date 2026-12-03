/**
 * Desligado em 02/12/2026. A campanha semanal esperava aprovação toda segunda
 * e nunca saía (30 campanhas paradas desde maio). Substituída pelos e-mails aos
 * arquitetos com aprovação mensal: /api/cron/emails-arquitetos.
 */
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ desligado: true, substituto: "/api/cron/emails-arquitetos" }, { status: 410 });
}
