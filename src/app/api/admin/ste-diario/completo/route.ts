import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { dataValida } from "@/lib/ste-diario.ts";
import { banco, exemploLigado, htmlDeExemplo } from "@/lib/ste-diario-servidor";

/**
 * O relatório completo da noite, como o teste gerou (scripts/sim/html.ts): HTML estático, sem script.
 * Servido à parte e em sandbox (CSP), nunca dentro da página do admin: o texto vem de IA.
 */
const CABECALHOS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.redirect(new URL("/admin/ste-diario", req.url), 303);
  const d = req.nextUrl.searchParams.get("d");
  if (!dataValida(d)) return new NextResponse("Dia inválido.", { status: 400 });
  const db = banco();
  // Máquina de teste sem banco ou sem a tabela: o exemplo fictício (nunca em produção).
  if (!db || exemploLigado()) {
    if (exemploLigado({ code: "42P01" })) return new NextResponse(htmlDeExemplo(), { headers: CABECALHOS });
    return new NextResponse("Banco não configurado.", { status: 500 });
  }
  const { data: row, error } = await db.from("ste_relatorio_diario").select("html").eq("data", d).maybeSingle();
  if (error) {
    if (exemploLigado(error)) return new NextResponse(htmlDeExemplo(), { headers: CABECALHOS });
    return new NextResponse("Falha ao ler o relatório.", { status: 500 });
  }
  if (!row?.html) return new NextResponse("O relatório completo deste dia não chegou.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new NextResponse(row.html as string, { headers: CABECALHOS });
}
