/**
 * Modelo de cada cor no 3D Warehouse do SketchUp: a placa em tamanho real, com
 * a textura na escala certa, publicada na conta Orbital Revestimentos (13/12/2026).
 *
 * O catálogo mostra "Abrir no SketchUp" só para a cor que está aqui; cor nova
 * fica sem o link até ser publicada e entrar nesta lista. Os ids vêm de
 * ~/orbital-3d-warehouse/publicados.txt.
 *
 * Módulo puro, sem import: roda também no node --test.
 */

const BASE = "https://3dwarehouse.sketchup.com/model/";

/** PFB Prime, pelo código do produto (ORB-003). */
const PRIME: Record<string, string> = {
  "ORB-001": "3e1406e6-deff-44ce-9814-d5acbcf8a18a",
  "ORB-002": "c2f1fd76-acbe-4721-b466-fcf09fa5ccaa",
  "ORB-003": "5354c102-c47e-4d61-82cf-bf2d2ff9b875",
  "ORB-005": "409b543f-0b62-4f77-9be3-2dddbfb1ed3e",
  "ORB-006": "182caa88-291d-4bae-8ad6-7d799f8edb49",
  "ORB-007": "b91900b5-5078-4e5b-ab59-578c285da9eb",
  "ORB-008": "39e9e975-68bf-4229-a4ea-c2e8eec48d84",
  "ORB-009": "1a86988f-f9bd-48fa-9f8b-7daa90b365da",
  "ORB-010": "de3dbcc8-7aa2-4bd4-9683-a727e5d88d45",
  "ORB-012": "9c57886d-54cb-456c-bbf6-2c488a4c33c6",
  "ORB-014": "046f0ba9-b67c-426f-b05e-9a4979b5089e",
  "ORB-015": "42719033-d8ad-4861-8b1a-09e25c56ef6d",
};

/** PFB Luxury, pelo slug de MODELOS_CARBON. */
const LUXURY: Record<string, string> = {
  "louro-freijo": "68bbd3bc-2e38-4535-af57-cdc09c6c7dee",
  "carvalho-natural": "d46b6a23-f2ef-488b-a486-54117bf4bc35",
  imbuia: "ee19819c-f9ac-41c6-9062-c7634fd30dcf",
  jatoba: "136c5ab8-1b27-456d-a954-506618e26a08",
  "pau-ferro": "f0d2fc38-ac95-4797-a4d5-c6b94e0fb2b1",
};

/** TechStone, pelo slug de MODELOS_TECHSTONE. */
const TECHSTONE: Record<string, string> = {
  "travertino-romano-classico": "c18f1e2a-2bfc-4a54-a61d-b45b48de9a1e",
  "travertino-alabastrino": "45bbe824-4829-44b8-bea3-8ad2c6967cce",
  "travertino-silver": "1d652672-6b12-4796-9f95-a02a68650687",
  "taj-mahal": "016f2ce8-48f1-409c-8a0a-f96b92235381",
  "branco-pitaya": "f51e1d37-4820-4430-8881-9cdb5a199333",
  "travertino-navona-classico": "5a0e67a2-a416-46ec-b3bb-ae5059a52232",
  "travertino-bianco-trevi": "112cd239-1d15-4773-ac86-da3bf8677476",
  "nogueira-americana": "e4dea261-7383-4698-a7b8-a4fd0080b1b8",
  imbuia: "6af1601e-07e2-44f5-a181-a221d21fcefd",
};

const link = (id: string | undefined) => (id ? `${BASE}${id}/` : null);

export function sketchupPrime(code: string | null | undefined): string | null {
  return link(PRIME[(code ?? "").trim().toUpperCase()]);
}

export function sketchupLuxury(slug: string): string | null {
  return link(LUXURY[slug]);
}

export function sketchupTechStone(slug: string): string | null {
  return link(TECHSTONE[slug]);
}

export const ROTULO_SKETCHUP = "Abrir no SketchUp";
