import { NextRequest, NextResponse } from "next/server";

/**
 * GET /senha/<token> — o link curto para criar ou trocar a senha do Portal do
 * Parceiro (e-mail de "esqueci a senha" e de parceiro novo cadastrado pelo
 * admin). Só redireciona para /parceiro?reset=<token>; quem valida o token é
 * /api/parceiro/reset-password. Os links antigos (/parceiro?reset=<uuid>)
 * continuam abrindo direto na página.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const destino = new URL("/parceiro", req.url);
  if (/^[0-9A-Za-z-]{1,100}$/.test(token)) destino.searchParams.set("reset", token);
  const res = NextResponse.redirect(destino, 307);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
