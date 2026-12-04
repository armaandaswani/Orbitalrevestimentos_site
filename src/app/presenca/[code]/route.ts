import { NextRequest, NextResponse } from "next/server";

/**
 * GET /presenca/<id>.<assinatura> — link curto da confirmação de presença da
 * Academia (WhatsApp e e-mail). O id vai sem hífens: o WhatsApp lê um UUID
 * com hífens como chave Pix e o link para de abrir (o mesmo motivo de /o e /v).
 * Só redireciona para /academia/presenca?i=&t=, que confere a assinatura. Os
 * links antigos (?i=<uuid>&t=) continuam abrindo direto na página.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const m = code.match(/^([0-9A-Za-z]{1,64})\.([0-9A-Za-z_-]{8,64})$/);
  if (!m) return NextResponse.redirect(new URL("/academia", req.url), 307);
  const hex = m[1].toLowerCase();
  const id = /^[0-9a-f]{32}$/.test(hex)
    ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    : m[1];
  const destino = new URL("/academia/presenca", req.url);
  destino.searchParams.set("i", id);
  destino.searchParams.set("t", m[2]);
  const res = NextResponse.redirect(destino, 307);
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
