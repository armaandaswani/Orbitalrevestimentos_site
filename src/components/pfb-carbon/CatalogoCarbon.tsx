"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ModeloLuxury from "@/components/pfb-carbon/ModeloLuxury";
import { useTravaRolagem } from "@/components/pfb-catalogo/useTravaRolagem";
import { useVoltarFecha } from "@/components/pfb-catalogo/useVoltarFecha";
import ListaEsperaSheet from "@/components/ListaEsperaSheet";
import BaixarTextura from "@/components/textura/BaixarTextura";
import { ROTULO_SKETCHUP, sketchupLuxury } from "@/lib/sketchup-3d";
import {
  CATALOGO_ESPERA_CARBON, ESPESSURA, MEDIDA, MODELOS_CARBON, PAGINA_CARBON, TEXTOS, textura, texturaDownload,
} from "@/lib/pfb-carbon";

/**
 * Catálogo do PFB Luxury: as cinco madeiras em grade, cada placa em pé na
 * proporção real, com a textura para baixar e o "Tenho interesse", que abre a
 * lista de espera com o modelo marcado. Cada cartão tem o slug como id: a
 * página da linha abre o catálogo direto num modelo (#louro-freijo). Tocar na
 * placa abre o detalhe da madeira (ModeloLuxury, o mesmo da página da linha).
 */
export default function CatalogoCarbon() {
  const [espera, setEspera] = useState<{ aberto: boolean; modelos: string[] }>({ aberto: false, modelos: [] });
  const abrirEspera = useCallback((modelos: string[] = []) => setEspera({ aberto: true, modelos }), []);
  const fecharEspera = useCallback(() => setEspera((e) => ({ ...e, aberto: false })), []);

  const [aberto, setAberto] = useState<number | null>(null);
  const fechar = useCallback(() => setAberto(null), []);
  // Voltar do navegador fecha o detalhe em vez de sair da página.
  useVoltarFecha(aberto !== null, fechar);
  // Depois do useVoltarFecha: a entrada do histórico guarda a rolagem antes da trava zerá-la.
  useTravaRolagem(aberto !== null);
  // Ao fechar, o foco volta à placa da madeira vista por último.
  const ultimo = useRef<number | null>(null);
  useEffect(() => {
    if (aberto !== null) { ultimo.current = aberto; return; }
    const k = ultimo.current;
    if (k === null) return;
    ultimo.current = null;
    document.querySelector<HTMLElement>(`#${MODELOS_CARBON[k].slug} button[aria-haspopup="dialog"]`)?.focus({ preventScroll: true });
  }, [aberto]);

  return (
    <div className="cbn min-h-[100svh] pt-28 sm:pt-32 pb-20">
      <div className="ds-wrap">
        <Link href={PAGINA_CARBON} className="cbn-link inline-flex items-center min-h-11 text-legenda">
          {TEXTOS.catalogo.voltar}
        </Link>

        <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="cbn-rotulo">{TEXTOS.rotulo}</p>
            <h1 className="mt-3 font-serif font-normal text-t1 text-[#F2EEE6]">{TEXTOS.catalogo.titulo}</h1>
            <p className="mt-4 text-lead text-[#F2EEE6]/75 max-w-[46ch]">{TEXTOS.catalogo.lead}</p>
          </div>
          <button type="button" onClick={() => abrirEspera()} className="ds-botao cbn-botao min-h-12 px-8 whitespace-nowrap self-start lg:self-auto shrink-0">
            {TEXTOS.lista.botao}
          </button>
        </div>

        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-6">
          {MODELOS_CARBON.map((m, i) => (
            <li key={m.slug} id={m.slug} className="min-w-0 scroll-mt-28">
              <button type="button" onClick={() => setAberto(i)} aria-haspopup="dialog" aria-label={`${m.nome}: ver os detalhes`}
                className="relative block w-full aspect-[3/7] overflow-hidden bg-[#1F1D1B] cursor-pointer select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#B08D57]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={textura(m)} alt={`Textura do PFB Luxury no modelo ${m.nome}`} loading={i < 3 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : undefined} decoding="async"
                  className="absolute inset-0 w-full h-full object-cover" />
              </button>
              <h2 className="mt-4 font-serif font-normal text-[1.0625rem] leading-snug text-[#F2EEE6] lg:text-t3">{m.nome}</h2>
              <p className="mt-1 text-legenda text-[#F2EEE6]/60 tabular-nums">{MEDIDA} · {ESPESSURA}</p>
              <div className="mt-1 flex flex-col items-start">
                <BaixarTextura url={texturaDownload(m)} nome={`pfb-luxury-${m.slug}`} className="cbn-link min-h-10 inline-flex items-center text-legenda">
                  {TEXTOS.catalogo.baixar}
                </BaixarTextura>
                {sketchupLuxury(m.slug) && (
                  <a href={sketchupLuxury(m.slug)!} target="_blank" rel="noopener" data-teste="abrir-sketchup"
                    className="cbn-link min-h-10 inline-flex items-center text-legenda">
                    {ROTULO_SKETCHUP}
                  </a>
                )}
                <button type="button" onClick={() => abrirEspera([m.nome])}
                  className="min-h-10 inline-flex items-center text-legenda font-semibold text-[#D9B98A] hover:text-[#F2EEE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B08D57]">
                  {TEXTOS.catalogo.interesse}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-12 text-sobre text-[#F2EEE6]/45">{TEXTOS.catalogo.aviso}</p>
      </div>

      <ListaEsperaSheet
        aberto={espera.aberto}
        fechar={fecharEspera}
        linha="carbon"
        nomeLinha="PFB Luxury"
        catalogo={CATALOGO_ESPERA_CARBON}
        modelosIniciais={espera.modelos}
      />

      {aberto !== null && <ModeloLuxury k={aberto} trocar={setAberto} fechar={fechar} />}
    </div>
  );
}
