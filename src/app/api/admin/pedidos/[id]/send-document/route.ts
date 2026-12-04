import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { existsSync } from "fs";
import path from "path";
import { pedidoItemUnitInfo as unitInfo } from "@/lib/pedido-item-unit";
import { expectedDeliveryLabel } from "@/lib/pedido-delivery";
import { groupPedidoItems } from "@/lib/pedido-ambientes";
import { isAdminRequest } from "@/lib/admin-auth";
import { getResend } from "@/lib/resend";
import { normalizePhone, sendText, smclickConfigured } from "@/lib/smclick";
import { supabaseAdmin } from "@/lib/supabase";
import { CLAUSULAS_PADRAO } from "@/lib/clausulas-pedido";
import { datasDoDocumento, fmtDia } from "@/lib/documento-datas";
import { emailTopo } from "@/lib/email-marca";
import { caminhoDocumento } from "@/lib/link-curto";
import { TESTEMUNHAS } from "@/lib/assinaturas/testemunhas";

export const runtime = "nodejs";

type DocumentType = "orcamento" | "pedido" | "nota" | "recibo" | "termo";

const DOC_LABEL: Record<DocumentType, string> = {
  orcamento: "Orçamento",
  pedido: "Pedido de Venda",
  nota: "Nota de Venda",
  recibo: "Recibo",
  termo: "Termo de Recebimento",
};

// ASCII, hyphen-safe token for filenames — accents stripped, spaces/punctuation
// collapsed to single hyphens (e.g. "Pedido de Venda" → "Pedido-de-Venda",
// "João Silva" → "Joao-Silva").
function slug(s: string) {
  return s
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Standardized PDF filename: Tipo_Numero_Cliente-Nome.pdf
// e.g. Pedido-de-Venda_37063F3D-26_Cliente-Adriane.pdf
function pdfFilename(docType: DocumentType, number: string, clientName: string) {
  const tipo = slug(DOC_LABEL[docType]);
  const cliente = slug(clientName || "Cliente");
  return `${tipo}_${number}_Cliente-${cliente}.pdf`;
}

const COMPANY = {
  name: "Orbital Materiais de Construção LTDA",
  cnpj: "58.013.651/0001-04",
  address: "Avenida Visconde de Porto Alegre, 130, Sala 1 - Centro",
  city: "69010-125 - Manaus/AM",
  email: "orbitalrevestimentos@gmail.com",
};

function fmtBRL(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}


function docNumber(pedido: Record<string, unknown>) {
  const createdAt = typeof pedido.created_at === "string" ? pedido.created_at : new Date().toISOString();
  const year = new Date(createdAt).getFullYear().toString().slice(-2);
  return `${String(pedido.id).slice(0, 8).toUpperCase()}-${year}`;
}

// Tipo fora da lista é recusado (400). Antes virava "orcamento" calado: um Termo
// pedido ao servidor saía como Orçamento.
function cleanDocType(v: unknown): DocumentType | null {
  return v === "orcamento" || v === "pedido" || v === "nota" || v === "recibo" || v === "termo" ? v : null;
}

function wrapText(doc: PDFKit.PDFDocument, text: string, x: number, y: number, options: PDFKit.Mixins.TextOptions = {}) {
  doc.text(text, x, y, options);
  return doc.y;
}

function ensureSpace(doc: PDFKit.PDFDocument, needed = 80) {
  const bottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + needed > bottom) doc.addPage();
}

async function fetchPedido(id: string) {
  const db = supabaseAdmin();
  const { data: pedido, error } = await db.from("pedidos").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!pedido) throw new Error("Pedido não encontrado.");

  let items: Array<Record<string, unknown>> = [];
  try {
    const { data } = await db
      .from("pedido_items")
      .select("*")
      .eq("pedido_id", id);
    items = (data ?? []) as Array<Record<string, unknown>>;
  } catch {
    items = [];
  }

  const productIds = items.map((it) => it.product_id).filter(Boolean) as string[];
  if (productIds.length > 0) {
    try {
      const { data: products } = await db
        .from("products")
        .select("id, code, description, image_path, render_panel_width_m, render_panel_height_m, product_images(image_path, sort_order)")
        .in("id", productIds);
      const byId = new Map((products ?? []).map((p) => [p.id as string, p as Record<string, unknown>]));
      items = items.map((it) => {
        const product = it.product_id ? byId.get(it.product_id as string) : null;
        const images = (product?.product_images as Array<{ image_path?: string; sort_order?: number }> | undefined) ?? [];
        const sorted = images.filter((img) => img.image_path).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        return {
          ...it,
          product_code: product?.code ?? null,
          panel_w: product?.render_panel_width_m ?? null,
          panel_h: product?.render_panel_height_m ?? null,
          product_description: product?.description ?? null,
          product_image_path: sorted[0]?.image_path ?? product?.image_path ?? null,
        };
      });
    } catch {
      // Product enrichment is optional.
    }
  }

  if (items.length === 0) {
    items = [{
      id: "fallback",
      product_name: [pedido.space, pedido.product_name].filter(Boolean).join(" - ") || "Produto Orbital",
      plates: 1,
      unit_price: Number(pedido.total) || 0,
      unit_label: "un",
    }];
  }

  return { pedido: pedido as Record<string, unknown>, items };
}

