"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { useToque } from "@/components/ds/useToque";
import BotaoToque from "@/components/techstone/BotaoToque";
import { SELOS } from "@/lib/pfb-textos";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

// 3,5 s: dono, 05/12/2026 ("muito lenta em loading... agilizar em 50%"); eram 7 s e o fecho só
// aparecia inteiro perto dos 6,8 s, depois que a pessoa já tinha passado para a seção seguinte.
const DURACAO = 3500;

const REDUZIDO = "(prefers-reduced-motion: reduce)";
function assinar(aviso: () => void) {
  const m = matchMedia(REDUZIDO);
  m.addEventListener("change", aviso);
  return () => m.removeEventListener("change", aviso);
}

/**
 * A solução PFB (dono, 02/12/2026, 2ª rodada): a tecnologia é a mesma no PFB Prime e no
 * PFB Luxury, então os seis selos (água e umidade, mofo e cupim, chamas, aplicação
 * rápida, fibra renovável, flexível e leve) aparecem aqui, valendo para as duas. Toca
 * sozinha ao chegar: selos um a um, especificações e o fecho; o título já está à vista.
 * Cada item lê o --p da seção (useToque); com movimento reduzido só a opacidade anda. Sem
 * JavaScript o --p não existe, a conta fica inválida e tudo aparece. nuncaEmBranco (dono,
 * 14/12/2026): toca com uma fatia à vista, mesmo rolando, e nunca depende do play.
 */
function entrada(inicio: number, reduzido: boolean): CSSProperties {
  const v = `clamp(0, calc((var(--p) - ${inicio}) * 6), 1)`;
  return reduzido ? { opacity: v } : { opacity: v, transform: `translateY(calc((1 - ${v}) * 12px))` };
}

export default function ComumPfb() {
  const { ref, estado, alternar } = useToque<HTMLElement>(DURACAO, { nuncaEmBranco: true });
  const reduzido = useSyncExternalStore(assinar, () => matchMedia(REDUZIDO).matches, () => false);
  return (
    <section
      ref={ref}
      id="solucao"
      aria-labelledby="tec-solucao-titulo"
      className="relative flex min-h-[calc(100svh-5rem)] flex-col justify-center bg-[#F6F5F2] py-16 lg:py-24"
    >
      <div className="ds-wrap">
        {/* Título e frase sempre à vista: a seção nunca começa em branco (dono, 14/12/2026). */}
        <div>
          <h2 id="tec-solucao-titulo" className="font-serif pfb-t1 text-[#0B1F45] max-w-[22ch]">{T.solucao.titulo}</h2>
          <p className="mt-3 pfb-corpo text-[#43474e]">{T.solucao.lead}</p>
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:mt-12 lg:grid-cols-6 lg:gap-x-8">
          {SELOS.map(({ icone, nome }, i) => (
            <li key={icone} data-selo className="flex flex-col items-start" style={entrada(0.1 + i * 0.08, reduzido)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/images/selos/pfb-icone-${icone}.svg`} alt="" width={40} height={40} loading="lazy" className="size-9 object-contain lg:size-10" />
              <span className="mt-3 block text-[0.9375rem] leading-5 font-medium text-[#0B1F45] text-balance lg:text-base">{nome}</span>
            </li>
          ))}
        </ul>
        <ul className="mt-10 grid gap-3 border-t border-[#0B1F45]/15 pt-6 sm:grid-cols-3 sm:gap-8 lg:mt-14" style={entrada(0.62, reduzido)}>
          {T.solucao.especificacoes.map((e) => (
            <li key={e} className="pfb-corpo text-[#0B1F45]">{e}</li>
          ))}
        </ul>
        <p className="mt-8 max-w-[52ch] pfb-legenda text-[#43474e] lg:mt-10" style={entrada(0.8, reduzido)}>{T.solucao.fecho}</p>
      </div>
      <BotaoToque estado={estado} alternar={alternar} nome="a tecnologia do PFB" />
    </section>
  );
}
