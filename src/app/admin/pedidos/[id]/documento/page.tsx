"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { pedidoItemUnitInfo as itemUnitInfo } from "@/lib/pedido-item-unit";
import { expectedDeliveryLabel } from "@/lib/pedido-delivery";
import { groupPedidoItems } from "@/lib/pedido-ambientes";
import { CLAUSULAS_PADRAO } from "@/lib/clausulas-pedido";
import { datasDoDocumento, fmtDia } from "@/lib/documento-datas";
import { mensagemDocumento } from "@/lib/mensagem-documento";
import { abrirPdf, aparelhoDeToque, buscarPdf, celularCompartilhaPdf, compartilharPdf } from "@/lib/documento-pdf-celular";
import { TESTEMUNHAS } from "@/lib/assinaturas/testemunhas";
import { caminhoDocumento } from "@/lib/link-curto";

type DocumentType = "orcamento" | "pedido" | "nota" | "recibo" | "termo";

/** O suporte do aparelho não muda: lido uma vez no navegador, sem assinatura. */
const semAssinatura = () => () => {};

interface PedidoItem {
  space?: string | null;
  expected_delivery_month?: string | null;
  id: string;
  product_name: string | null;
  product_code?: string | null;
  panel_w?: number | string | null;
  panel_h?: number | string | null;
  plates: number;
  unit_price: number | null;
  unit_cost: number | null;
  unit_label?: string | null;
  product_description?: string | null;
  product_image_path?: string | null;
}

interface PedidoDocument {
  id: string;
  client_name: string;
  client_email: string | null;
  client_phone: string | null;
  product_name: string | null;
  space: string | null;
  area_m2: number | null;
  total: number | null;
  notes: string | null;
  created_at: string;
  client_document?: string | null;
  client_zip: string | null;
  client_address: string | null;
  client_address_complement: string | null;
  client_city: string | null;
  client_state: string | null;
  discount_amount: number | null;
  freight_amount: number | null;
  payment_methods: string[] | null;
  payment_terms: string | null;
  quote_valid_until: string | null;
  warranty_terms: string | null;
  document_notes: string | null;
  show_legal_terms?: boolean | null;
  partner_name?: string | null;
  status?: string | null;
  payment_status?: string | null;
  items?: PedidoItem[];
}

const COMPANY = {
  name: "Orbital Materiais de Construção LTDA",
  cnpj: "58.013.651/0001-04",
  address: "Avenida Visconde de Porto Alegre, 130, Sala 1 - Centro",
  city: "69010-125 - Manaus/AM",
  email: "orbitalrevestimentos@gmail.com",
};

const DOC_LABEL: Record<DocumentType, string> = {
  orcamento: "Orçamento",
  pedido: "Pedido de Venda",
  nota: "Nota de Venda",
  recibo: "Recibo",
  termo: "Termo de Recebimento",
};

const DEFAULT_NOTES = CLAUSULAS_PADRAO;

function fmtBRL(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
}


function docNumber(pedido: PedidoDocument) {
  const year = new Date(pedido.created_at).getFullYear().toString().slice(-2);
  return `${pedido.id.slice(0, 8).toUpperCase()}-${year}`;
}

// "12 placas", "1 placa", "3 un" — para o Termo de Recebimento.
function qtdComUnidade(it: PedidoItem) {
  const qty = Number(it.plates) || 0;
  const unit = itemUnitInfo(it).short.toLowerCase();
  return `${qty} ${qty !== 1 && /[aeiou]$/.test(unit) ? `${unit}s` : unit}`;
}

