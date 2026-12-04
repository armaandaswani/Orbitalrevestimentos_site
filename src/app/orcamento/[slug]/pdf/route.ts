import { NextRequest, NextResponse } from "next/server";

/**
 * GET /orcamento/<slug>/pdf — endereço curto e sem "/api/" do PDF do orçamento
 * formalizado, o que vai na mensagem de WhatsApp ao cliente. Só redireciona
 * para /api/orcamento/<slug>/pdf, que gera o arquivo (links antigos seguem valendo).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[0-9a-z]{4,32}$/i.test(slug)) return NextResponse.redirect(new URL("/", req.url), 307);
  return NextResponse.redirect(new URL(`/api/orcamento/${slug}/pdf`, req.url), 307);
}
