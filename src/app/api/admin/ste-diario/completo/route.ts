import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest, verifySteDiarioToken } from "@/lib/admin-auth";
import { dataValida, escapa } from "@/lib/ste-diario.ts";
import { banco, exemploLigado, htmlDeExemplo } from "@/lib/ste-diario-servidor";

/**
 * O relatório completo da noite, como o teste gerou (scripts/sim/html.ts): HTML estático, sem script.
 * Servido à parte, dentro de um iframe com sandbox (sem script, sem acesso ao painel): o texto vem de IA.
 * (Um cabeçalho CSP próprio não serve aqui: o next.config.ts põe o CSP do site em todas as rotas e ele vence.)
 */
const CABECALHOS = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" };

function emCaixa(html: string, d: string, t = ""): NextResponse {
  const pagina = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Relatório completo da Ste</title>
<style>html,body{margin:0;height:100%;font-family:Arial,sans-serif;background:#F6F5F2}a{display:block;padding:12px 16px;color:#2347A0;font-weight:bold;font-size:14px;text-decoration:none;background:#fff;border-bottom:1px solid #e2e2e2}iframe{border:0;width:100%;height:calc(100% - 45px);display:block;background:#fff}</style></head>
<body><a href="/admin/ste-diario?d=${d}${t ? `&amp;t=${encodeURIComponent(t)}` : ""}">← Voltar ao teste do dia</a><iframe sandbox title="Relatório completo" srcdoc="${escapa(html)}"></iframe></body></html>`;
  return new NextResponse(pagina, { headers: CABECALHOS });
}

export async function GET(req: NextRequest) {
  const d = req.nextUrl.searchParams.get("d");
  if (!dataValida(d)) return new NextResponse("Dia inválido.", { status: 400 });
  const t = req.nextUrl.searchParams.get("t");
  const porLink = !isAdminRequest(req) && verifySteDiarioToken(d, t);
  if (!isAdminRequest(req) && !porLink) return NextResponse.redirect(new URL("/admin/ste-diario", req.url), 303);
  const db = banco();
  // Máquina de teste sem banco ou sem a tabela: o exemplo fictício (nunca em produção).
  if (!db || exemploLigado()) {
    if (exemploLigado({ code: "42P01" })) return emCaixa(htmlDeExemplo(), d, porLink ? t! : "");
    return new NextResponse("Banco não configurado.", { status: 500 });
  }
  const { data: row, error } = await db.from("ste_relatorio_diario").select("html").eq("data", d).maybeSingle();
  if (error) {
    if (exemploLigado(error)) return emCaixa(htmlDeExemplo(), d, porLink ? t! : "");
    return new NextResponse("Falha ao ler o relatório.", { status: 500 });
  }
  if (!row?.html) return new NextResponse("O relatório completo deste dia não chegou.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return emCaixa(row.html as string, d, porLink ? t! : "");
}