function documentLine(doc: string | null | undefined) {
  const digits = String(doc ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const label = digits.length === 14 ? "CNPJ" : digits.length === 11 ? "CPF" : "CNPJ/CPF";
  return `${label}: ${String(doc).trim()}`;
}

function addressLines(pedido: PedidoDocument) {
  return [
    pedido.client_address,
    pedido.client_address_complement,
    [pedido.client_zip, pedido.client_city, pedido.client_state].filter(Boolean).join(" - "),
  ].filter(Boolean);
}

function normalizeAssetPath(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/") ? path : `/${path}`;
}

export default function PedidoDocumentoPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string | null>(null);
  const [docType, setDocType] = useState<DocumentType>("orcamento");
  const [includeImages, setIncludeImages] = useState(false);
  const [includeDescriptions, setIncludeDescriptions] = useState(false);
  const [pedido, setPedido] = useState<PedidoDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState<"email" | "whatsapp" | null>(null);
  const [sendStatus, setSendStatus] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  // True when loaded via the PUBLIC endpoint (a client opening the shared link
  // without an admin session): hide all admin controls, show the document only.
  const [readOnly, setReadOnly] = useState(false);
  // ?ver=comissoes: o admin abre o pedido de venda só para ler (vindo de Comissões),
  // sem editor nem envio; editar fica num botão à parte (dono, 18/12/2026).
  const [soVer, setSoVer] = useState<string | null>(null);
  const semEdicao = readOnly || !!soVer;
  // Mensagem para colar no WhatsApp junto do documento. A edição do admin vale
  // só para o tipo em que foi feita; trocar o tipo volta ao texto pronto.
  const [mensagemEditada, setMensagemEditada] = useState<{ tipo: DocumentType; texto: string } | null>(null);
  /** Texto copiado por último: o aviso "Copiada!" só aparece enquanto é o texto da tela. */
  const [mensagemCopiada, setMensagemCopiada] = useState<string | null>(null);
  // Celular/tablet: "Imprimir / PDF" usa o PDF do servidor (lib/documento-pdf-celular),
  // nos 5 modelos, buscado antes do toque e refeito quando muda o que vai no documento.
  // Com a folha de compartilhar: compartilha. Sem ela: abre/baixa o arquivo. O
  // window.print() fica só no computador (no iPhone fora do Safari ele não faz nada).
  const toque = useSyncExternalStore(semAssinatura, aparelhoDeToque, () => false);
  const celularPdf = useSyncExternalStore(semAssinatura, celularCompartilhaPdf, () => false);
  const [pdfPronto, setPdfPronto] = useState<{ chave: string; arquivo: File } | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const usaPdfPronto = toque && !readOnly && !!pedido && !!id;
  // Visão pública (link /o/... do cliente): a rota do PDF é só do admin, então no
  // toque não há PDF para dar e o window.print() falharia calado: o botão some.
  const mostraImprimir = !(readOnly && toque);
  const pdfChave = pedido
    ? [id, docType, includeImages, includeDescriptions, pedido.document_notes ?? "", pedido.show_legal_terms !== false].join("|")
    : "";

  useEffect(() => {
    params.then((p) => setId(p.id));
  }, [params]);

  useEffect(() => {
    if (!usaPdfPronto || !id || pdfPronto?.chave === pdfChave) return;
    const parar = new AbortController();
    const espera = window.setTimeout(() => {
      void buscarPdf(id, { tipo: docType, includeImages, includeDescriptions }, parar.signal).then((arquivo) => {
        if (arquivo) setPdfPronto({ chave: pdfChave, arquivo });
      });
    }, 400);
    return () => { window.clearTimeout(espera); parar.abort(); };
  }, [usaPdfPronto, id, pdfChave, pdfPronto?.chave, docType, includeImages, includeDescriptions]);

  async function imprimirOuPdf() {
    if (!usaPdfPronto || !id) { window.print(); return; }
    let arquivo = pdfPronto?.chave === pdfChave ? pdfPronto.arquivo : null;
    if (!arquivo) {
      setGerandoPdf(true);
      arquivo = await buscarPdf(id, { tipo: docType, includeImages, includeDescriptions });
      setGerandoPdf(false);
      if (!arquivo) { setSendStatus("Não deu para gerar o PDF agora. Tente de novo."); return; }
      setPdfPronto({ chave: pdfChave, arquivo });
    }
    if (!celularPdf) { abrirPdf(arquivo); return; }
    const r = await compartilharPdf(arquivo);
    if (r === "toque") setSendStatus("PDF pronto: toque de novo em Imprimir / PDF.");
    else if (r === "falhou") abrirPdf(arquivo);
  }

  // This page has no admin/route layout of its own, so it inherits the public
  // site's <Navbar>/<Footer> from the root layout. The earlier @media print
  // rule that hid them wasn't reliable for every "save as PDF" path (notably
  // iOS Safari's Print sheet) — a downloaded Orçamento PDF showed the full
  // "HOME PRODUTOS TECNOLOGIA…" marketing nav at the top. Hide them
  // unconditionally (screen AND print) for as long as this page is mounted;
  // there's no reason a commercial document view needs the marketing chrome.
  useEffect(() => {
    document.body.classList.add("orbital-doc-page");
    return () => document.body.classList.remove("orbital-doc-page");
  }, []);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const tipo = search.get("tipo") || "orcamento";
    if (["orcamento", "pedido", "nota", "recibo", "termo"].includes(tipo)) setDocType(tipo as DocumentType);
    setIncludeImages(search.get("imagens") === "1");
    setIncludeDescriptions(search.get("descricoes") === "1");
    setSoVer(search.get("ver"));
  }, []);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    search.set("tipo", docType);
    if (includeImages) search.set("imagens", "1"); else search.delete("imagens");
    if (includeDescriptions) search.set("descricoes", "1"); else search.delete("descricoes");
    window.history.replaceState(null, "", `${window.location.pathname}?${search.toString()}`);
  }, [docType, includeImages, includeDescriptions]);

  // Name the browser tab (and therefore the "Save as PDF" / share filename) as
  // Tipo_Numero_Cliente-Nome so a document saved from this page is identifiable
  // — instead of the generic "Orbital Admin | Orbital Revestimentos".
  useEffect(() => {
    if (!pedido) return;
    const slug = (s: string) =>
      s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const title = `${slug(DOC_LABEL[docType])}_${docNumber(pedido)}_Cliente-${slug(pedido.client_name || "Cliente")}`;
    const prev = document.title;
    document.title = title;
    return () => { document.title = prev; };
  }, [pedido, docType]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetch(`/api/admin/pedidos/${id}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        setPedido(data as PedidoDocument);
        setNotesDraft((data as PedidoDocument).document_notes ?? "");
        setReadOnly(false);
        setError(null);
      })
      .catch(async () => {
        // No admin session — this is the CLIENT opening the shared link. Load the
        // public, read-only view instead of showing "Unauthorized".
        try {
          const r = await fetch(`/api/pedidos/${id}`);
          const data = await r.json().catch(() => null);
          if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
          setPedido(data as PedidoDocument);
          setReadOnly(true);
          setError(null);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Falha ao carregar documento.");
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const mensagemPronta = useMemo(() => pedido ? mensagemDocumento({
    tipo: docType,
    clienteNome: pedido.client_name,
    arquitetoNome: pedido.partner_name,
    itens: pedido.items ?? [],
    validade: datasDoDocumento(pedido.created_at, pedido.quote_valid_until).validade,
    status: pedido.status,
    payment_status: pedido.payment_status,
  }) : "", [pedido, docType]);
  const mensagem = mensagemEditada?.tipo === docType ? mensagemEditada.texto : mensagemPronta;

  const totals = useMemo(() => {
    const items = pedido?.items ?? [];
    const itemSubtotal = items.reduce((s, it) => s + (Number(it.unit_price) || 0) * (Number(it.plates) || 0), 0);
    const discount = Number(pedido?.discount_amount) || 0;
    const freight = Number(pedido?.freight_amount) || 0;
    const fallbackSubtotal = Math.max(0, (Number(pedido?.total) || 0) + discount - freight);
    const subtotal = itemSubtotal > 0 ? itemSubtotal : fallbackSubtotal;
    // Total the client pays = subtotal − discount + freight. Do NOT fall back to
    // pedido.total: that's the GROSS sum of line items (pre-discount), so using
    // it made the document ignore the discount. For legacy orders with no items
    // this still resolves to pedido.total (fallbackSubtotal cancels out).
    const total = Math.max(0, subtotal - discount + freight);
    return { subtotal, discount, freight, total };
  }, [pedido]);

  if (loading) {
    return <main className="min-h-screen pt-8 bg-[#f4f2ee] flex items-center justify-center text-[#74777f]">Carregando documento...</main>;
  }

  if (error || !pedido) {
    return (
      <main className="min-h-screen pt-8 bg-[#f4f2ee] flex items-center justify-center px-4">
        <div className="bg-white border border-red-200 p-6 max-w-md text-center">
          <p className="text-red-700 font-semibold">Não foi possível carregar o documento.</p>
          <p className="text-[#74777f] text-sm mt-2">{error}</p>
        </div>
      </main>
    );
  }

  const items = pedido.items && pedido.items.length > 0
    ? pedido.items
    : [{
        id: "fallback",
        product_name: [pedido.space, pedido.product_name].filter(Boolean).join(" - ") || "Produto Orbital",
        plates: 1,
        unit_price: totals.subtotal,
        unit_cost: null,
      }];
  const itemGroups = groupPedidoItems(items, pedido.space);
  const hasSpaces = itemGroups.some((group) => group.space);
  const customerAddress = addressLines(pedido);
  const datas = datasDoDocumento(pedido.created_at, pedido.quote_valid_until);
  // The long contractual boilerplate only applies to a binding sale (Pedido de
  // Venda / Nota de Venda) — an Orçamento is just a price quote and shouldn't
  // pre-fill legal clauses. show_legal_terms is the admin's explicit override
  // (per pedido, in the Pedidos editor) on top of that per-type default —
  // false hides the whole Condições/legal section regardless of doc type.
  // Whatever custom text the admin typed into document_notes always wins over
  // the default boilerplate when present.
  const legalTermsEnabled = pedido.show_legal_terms !== false;
  const legalText = legalTermsEnabled
    ? (pedido.document_notes?.trim() || (docType !== "orcamento" ? DEFAULT_NOTES : ""))
    : "";
  // Link for the client: /o/<id em base62>/<tipo> (lib/link-curto, dono 04/12/2026). WhatsApp reads a raw UUID inside a link as a Pix
  // key and the link stops opening; the short route rebuilds this same page (with the same options).
  const caminhoCurto = id ? caminhoDocumento(id, { tipo: docType, imagens: includeImages, descricoes: includeDescriptions }) : null;
  const documentUrl = typeof window !== "undefined" && caminhoCurto ? `${window.location.origin}${caminhoCurto}` : "";

  const docHeader = (
    <section className="doc-header">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/brand/orbital-simbolo.png" alt="Orbital" className="doc-logo" />
      <div>
        <h2>{COMPANY.name}</h2>
        <p>{COMPANY.cnpj}</p>
        <p>{COMPANY.address}</p>
        <p>{COMPANY.city}</p>
      </div>
      <p className="doc-email">{COMPANY.email}</p>
    </section>
  );

  async function saveNotes() {
    if (!id) return;
    setSavingNotes(true);
    setNotesSaved(false);
    try {
      const res = await fetch(`/api/admin/pedidos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_notes: notesDraft.trim() || null }),
      });
      if (res.ok) {
        setPedido((cur) => (cur ? { ...cur, document_notes: notesDraft.trim() || null } : cur));
        setNotesSaved(true);
      }
    } catch { /* best-effort */ } finally {
      setSavingNotes(false);
    }
  }

  async function toggleLegalTerms(next: boolean) {
    if (!id) return;
    setPedido((cur) => (cur ? { ...cur, show_legal_terms: next } : cur)); // optimistic
    try {
      await fetch(`/api/admin/pedidos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ show_legal_terms: next }),
      });
    } catch { /* best-effort */ }
  }

  async function sendDocument(channel: "email" | "whatsapp") {
    if (!id) return;
    setSending(channel);
    setSendStatus("");
    try {
      const res = await fetch(`/api/admin/pedidos/${id}/send-document`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          tipo: docType,
          include_images: includeImages,
          include_descriptions: includeDescriptions,
          document_url: documentUrl,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSendStatus(channel === "email" ? "E-mail enviado." : "WhatsApp enviado.");
    } catch (e) {
      setSendStatus(e instanceof Error ? e.message : "Falha ao enviar.");
    } finally {
      setSending(null);
    }
  }

  return (
    <main className="document-shell min-h-screen bg-[#f4f2ee] pt-8 pb-12 px-4">
      <div className="document-actions max-w-[980px] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#74777f]">Documento comercial</p>
          <h1 className="font-serif text-2xl text-[#0B1F45]">{DOC_LABEL[docType]} {docNumber(pedido)}</h1>
        </div>
        <div className="document-toolbar flex flex-wrap gap-2 items-center">
          {!readOnly && soVer && id && (
            <>
              <a href="/admin?tab=commissions" data-teste="voltar-comissoes" className="border border-[#d8d5cf] bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[#0B1F45]">← Comissões</a>
              <a href={`/admin?tab=pedidos&registro=${id}`} data-teste="editar-pedido" className="border border-[#d8d5cf] bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[#43474e]">Editar pedido</a>
            </>
          )}
          {!semEdicao && (
            <>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                className="border border-[#d8d5cf] bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#0B1F45]"
              >
                <option value="orcamento">Orçamento</option>
                <option value="pedido">Pedido de Venda</option>
                <option value="nota">Nota de Venda</option>
                <option value="recibo">Recibo</option>
                <option value="termo">Termo de Recebimento</option>
              </select>
              {docType !== "termo" && (
              <>
              <label className="border border-[#d8d5cf] bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#0B1F45] flex items-center gap-2">
                <input type="checkbox" checked={includeImages} onChange={(e) => setIncludeImages(e.target.checked)} />
                Imagens
              </label>
              <label className="border border-[#d8d5cf] bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#0B1F45] flex items-center gap-2">
                <input type="checkbox" checked={includeDescriptions} onChange={(e) => setIncludeDescriptions(e.target.checked)} />
                Descrições
              </label>
              </>
              )}
              <a href="/admin" className="border border-[#d8d5cf] bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-[#0B1F45]">Voltar</a>
            </>
          )}
          {mostraImprimir && (
          <button onClick={() => void imprimirOuPdf()} disabled={gerandoPdf} data-teste="imprimir-pdf" className="bg-[#0B1F45] text-white disabled:opacity-60 px-5 py-2 text-xs font-bold uppercase tracking-[0.1em]">
            {gerandoPdf ? "Gerando PDF..." : "Imprimir / PDF"}
          </button>
          )}
          {!semEdicao && documentUrl && (
            <button
              onClick={() => { void navigator.clipboard?.writeText(documentUrl); setSendStatus("Link copiado: é só colar no WhatsApp do cliente."); }}
              className="border border-[#0B1F45] bg-white text-[#0B1F45] px-4 py-2 text-xs font-bold uppercase tracking-[0.1em]"
            >
              Copiar link
            </button>
          )}
          {!semEdicao && docType !== "termo" && (
            <>
              <button
                onClick={() => sendDocument("email")}
                disabled={sending != null || !pedido.client_email}
                className="border border-[#0B1F45] bg-white text-[#0B1F45] disabled:opacity-40 px-4 py-2 text-xs font-bold uppercase tracking-[0.1em]"
              >
                {sending === "email" ? "Enviando..." : "Enviar e-mail"}
              </button>
              <button
                onClick={() => sendDocument("whatsapp")}
                disabled={sending != null || !pedido.client_phone}
                className="border border-[#2e7d32] bg-white text-[#2e7d32] disabled:opacity-40 px-4 py-2 text-xs font-bold uppercase tracking-[0.1em]"
              >
                {sending === "whatsapp" ? "Enviando..." : "Enviar WhatsApp"}
              </button>
            </>
          )}
        </div>
        {!semEdicao && sendStatus && <p className="basis-full text-[11px] font-bold text-[#74777f]">{sendStatus}</p>}
      </div>

      {/* Mensagem pronta para colar no WhatsApp junto do PDF (só na tela, nunca impressa). */}
      {!semEdicao && mensagem && (
      <div className="document-message max-w-[980px] mx-auto mb-4 bg-white border border-[#d8d5cf] p-4">
        <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#74777f] mb-2">
          Mensagem para enviar {pedido.partner_name ? `ao arquiteto (${pedido.partner_name})` : "ao cliente"}
        </p>
        <textarea
          value={mensagem}
          onChange={(e) => { setMensagemEditada({ tipo: docType, texto: e.target.value }); }}
          // Altura pelo texto (~36 caracteres por linha no celular), para a mensagem inteira caber sem rolar.
          rows={Math.min(24, mensagem.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 36)), 0))}
          className="w-full border border-[#d8d5cf] px-3 py-2 text-sm leading-relaxed text-[#0D1830] focus:outline-none focus:border-[#0B1F45] resize-y"
        />
        <div className="flex items-center gap-3 mt-2">
          <button
            onClick={() => { void navigator.clipboard?.writeText(mensagem).then(() => setMensagemCopiada(mensagem)); }}
            className="bg-[#2e7d32] text-white px-4 py-2 text-xs font-bold uppercase tracking-[0.1em]"
          >
            Copiar mensagem
          </button>
          {mensagemCopiada === mensagem && <span className="text-[11px] font-bold text-[#2e7d32]">Copiada! É só colar no WhatsApp.</span>}
        </div>
      </div>
      )}

      {/* Screen-only editor — never printed. Lets the admin add/replace the
          Condições text right here instead of going back to Pedidos. For
          Orçamento this is the ONLY text shown (no legal boilerplate); for
          Pedido/Nota it overrides the default boilerplate once saved.
          Hidden entirely for the client's read-only view. */}
      {!semEdicao && docType !== "termo" && (
      <div className="document-notes-editor max-w-[980px] mx-auto mb-4 bg-white border border-[#d8d5cf] p-4">
        <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#74777f] mb-2">
          {docType === "orcamento" ? "Texto adicional (opcional, aparece em Condições)" : "Condições — editar texto"}
        </p>
        <textarea
          value={notesDraft}
          onChange={(e) => { setNotesDraft(e.target.value); setNotesSaved(false); }}
          rows={4}
          placeholder={docType === "orcamento" ? "ex: validade da proposta, observações para o cliente…" : "Deixe em branco para usar o texto padrão de cláusulas contratuais."}
          className="w-full border border-[#d8d5cf] px-3 py-2 text-xs text-[#0D1830] focus:outline-none focus:border-[#0B1F45] resize-y"
        />
        <div className="flex items-center gap-3 mt-2">
          <button
            onClick={saveNotes}
            disabled={savingNotes}
            className="bg-[#0B1F45] text-white disabled:opacity-50 px-4 py-2 text-xs font-bold uppercase tracking-[0.1em]"
          >
            {savingNotes ? "Salvando..." : "Salvar texto"}
          </button>
          {notesSaved && <span className="text-[11px] font-bold text-[#2e7d32]">Salvo.</span>}
        </div>
        <label className="flex items-center gap-2 text-xs text-[#43474e] mt-3 pt-3 border-t border-[#f0f0f0]">
          <input
            type="checkbox"
            checked={legalTermsEnabled}
            onChange={(e) => toggleLegalTerms(e.target.checked)}
          />
          Mostrar a seção &quot;Condições&quot; (cláusulas) neste pedido
        </label>
      </div>
      )}

      {docType === "termo" ? (
      // Termo de Recebimento (Cláusula 4ª): uma página, preenchida à mão só no
      // que o sistema não sabe — quem recebeu, a data e a assinatura.
      <article className="document-page termo-page mx-auto bg-white text-[#0D1830] shadow-sm">
        {docHeader}

        <div className="doc-title-bar">TERMO DE RECEBIMENTO DE MATERIAL</div>

        <section className="termo-dados">
          <p><span>Pedido / Nota de Venda nº</span><strong>{docNumber(pedido)}</strong></p>
          <p><span>Comprador</span><strong>{pedido.client_name}</strong></p>
          <div className="termo-op">
            <span><i className="termo-cx" />Retirada no depósito</span>
            <span><i className="termo-cx" />Entrega no endereço do comprador</span>
          </div>
          <div className="termo-linha">
            <div className="termo-campo"><span>Recebido por (nome legível)</span><i /></div>
            <div className="termo-campo termo-cpf"><span>CPF</span><i /></div>
          </div>
        </section>

        <section>
          <p className="doc-section-label">Material</p>
          <table className="doc-table termo-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Modelo</th>
                <th>Quantidade</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id}>
                  <td>{it.product_name || "Produto Orbital"}{(it.space || pedido.space) && <span className="doc-item-sub">{it.space || pedido.space}</span>}{expectedDeliveryLabel(it.expected_delivery_month) && <span className="doc-item-delivery">{expectedDeliveryLabel(it.expected_delivery_month)}</span>}</td>
                  <td>{it.product_code || "—"}</td>
                  <td>{qtdComUnidade(it)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="termo-decl">
          <p>
            Declaro que recebi da {COMPANY.name} o material descrito acima e que, no ato do recebimento,
            conferi a quantidade, o modelo e a integridade de cada placa, nos termos da Cláusula 4ª
            (Da Entrega e da Conferência) do Pedido de Venda.
          </p>
          <p className="termo-forte">
            Recebi o produto em perfeito estado, em toda a sua integridade: sem riscos, arranhões, batidas,
            trincas, quebras, empenos ou manchas.
          </p>
          <p>
            Na retirada no depósito, a partir deste momento, o transporte, o manuseio e eventuais danos que
            venham a ocorrer são de responsabilidade do COMPRADOR.
          </p>
        </section>

        <p className="termo-local">Manaus, ______ / ______ / __________</p>

        <section className="termo-ass">
          <div><span />Assinatura de quem recebeu</div>
        </section>
      </article>
      ) : (
      <article className="document-page mx-auto bg-white text-[#0D1830] shadow-sm">
        {docHeader}

        <section className="doc-grid">
          <div>
            <p className="doc-section-label">Dados do Cliente</p>
            <p className="doc-strong">{pedido.client_name}</p>
            {documentLine(pedido.client_document) && <p>{documentLine(pedido.client_document)}</p>}
            {pedido.client_email && <p>{pedido.client_email}</p>}
            {pedido.client_phone && <p>{pedido.client_phone}</p>}
            {customerAddress.map((line) => <p key={line}>{line}</p>)}
          </div>
          <div className="doc-meta">
            {/* Orçamento e Pedido de Venda saem com a data de hoje (e a validade
                contada a partir de hoje); Nota e Recibo mantêm a data do pedido. */}
            <p><span>Data:</span> {docType === "orcamento" || docType === "pedido" ? datas.data : fmtDia(pedido.created_at)}</p>
            {docType === "orcamento" && <p><span>Validade:</span> {datas.validade}</p>}
            <p><span>Nº:</span> {docNumber(pedido)}</p>
          </div>
        </section>

        <div className="doc-title-bar">{DOC_LABEL[docType].toUpperCase()} Nº {docNumber(pedido)}</div>

        <section>
          <p className="doc-section-label">{hasSpaces ? "Quantitativo por ambiente" : "Produtos"}</p>
          <table className="doc-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Quantidade</th>
                <th>Unidade</th>
                <th>Valor Unitário</th>
                <th>Valor Total</th>
              </tr>
            </thead>
            <tbody>
              {itemGroups.map((group, groupIndex) => (
                <React.Fragment key={groupIndex}>
                {hasSpaces && <tr className="doc-space-gap" aria-hidden="true"><td colSpan={5} /></tr>}
                {hasSpaces && <tr className="doc-space-heading"><td colSpan={5}>{group.space || "Materiais gerais"}</td></tr>}
                {group.items.map((it, itemIndex) => {
                  const unit = Number(it.unit_price) || 0;
                  const qty = Number(it.plates) || 0;
                  const u = itemUnitInfo(it);
                  const deliveryLabel = expectedDeliveryLabel(it.expected_delivery_month);
                  const sub = [it.product_code ? `Modelo: ${it.product_code}` : null, u.detail]
                    .filter(Boolean).join("  ·  ");
                  return (
                    <tr key={it.id} className={itemIndex === group.items.length - 1 ? "doc-last-in-space" : undefined}>
                      <td>
                        <span className="doc-item-name">{it.product_name || "Produto Orbital"}</span>
                        {sub && <span className="doc-item-sub">{sub}</span>}
                        {deliveryLabel && <span className="doc-item-delivery">{deliveryLabel}</span>}
                      </td>
                      <td>{qty}</td>
                      <td>{u.short}</td>
                      <td>{fmtBRL(unit)}</td>
                      <td>{fmtBRL(unit * qty)}</td>
                    </tr>
                  );
                })}
                {hasSpaces && <tr className="doc-space-subtotal"><td colSpan={4}>Subtotal · {group.space || "Materiais gerais"}</td><td>{fmtBRL(group.subtotal)}</td></tr>}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </section>

        {(() => {
          // Build the "Detalhes dos produtos" list. An item earns a detail entry
          // ONLY if it actually has something to show there:
          //   • an image (when Imagens is on), or
          //   • a description (when Descrições is on).
          // An item with no image (e.g. "Cola PU-40") gets NO card at all — not a
          // bordered "no image" placeholder, not an empty slot, nothing. It simply
          // doesn't appear in this section. (This is the ornament-PDF layout the
          // user asked for: image on the same line as the name, and image-less
          // items omitted entirely.)
          const detail = items
            .map((it) => {
              const imagePath = normalizeAssetPath(it.product_image_path);
              return {
                it,
                imagePath,
                hasImage: includeImages && !!imagePath,
                hasDesc: includeDescriptions && !!it.product_description,
              };
            })
            .filter((d) => d.hasImage || d.hasDesc);
          if (detail.length === 0) return null;
          return (
            <section className="doc-product-details">
              <p className="doc-section-label">Detalhes dos produtos</p>
              <div className="doc-product-grid">
                {detail.map(({ it, imagePath, hasImage }) =>
                  hasImage ? (
                    <div key={`${it.id}-details`} className="doc-product-card">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imagePath ?? undefined} alt={it.product_name || "Produto Orbital"} />
                      <div>
                        <p className="doc-product-name">{it.product_name || "Produto Orbital"}</p>
                        {includeDescriptions && it.product_description && <p>{it.product_description}</p>}
                      </div>
                    </div>
                  ) : (
                    // Description-only (no image): plain text, no bordered box.
                    <div key={`${it.id}-details`} className="doc-product-textonly">
                      <p className="doc-product-name">{it.product_name || "Produto Orbital"}</p>
                      <p>{it.product_description}</p>
                    </div>
                  )
                )}
              </div>
            </section>
          );
        })()}

        <section className="doc-totals">
          <div>
            <p><span>Subtotal</span><strong>{fmtBRL(totals.subtotal)}</strong></p>
            {totals.discount > 0 && <p><span>Desconto</span><strong>- {fmtBRL(totals.discount)}</strong></p>}
            {totals.freight > 0 && <p><span>Frete</span><strong>{fmtBRL(totals.freight)}</strong></p>}
            <p className="doc-total"><span>Total</span><strong>{fmtBRL(totals.total)}</strong></p>
          </div>
        </section>

        {/* Uma arquiteta entendeu que o orçamento incluía a instalação. Fica logo
            abaixo do Total, que é onde o cliente para de ler. */}
        <p className="doc-escopo">
          Este {docType === "orcamento" ? "orçamento" : "documento"} contempla apenas o fornecimento
          do material descrito acima. A Orbital não executa instalação — mão de obra e serviços de
          aplicação não estão incluídos.
        </p>

        <section className="doc-commercial">
          <div>
            <p className="doc-section-label">Formas de pagamento</p>
            <p>{pedido.payment_methods?.length ? pedido.payment_methods.join(", ") : "Pix"}</p>
          </div>
          <div>
            <p className="doc-section-label">Condições de pagamento</p>
            <p style={{ whiteSpace: "pre-line" }}>{pedido.payment_terms || "PIX ou dinheiro à vista"}</p>
          </div>
          <div>
            <p className="doc-section-label">Garantia</p>
            <p>{pedido.warranty_terms || "Garantia legal conforme Código de Defesa do Consumidor."}</p>
          </div>
        </section>

        {(pedido.notes || legalText) && (
          <section className="doc-notes">
            <p className="doc-section-label">Condições</p>
            {pedido.notes && <p className="doc-order-notes">{pedido.notes}</p>}
            {legalText && <p className="doc-contract">{legalText}</p>}
          </section>
        )}

        <section className="doc-signatures">
          <div><span />{COMPANY.name}</div>
          <div><span />{pedido.client_name}</div>
        </section>
        {/* Pedido de Venda: 1ª e 2ª testemunha, assinatura sobre a linha (dono, 04/12/2026). */}
        {docType === "pedido" && (
          <section className="doc-testemunhas" data-teste="testemunhas">
            {TESTEMUNHAS.map((t) => (
              <div key={t.ordem}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`data:image/png;base64,${t.assinaturaBase64}`} alt={`Assinatura de ${t.nome}`} width={t.largura} height={t.altura} />
                <span />
                <strong>{t.ordem} TESTEMUNHA: {t.nome}</strong>
                <p>CPF: {t.cpf}</p>
              </div>
            ))}
          </section>
        )}
        <p className="doc-fiscal">*** Não é válido como documento fiscal ***</p>
      </article>
      )}

      <style jsx global>{`
        /* Unconditional (screen AND print) — see the orbital-doc-page effect
           above for why @media print alone wasn't reliable. */
        body.orbital-doc-page > header,
        body.orbital-doc-page > footer {
          display: none !important;
        }
        .document-page {
          width: 210mm;
          min-height: 297mm;
          padding: 17mm;
          font-family: Arial, sans-serif;
          font-size: 11px;
          line-height: 1.25;
        }
        .doc-header {
          display: grid;
          grid-template-columns: 70px 1fr auto;
          gap: 12px;
          align-items: start;
          margin-bottom: 18px;
        }
        .doc-logo { width: 50px; height: auto; }
        .doc-header h2 { font-size: 15px; margin: 0 0 2px; font-weight: 700; }
        .doc-header p { margin: 0; }
        .doc-email { text-align: right; font-size: 10px; }
        .doc-grid {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 24px;
          border-top: 1px solid #d8d8d8;
          padding-top: 8px;
          margin-bottom: 10px;
        }
        .doc-section-label {
          color: #555;
          font-size: 14px;
          margin: 0 0 6px;
          border-bottom: 1px solid #d8d8d8;
          padding-bottom: 2px;
        }
        .doc-strong { font-weight: 700; }
        .doc-grid p { margin: 0 0 2px; }
        .doc-meta { text-align: right; min-width: 150px; align-self: end; }
        .doc-meta span { color: #555; }
        .doc-title-bar {
          background: #8d8d8d;
          color: #fff;
          text-align: center;
          padding: 5px;
          font-size: 14px;
          margin: 10px 0 14px;
        }
        .doc-table { width: 100%; border-collapse: collapse; margin-top: 5px; }
        .doc-table thead { display: table-header-group; }
        .doc-table th {
          background: #e1e1e1;
          font-weight: 400;
          text-align: left;
          padding: 4px;
        }
        .doc-table th:not(:first-child), .doc-table td:not(:first-child) { text-align: right; }
        .doc-table td { padding: 8px 4px; border-bottom: 1px solid #eee; vertical-align: top; }
        .doc-space-gap { break-after: avoid; }
        .doc-space-gap td { height: 22px; padding: 0; border: 0; }
        .doc-space-heading { break-after: avoid; }
        .doc-space-heading td { overflow-wrap: anywhere; background: #F6F5F2; color: #0B1F45; font-weight: 700; padding: 12px 8px; }
        .doc-last-in-space { break-after: avoid; }
        .doc-space-subtotal { break-before: avoid; }
        .doc-space-subtotal td { padding-top: 12px; padding-bottom: 12px; font-size: 10px; font-weight: 700; color: #43474e; font-variant-numeric: tabular-nums; border-bottom: 1px solid #d8d5cf; }
        .doc-item-delivery { display: block; margin-top: 6px; font-size: 11px; font-weight: 700; color: #0B1F45; }
        .doc-item-name { display: block; font-weight: 700; }
        .doc-item-sub { display: block; font-size: 11px; color: #777; margin-top: 1px; }
        .doc-totals { display: flex; justify-content: flex-end; margin: 18px 0 22px; }
        .doc-totals > div { width: 230px; }
        .doc-totals p { display: flex; justify-content: space-between; margin: 0 0 7px; gap: 20px; }
        .doc-total { font-size: 13px; font-weight: 700; border-top: 1px solid #d8d8d8; padding-top: 7px; }
        .doc-escopo {
          font-weight: 700;
          font-size: 10.5px;
          line-height: 1.45;
          color: #0B1F45;
          background: #f4f1ea;
          border-left: 3px solid #0B1F45;
          padding: 9px 12px;
          margin: 0 0 20px;
          /* o navegador tira fundos na impressão por padrão */
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .doc-commercial {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 14px;
          margin-bottom: 18px;
        }
        .doc-commercial p { margin: 0; }
        .doc-product-details { margin: 4px 0 18px; page-break-inside: avoid; }
        .doc-product-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .doc-product-card { display: grid; grid-template-columns: 72px 1fr; gap: 8px; border: 1px solid #e4e4e4; padding: 8px; page-break-inside: avoid; align-items: center; }
        .doc-product-card img { width: 72px; height: 72px; object-fit: cover; display: block; }
        .doc-product-card p, .doc-product-textonly p { margin: 0; color: #555; font-size: 9.5px; }
        .doc-product-textonly { padding: 8px 0; page-break-inside: avoid; }
        .doc-product-name { color: #0D1830 !important; font-weight: 700; font-size: 10.5px !important; margin-bottom: 3px !important; }
        .doc-notes { margin-top: 8px; page-break-inside: auto; }
        .doc-order-notes { white-space: pre-wrap; margin: 0 0 12px; }
        .doc-contract { white-space: pre-wrap; margin: 0; font-size: 9.5px; color: #555; }
        .doc-signatures {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 60px;
          margin: 45px 40px 18px;
          text-align: center;
          font-weight: 700;
        }
        .doc-signatures span { display: block; border-top: 1px solid #aaa; margin-bottom: 8px; }
        .doc-testemunhas {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 60px;
          margin: 6px 40px 22px;
          text-align: center;
          font-size: 10px;
          break-before: avoid;
          page-break-inside: avoid;
        }
        .doc-testemunhas img {
          display: block;
          position: relative;
          width: 200px;
          max-width: 100%;
          height: auto;
          margin: 0 auto -7px;
          z-index: 1;
        }
        .doc-testemunhas span { display: block; border-top: 1px solid #aaa; margin-bottom: 6px; }
        .doc-testemunhas strong { display: block; font-weight: 700; }
        .doc-testemunhas p { margin: 2px 0 0; color: #555; }
        .doc-fiscal { text-align: center; color: #777; font-size: 9px; margin: 0; }
        .termo-page { font-size: 12px; line-height: 1.4; }
        .termo-dados { margin-bottom: 16px; }
        .termo-dados > p { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0 0 8px; font-size: 13px; }
        .termo-dados > p span { color: #555; font-size: 12px; }
        .termo-op { display: flex; flex-wrap: wrap; gap: 6px 28px; margin: 12px 0 14px; }
        .termo-cx { display: inline-block; width: 12px; height: 12px; border: 1.2px solid #0D1830; margin-right: 7px; vertical-align: -2px; }
        .termo-linha { display: flex; flex-wrap: wrap; gap: 14px 24px; }
        .termo-campo { display: flex; align-items: flex-end; gap: 8px; flex: 1 1 260px; white-space: nowrap; }
        .termo-campo span { color: #555; }
        .termo-campo i { flex: 1; border-bottom: 1px solid #888; height: 18px; display: block; }
        .termo-cpf { flex: 0 1 220px; }
        .termo-table th:not(:first-child), .termo-table td:not(:first-child) { text-align: left; }
        .termo-table td { padding: 6px 4px; }
        .termo-decl { border: 1.4px solid #0D1830; padding: 12px 16px; margin: 22px 0 0; }
        .termo-decl p { margin: 0 0 8px; text-align: justify; }
        .termo-decl p:last-child { margin-bottom: 0; }
        .termo-forte {
          font-weight: 700;
          background: #f4f1ea;
          border-left: 3px solid #0B1F45;
          padding: 7px 10px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .termo-local { margin: 28px 0 0; }
        .termo-ass { display: flex; justify-content: center; margin: 64px 0 0; }
        .termo-ass div { width: min(100%, 320px); text-align: center; font-weight: 700; }
        .termo-ass span { display: block; border-top: 1px solid #555; margin-bottom: 8px; }

        @media screen and (max-width: 860px) {
          .document-page {
            width: min(100%, 210mm);
            min-height: auto;
            padding: 24px;
            overflow-x: auto;
          }
          .doc-commercial { grid-template-columns: 1fr; }
          .doc-header { grid-template-columns: 60px 1fr; }
          .doc-email { grid-column: 1 / -1; text-align: left; }
        }
        @media screen and (max-width: 600px) {
          .doc-testemunhas { grid-template-columns: 1fr; gap: 26px; margin: 6px 12px 22px; }
        }

        @media print {
          @page { size: A4; margin: 12mm 13mm; }
          html, body { background: #fff !important; }
          body > header, body > footer, .document-actions, .document-notes-editor, .document-message, .fixed, iframe { display: none !important; }
          .document-shell { padding: 0 !important; background: #fff !important; }
          .document-page {
            width: auto;
            min-height: auto;
            padding: 0;
            box-shadow: none !important;
            margin: 0 !important;
          }
          .doc-header, .doc-grid, .doc-title-bar, .doc-commercial, .doc-product-card, .doc-product-card-noimg, .doc-signatures, .doc-testemunhas, .termo-decl, .termo-ass { page-break-inside: avoid; }
          .doc-section-label { break-after: avoid; }
          .doc-contract { font-size: 10px; line-height: 1.28; }
        }
      `}</style>
    </main>
  );
}
