"use client";

import { useRef } from "react";

/**
 * "Trocar foto" junto da foto, na etapa Marque as áreas (dono, 05/12/2026: "escolhi o
 * errado e não consegui trocar ou reabrir o álbum"). O Voltar do topo levava à etapa
 * Foto, mas ficava escondido sob o cabeçalho depois que a página rolava até a foto.
 * Abre o álbum (accept sem capture: o seletor do sistema, que também oferece a câmera)
 * e entrega o arquivo ao mesmo handleFile da etapa Foto, que troca a foto e recomeça
 * as áreas.
 */
export default function TrocarFoto({ onArquivo }: { onArquivo: (f: File | undefined | null) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        data-viz-trocar-foto
        onClick={() => entrada.current?.click()}
        className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-[#0B1F45] underline decoration-[#0B1F45]/25 underline-offset-4 hover:text-[#2347A0]"
      >
        <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="M21 16l-5-5-8 8" />
        </svg>
        Trocar foto
      </button>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(e) => { onArquivo(e.target.files?.[0]); e.target.value = ""; }}
      />
    </>
  );
}
