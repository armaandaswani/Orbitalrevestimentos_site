// Catálogo do WhatsApp (dono, 06/12/2026): o Meta Commerce Manager lê uma lista de produtos
// do site uma vez por dia e o catálogo do WhatsApp Business passa a mostrar os mesmos modelos,
// com preço por placa (o dono aceitou o preço no WhatsApp; o site continua sem preço).
import test from "node:test";
import assert from "node:assert/strict";
import { CABECALHO_META, feedMetaCsv, itemMeta } from "./catalogo-meta.ts";

const link = (code) => `https://orbitalrevestimentos.com.br/catalogo/prime?modelo=${code.toLowerCase()}`;
const base = {
  code: "ORB-003",
  name: "Bege Travertino",
  linha: "Classic",
  finish: "Fosco",
  price: 559,
  description: "Tom bege quente com textura travertino. Aconchego e sofisticação atemporal.",
  image_path: "https://exemplo.supabase.co/storage/v1/object/public/site-images/products/orb-003-frente.png",
  product_images: [
    { image_path: "https://exemplo.supabase.co/a.jpg", sort_order: 2 },
    { image_path: "https://exemplo.supabase.co/storage/v1/object/public/site-images/products/orb-003-frente.png", sort_order: 1 },
    { image_path: "https://exemplo.supabase.co/video.mp4", sort_order: 3 },
  ],
  stock_on_hand: 167,
  show_in_catalog: true,
  is_active: true,
  sale_unit: "placa",
  render_panel_width_m: "1.2",
  render_panel_height_m: "2.9",
};

test("item do PFB Prime: título, preço por placa, medida e link do modelo", () => {
  const i = itemMeta(base, link);
  assert.equal(i.id, "ORB-003");
  assert.equal(i.title, "Bege Travertino · PFB Prime Fosco");
  assert.equal(i.price, "559.00 BRL");
  assert.equal(i.availability, "in stock");
  assert.equal(i.condition, "new");
  assert.equal(i.brand, "Orbital Revestimentos");
  assert.equal(i.link, "https://orbitalrevestimentos.com.br/catalogo/prime?modelo=orb-003");
  assert.equal(i.image_link, base.image_path);
  assert.match(i.description, /^Tom bege quente/);
  assert.match(i.description, /Painel Flexível em Fibra de Bambu/);
  assert.match(i.description, /Mármore fosco · placa de 1,20 × 2,90 m × 5 mm \(3,48 m²\)/);
  assert.match(i.description, /Preço por placa/);
});

test("fotos extras sem repetir a principal, na ordem do site", () => {
  const i = itemMeta(base, link);
  assert.equal(i.additional_image_link, "https://exemplo.supabase.co/a.jpg");
});

test("polido e texturizado usam a frase do catálogo", () => {
  assert.match(itemMeta({ ...base, linha: "Brilliance", finish: "Polido", price: 589 }, link).description, /Mármore polido · placa/);
  const madeira = itemMeta({ ...base, linha: "Elegance", finish: "Texturizado", price: 649 }, link);
  assert.match(madeira.description, /Madeira texturizada · placa/);
  assert.equal(madeira.price, "649.00 BRL");
});

test("sem estoque: aparece como esgotado, não some", () => {
  assert.equal(itemMeta({ ...base, stock_on_hand: 0 }, link).availability, "out of stock");
});

test("fica de fora: sem preço, preço zero, inativo, fora do catálogo, produto de suporte, sem foto", () => {
  for (const p of [
    { ...base, price: null },
    { ...base, price: 0 },
    { ...base, is_active: false },
    { ...base, show_in_catalog: false },
    { ...base, code: "ORB-PU" },
    { ...base, sale_unit: "tubo" },
    { ...base, image_path: "" },
    // Por ora só o PFB Prime: o link do modelo abre o catálogo do Prime, e Luxury/TechStone
    // estão em lista de espera ou "Em breve" no site.
    { ...base, linha: "Carbon", name: "PFB Luxury — Imbuia" },
    { ...base, linha: "TechStone", name: "TechStone — Taj Mahal" },
  ]) assert.equal(itemMeta(p, link), null, JSON.stringify({ code: p.code, price: p.price }));
});

test("CSV: cabeçalho do Meta, aspas escapadas, só os itens válidos", () => {
  const csv = feedMetaCsv([base, { ...base, code: "ORB-020", price: null }, { ...base, code: "ORB-001", name: 'Terracota "Rústica"' }], link);
  const linhas = csv.trim().split("\n");
  assert.equal(linhas[0], CABECALHO_META.join(","));
  assert.equal(linhas.length, 3);
  assert.match(csv, /"Terracota ""Rústica"" · PFB Prime Fosco"/);
  assert.doesNotMatch(csv, /ORB-020/);
});

test("nunca leva custo nem estoque em número", () => {
  const csv = feedMetaCsv([{ ...base, cost_price: 123.45, fob_cost: 99 }], link);
  assert.doesNotMatch(csv, /123\.45|99\.00|167/);
});