function maybeLocalImage(imagePath: unknown) {
  if (typeof imagePath !== "string" || !imagePath) return null;
  if (/^https?:\/\//i.test(imagePath)) return null;
  const clean = imagePath.startsWith("/") ? imagePath.slice(1) : imagePath;
  const local = path.join(process.cwd(), "public", clean);
  return existsSync(local) ? local : null;
}

function novoPdf() {
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ size: "A4", margin: 42, bufferPages: true });
  doc.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
  return { doc, done };
}

/** Logo, razão social, CNPJ, endereço e e-mail: igual em todos os documentos. */
function cabecalhoEmpresa(doc: PDFKit.PDFDocument) {
  const logoPath = path.join(process.cwd(), "public/images/brand/orbital-simbolo.png");
  if (existsSync(logoPath)) doc.image(logoPath, 42, 44, { width: 50 });
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#0D1830").text(COMPANY.name, 118, 44);
  doc.font("Helvetica").fontSize(10)
    .text(COMPANY.cnpj, 118)
    .text(COMPANY.address, 118)
    .text(COMPANY.city, 118);
  doc.text(COMPANY.email, 385, 48, { align: "right", width: 165 });
}

// "12 placas", "1 placa", "3 un" — igual ao Termo da página.
function qtdComUnidade(item: Record<string, unknown>) {
  const qty = Number(item.plates) || 0;
  const unit = unitInfo(item).short.toLowerCase();
  return `${qty} ${qty !== 1 && /[aeiou]$/.test(unit) ? `${unit}s` : unit}`;
}

/**
 * Termo de Recebimento (Cláusula 4ª), espelho do termo em HTML da página do
 * documento: o celular precisa dele em PDF porque o window.print() não faz nada
 * no iPhone fora do Safari. Preenchido à mão só no que o sistema não sabe.
 */
