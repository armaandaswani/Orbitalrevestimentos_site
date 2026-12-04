import { NextRequest, NextResponse } from "next/server";

/**
 * GET /convite/<token> — o link curto do convite de parceiro (WhatsApp e
 * e-mail). Só redireciona para a tela de aceite em /parceiro?convite=<token>;
 * quem valida o token (formato, validade, uso único) é /api/parceiro/convite.
 * É rota (não página): não carrega layout nem Analytics. Os links longos
 * antigos (/parceiro?convite=...) continuam abrindo direto na página.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const destino = new URL("/parceiro", req.url);
  // Lixo não vai adiante; um token com cara de token vai, e a página diz se venceu.
  if (/^[0-9A-Za-z-]{1,100}$/.test(token)) destino.searchParams.set("convite", token);
  const res = NextResponse.redirect(destino, 307);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
