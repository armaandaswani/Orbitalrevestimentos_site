import { NextRequest, NextResponse } from "next/server";

/**
 * /simulador (dono, 07/12/2026): o cliente vai ao Visualizador. O simulador
 * antigo, que monta o orçamento com preço, mora escondido em /montar-orcamento
 * (fora do Google e sem link público).
 *
 * - /simulador e /simulador?cupom=CÓDIGO (link de indicação do parceiro) →
 *   /visualizador, com o cupom, que fica guardado e vai ao consultor.
 * - Link com orçamento montado (medidas, produto, edit=, mode=partner, sim_id…),
 *   já enviado a um cliente → /montar-orcamento com o mesmo endereço.
 */
const SO_VISITA = /^(cupom|utm_[a-z_]+|fbclid|gclid|igshid|ref)$/i;

export function GET(req: NextRequest) {
  const de = req.nextUrl.searchParams;
  const orcamento = [...de.keys()].some((k) => !SO_VISITA.test(k));
  const destino = new URL(orcamento ? "/montar-orcamento" : "/visualizador", req.url);
  if (orcamento) destino.search = de.toString();
  else for (const [k, v] of de) destino.searchParams.set(k, v);
  return NextResponse.redirect(destino, 307);
}
