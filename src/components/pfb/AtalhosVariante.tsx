import Link from "next/link";
import { ROTAS } from "@/lib/rotas-produtos";

/**
 * Atalhos no alto das páginas do PFB Prime e do PFB Luxury (dono, 02/12/2026):
 * voltar à tecnologia PFB e ir para a outra variante. Ficam sobre a abertura,
 * no canto de cima, para não mudar a altura da primeira tela. A abertura do
 * Luxury começa atrás do cabeçalho fixo (a do Prime começa abaixo dele), por
 * isso lá eles descem a altura do cabeçalho.
 */
export default function AtalhosVariante({ atual }: { atual: "prime" | "luxury" }) {
  const luxury = atual === "luxury";
  const outra = luxury
    ? { href: ROTAS.prime, curto: "PFB Prime", longo: "Conhecer o PFB Prime" }
    : { href: ROTAS.luxury, curto: "PFB Luxury", longo: "Conhecer o PFB Luxury" };
  const pilula = `inline-flex items-center min-h-10 px-4 rounded-full backdrop-blur-sm text-[13px] font-semibold pointer-events-auto focus-visible:outline-2 focus-visible:outline-offset-2 ${
    luxury
      ? "bg-white/10 text-[#F2EEE6]/85 hover:text-[#F2EEE6] hover:bg-white/15 focus-visible:outline-[#F2EEE6]"
      : "bg-[#0B1F45]/60 text-white/90 hover:text-white hover:bg-[#0B1F45]/80 focus-visible:outline-white"
  }`;
  return (
    <nav aria-label="PFB: tecnologia e variantes" className={`absolute inset-x-0 z-20 pointer-events-none ${luxury ? "top-20" : "top-0"}`}>
      {/* No computador a abertura do Prime tem o painel azul à esquerda (com o título): os atalhos vão para cima da foto, à direita. */}
      <div className={`ds-wrap flex justify-between gap-2 pt-3 lg:pt-5 ${luxury ? "" : "lg:justify-end"}`}>
        <Link href={ROTAS.pfb} data-atalho="tecnologia" className={pilula}>
          <span aria-hidden="true" className="mr-1.5">←</span>
          <span className="sm:hidden">Tecnologia</span><span className="hidden sm:inline">Tecnologia PFB</span>
        </Link>
        <Link href={outra.href} data-atalho="variante" className={pilula}>
          <span className="sm:hidden">{outra.curto}</span><span className="hidden sm:inline">{outra.longo}</span>
          <span aria-hidden="true" className="ml-1.5">→</span>
        </Link>
      </div>
    </nav>
  );
}
