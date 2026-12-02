import Link from "next/link";
import ContatoCta from "@/components/ContatoCta";
import SolicitarManual from "@/components/SolicitarManual";
import BambuPfb from "@/components/pfb/BambuPfb";
import AberturaTecnologia from "./AberturaTecnologia";
import ComumPfb from "./ComumPfb";
import EscolhaVariante from "./EscolhaVariante";
import EncaminhaAncora from "./EncaminhaAncora";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

/**
 * Página da tecnologia PFB (/produtos/pfb), dono, 02/12/2026: o que o PFB Prime e
 * o PFB Luxury têm em comum e a escolha entre os dois. Curta: abertura com as
 * duas variantes, a parte comum (toca sozinha), o bambu, a escolha e o fechamento.
 *
 * O pedido do Manual Técnico de Instalação fica no fechamento: as cláusulas dos
 * pedidos e os termos mandam pedi-lo em /produtos/pfb.
 */
export default function TecnologiaPfb() {
  return (
    <>
      <EncaminhaAncora />
      <AberturaTecnologia />
      <ComumPfb />
      <BambuPfb comFrase={false} />
      <EscolhaVariante />
      <section id="pedir" aria-labelledby="tec-pedir-titulo" className="bg-[#0B1F45] py-16 text-white lg:py-24">
        <div className="ds-wrap lg:flex lg:items-end lg:justify-between lg:gap-16">
          <div className="max-w-[40rem]">
            <h2 id="tec-pedir-titulo" className="font-serif pfb-t1">{T.fechamento.titulo}</h2>
            <p className="mt-3 pfb-corpo text-white/80">{T.fechamento.frase}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              <ContatoCta origem="pfb-tecnologia" className="ds-botao bg-[#36A35C] text-[#0B1F45] hover:bg-[#1F7A44] hover:text-white">
                {T.fechamento.consultor}
              </ContatoCta>
              <Link href="/onde-comprar" className="inline-flex min-h-11 items-center pfb-legenda text-white underline decoration-1 underline-offset-4 hover:decoration-2">
                {T.fechamento.ondeVer}
              </Link>
            </div>
          </div>
          <div className="mt-10 pr-[88px] lg:mt-0 lg:pr-0">
            <SolicitarManual variant="link" tom="noite" />
          </div>
        </div>
      </section>
    </>
  );
}