async function generateTermoPdf(input: { pedido: Record<string, unknown>; items: Array<Record<string, unknown>> }) {
  const { pedido, items } = input;
  const { doc, done } = novoPdf();
  const L = 42;
  const W = 511;
  cabecalhoEmpresa(doc);

  let y = 128;
  doc.rect(L, y, W, 22).fill("#8d8d8d");
  doc.fillColor("#fff").font("Helvetica").fontSize(14).text("TERMO DE RECEBIMENTO DE MATERIAL", L, y + 5, { width: W, align: "center" });
  y += 40;

  // Dados: nº do pedido e comprador.
  const dado = (rotulo: string, valor: string) => {
    doc.font("Helvetica").fontSize(10).fillColor("#555").text(rotulo, L, y + 1, { continued: false });
    const rx = L + doc.widthOfString(rotulo) + 8;
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#0D1830").text(valor, rx, y, { width: L + W - rx });
    y = Math.max(doc.y, y + 14) + 6;
  };
  dado("Pedido / Nota de Venda nº", docNumber(pedido));
  dado("Comprador", String(pedido.client_name ?? "Cliente"));

  // Retirada ou entrega: marcar à mão.
  y += 6;
  doc.lineWidth(1.2).strokeColor("#0D1830");
  doc.rect(L, y, 10, 10).stroke();
  doc.font("Helvetica").fontSize(10).fillColor("#0D1830").text("Retirada no depósito", L + 17, y + 1);
  doc.rect(L + 175, y, 10, 10).stroke();
  doc.text("Entrega no endereço do comprador", L + 192, y + 1);
  doc.lineWidth(1);
  y += 34;

  // Quem recebeu: nome e CPF em linhas para preencher.
  doc.font("Helvetica").fontSize(10).fillColor("#555");
  const rotNome = "Recebido por (nome legível)";
  doc.text(rotNome, L, y - 10);
  const nomeX = L + doc.widthOfString(rotNome) + 8;
  doc.moveTo(nomeX, y).lineTo(380, y).strokeColor("#888").stroke();
  doc.text("CPF", 396, y - 10);
  doc.moveTo(396 + doc.widthOfString("CPF") + 8, y).lineTo(L + W, y).strokeColor("#888").stroke();
  y += 28;

  // Material.
  doc.font("Helvetica").fontSize(14).fillColor("#555").text("Material", L, y);
  y = doc.y + 2;
  doc.moveTo(L, y).lineTo(L + W, y).strokeColor("#d8d8d8").stroke();
  y += 8;
  const cols = { produto: L + 4, modelo: 330, qtd: 440 };
  doc.rect(L, y, W, 20).fill("#e1e1e1");
  doc.fillColor("#0D1830").font("Helvetica").fontSize(9.5)
    .text("Produto", cols.produto, y + 6)
    .text("Modelo", cols.modelo, y + 6)
    .text("Quantidade", cols.qtd, y + 6);
  y += 26;
  for (const it of items) {
    const nome = String(it.product_name ?? "Produto Orbital");
    const ambiente = (it.space || pedido.space) ? String(it.space || pedido.space) : "";
    const entrega = expectedDeliveryLabel(it.expected_delivery_month as string | null | undefined);
    const larg = cols.modelo - cols.produto - 10;
    doc.font("Helvetica").fontSize(10);
    const hNome = doc.heightOfString(nome, { width: larg });
    doc.fontSize(8.5);
    const hAmb = ambiente ? doc.heightOfString(ambiente, { width: larg }) + 1 : 0;
    doc.font("Helvetica-Bold").fontSize(8.5);
    const hEnt = entrega ? doc.heightOfString(entrega, { width: larg }) + 4 : 0;
    const alt = Math.max(20, hNome + hAmb + hEnt + 10);
    if (y + alt > doc.page.height - doc.page.margins.bottom) { doc.addPage(); y = doc.page.margins.top; }
    doc.font("Helvetica").fontSize(10).fillColor("#0D1830").text(nome, cols.produto, y, { width: larg });
    if (ambiente) doc.fontSize(8.5).fillColor("#777").text(ambiente, cols.produto, y + hNome + 1, { width: larg });
    if (entrega) doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#0B1F45").text(entrega, cols.produto, y + hNome + hAmb + 4, { width: larg });
    doc.font("Helvetica").fontSize(10).fillColor("#0D1830")
      .text(String(it.product_code || "—"), cols.modelo, y, { width: 100 })
      .text(qtdComUnidade(it), cols.qtd, y, { width: L + W - cols.qtd });
    y += alt;
    doc.moveTo(L, y - 4).lineTo(L + W, y - 4).strokeColor("#eeeeee").stroke();
  }

  // Declaração, numa caixa; o parágrafo do meio em destaque.
  const p1 = `Declaro que recebi da ${COMPANY.name} o material descrito acima e que, no ato do recebimento, conferi a quantidade, o modelo e a integridade de cada placa, nos termos da Cláusula 4ª (Da Entrega e da Conferência) do Pedido de Venda.`;
  const p2 = "Recebi o produto em perfeito estado, em toda a sua integridade: sem riscos, arranhões, batidas, trincas, quebras, empenos ou manchas.";
  const p3 = "Na retirada no depósito, a partir deste momento, o transporte, o manuseio e eventuais danos que venham a ocorrer são de responsabilidade do COMPRADOR.";
  const ix = L + 16;
  const iw = W - 32;
  doc.font("Helvetica").fontSize(10);
  const h1 = doc.heightOfString(p1, { width: iw, align: "justify" });
  const h3 = doc.heightOfString(p3, { width: iw, align: "justify" });
  doc.font("Helvetica-Bold");
  const h2 = doc.heightOfString(p2, { width: iw - 20, align: "justify" }) + 12;
  const caixaH = 12 + h1 + 8 + h2 + 8 + h3 + 12;
  y += 18;
  if (y + caixaH + 150 > doc.page.height - doc.page.margins.bottom) { doc.addPage(); y = doc.page.margins.top; }
  doc.lineWidth(1.4).rect(L, y, W, caixaH).strokeColor("#0D1830").stroke();
  doc.lineWidth(1);
  let py = y + 12;
  doc.font("Helvetica").fontSize(10).fillColor("#0D1830").text(p1, ix, py, { width: iw, align: "justify" });
  py += h1 + 8;
  doc.rect(ix, py, iw, h2).fill("#f4f1ea");
  doc.rect(ix, py, 3, h2).fill("#0B1F45");
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#0D1830").text(p2, ix + 13, py + 6, { width: iw - 20, align: "justify" });
  py += h2 + 8;
  doc.font("Helvetica").fontSize(10).fillColor("#0D1830").text(p3, ix, py, { width: iw, align: "justify" });
  y += caixaH;

  y += 28;
  doc.font("Helvetica").fontSize(10.5).fillColor("#0D1830").text("Manaus, ______ / ______ / __________", L, y);

  y += 72;
  const assW = 240;
  const assX = L + (W - assW) / 2;
  doc.moveTo(assX, y).lineTo(assX + assW, y).strokeColor("#555").stroke();
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#0D1830").text("Assinatura de quem recebeu", assX, y + 8, { width: assW, align: "center" });

  const range = doc.bufferedPageRange();
  if (range.count > 1) {
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font("Helvetica").fontSize(8).fillColor("#777").text(`Página ${i + 1} de ${range.count}`, 42, doc.page.height - 55, { width: 511, align: "center", lineBreak: false });
    }
  }
  doc.end();
  return done;
}

