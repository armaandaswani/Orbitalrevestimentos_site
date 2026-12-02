import Image from "next/image";
import Link from "next/link";
import Revelar from "@/components/projetos/Revelar";
import { ROTAS, CATALOGOS } from "@/lib/rotas-produtos";
import { FOTO_MIOLO } from "@/lib/pfb-carbon";
import { SELOS } from "@/lib/pfb-textos";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

/**
 * A escolha (dono, 02/12/2026): PFB Prime e PFB Luxury lado a lado no computador,
 * um embaixo do outro no celular. Os selos da ficha técnica ficam dentro do
 * cartão do Prime, porque são do Prime: o Luxury não tem laudo.
 */
export default function EscolhaVariante() {
  return (
    <section id="escolha" aria-labelledby="tec-escolha-titulo" className="bg-white py-16 lg:py-24">
      <div className="ds-wrap">
        <Revelar>
          <h2 id="tec-escolha-titulo" className="font-serif pfb-t1 text-[#0B1F45]">{T.escolha.titulo}</h2>
        </Revelar>
        <div className="mt-8 grid gap-6 lg:mt-12 lg:grid-cols-2 lg:gap-8">
          {/* PFB Prime */}
          <Revelar className="flex">
          <article data-variante="prime" className="flex w-full flex-col bg-[#F6F5F2]">
            <div className="relative aspect-[4/3] overflow-hidden">
              <Image src="/images/academia/escadaria-residencial.jpg" alt={T.prime.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="flex flex-1 flex-col p-6 lg:p-10">
              <p className="pfb-legenda font-semibold text-[#1F7A44]">{T.prime.situacao}</p>
              <h3 className="mt-1 font-serif pfb-t2 text-[#0B1F45]">{T.prime.nome}</h3>
              <p className="mt-3 pfb-corpo text-[#43474e]">{T.prime.resumo}</p>
              <p className="mt-2 pfb-legenda text-[#43474e] tabular-nums">{T.prime.medida}</p>
              <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                {SELOS.map(({ icone, nome }) => (
                  <li key={icone} className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/images/selos/pfb-icone-${icone}.svg`} alt="" width={24} height={24} loading="lazy" className="size-6 shrink-0 object-contain" />
                    <span className="text-[0.875rem] leading-tight font-medium text-[#0B1F45]">{nome}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 pt-8">
                <Link href={ROTAS.prime} className="ds-botao bg-[#0B1F45] text-white hover:bg-[#1B2F55]">{T.prime.ver}</Link>
                <Link href={CATALOGOS.prime} className="inline-flex min-h-11 items-center pfb-legenda font-semibold text-[#0B1F45] underline decoration-1 underline-offset-4 hover:decoration-2">{T.escolha.catalogo}</Link>
              </div>
            </div>
          </article>
          </Revelar>

          {/* PFB Luxury */}
          <Revelar ordem={1} className="flex">
          <article data-variante="luxury" className="flex w-full flex-col bg-[#131211] text-[#F2EEE6]">
            <div className="relative aspect-[4/3] overflow-hidden">
              <Image src={FOTO_MIOLO.estudio.src} alt={T.luxury.alt} fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="flex flex-1 flex-col p-6 lg:p-10">
              <p className="pfb-legenda font-semibold text-[#B08D57]">{T.luxury.situacao}</p>
              <h3 className="mt-1 font-serif pfb-t2">{T.luxury.nome}</h3>
              <p className="mt-3 pfb-corpo text-[#F2EEE6]/80">{T.luxury.resumo}</p>
              <p className="mt-2 pfb-legenda text-[#F2EEE6]/60 tabular-nums">{T.luxury.medida}</p>
              <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 pt-8">
                <Link href={ROTAS.luxury} className="ds-botao bg-[#F2EEE6] text-[#131211] hover:bg-white">{T.luxury.ver}</Link>
                <Link href={CATALOGOS.luxury} className="inline-flex min-h-11 items-center pfb-legenda font-semibold text-[#F2EEE6] underline decoration-1 underline-offset-4 hover:decoration-2">{T.escolha.catalogo}</Link>
              </div>
            </div>
          </article>
          </Revelar>
        </div>
      </div>
    </section>
  );
}
