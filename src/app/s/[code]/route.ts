import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * GET /s/<12 hex> — link curto da simulação que o parceiro manda ao cliente
 * (portal do parceiro › Especificar). O link longo levava a simulação inteira
 * na query (ambientes, medidas, placas, cupom) e passava de 200 caracteres.
 * Mesma ideia de /v: busca pelo começo do id e redireciona para o simulador
 * com a URL gravada + sim_id. Só aceita destino /simulador deste site (a URL
 * gravada vem do navegador do parceiro: nada de redirecionar para fora).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const hex = code.toLowerCase();
  const fallback = () => NextResponse.redirect(new URL("/visualizador", req.url), 307);
  if (!/^[0-9a-f]{12}$/.test(hex)) return fallback();
  const head = `${hex.slice(0, 8)}-${hex.slice(8, 12)}`;
  const { data } = await supabaseAdmin()
    .from("partner_simulations")
    .select("id, sim_url")
    .gte("id", `${head}-0000-0000-000000000000`)
    .lte("id", `${head}-ffff-ffff-ffffffffffff`)
    .limit(1)
    .maybeSingle();
  const row = data as { id?: string; sim_url?: string | null } | null;
  if (!row?.id || !row.sim_url) return fallback();
  let gravada: URL;
  try {
    gravada = new URL(row.sim_url, req.url);
  } catch {
    return fallback();
  }
  // Links gravados antes de 07/12/2026 dizem /simulador; o orçamento agora mora em /montar-orcamento.
  if (gravada.pathname !== "/simulador" && gravada.pathname !== "/montar-orcamento") return fallback();
  const destino = new URL(`/montar-orcamento${gravada.search}`, req.url);
  destino.searchParams.set("sim_id", row.id);
  return NextResponse.redirect(destino, 307);
}
