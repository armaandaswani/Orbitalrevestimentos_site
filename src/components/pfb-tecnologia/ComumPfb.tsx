"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { useToque } from "@/components/ds/useToque";
import BotaoToque from "@/components/techstone/BotaoToque";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

const DURACAO = 7000;

/**
 * O que o PFB Prime e o PFB Luxury têm em comum (texto aprovado pelo dono em
 * 02/12/2026). Toca sozinha ao chegar: os quatro pontos entram um depois do
 * outro e o fecho aparece no fim. Cada item lê o --p da seção (useToque): a
 * opacidade sobe na sua janela e, fora do movimento reduzido, ele sobe 12 px.
 * Sem JavaScript o --p não existe, a conta fica inválida e tudo aparece.
 */
const REDUZIDO = "(prefers-reduced-motion: reduce)";
function assinar(aviso: () => void) {
  const m = matchMedia(REDUZIDO);
  m.addEventListener("change", aviso);
  return () => m.removeEventListener("change", aviso);
}

function entrada(inicio: number, reduzido: boolean): CSSProperties {
  const v = `clamp(0, calc((var(--p) - ${inicio}) * 6), 1)`;
  return reduzido ? { opacity: v } : { opacity: v, transform: `translateY(calc((1 - ${v}) * 12px))` };
}

export default function ComumPfb() {
  const { ref, estado, alternar } = useToque<HTMLElement>(DURACAO);
  // Com movimento reduzido, só a opacidade anda (dono, 02/12/2026).
  const reduzido = useSyncExternalStore(assinar, () => matchMedia(REDUZIDO).matches, () => false);
  return (
    <section
      ref={ref}
      id="comum"
      aria-labelledby="tec-comum-titulo"
      className="relative flex min-h-[calc(100svh-5rem)] flex-col justify-center bg-[#F6F5F2] py-16 lg:py-24"
    >
      <div className="ds-wrap">
        <h2 id="tec-comum-titulo" className="font-serif pfb-t1 text-[#0B1F45] max-w-[18ch]" style={entrada(0, reduzido)}>
          {T.comum.titulo}
        </h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4 lg:gap-10">
          {T.comum.pontos.map((ponto, i) => (
            <li key={ponto.rotulo} className="border-t border-[#0B1F45]/80 pt-4" style={entrada(0.12 + i * 0.16, reduzido)}>
              <span className="block pfb-legenda font-semibold uppercase tracking-[0.14em] text-[#1F7A44]">{ponto.rotulo}</span>
              <span className="mt-2 block font-serif text-[1.25rem] leading-snug text-[#0B1F45] lg:text-[1.5rem]">{ponto.texto}</span>
            </li>
          ))}
        </ol>
        <p className="mt-10 max-w-[52ch] pfb-corpo text-[#43474e] lg:mt-16" style={entrada(0.8, reduzido)}>
          {T.comum.fecho}
        </p>
      </div>
      <BotaoToque estado={estado} alternar={alternar} nome="o que as duas variantes têm em comum" />
    </section>
  );
}
