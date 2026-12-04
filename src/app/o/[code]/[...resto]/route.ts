import { NextRequest, NextResponse } from "next/server";
import { destinoDocumento } from "@/lib/link-curto";

/** /o/<id>/<tipo>[/fotos-textos]: o link curto do documento com o tipo (ver ../route.ts). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string; resto: string[] }> }) {
  const { code, resto } = await params;
  const destino = destinoDocumento(code, resto, req.nextUrl.searchParams);
  return NextResponse.redirect(new URL(destino ?? "/admin", req.url));
}
