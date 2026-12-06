/**
 * Lista de produtos para o Meta Commerce Manager (catálogo do WhatsApp Business).
 *
 * O Meta lê esta lista uma vez por dia pelo link secreto (/api/catalogo-meta?t=...)
 * e o catálogo do WhatsApp mostra os mesmos modelos do site, com foto, link do modelo
 * e preço por placa. O preço vai só para o Meta: o dono aceitou mostrar preço no
 * WhatsApp (06/12/2026); o site público continua sem preço.
 *
 * Entra só o PFB Prime que o catálogo do site mostra e tem preço: ativo, visível, vendido por
 * placa, com foto e preço maior que zero. Custo e estoque em número nunca saem daqui.
 * Módulo puro, sem import: roda também no node --test.
 */

export const CABECALHO_META = [
  "id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "link",
  "image_link",
  "additional_image_link",
  "brand",
  "product_type",
] as const;

type Campo = (typeof CABECALHO_META)[number];
export type ItemMeta = Record<Campo, string>;

/** Mesma lista de SUPPORT_PRODUCT_SKUS (orcamento-materials): cola e espuma não são modelos. */
const SUPORTE = ["ORB-PU", "ORB-CC26", "ORB-CC14", "ORB-ESP"];

/** Linhas do PFB Prime e a frase de cada uma no catálogo do site (/catalogo/prime). */
const PRIME: Record<string, { acabamento: string; tipo: string }> = {
  Classic: { acabamento: "Mármore fosco", tipo: "Classic, mármore fosco" },
  Brilliance: { acabamento: "Mármore polido", tipo: "Brilliance, mármore polido" },
  Elegance: { acabamento: "Madeira texturizada", tipo: "Elegance, madeira texturizada" },
};

const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const br = (n: number) => n.toFixed(2).replace(".", ",");
const texto = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const ehImagem = (url: string) => /^https:\/\/.+\.(jpe?g|png)(\?.*)?$/i.test(url);

type Produto = Record<string, unknown> & {
  product_images?: Array<{ image_path?: unknown; sort_order?: unknown }> | null;
};

/** Um modelo do banco vira um item do Meta, ou null quando não deve aparecer. */
export function itemMeta(p: Produto, linkDoModelo: (code: string) => string): ItemMeta | null {
  const code = texto(p.code);
  const nome = texto(p.name);
  const preco = num(p.price);
  const foto = texto(p.image_path);
  if (!code || !nome || SUPORTE.includes(code)) return null;
  if (p.is_active === false || p.show_in_catalog === false) return null;
  if ((texto(p.sale_unit) || "placa") !== "placa") return null;
  if (preco === null || preco <= 0 || !ehImagem(foto)) return null;

  // Por ora só o PFB Prime: o link do modelo abre /catalogo/prime, e Luxury e TechStone
  // estão em lista de espera ou "Em breve" no site.
  const prime = PRIME[texto(p.linha)];
  if (!prime) return null;
  const w = num(p.render_panel_width_m);
  const h = num(p.render_panel_height_m);
  const medida = w && h ? `placa de ${br(w)} × ${br(h)} m × 5 mm (${br(w * h)} m²)` : "";
  const finish = texto(p.finish);

  const frases = [
    texto(p.description),
    "Painel Flexível em Fibra de Bambu, PFB Prime.",
    `${prime.acabamento}${medida ? ` · ${medida}` : ""}.`,
    "Preço por placa.",
  ];

  const extras = (p.product_images ?? [])
    .slice()
    .sort((a, b) => (num(a.sort_order) ?? 0) - (num(b.sort_order) ?? 0))
    .map((i) => texto(i.image_path))
    .filter((u, i, todas) => ehImagem(u) && u !== foto && todas.indexOf(u) === i)
    .slice(0, 10);

  return {
    id: code,
    title: `${nome} · PFB Prime${finish ? ` ${finish}` : ""}`,
    description: frases.filter(Boolean).join(" "),
    availability: (num(p.stock_on_hand) ?? 0) > 0 ? "in stock" : "out of stock",
    condition: "new",
    price: `${preco.toFixed(2)} BRL`,
    link: linkDoModelo(code),
    image_link: foto,
    additional_image_link: extras.join(","),
    brand: "Orbital Revestimentos",
    product_type: `PFB Prime > ${prime.tipo}`,
  };
}

const celula = (v: string) => `"${v.replace(/"/g, '""')}"`;

/** CSV no formato do Meta: cabeçalho e uma linha por modelo válido. */
export function feedMetaCsv(produtos: Produto[], linkDoModelo: (code: string) => string): string {
  const itens = produtos.map((p) => itemMeta(p, linkDoModelo)).filter((i): i is ItemMeta => i !== null);
  const linhas = [CABECALHO_META.join(","), ...itens.map((i) => CABECALHO_META.map((c) => celula(i[c])).join(","))];
  return `${linhas.join("\n")}\n`;
}
