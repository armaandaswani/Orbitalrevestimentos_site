/**
 * Acabamentos do simulador (Visualizador) que não vêm da tabela products: os
 * modelos do PFB Luxury e da TechStone, montados das fontes únicas de cada
 * produto (pfb-carbon.ts e techstone.ts). O PFB Prime continua vindo de
 * /api/products, sem mudança.
 *
 * Cada modelo tem um id com prefixo ("luxury:imbuia",
 * "techstone:imbuia-2400x1200"), que nunca colide com o id (uuid) de um
 * produto do banco. O servidor do render resolve o id por aqui e usa a
 * textura daqui: a imagem mandada pelo cliente é ignorada para esses ids.
 *
 * Sem React e sem servidor: roda no navegador, na rota e no node --test.
 */
import {
  CATALOGO_CARBON,
  MEDIDA,
  MODELOS_CARBON,
  textura as texturaLuxury,
  texturaDownload as texturaDownloadLuxury,
} from "./pfb-carbon.ts";
import {
  FORMATOS,
  MODELOS_TECHSTONE,
  catalogoTechStone,
  texturaDownload as texturaDownloadTechStone,
  texturaMiniatura,
  type FormatoTechStone,
} from "./techstone.ts";

export type FamiliaAcabamento = "prime" | "luxury" | "techstone";

/** Os três produtos na ordem do seletor, com o aviso de disponibilidade. */
export const FAMILIAS: { id: FamiliaAcabamento; nome: string; aviso: string | null }[] = [
  { id: "prime", nome: "PFB Prime", aviso: null },
  { id: "luxury", nome: "PFB Luxury", aviso: "Disponível em fevereiro de 2027" },
  { id: "techstone", nome: "TechStone", aviso: "Disponível em fevereiro de 2027" },
];

export interface AcabamentoExtra {
  id: string;
  familia: Exclude<FamiliaAcabamento, "prime">;
  /** Nome do modelo ("Imbuia"). */
  nome: string;
  /** Produto e modelo ("TechStone Imbuia"): Imbuia existe nos três produtos. */
  nomeCompleto: string;
  /** Linha curta sob o nome na grade (medida da placa). */
  detalhe: string;
  formato: FormatoTechStone | null;
  /** Miniatura leve (webp) para a grade. */
  miniatura: string;
  /** Textura inteira (jpg) que vai ao gerador como referência do material. */
  referencia: string;
  /** Página do modelo no catálogo. */
  catalogo: string;
  /** Como a superfície pega luz no render. */
  acabamento: "matte" | "wood";
  /** Placa em pé na parede: largura e altura em metros. */
  placaLarguraM: number;
  placaAlturaM: number;
}

const PLACA_TECHSTONE: Record<FormatoTechStone, { l: number; a: number }> = {
  "1200x600": { l: 0.6, a: 1.2 },
  "2400x1200": { l: 1.2, a: 2.4 },
};

export const ACABAMENTOS_EXTRAS: AcabamentoExtra[] = [
  ...MODELOS_CARBON.map((m): AcabamentoExtra => ({
    id: `luxury:${m.slug}`,
    familia: "luxury",
    nome: m.nome,
    nomeCompleto: `PFB Luxury ${m.nome}`,
    detalhe: MEDIDA,
    formato: null,
    miniatura: texturaLuxury(m),
    referencia: texturaDownloadLuxury(m),
    catalogo: CATALOGO_CARBON,
    acabamento: "wood",
    placaLarguraM: 1.2,
    placaAlturaM: 2.8,
  })),
  ...MODELOS_TECHSTONE.map((m): AcabamentoExtra => ({
    id: `techstone:${m.slug}-${m.formato}`,
    familia: "techstone",
    nome: m.nome,
    nomeCompleto: `TechStone ${m.nome}`,
    detalhe: FORMATOS.find((f) => f.value === m.formato)?.rotulo ?? m.formato,
    formato: m.formato,
    miniatura: texturaMiniatura(m),
    referencia: texturaDownloadTechStone(m),
    catalogo: catalogoTechStone(m.formato),
    acabamento: m.aparencia === "madeira" ? "wood" : "matte",
    placaLarguraM: PLACA_TECHSTONE[m.formato].l,
    placaAlturaM: PLACA_TECHSTONE[m.formato].a,
  })),
];

const POR_ID = new Map(ACABAMENTOS_EXTRAS.map((a) => [a.id, a]));

/** O modelo do Luxury ou da TechStone com esse id; null para qualquer outro valor. */
export function acabamentoExtra(id: unknown): AcabamentoExtra | null {
  if (typeof id !== "string" || id.length > 64 || !/^(luxury|techstone):[a-z0-9-]+$/.test(id)) return null;
  return POR_ID.get(id) ?? null;
}

/** Produto de um id de acabamento do simulador (uuid do banco = PFB Prime). */
export function familiaDoId(id: string | null | undefined): FamiliaAcabamento {
  return acabamentoExtra(id)?.familia ?? "prime";
}
