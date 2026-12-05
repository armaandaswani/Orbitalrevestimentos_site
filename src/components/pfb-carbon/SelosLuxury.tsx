import type { ReactNode } from "react";
import Revelar from "@/components/projetos/Revelar";
import { SELOS } from "@/lib/pfb-textos";
import { TEXTOS } from "@/lib/pfb-carbon";

type IconeBambu = (typeof TEXTOS.bambuCarbon.itens)[number]["icone"];

/**
 * Ícones da tecnologia Bambu Carbon (05/12/2026), desenhados para casar com os
 * selos do PFB: traço único de cantos redondos, em 24 × 24 com 1,5 de linha
 * (a 36 px dá a mesma espessura dos selos) e a mesma cor, pelo mesmo filtro que
 * leva o azul-marinho dos selos ao creme.
 */
const ICONES: Record<IconeBambu, ReactNode> = {
  // Ciclos térmicos: as duas setas do ciclo em volta de um termômetro.
  ciclos: (
    <>
      <path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3" />
      <path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3" />
      <path d="M17.6 3.4v3.2h-3.2" />
      <path d="M6.4 20.6v-3.2h3.2" />
      <path d="M10.9 13.4V8.6a1.1 1.1 0 0 1 2.2 0v4.8a2 2 0 1 1-2.2 0z" />
    </>
  ),
  // Capacidade térmica: a placa, com o miolo marcado, e o calor que ela guarda.
  capacidade: (
    <>
      <rect x="3" y="14.5" width="18" height="5.5" rx="0.8" />
      <path d="M3 17.25h18" />
      <path d="M8 11.5c-1.1-1.2-1.1-2.3 0-3.5s1.1-2.3 0-3.5" />
      <path d="M12 11.5c-1.1-1.2-1.1-2.3 0-3.5s1.1-2.3 0-3.5" />
      <path d="M16 11.5c-1.1-1.2-1.1-2.3 0-3.5s1.1-2.3 0-3.5" />
    </>
  ),
  // Deformações: a placa reta, com a força chegando de cima e de baixo.
  deformacao: (
    <>
      <rect x="2.5" y="10.25" width="19" height="3.5" rx="0.7" />
      <path d="M12 2.5v5" />
      <path d="M9.6 5.4 12 7.8l2.4-2.4" />
      <path d="M12 21.5v-5" />
      <path d="M9.6 18.6 12 16.2l2.4 2.4" />
    </>
  ),
  // Durabilidade: o escudo com o visto.
  durabilidade: (
    <>
      <path d="M12 2.8 19.5 5.6v5.9c0 4.6-3.2 8.2-7.5 9.7-4.3-1.5-7.5-5.1-7.5-9.7V5.6L12 2.8z" />
      <path d="m8.6 12.1 2.4 2.4 4.4-4.6" />
    </>
  ),
};

/**
 * Os seis selos do PFB na página do PFB Luxury (dono, 02/12/2026, 2ª rodada: a tecnologia
 * é a mesma nas duas variantes, e a página de cada uma reforça a solução). Fundo escuro
 * da página: os ícones (azul-marinho) vão invertidos para o creme.
 *
 * Logo depois, o que a tecnologia Bambu Carbon acrescenta (dono, 05/12/2026): quatro
 * itens com ícones próprios, num tratamento um degrau mais nobre que os selos (o fio
 * dourado da página em cima do bloco e em cada item), com espaço generoso em volta.
 * Sem número, sem laudo e sem comparação. Os itens levam data-bambu-carbon, não
 * data-selo: os seis selos continuam sendo seis.
 */
export default function SelosLuxury() {
  return (
    <section aria-labelledby="cbn-selos-titulo" className="ts-encaixe-ponto flex min-h-[100svh] flex-col justify-center bg-[#131211] pt-28 pb-20 lg:pt-24 lg:pb-16 max-sm:block max-sm:py-0">
      {/* Uma tela inteira com ponto de encaixe, como as outras seções do PFB Luxury (Encaixe).
          No celular são duas telas, cada uma centrada e com o seu ponto de encaixe (selos;
          Bambu Carbon): juntas mediam tela e meia, o encaixe parava no meio, com os selos
          cortados em cima e os cartões cortados embaixo, sob o botão do chat (dono, 05/12/2026). */}
      <div className="ds-wrap">
        <div className="max-sm:flex max-sm:min-h-[100svh] max-sm:flex-col max-sm:justify-center max-sm:py-24">
        <Revelar>
          <h2 id="cbn-selos-titulo" className="font-serif font-normal text-t2 text-[#F2EEE6] max-w-[24ch]">
            A mesma tecnologia do Painel Flexível em Fibra de Bambu.
          </h2>
        </Revelar>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:mt-12 lg:grid-cols-6 lg:gap-x-8">
          {SELOS.map(({ icone, nome }, i) => (
            <Revelar key={icone} como="li" ordem={i}>
              <span data-selo className="flex flex-col items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/images/selos/pfb-icone-${icone}.svg`} alt="" width={40} height={40} loading="lazy"
                  className="size-9 object-contain invert brightness-[0.92] sepia-[0.15] lg:size-10" />
                <span className="mt-3 block text-[0.9375rem] leading-5 font-medium text-[#F2EEE6] text-balance lg:text-base">{nome}</span>
              </span>
            </Revelar>
          ))}
        </ul>
        </div>

        <div aria-labelledby="cbn-bambu-titulo" role="group" className="cbn-bambu-ponto mt-20 lg:mt-16 max-sm:mt-0 max-sm:flex max-sm:min-h-[100svh] max-sm:flex-col max-sm:justify-center max-sm:py-24">
          <div className="border-t border-[#B08D57]/50 pt-12 lg:pt-12">
          <Revelar>
            <h3 id="cbn-bambu-titulo" className="font-serif font-normal text-t2 text-[#F2EEE6] max-w-[26ch] text-balance">
              {TEXTOS.bambuCarbon.titulo}
            </h3>
          </Revelar>
          <ul className="mt-9 grid grid-cols-2 gap-3 sm:gap-4 lg:mt-10 lg:grid-cols-4 lg:gap-6">
            {TEXTOS.bambuCarbon.itens.map(({ icone, nome }, i) => (
              <Revelar key={icone} como="li" ordem={i} className="h-full">
                <span data-bambu-carbon
                  className="flex h-full flex-col items-start border border-[#B08D57]/35 bg-gradient-to-b from-[#B08D57]/[0.09] to-transparent px-4 pt-5 pb-5 lg:px-6 lg:pt-7 lg:pb-6">
                  <svg viewBox="0 0 24 24" width={40} height={40} fill="none" stroke="#0B1F45" strokeWidth={1.5}
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden
                    className="size-9 invert brightness-[0.92] sepia-[0.15] lg:size-10">
                    {ICONES[icone]}
                  </svg>
                  <span aria-hidden className="mt-4 block h-px w-6 bg-[#B08D57]" />
                  <span className="mt-3 block text-[0.9375rem] leading-5 font-medium text-[#F2EEE6] text-balance lg:text-base">{nome}</span>
                </span>
              </Revelar>
            ))}
          </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
