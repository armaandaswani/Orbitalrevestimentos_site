import { NextRequest, NextResponse } from "next/server";
import { destinoDocumento } from "@/lib/link-curto";

/**
 * Link curto do documento (orçamento, pedido, nota, recibo, termo) para o cliente.
 * Formato novo (dono, 04/12/2026): /o/<id do pedido em 22 base62>, mais o tipo em
 * /o/<id>/<tipo>[/fotos-textos] (rota ao lado). Formato antigo, ainda aceito:
 * /o/<id sem traços>?tipo=… — o WhatsApp lia o UUID com traços como chave Pix.
 * Só redireciona: a página do documento decide o que mostrar (editor com sessão
 * de admin, visão só de leitura para o cliente).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const destino = destinoDocumento(code, [], req.nextUrl.searchParams);
  return NextResponse.redirect(new URL(destino ?? "/admin", req.url));
}
