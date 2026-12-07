/**
 * Endereços dos produtos da Orbital (dono, 02/12/2026): dois produtos, TechStone e
 * PFB; o PFB tem a página da tecnologia e as variantes PFB Prime e PFB Luxury; o
 * catálogo é um só, com uma página por produto.
 *
 * Módulo puro, sem import: roda também no node --test. Os endereços antigos
 * (/pfb-carbon, /techstone, /produtos/pfb/catalogo) só existem nos
 * redirecionamentos do next.config.ts.
 */

export const ROTAS = {
  pfb: "/produtos/pfb",
  prime: "/produtos/pfb/prime",
  luxury: "/produtos/pfb/luxury",
  techstone: "/produtos/techstone",
  catalogo: "/catalogo",
} as const;

export type ProdutoCatalogo = "prime" | "luxury" | "techstone";

export const CATALOGOS: Record<ProdutoCatalogo, string> = {
  prime: "/catalogo/prime",
  luxury: "/catalogo/luxury",
  techstone: "/catalogo/techstone",
};

/** A barra do catálogo, na ordem em que aparece. */
/** `curta`: a situação no celular, onde as três abas dividem a largura sem rolar de lado. */
export const ABAS_CATALOGO: ReadonlyArray<{ chave: ProdutoCatalogo; nome: string; situacao: string; curta: string; href: string }> = [
  { chave: "prime", nome: "PFB Prime", situacao: "Pronta-entrega", curta: "Pronta-entrega", href: CATALOGOS.prime },
  { chave: "luxury", nome: "PFB Luxury", situacao: "Disponível em fevereiro de 2027", curta: "Fevereiro de 2027", href: CATALOGOS.luxury },
  { chave: "techstone", nome: "TechStone", situacao: "Disponível em fevereiro de 2027", curta: "Fevereiro de 2027", href: CATALOGOS.techstone },
];

/** Qual produto do catálogo o caminho mostra ("/catalogo/luxury" → "luxury"). */
export function produtoDoCaminho(pathname: string): ProdutoCatalogo | null {
  const m = /^\/catalogo\/(prime|luxury|techstone)\/?$/.exec(pathname);
  return m ? (m[1] as ProdutoCatalogo) : null;
}

/**
 * Links antigos como /produtos/pfb#ficha chegam à página da tecnologia (o servidor
 * não vê o #). Se a âncora não existe nela, ela é do PFB Prime: devolve para onde ir.
 */
export function ancoraDoPrime(hash: string, idsDaPagina: readonly string[]): string | null {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id || idsDaPagina.includes(id)) return null;
  return `${ROTAS.prime}#${id}`;
}
