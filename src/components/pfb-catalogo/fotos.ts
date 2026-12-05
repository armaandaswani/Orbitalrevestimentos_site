import { LINHAS_PFB } from "@/lib/pfb-linhas";

/** O que o ModeloAberto precisa de um produto do PFB Prime vindo de /api/products. */
export interface ProdutoComFotos {
  image_path: string;
  product_images?: { image_path: string; sort_order: number }[];
}

/** Todas as fotos de um produto: a capa primeiro, depois a galeria na ordem, sem repetir. */
export function fotosDoProduto(produto: ProdutoComFotos): string[] {
  const galeria = (produto.product_images ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((img) => img.image_path);
  const vistas = new Set<string>();
  const fotos: string[] = [];
  for (const url of [produto.image_path, ...galeria]) {
    if (url && !vistas.has(url)) { vistas.add(url); fotos.push(url); }
  }
  return fotos;
}

/** "1,20 × 2,90 m × 5 mm · Mármore fosco": a linha do painel Detalhes do PFB Prime. */
export const MATERIAL_PRIME = Object.fromEntries(
  LINHAS_PFB.map(({ chave, acabamento }) => [chave, `1,20 × 2,90 m × 5 mm · ${acabamento}`]),
) as Record<"Classic" | "Brilliance" | "Elegance", string>;
