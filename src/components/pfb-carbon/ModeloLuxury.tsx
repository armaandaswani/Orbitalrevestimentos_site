"use client";

import { createPortal } from "react-dom";
import ModeloAberto, { type ApresentacaoModelo } from "@/components/pfb-catalogo/ModeloAberto";
import { SITE_URL } from "@/lib/product-link";
import {
  ESPESSURA, MEDIDA, MODELOS_CARBON, TEXTOS, codigoLuxury, linkModelo, textura, texturaDownload,
} from "@/lib/pfb-carbon";

/** Ícones dos atributos no painel Detalhes, no traço dos do PFB Prime (24 × 24, 1,5). */
const ICONES_ATRIBUTOS = [
  <><path d="M12 3 2.5 8 12 13l9.5-5L12 3z" /><path d="m2.5 12 9.5 5 9.5-5" /><path d="m2.5 16 9.5 5 9.5-5" /></>,
  <><path d="M5 19C5 11 10.5 5 20 5c0 9.5-6 15-14 15" /><path d="M5 19l8-8" /></>,
  <><path d="M3 11 12 4l9 7" /><path d="M5.5 9.5V20h13V9.5" /></>,
  <><rect x="3.5" y="5" width="17" height="15.5" rx="1" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
];
const ATRIBUTOS = TEXTOS.modelos.atributos.map((texto, i) => ({ texto, icone: ICONES_ATRIBUTOS[i] }));
const FICHA = [
  { label: "Espessura", value: ESPESSURA },
  { label: "Dimensão", value: MEDIDA },
];

/**
 * Detalhe de uma madeira do PFB Luxury (ModeloAberto, o mesmo do PFB Prime):
 * consultor, Detalhes, textura, QR Code e compartilhar, com as setas e o
 * deslize levando à madeira vizinha. Abre na fila "Cinco madeiras" da página
 * da linha e no catálogo do Luxury (dono, 14/12/2026: tocar no cartão do
 * catálogo não abria nada). Vai para o body: um ancestral com transform
 * prenderia o position: fixed do modelo.
 */
export default function ModeloLuxury({ k, trocar, fechar }: {
  k: number;
  trocar: (k: number) => void;
  fechar: () => void;
}) {
  const m = MODELOS_CARBON[k];
  const apresentacao: ApresentacaoModelo = {
    rotulo: TEXTOS.modelos.rotulo,
    ficha: FICHA,
    atributos: ATRIBUTOS,
    link: `${SITE_URL}${linkModelo(m)}`,
    nomeTextura: `pfb-luxury-${m.slug}`,
    // "Jatobá (PFB Luxury)" no pré-contato e na mensagem: o Luxury é variante, não linha.
    contato: { code: "PFB Luxury", name: m.nome, image: textura(m) },
  };

  return createPortal(
    <ModeloAberto
      modelo={{ code: codigoLuxury(m), name: m.nome, linha: "Luxury", description: "", image_path: textura(m), render_texture_path: texturaDownload(m) }}
      fotos={[textura(m)]}
      foto={0}
      setFoto={() => {}}
      material={`${MEDIDA} × ${ESPESSURA}`}
      posicao={k}
      total={MODELOS_CARBON.length}
      anterior={k > 0 ? () => trocar(k - 1) : undefined}
      proximo={k < MODELOS_CARBON.length - 1 ? () => trocar(k + 1) : undefined}
      fechar={fechar}
      quebrou={() => {}}
      apresentacao={apresentacao}
    />,
    document.body,
  );
}
