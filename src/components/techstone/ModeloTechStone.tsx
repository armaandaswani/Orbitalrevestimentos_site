"use client";

import { createPortal } from "react-dom";
import ModeloAberto, { type ApresentacaoModelo } from "@/components/pfb-catalogo/ModeloAberto";
import { SITE_URL } from "@/lib/product-link";
import { sketchupTechStone } from "@/lib/sketchup-3d";
import {
  CATALOGO_TECHSTONE, ESPESSURA_MM, FORMATOS, texturaDownload, texturaMiniatura, type ModeloTechStone as Modelo,
} from "@/lib/techstone";

/** Endereço que reabre o catálogo já neste modelo (compartilhar). */
export function linkModeloTechStone(m: Modelo): string {
  return `${CATALOGO_TECHSTONE}?modelo=${m.slug}`;
}

/**
 * Detalhe de um modelo da TechStone (ModeloAberto, o mesmo do PFB Prime e do
 * Luxury). Dono, 16/12/2026: tocar no cartão do catálogo tem que abrir o
 * modelo, como no Prime, e isso vale para todo catálogo do site, inclusive os
 * que vierem. Como a TechStone ainda não está à venda, o botão principal é
 * "Tenho interesse" (lista de espera) e não o consultor; sem QR Code (o modelo
 * não está no banco) e sem os atributos do PFB. Vai para o body: um ancestral
 * com transform prenderia o position: fixed do modelo.
 */
export default function ModeloTechStone({ lista, k, trocar, fechar, interesse }: {
  lista: Modelo[];
  k: number;
  trocar: (k: number) => void;
  fechar: () => void;
  interesse: (m: Modelo) => void;
}) {
  const m = lista[k];
  const medida = FORMATOS.find((f) => f.value === m.formato)!.rotulo;
  const apresentacao: ApresentacaoModelo = {
    // "TechStone · Pedra" no rótulo; o tamanho fica na linha da medida e na ficha.
    rotulo: `TechStone · ${m.aparencia === "pedra" ? "Pedra" : "Madeira"}`,
    ficha: [
      { label: "Espessura", value: `${ESPESSURA_MM} mm` },
      { label: "Dimensão", value: medida },
    ],
    atributos: [],
    link: `${SITE_URL}${linkModeloTechStone(m)}`,
    nomeTextura: `techstone-${m.slug}-${m.formato}`,
    acao: { rotulo: "Tenho interesse", fazer: () => interesse(m) },
    sketchup: sketchupTechStone(m.slug),
    qr: false,
    nota: "Disponível em fevereiro de 2027. Quem está na lista de espera é avisado antes.",
  };

  return createPortal(
    <ModeloAberto
      modelo={{ code: `techstone-${m.slug}`, name: m.nome, linha: "TechStone", description: "", image_path: texturaMiniatura(m), render_texture_path: texturaDownload(m) }}
      fotos={[texturaMiniatura(m)]}
      foto={0}
      setFoto={() => {}}
      material={`${medida} × ${ESPESSURA_MM} mm`}
      posicao={k}
      total={lista.length}
      anterior={k > 0 ? () => trocar(k - 1) : undefined}
      proximo={k < lista.length - 1 ? () => trocar(k + 1) : undefined}
      fechar={fechar}
      quebrou={() => {}}
      apresentacao={apresentacao}
    />,
    document.body,
  );
}
