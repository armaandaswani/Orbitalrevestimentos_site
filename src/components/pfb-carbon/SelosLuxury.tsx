import Revelar from "@/components/projetos/Revelar";
import { SELOS } from "@/lib/pfb-textos";

/**
 * Os seis selos do PFB na página do PFB Luxury (dono, 02/12/2026, 2ª rodada: a tecnologia
 * é a mesma nas duas variantes, e a página de cada uma reforça a solução). Fundo escuro
 * da página: os ícones (azul-marinho) vão invertidos para o creme.
 */
export default function SelosLuxury() {
  return (
    <section aria-labelledby="cbn-selos-titulo" className="ts-encaixe-ponto flex min-h-[100svh] flex-col justify-center bg-[#131211] pt-28 pb-16 lg:pt-24">
      {/* Uma tela inteira com ponto de encaixe, como as outras seções do PFB Luxury (Encaixe). */}
      <div className="ds-wrap">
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
    </section>
  );
}
