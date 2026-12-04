import Image from "next/image";
import ContatoCta from "@/components/ContatoCta";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

/**
 * Abertura da página do PFB (dono, 02/12/2026, 2ª rodada): apresenta o Painel e a solução,
 * sem falar ainda de variante nem de prazo (a escolha fica no fim da página). Mesmo
 * desenho das aberturas do site: foto inteira e o texto num painel azul-noite (embaixo
 * no celular, à esquerda no computador).
 */
export default function AberturaTecnologia() {
  return (
    <section
      id="abertura"
      aria-labelledby="tec-titulo"
      className="relative flex flex-col h-[calc(100svh-5rem)] overflow-clip bg-[#0B1F45] lg:block"
    >
      <div className="relative flex-1 min-h-0 overflow-clip lg:absolute lg:inset-0">
        <Image
          src="/images/academia/escadaria-residencial.jpg"
          alt="Escadaria residencial com paredes revestidas com o Painel Flexível em Fibra de Bambu"
          fill
          preload
          sizes="100vw"
          className="object-cover object-[50%_45%]"
        />
      </div>
      <div className="relative shrink-0 ds-wrap pt-6 pb-5 flex flex-col items-start bg-[#0B1F45] lg:absolute lg:inset-y-0 lg:left-0 lg:w-[38%] lg:max-w-none lg:justify-center lg:py-24 lg:px-14">
        <h1 id="tec-titulo" className="font-serif pfb-h1 text-white">{T.abertura.titulo}</h1>
        <p className="pfb-corpo text-[#F6F5F2]/85 mt-3 lg:mt-6">{T.abertura.lead}</p>
        <p className="pfb-legenda text-[#F6F5F2]/60 mt-1 lg:mt-2">{T.abertura.legenda}</p>
        <div className="pr-[88px] lg:pr-0 mt-5 lg:mt-10 flex flex-wrap items-center gap-x-6 gap-y-1">
          <a href="#solucao" className="ds-botao bg-[#36A35C] text-[#0B1F45] hover:bg-[#1F7A44] hover:text-white lg:min-h-12">
            {T.abertura.conhecer}
          </a>
          <ContatoCta
            origem="pfb-tecnologia-abertura"
            className="inline-flex items-center min-h-11 pfb-legenda text-white underline decoration-1 underline-offset-4 hover:decoration-2"
          >
            {T.abertura.consultor}
          </ContatoCta>
        </div>
      </div>
    </section>
  );
}