/**
 * 1ª e 2ª testemunha do Pedido de Venda, lado a lado, com a assinatura sobre a
 * linha (como no contrato que o dono mandou de referência). Devolve o y final.
 */
function blocoTestemunhas(doc: PDFKit.PDFDocument, topo: number) {
  const centros = [180, 415];
  const larguraAss = 170;
  let fim = topo;
  TESTEMUNHAS.forEach((t, i) => {
    const cx = centros[i] ?? centros[0];
    const altAss = Math.round((larguraAss * t.altura) / t.largura);
    const linhaY = topo + altAss - 4;
    // Linha primeiro, assinatura por cima (o traço da tinta fica na frente).
    doc.moveTo(cx - 75, linhaY).lineTo(cx + 75, linhaY).strokeColor("#aaaaaa").stroke();
    doc.image(Buffer.from(t.assinaturaBase64, "base64"), cx - larguraAss / 2, topo, { width: larguraAss, height: altAss });
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#333")
      .text(`${t.ordem} TESTEMUNHA: ${t.nome}`, cx - 115, linhaY + 7, { width: 230, align: "center" });
    doc.font("Helvetica").fontSize(8.5).fillColor("#555")
      .text(`CPF: ${t.cpf}`, cx - 115, doc.y + 1, { width: 230, align: "center" });
    fim = Math.max(fim, doc.y);
  });
  return fim;
}

async function generatePedidoPdf(input: {
  pedido: Record<string, unknown>;
  items: Array<Record<string, unknown>>;
  docType: DocumentType;
  includeImages: boolean;
  includeDescriptions: boolean;
}) {
  const { pedido, items, docType, includeImages, includeDescriptions } = input;
  if (docType === "termo") return generateTermoPdf({ pedido, items });
  const { doc, done } = novoPdf();

  const num = docNumber(pedido);
  const label = DOC_LABEL[docType];
  cabecalhoEmpresa(doc);

  doc.moveTo(42, 118).lineTo(553, 118).strokeColor("#d8d8d8").stroke();
  doc.x = 42;
  doc.y = 132;
  doc.font("Helvetica").fontSize(14).fillColor("#555").text("Dados do Cliente");
  doc.moveTo(42, doc.y + 2).lineTo(390, doc.y + 2).strokeColor("#d8d8d8").stroke();
  doc.moveDown(0.5);
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#0D1830").text(String(pedido.client_name ?? "Cliente"));
  doc.font("Helvetica").fontSize(10);
  const clientDoc = String(pedido.client_document ?? "").trim();
  if (clientDoc) {
    const digits = clientDoc.replace(/\D/g, "");
    doc.text(`${digits.length === 14 ? "CNPJ" : digits.length === 11 ? "CPF" : "CNPJ/CPF"}: ${clientDoc}`);
  }
  if (pedido.client_email) doc.text(String(pedido.client_email));
  if (pedido.client_phone) doc.text(String(pedido.client_phone));
  for (const line of [
    pedido.client_address,
    pedido.client_address_complement,
    [pedido.client_zip, pedido.client_city, pedido.client_state].filter(Boolean).join(" - "),
  ].filter(Boolean)) doc.text(String(line));

  const metaY = 138;
  doc.font("Helvetica").fontSize(10).fillColor("#333");
  // Orçamento e Pedido de Venda: data de hoje e validade contada de hoje.
  const datas = datasDoDocumento(pedido.created_at as string | null, pedido.quote_valid_until as string | null);
  doc.text(`Data: ${docType === "orcamento" || docType === "pedido" ? datas.data : fmtDia(pedido.created_at as string | null)}`, 410, metaY, { width: 140, align: "right" });
  if (docType === "orcamento") doc.text(`Validade: ${datas.validade}`, 410, metaY + 17, { width: 140, align: "right" });
  doc.text(`No.: ${num}`, 410, metaY + 34, { width: 140, align: "right" });

  doc.y = Math.max(doc.y, 216);
  doc.rect(42, doc.y, 511, 22).fill("#8d8d8d");
  doc.fillColor("#fff").font("Helvetica").fontSize(14).text(`${label.toUpperCase()} No. ${num}`, 42, doc.y + 5, { width: 511, align: "center" });
  doc.y += 42;

  doc.fillColor("#555").fontSize(14).text("Produtos");
  doc.moveTo(42, doc.y + 2).lineTo(553, doc.y + 2).strokeColor("#d8d8d8").stroke();
  doc.moveDown(0.5);
  const tableTop = doc.y;
  const cols = { name: 42, qty: 318, unit: 382, price: 430, total: 500 };
  doc.rect(42, tableTop, 511, 20).fill("#e1e1e1");
  doc.fillColor("#0D1830").font("Helvetica").fontSize(9)
    .text("Nome", cols.name, tableTop + 6)
    .text("Qtd.", cols.qty, tableTop + 6, { width: 44, align: "right" })
    .text("Un.", cols.unit, tableTop + 6, { width: 44, align: "right" })
    .text("Vlr. unit.", cols.price, tableTop + 6, { width: 58, align: "right" })
    .text("Total", cols.total, tableTop + 6, { width: 53, align: "right" });
  doc.y = tableTop + 26;

  let subtotal = 0;
  const groups = groupPedidoItems(items, pedido.space as string | null);
  const hasSpaces = groups.some((group) => group.space);
  for (const group of groups) {
    if (hasSpaces) {
      const roomName = group.space || "Materiais gerais";
      doc.font("Helvetica-Bold").fontSize(10);
      const headingHeight = Math.max(22, doc.heightOfString(roomName, { width: 499 }) + 12);
      ensureSpace(doc, headingHeight + 78);
      doc.y += 20;
      const groupY = doc.y;
      doc.rect(42, groupY, 511, headingHeight).fill("#F6F5F2");
      doc.fillColor("#0B1F45").text(roomName, 48, groupY + 6, { width: 499 });
      doc.y = groupY + headingHeight + 7;
    }
    for (const [itemIndex, item] of group.items.entries()) {
      const lastInRoom = itemIndex === group.items.length - 1;

      const qty = Number(item.plates) || 0;
      const unitPrice = Number(item.unit_price) || 0;
      const lineTotal = qty * unitPrice;
      subtotal += lineTotal;
      const { short: unitShort, detail: unitDetail } = unitInfo(item);
      const code = item.product_code ? String(item.product_code) : null;
      // Name + a sub-line identifying the item: "Modelo: ORB-004 · Placa 2,90 m …"
      const subParts = [code ? `Modelo: ${code}` : null, unitDetail].filter(Boolean).join("  ·  ");
      const name = String(item.product_name ?? "Produto Orbital");
      const delivery = expectedDeliveryLabel(item.expected_delivery_month);
      doc.font("Helvetica-Bold").fontSize(9);
      const nameHeight = doc.heightOfString(name, { width: 268 });
      doc.font("Helvetica").fontSize(7.5);
      const subHeight = doc.heightOfString(subParts, { width: 268 });
      doc.font("Helvetica-Bold").fontSize(8);
      const deliveryHeight = delivery ? doc.heightOfString(delivery, { width: 268 }) + 6 : 0;
      const rowHeight = Math.max(30, nameHeight + subHeight + deliveryHeight + 10);
      // Keep the delivery forecast, material and room subtotal together.
      ensureSpace(doc, rowHeight + (includeImages || includeDescriptions ? 92 : 0) + (hasSpaces && lastInRoom ? 34 : 0));
      const y = doc.y;
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#0D1830")
        .text(name, cols.name, y, { width: 268 });
      doc.font("Helvetica").fontSize(7.5).fillColor("#777")
        .text(subParts, cols.name, y + nameHeight + 1, { width: 268 });
      if (delivery) doc.font("Helvetica-Bold").fontSize(8).fillColor("#0B1F45")
        .text(delivery, cols.name, y + nameHeight + subHeight + 6, { width: 268 });
      doc.font("Helvetica").fontSize(9).fillColor("#0D1830")
        .text(String(qty), cols.qty, y, { width: 44, align: "right" })
        .text(unitShort, cols.unit, y, { width: 44, align: "right" })
        .text(fmtBRL(unitPrice), cols.price, y, { width: 58, align: "right" })
        .text(fmtBRL(lineTotal), cols.total, y, { width: 53, align: "right" });
      doc.y = y + rowHeight;

      const localImage = includeImages ? maybeLocalImage(item.product_image_path) : null;
      if (localImage || (includeDescriptions && item.product_description)) {
        ensureSpace(doc, 92);
        const detailY = doc.y + 2;
        if (localImage) doc.image(localImage, 52, detailY, { width: 58, height: 58 });
        if (includeDescriptions && item.product_description) {
          wrapText(doc, String(item.product_description), localImage ? 120 : 52, detailY, { width: localImage ? 405 : 470, lineGap: 1 });
        }
        doc.y = Math.max(doc.y, detailY + (localImage ? 66 : 22));
      }
      doc.moveTo(42, doc.y).lineTo(553, doc.y).strokeColor("#eeeeee").stroke();
      doc.y += 6;
    }

    if (hasSpaces) {
      ensureSpace(doc, 30);
      const subtotalY = doc.y;
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#43474e")
        .text(`Subtotal · ${group.space || "Materiais gerais"}`, 42, subtotalY, { width: 400 });
      doc.text(fmtBRL(group.subtotal), 450, subtotalY, { width: 103, align: "right" });
      doc.y = subtotalY + 28;
    }
  }

  const discount = Number(pedido.discount_amount) || 0;
  const freight = Number(pedido.freight_amount) || 0;
  // Total the client pays = subtotal − discount + freight. `subtotal` is the
  // gross line sum (or the pedido.total fallback item for legacy orders), so
  // this always subtracts the discount instead of printing the gross total.
  const total = Math.max(0, subtotal - discount + freight);
  ensureSpace(doc, 104);
  doc.x = 360;
  doc.font("Helvetica").fontSize(10).fillColor("#333");
  doc.text("Subtotal", 360, doc.y, { width: 80 });
  doc.font("Helvetica-Bold").text(fmtBRL(subtotal || total + discount - freight), 450, doc.y - 12, { width: 103, align: "right" });
  if (discount > 0) {
    doc.moveDown(0.5);
    doc.font("Helvetica").text("Desconto", 360, doc.y, { width: 80 });
    doc.font("Helvetica-Bold").text(`- ${fmtBRL(discount)}`, 450, doc.y - 12, { width: 103, align: "right" });
  }
  if (freight > 0) {
    doc.moveDown(0.5);
    doc.font("Helvetica").text("Frete", 360, doc.y, { width: 80 });
    doc.font("Helvetica-Bold").text(fmtBRL(freight), 450, doc.y - 12, { width: 103, align: "right" });
  }
  doc.moveDown(0.8);
  doc.moveTo(360, doc.y).lineTo(553, doc.y).strokeColor("#d8d8d8").stroke();
  doc.moveDown(0.5);
  doc.font("Helvetica-Bold").fontSize(13).text("Total", 360, doc.y, { width: 80 });
  doc.text(fmtBRL(total), 450, doc.y - 16, { width: 103, align: "right" });

  // ── O que este valor cobre ──────────────────────────────────────────────
  // Faixa em negrito logo abaixo do total. Este documento não trazia NENHUMA
  // ressalva de instalação — o texto jurídico longo vive na página de termos,
  // que o cliente não recebe junto. Uma arquiteta leu o total como se já
  // incluísse a aplicação; o esclarecimento precisa estar ao lado do número.
  doc.x = 42;
  doc.moveDown(1.6);
  ensureSpace(doc, 62);
  {
    const boxY = doc.y;
    const boxH = 40;
    doc.rect(42, boxY, 511, boxH).fill("#f4f1ea");
    doc.rect(42, boxY, 3, boxH).fill("#0B1F45");
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0B1F45").text(
      `Este ${docType === "orcamento" ? "orçamento" : "documento"} contempla apenas o fornecimento do material descrito acima. A Orbital`,
      54, boxY + 9, { width: 487, lineBreak: false },
    );
    doc.text(
      "não executa instalação — mão de obra e serviços de aplicação não estão incluídos.",
      54, boxY + 22, { width: 487, lineBreak: false },
    );
    doc.y = boxY + boxH;
  }

  ensureSpace(doc, 92);
  doc.moveDown(2);
  const commercialY = doc.y;
  const blockWidth = 160;
  const blocks = [
    ["Formas de pagamento", Array.isArray(pedido.payment_methods) && pedido.payment_methods.length ? pedido.payment_methods.join(", ") : "Pix"],
    ["Condições de pagamento", String(pedido.payment_terms ?? "PIX ou dinheiro à vista")],
    ["Garantia", String(pedido.warranty_terms ?? "Garantia legal conforme Código de Defesa do Consumidor.")],
  ];
  blocks.forEach(([title, value], i) => {
    const x = 42 + i * 170;
    doc.font("Helvetica").fontSize(12).fillColor("#555").text(title, x, commercialY, { width: blockWidth });
    doc.moveTo(x, commercialY + 16).lineTo(x + blockWidth, commercialY + 16).strokeColor("#d8d8d8").stroke();
    doc.font("Helvetica").fontSize(9).fillColor("#0D1830").text(value, x, commercialY + 22, { width: blockWidth });
  });
  doc.y = commercialY + 72;

  // Mesma regra da tela do documento: texto próprio do pedido vence; sem ele,
  // Pedido/Nota/Recibo levam as cláusulas padrão (Orçamento não leva).
  const notes = pedido.show_legal_terms === false
    ? ""
    : String(pedido.document_notes ?? "").trim() || (docType !== "orcamento" ? CLAUSULAS_PADRAO : "");
  if (notes) {
    ensureSpace(doc, 120);
    doc.font("Helvetica").fontSize(12).fillColor("#555").text("Condições");
    doc.moveTo(42, doc.y + 2).lineTo(553, doc.y + 2).strokeColor("#d8d8d8").stroke();
    doc.moveDown(0.8);
    doc.font("Helvetica").fontSize(8.5).fillColor("#555").text(notes, { width: 511, lineGap: 1 });
  }

  // Pedido de Venda leva as duas testemunhas logo abaixo das partes: tudo
  // (partes, testemunhas e o aviso fiscal) fica junto na mesma página.
  const comTestemunhas = docType === "pedido";
  ensureSpace(doc, comTestemunhas ? 210 : 90);
  doc.moveDown(3);
  const sigY = doc.y;
  doc.moveTo(110, sigY).lineTo(250, sigY).strokeColor("#aaaaaa").stroke();
  doc.moveTo(345, sigY).lineTo(485, sigY).strokeColor("#aaaaaa").stroke();
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#333").text(COMPANY.name, 70, sigY + 8, { width: 220, align: "center" });
  doc.font("Helvetica").text(String(pedido.client_name ?? "Cliente"), 305, sigY + 8, { width: 220, align: "center" });
  const fiscalY = comTestemunhas ? blocoTestemunhas(doc, sigY + 52) + 18 : sigY + 38;
  doc.font("Helvetica").fontSize(8).fillColor("#777").text("*** Não é válido como documento fiscal ***", 42, fiscalY, { width: 511, align: "center" });

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font("Helvetica").fontSize(8).fillColor("#777").text(`Página ${i + 1} de ${range.count}`, 42, doc.page.height - 55, { width: 511, align: "center", lineBreak: false });
  }

  doc.end();
  return done;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  // "pdf": devolve só o arquivo, para o celular compartilhar (o window.print()
  // não faz nada no iPhone fora do Safari: app na tela de início ou navegador de outro app).
  const channel = body?.channel === "whatsapp" ? "whatsapp" : body?.channel === "email" ? "email" : body?.channel === "pdf" ? "pdf" : null;
  if (!channel) return NextResponse.json({ error: "Canal inválido." }, { status: 400 });

  const docType = cleanDocType(body?.tipo);
  if (!docType) return NextResponse.json({ error: "Tipo de documento inválido." }, { status: 400 });
  const includeImages = body?.include_images === true;
  const includeDescriptions = body?.include_descriptions === true;
  const documentUrl = typeof body?.document_url === "string" ? body.document_url : null;

  try {
    const { pedido, items } = await fetchPedido(id);
    const label = DOC_LABEL[docType];
    const number = docNumber(pedido);
    // Net total the client pays (gross line sum − discount + freight), so the
    // e-mail body matches the PDF/document instead of showing the pre-discount total.
    const total = Math.max(
      0,
      (Number(pedido.total) || 0) - (Number(pedido.discount_amount) || 0) + (Number(pedido.freight_amount) || 0)
    );

    if (channel === "pdf") {
      const pdf = await generatePedidoPdf({ pedido, items, docType, includeImages, includeDescriptions });
      const nome = pdfFilename(docType, number, String(pedido.client_name ?? "Cliente"));
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${nome}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (channel === "email") {
      const to = typeof pedido.client_email === "string" ? pedido.client_email : "";
      if (!to) return NextResponse.json({ error: "Pedido sem e-mail do cliente." }, { status: 400 });
      const pdf = await generatePedidoPdf({ pedido, items, docType, includeImages, includeDescriptions });
      const resend = getResend();
      await resend.emails.send({
        from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
        to,
        cc: COMPANY.email,
        subject: `${label} nº ${number} — ${pedido.client_name ?? "Cliente"}`,
        html: `
          ${emailTopo(560)}<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px;color:#0D1830">
            <h2 style="margin:0 0 8px;color:#0B1F45">${label} nº ${number}</h2>
            <p style="line-height:1.6;color:#43474e">Olá, ${pedido.client_name ?? "cliente"}. Segue em anexo o ${label.toLowerCase()} nº ${number} da Orbital Revestimentos.</p>
            <p style="font-size:18px;color:#0B1F45;font-weight:700">Total: ${fmtBRL(total)}</p>
            ${documentUrl ? `<p style="font-size:12px;color:#74777f">Documento revisado internamente: <a href="${documentUrl}" style="color:#0B1F45">${documentUrl}</a></p>` : ""}
            <p style="font-size:12px;color:#74777f;margin-top:24px">Orbital Revestimentos · Manaus, AM</p>
          </div>
        `,
        attachments: [{
          filename: pdfFilename(docType, number, String(pedido.client_name ?? "Cliente")),
          content: pdf.toString("base64"),
        }],
      });
      return NextResponse.json({ ok: true });
    }

    const phone = normalizePhone(typeof pedido.client_phone === "string" ? pedido.client_phone : null);
    if (!phone) return NextResponse.json({ error: "Pedido sem WhatsApp válido." }, { status: 400 });
    if (!smclickConfigured()) return NextResponse.json({ error: "SM Click não configurado." }, { status: 400 });
    // Link the client can actually open — the document page falls back to the
    // public, read-only view when there's no admin session. Build it here when
    // the caller didn't pass one, so every send includes a working link.
    // Short form (/o/<id em base62>/<tipo>, lib/link-curto): WhatsApp reads a raw UUID in a link as a Pix key and won't open it.
    const link = documentUrl || `${req.nextUrl.origin}${caminhoDocumento(id, { tipo: docType, imagens: includeImages, descricoes: includeDescriptions })}`;
    // ONE objective message for this action: what was generated, the link, and
    // (only when the client has an e-mail on file) the PDF note. No simulador
    // follow-ups — those come from the website flow, not a document send.
    const hasEmail = typeof pedido.client_email === "string" && pedido.client_email.trim().length > 0;
    const greeting = pedido.client_name ? `Olá, ${pedido.client_name}.` : "Olá.";
    const message = [
      `${greeting} Seu ${label.toLowerCase()} nº ${number} está disponível. Você pode acessar o documento pelo link abaixo:`,
      link,
      hasEmail ? "Também enviamos uma cópia em PDF para o seu e-mail." : null,
    ].filter(Boolean).join("\n\n");
    const res = await sendText(phone, message);
    if (!res.ok) return NextResponse.json({ error: res.error || "Falha ao enviar WhatsApp." }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha ao enviar documento." }, { status: 500 });
  }
}
