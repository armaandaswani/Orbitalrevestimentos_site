"use client";

import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, useId } from "react";
import { DEFAULT_PANEL_WIDTH_M, DEFAULT_PANEL_HEIGHT_M, panelGrid } from "@/lib/render-prompt";
import type { Lead } from "./LeadsTab";
import { DEFAULT_CONFIG, QUOTE_VALIDITY_DAYS, maxInstallmentsForPlates, type OrcamentoConfig } from "@/lib/orcamento-pricing";
import { CLAUSULAS_PADRAO } from "@/lib/clausulas-pedido";
import { FRETE_PADRAO, fretePedido, type FreteZona } from "@/lib/frete-pedido";
import ImportarQuantitativo from "./components/ImportarQuantitativo";
import editor from "./pedido-editor.module.css";
import { usePedidoAutosave } from "./usePedidoAutosave";
import type { SavedEditorDraft } from "@/lib/pedido-draft-storage";
import { expectedDeliveryLabel } from "@/lib/pedido-delivery";
import { CAMPOS_CLIENTE, agruparClientes, buscarClientes, normalizarNome, telefoneLegivel, type Cliente } from "@/lib/clientes-pedidos";

// ─── Types ──────────────────────────────────────────────────────────────────
export type PedidoStatus = "em_producao" | "pronto" | "pendente_entrega" | "entregue" | "cancelado";
export type PaymentStatus = "pendente" | "parcial" | "pago" | "boleto";
/** Parcela de boleto (migration 060). vencimento em AAAA-MM-DD. */
export type Boleto = { vencimento: string; valor: number; pago: boolean };

type PedidoOtherCost = { label?: string | null; amount?: number | null };

export interface Pedido {
  id: string;
  /** Rascunho de orçamento feito pela IA (Ste) — migração 069. */
  ai_generated?: boolean | null;
  ai_status?: string | null;
  lead_id: string | null;
  client_name: string;
  client_email: string | null;
  client_phone: string | null;
  partner_id: string | null;
  sales_rep_id: string | null;
  partner_name: string | null;
  space: string | null;
  product_name: string | null;
  area_m2: number | null;
  total: number | null;
  status: PedidoStatus;
  payment_status: PaymentStatus;
  notes: string | null;
  expected_delivery_at: string | null;
  delivered_at: string | null;
  client_document: string | null;
  client_zip: string | null;
  client_address: string | null;
  client_address_complement: string | null;
  client_city: string | null;
  client_state: string | null;
  discount_amount: number | null;
  freight_amount: number | null;
  freight_is_revenue: boolean | null;
  other_costs: PedidoOtherCost[] | null;
  payment_methods: string[] | null;
  payment_terms: string | null;
  quote_valid_until: string | null;
  warranty_terms: string | null;
  document_notes: string | null;
  show_legal_terms: boolean | null;
  partner_commission_pct: number | null;
  partner_commission_amount: number | null;
  sales_rep_commission_pct: number | null;
  sales_rep_commission_amount: number | null;
  coupon_use_id: string | null;
  price_tier: "varejo" | "atacado";
  boletos?: Boleto[] | null;
  created_at: string;
  updated_at: string;
}

// ─── Labels / styling ─────────────────────────────────────────────────────────
/** Pedido com arquiteto ligado: fundo azul→verde claro (texto continua legível); avulso fica branco. */
const FUNDO_ARQUITETO = "linear-gradient(135deg, #E3EDFA 0%, #E6F2F4 50%, #DFF2E6 100%)";
const BORDA_ARQUITETO = "#C5D9E6";

const STATUS_META: Record<PedidoStatus, { label: string; cls: string }> = {
  em_producao: { label: "Em produção", cls: "bg-yellow-100 text-yellow-800" },
  pronto: { label: "Pronto", cls: "bg-blue-100 text-blue-800" },
  pendente_entrega: { label: "Pendente de entrega", cls: "bg-orange-100 text-orange-800" },
  entregue: { label: "Entregue", cls: "bg-green-100 text-green-800" },
  cancelado: { label: "Cancelado", cls: "bg-gray-200 text-gray-600" },
};
const STATUS_ORDER: PedidoStatus[] = ["em_producao", "pronto", "pendente_entrega", "entregue", "cancelado"];

const PAYMENT_META: Record<PaymentStatus, { label: string; cls: string }> = {
  pendente: { label: "Pendente", cls: "bg-red-100 text-red-800" },
  parcial: { label: "Parcial", cls: "bg-amber-100 text-amber-800" },
  pago: { label: "Pago", cls: "bg-green-100 text-green-800" },
  boleto: { label: "Boleto", cls: "bg-blue-100 text-blue-800" },
};
const PAYMENT_ORDER: PaymentStatus[] = ["pendente", "parcial", "pago", "boleto"];

// ─── Boletos ──────────────────────────────────────────────────────────────────
/** Soma n meses a uma data AAAA-MM-DD; dia 31 vira o último dia do mês curto. */
function addMonthsISO(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

/** Soma n dias a uma data AAAA-MM-DD. */
function addDaysISO(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Prazo dos boletos:
 *   "mensal"   → 1º vencimento escolhido, os demais no mesmo dia dos meses seguintes
 *   dias[]     → contados a partir de uma data base (ex.: 30/45/60 dias da compra)
 * Com mais boletos que prazos na lista, segue o último intervalo (30/45/60 → 75, 90…).
 */
type Prazo = { tipo: "mensal" } | { tipo: "dias"; dias: number[] };

const PRAZOS: { id: string; label: string; dias: number[] | null }[] = [
  { id: "mensal", label: "Mensal (mesmo dia de cada mês)", dias: null },
  { id: "30-60-90", label: "30 / 60 / 90 dias", dias: [30, 60, 90] },
  { id: "30-45-60", label: "30 / 45 / 60 dias", dias: [30, 45, 60] },
  { id: "15-30-45", label: "15 / 30 / 45 dias", dias: [15, 30, 45] },
  { id: "28-56-84", label: "28 / 56 / 84 dias", dias: [28, 56, 84] },
  { id: "30-60", label: "30 / 60 dias", dias: [30, 60] },
  { id: "outro", label: "Outro (digitar os dias)", dias: null },
];

function diasDoBoleto(dias: number[], i: number): number {
  if (i < dias.length) return dias[i];
  const passo = dias.length >= 2 ? dias[dias.length - 1] - dias[dias.length - 2] : dias[0] || 30;
  return dias[dias.length - 1] + passo * (i - dias.length + 1);
}

/** "30, 45 60" → [30, 45, 60] (crescente, sem repetidos, até 999 dias). */
function parseDias(txt: string): number[] {
  const nums = (txt.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n <= 999);
  return [...new Set(nums)].sort((a, b) => a - b);
}

/**
 * Parcelas a partir da quantidade, do prazo e da data (1º vencimento no mensal;
 * data base nos prazos em dias). O total é dividido em partes iguais e a última
 * absorve os centavos.
 */
function gerarBoletos(qtd: number, data: string, total: number, prazo: Prazo = { tipo: "mensal" }): Boleto[] {
  const n = Math.max(1, Math.min(36, Math.round(qtd) || 1));
  const parte = Math.floor((total / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => ({
    vencimento: prazo.tipo === "mensal" || prazo.dias.length === 0 ? addMonthsISO(data, i) : addDaysISO(data, diasDoBoleto(prazo.dias, i)),
    valor: i === n - 1 ? Math.round((total - parte * (n - 1)) * 100) / 100 : parte,
    pago: false,
  }));
}

function dataBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** "Boletos: 1/3 pagos · próximo 15/10/2026" */
function resumoBoletos(bs: Boleto[]): string {
  const pagos = bs.filter((b) => b.pago).length;
  const prox = bs.filter((b) => !b.pago).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
  return `Boletos: ${pagos}/${bs.length} pagos${prox ? ` · próximo ${dataBR(prox.vencimento)}` : ""}`;
}

/** Quantidade + prazo + data geram as parcelas; cada uma continua editável. */
function BoletosEditor({ boletos, total, onChange }: { boletos: Boleto[]; total: number; onChange: (b: Boleto[]) => void }) {
  const primeiro = boletos[0]?.vencimento ?? plusDays(30);
  const campo = "w-full border border-[#e2e2e2] px-2.5 py-2 text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45] bg-white";
  const rotulo = "block text-[10px] tracking-[0.1em] uppercase font-bold text-[#74777f] mb-1";
  const somaParcelas = Math.round(boletos.reduce((a, b) => a + (Number(b.valor) || 0), 0) * 100) / 100;
  const diferenca = Math.round((total - somaParcelas) * 100) / 100;

  // A quantidade é um rascunho de texto: dá para apagar tudo e digitar outro
  // número. Antes o campo vazio virava 1 na hora e não deixava trocar.
  const [qtdTxt, setQtdTxt] = useState(String(boletos.length || 1));
  const [prazoId, setPrazoId] = useState("mensal");
  const [diasTxt, setDiasTxt] = useState("30, 60, 90");
  // Data base dos prazos em dias (ex.: dia da compra). Padrão: hoje.
  const [base, setBase] = useState(plusDays(0));

  const prazoDe = (id: string, txt: string): Prazo => {
    if (id === "mensal") return { tipo: "mensal" };
    const fixo = PRAZOS.find((x) => x.id === id)?.dias;
    return { tipo: "dias", dias: fixo ?? parseDias(txt) };
  };
  const qtdAtual = () => {
    const n = parseInt(qtdTxt, 10);
    return Number.isFinite(n) && n >= 1 ? Math.min(36, n) : boletos.length || 1;
  };
  const regerar = (opts: { qtd?: number; id?: string; txt?: string; data?: string }) => {
    const id = opts.id ?? prazoId;
    const prazo = prazoDe(id, opts.txt ?? diasTxt);
    const data = opts.data ?? (prazo.tipo === "mensal" ? primeiro : base);
    onChange(gerarBoletos(opts.qtd ?? qtdAtual(), data, total, prazo));
  };

  const emDias = prazoId !== "mensal";
  return (
    <div className="border border-[#e2e2e2] p-3 space-y-3">
      <label className="block">
        <span className={rotulo}>Prazo</span>
        <select
          value={prazoId}
          onChange={(e) => {
            const id = e.target.value;
            setPrazoId(id);
            // Escolher um prazo pronto já ajusta a quantidade (30/60/90 → 3 boletos).
            const dias = id === "mensal" ? null : PRAZOS.find((x) => x.id === id)?.dias ?? parseDias(diasTxt);
            const qtd = dias && dias.length > 0 ? dias.length : qtdAtual();
            setQtdTxt(String(qtd));
            regerar({ id, qtd });
          }}
          className={campo}
        >
          {PRAZOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </label>
      {prazoId === "outro" && (
        <label className="block">
          <span className={rotulo}>Dias de cada boleto</span>
          <input
            value={diasTxt} inputMode="numeric" placeholder="Ex.: 20, 40, 60"
            onChange={(e) => {
              setDiasTxt(e.target.value);
              const dias = parseDias(e.target.value);
              if (dias.length > 0) { setQtdTxt(String(dias.length)); regerar({ txt: e.target.value, qtd: dias.length }); }
            }}
            className={campo}
          />
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={rotulo}>Quantos boletos</span>
          <input
            type="text" inputMode="numeric" pattern="[0-9]*"
            value={qtdTxt}
            onChange={(e) => {
              const txt = e.target.value.replace(/\D/g, "").slice(0, 2);
              setQtdTxt(txt);
              const n = parseInt(txt, 10);
              if (Number.isFinite(n) && n >= 1) regerar({ qtd: Math.min(36, n) });
            }}
            onBlur={() => { if (!qtdTxt) setQtdTxt(String(boletos.length || 1)); }}
            className={campo}
          />
        </label>
        <label className="block">
          <span className={rotulo}>{emDias ? "Contar a partir de" : "1º vencimento"}</span>
          <input
            type="date"
            value={emDias ? base : primeiro}
            onChange={(e) => {
              if (!e.target.value) return;
              if (emDias) setBase(e.target.value);
              regerar({ data: e.target.value });
            }}
            className={campo}
          />
        </label>
      </div>
      <p className="text-[10px] text-[#74777f]">
        {emDias
          ? `Vencimentos a ${boletos.map((_, i) => diasDoBoleto((prazoDe(prazoId, diasTxt) as { dias: number[] }).dias, i)).join(" / ")} dias de ${dataBR(base)}.`
          : "Os demais vencem no mesmo dia dos meses seguintes."}{" "}
        Dá para ajustar data e valor de cada um.
      </p>
      <div className="space-y-2">
        {boletos.map((b, i) => (
          <div key={i} className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2">
            <span className="text-[11px] font-bold text-[#74777f] w-6">{i + 1}ª</span>
            <input
              type="date" value={b.vencimento} aria-label={`Vencimento do boleto ${i + 1}`}
              onChange={(e) => e.target.value && onChange(boletos.map((x, k) => (k === i ? { ...x, vencimento: e.target.value } : x)))}
              className={`${campo} min-w-0`}
            />
            <input
              type="number" min={0} step="0.01" inputMode="decimal" value={b.valor} aria-label={`Valor do boleto ${i + 1}`}
              onChange={(e) => onChange(boletos.map((x, k) => (k === i ? { ...x, valor: Number(e.target.value) || 0 } : x)))}
              className={`${campo} min-w-0`}
            />
            <label className="flex items-center gap-1 text-[11px] text-[#43474e] whitespace-nowrap">
              <input type="checkbox" checked={b.pago} onChange={(e) => onChange(boletos.map((x, k) => (k === i ? { ...x, pago: e.target.checked } : x)))} />
              Pago
            </label>
          </div>
        ))}
      </div>
      {Math.abs(diferenca) >= 0.01 && (
        <p className="text-[11px] text-amber-700">
          A soma dos boletos ({fmtBRL(somaParcelas)}) está {diferenca > 0 ? "abaixo" : "acima"} do total do pedido ({fmtBRL(total)}) em {fmtBRL(Math.abs(diferenca))}.
        </p>
      )}
    </div>
  );
}
// Formas de pagamento = the MEANS the client pays with (kept separate from
// "condições", which are the commercial rules — discount/parcelamento — managed
// as presets). "Dinheiro" kept for backward-compat with older orders.
const PAYMENT_METHODS = ["Pix", "Cartão de Crédito", "Cartão de Débito", "Espécie", "Cheque", "Boleto", "Transferência Bancária", "Dinheiro"] as const;
const DEFAULT_PAYMENT_TERMS = "PIX ou dinheiro à vista";
// Formas já marcadas num pedido novo — as que a Orbital aceita no dia a dia.
const DEFAULT_PAYMENT_METHODS = ["Pix", "Cartão de Crédito", "Cartão de Débito", "Espécie", "Transferência Bancária"];

// CPF válido pelos dígitos verificadores (não consulta nada fora do sistema).
function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(digits[len])) return false;
  }
  return true;
}

// Condição de pagamento pelas MESMAS regras do orçamento do site
// (lib/orcamento-pricing + Configurações do orçamento no admin): desconto à
// vista a partir de N placas e parcelamento sem juros por faixa de placas.
// null quando ainda não há placas no pedido.
// Condição de pagamento × formas marcadas: o desconto à vista só vale para os
// meios à vista marcados, e o parcelamento só existe com Cartão de Crédito.
const MEIOS_DESCONTO: [string, string][] = [["Pix", "Pix"], ["Espécie", "Espécie"], ["Dinheiro", "Espécie"], ["Transferência Bancária", "Transferência"]];
const FORMAS_A_VISTA = ["Pix", "Espécie", "Dinheiro", "Transferência Bancária", "Cartão de Débito"];
const RE_DESCONTO = /desconto à vista/i;
const RE_CARTAO = /cart[aã]o de cr[eé]dito/i;
function listaOu(xs: string[]): string {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ou ${xs[xs.length - 1]}`;
}
function meiosComDesconto(methods: string[]): string[] {
  const out: string[] = [];
  for (const [m, nome] of MEIOS_DESCONTO) if (methods.includes(m) && !out.includes(nome)) out.push(nome);
  return out;
}
function condicaoSemRegra(methods: string[]): string {
  return methods.every((m) => FORMAS_A_VISTA.includes(m)) ? "Pagamento à vista" : `Pagamento via ${listaOu(methods)}`;
}
function autoPaymentTerms(plates: number, cfg: OrcamentoConfig, methods: string[]): string | null {
  if (plates <= 0) return null;
  const lines: string[] = [];
  const avista = meiosComDesconto(methods);
  if (cfg.discountPct > 0 && plates >= cfg.discountMinPlates && avista.length) {
    lines.push(`${String(cfg.discountPct).replace(".", ",")}% de desconto à vista (${listaOu(avista)})`);
  }
  const maxInst = maxInstallmentsForPlates(plates, cfg);
  if (maxInst >= 2 && methods.includes("Cartão de Crédito")) lines.push(`${maxInst}x sem juros no cartão de crédito`);
  return lines.length ? lines.join("\n") : condicaoSemRegra(methods);
}
/**
 * Ajusta uma condição já escrita às formas marcadas, linha a linha: a linha
 * de desconto à vista passa a citar só os meios marcados (ou sai, se nenhum
 * estiver), as de cartão de crédito saem sem o cartão. O que saiu fica em
 * `memo` e volta igual quando a forma é marcada de novo. Outras linhas ficam.
 */
function ajustarCondicao(terms: string, methods: string[], auto: string | null, memo: { desconto?: string; cartao?: string }): string {
  const avista = meiosComDesconto(methods);
  const credito = methods.includes("Cartão de Crédito");
  const comMeios = (l: string) => (/\([^)]*\)/.test(l) ? l.replace(/\([^)]*\)/, `(${listaOu(avista)})`) : l);
  const out: string[] = [];
  for (const l of terms.split("\n").map((x) => x.trim()).filter(Boolean)) {
    if (RE_DESCONTO.test(l)) {
      if (avista.length) out.push(comMeios(l)); else memo.desconto = l;
    } else if (RE_CARTAO.test(l)) {
      if (credito) out.push(l); else memo.cartao = l;
    } else if (!/^pagamento (à vista|via )/i.test(l) && l !== DEFAULT_PAYMENT_TERMS) {
      out.push(l);
    }
  }
  const autoLinhas = (auto ?? "").split("\n");
  if (avista.length && !out.some((l) => RE_DESCONTO.test(l))) {
    const base = memo.desconto ?? autoLinhas.find((l) => RE_DESCONTO.test(l));
    if (base) out.unshift(comMeios(base));
  }
  if (credito && !out.some((l) => RE_CARTAO.test(l))) {
    const base = memo.cartao ?? autoLinhas.find((l) => RE_CARTAO.test(l));
    if (base) out.splice(out.findIndex((l) => RE_DESCONTO.test(l)) + 1, 0, base);
  }
  return out.length ? out.join("\n") : condicaoSemRegra(methods);
}
const DEFAULT_DOCUMENT_NOTES = CLAUSULAS_PADRAO;

function fmtBRL(n: number | null | undefined) {
  if (n == null) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("pt-BR");
}
/** datetime-local value (YYYY-MM-DDTHH:mm) from an ISO string. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}
// Data LOCAL (não UTC): depois das 20h em Manaus o UTC já é o dia seguinte e
// a validade ganhava um dia a mais.
function plusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Relative delivery badge: overdue / hoje / future date. Suppressed once delivered. */
function deliveryBadge(iso: string | null | undefined): { label: string; cls: string } | null {
  if (!iso) return null;
  const due = new Date(iso).getTime();
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((due - now) / dayMs);
  if (due < now) return { label: `Atrasado · ${fmtDate(iso)}`, cls: "text-red-700 font-bold" };
  if (days === 0) return { label: "Hoje", cls: "text-amber-700 font-bold" };
  if (days <= 3) return { label: `Em ${days}d · ${fmtDate(iso)}`, cls: "text-amber-700" };
  return { label: fmtDate(iso), cls: "text-[#74777f]" };
}

// Draft used by the create/edit modal.
// _termsTouched: o admin mexeu na condição de pagamento → parar de recalcular
// sozinho. Fica só no rascunho (não vai para a API).
type PedidoDraft = Partial<Pedido> & { _isNew?: boolean; _termsTouched?: boolean; _autosaveId?: string };

/** Os dados de um cliente do cadastro, prontos para entrar no rascunho do pedido. */
function dadosDoCliente(c: Cliente): Pick<Pedido, (typeof CAMPOS_CLIENTE)[number]> {
  return { ...c.dados, client_name: c.dados.client_name ?? c.nome };
}

function cleanDraftOtherCosts(costs: PedidoOtherCost[] | null | undefined) {
  return (costs ?? [])
    .map((cost) => ({
      label: (cost.label ?? "").trim() || "Despesa",
      amount: Math.max(0, Number(cost.amount) || 0),
    }))
    .filter((cost) => cost.amount > 0);
}

type PartnerOption = {
  id: string;
  name: string;
  coupon_code: string;
  status?: string | null;
  has_portal_password?: boolean;
  phone?: string | null;
  commission_type: "percentage" | "fixed";
  commission_value: number;
  partner_sales_reps?: Array<{ sales_reps?: { id: string; name: string; referral_code: string } | null }>;
};

type SalesRepOption = {
  id: string;
  name: string;
  referral_code: string;
  commission_type: "percentage" | "fixed";
  commission_value: number;
};

export type QuoteOption = {
  id: string;
  source: "coupon" | "client";
  client_name: string;
  client_email: string | null;
  client_phone: string | null;
  space: string | null;
  product_name: string | null;
  product_code: string | null;
  area_m2: number | null;
  plates: number | null;
  total: number | null;
  coupon_code: string | null;
  partner_name: string | null;
  coupon_use_id: string | null;
  sales_rep_referral_code: string | null;
  created_at: string;
  // Per-ambiente breakdown (multi-space simulador quotes) — each becomes its
  // own order line item on conversion.
  space_breakdown?: Array<{ spaceName?: string; productName?: string; productCode?: string | null; plates?: number; area_m2?: number; total?: number }> | null;
};

interface PedidosTabProps {
  // Set by the Leads tab's "Converter em Pedido" action — opens the create
  // form prefilled from that lead's data. Consumed once (parent clears it).
  leadPrefill?: Lead | null;
  onLeadPrefillConsumed?: () => void;
  // Jumps to the Leads tab focused on this lead (the "Lead de origem" link).
  onViewLead?: (leadId: string) => void;
  // Set by the Leads tab's "Ver pedido" action — opens that order's editor.
  focusPedidoId?: string | null;
  onPedidoFocusConsumed?: () => void;
  // Set by the Orçamentos tab's "Converter em Pedido" action (a quote, not a
  // lead) — same idea as leadPrefill, seeding startDraftFromQuote instead.
  quotePrefill?: QuoteOption | null;
  onQuotePrefillConsumed?: () => void;
}

export default function PedidosTab({
  leadPrefill,
  onLeadPrefillConsumed,
  onViewLead,
  focusPedidoId,
  onPedidoFocusConsumed,
  quotePrefill,
  onQuotePrefillConsumed,
}: PedidosTabProps = {}) {
  const [allPedidos, setPedidos] = useState<Pedido[]>([]);
  // "Gerados pela IA": ligado mostra só os rascunhos da IA; desligado, só os pedidos feitos à mão. Assim os
  // rascunhos nunca entram nos totais (a receber, em produção) dos pedidos de verdade.
  const [showAi, setShowAi] = useState(false);
  const pedidos = useMemo(() => allPedidos.filter((p) => Boolean(p.ai_generated) === showAi), [allPedidos, showAi]);
  const aiCount = useMemo(() => allPedidos.filter((p) => p.ai_generated).length, [allPedidos]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Abas da lista: cancelado sai de "Em andamento" e fica em "Cancelados", de onde pode ser reativado.
  // "Clientes" junta os pedidos do mesmo cliente (o cadastro vem dos próprios pedidos, sem tabela).
  const [vista, setVista] = useState<"andamento" | "cancelados" | "clientes">("andamento");
  const pedidosDaVista = useMemo(() => pedidos.filter((p) => (p.status === "cancelado") === (vista === "cancelados")), [pedidos, vista]);
  const canceladosCount = useMemo(() => pedidos.filter((p) => p.status === "cancelado").length, [pedidos]);
  // Rascunhos da IA não são vendas: ficam fora do cadastro de clientes e do autocompletar.
  const clientes = useMemo(() => agruparClientes(allPedidos.filter((p) => !p.ai_generated)), [allPedidos]);
  const [buscaCliente, setBuscaCliente] = useState("");
  const [clienteAberto, setClienteAberto] = useState<string | null>(null);
  const clientesFiltrados = useMemo(() => buscarClientes(clientes, buscaCliente), [clientes, buscaCliente]);

  const [statusFilter, setStatusFilter] = useState<"all" | PedidoStatus>("all");
  // Pagamento: "a_receber" = tudo que ainda não está pago.
  const [payFilter, setPayFilter] = useState<"all" | "a_receber" | PaymentStatus>("all");
  const [search, setSearch] = useState("");

  const [draft, setDraftState] = useState<PedidoDraft | null>(null);
  const setDraft = useCallback<React.Dispatch<React.SetStateAction<PedidoDraft | null>>>((next) => {
    setDraftState((previous) => {
      const value = typeof next === "function" ? next(previous) : next;
      return value ? { ...value, _autosaveId: value._autosaveId || crypto.randomUUID() } : null;
    });
  }, []);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");
  // Frete automático pelo CEP/bairro. `freteManual` = a pessoa digitou o frete
  // neste pedido; aí a busca de CEP não troca mais o valor.
  const [freteZonas, setFreteZonas] = useState<FreteZona[]>([]);
  const [freteMotivo, setFreteMotivo] = useState<string | null>(null);
  const [freteManual, setFreteManual] = useState(false);
  useEffect(() => {
    fetch("/api/admin/frete-zones")
      .then((r) => (r.ok ? r.json() : []))
      .then((z) => { if (Array.isArray(z)) setFreteZonas(z); })
      .catch(() => {});
  }, []);
  const [cnpjLoading, setCnpjLoading] = useState(false);
  // Mensagem da busca de CNPJ, presa ao documento buscado: ao abrir outro
  // pedido (outro CNPJ) ela some sozinha.
  const [cnpjMsg, setCnpjMsg] = useState<{ doc: string; error?: string; info?: string } | null>(null);

  // Stock-aware line items for the create form (model + plate qty).
  type StockProduct = { id: string; name: string; code: string | null; linha: string | null; price: number | null; cost_price: number | null; sale_unit: string | null; available: number; stock_on_hand: number; render_panel_width_m?: number | string | null; render_panel_height_m?: number | string | null; expected_delivery_month?: string | null };
  // unit_price: optional manual override for this line's sale price per plate.
  // When null/undefined the effective price falls back to the tier price
  // (varejo = product.price, atacado = linha special_price). See effectiveUnitPrice.
  type OrderItem = { product_id: string; plates: number; unit_price?: number | null; space?: string | null; _roomKey?: string; expected_delivery_month?: string | null };
  const [stockProducts, setStockProducts] = useState<StockProduct[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  // True once `items` reflects authoritative state for the open draft (fresh
  // for a new order, or successfully fetched for an existing one). Guards the
  // PATCH payload below from sending an empty `items: []` — and silently
  // wiping a real order's stock-reserved line items — if the items fetch
  // failed (network blip, expired session) when opening the edit modal.
  const [itemsReady, setItemsReady] = useState(false);
  const reviewAfterSave = useRef(false);
  const [legacyOrderId, setLegacyOrderId] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const roomGroups = useMemo(() => {
    const groups = new Map<string, { key: string; name: string; rows: { item: OrderItem; index: number }[] }>();
    items.forEach((item, index) => {
      const name = item.space ?? (draft?.space || "Ambiente 1");
      const key = item._roomKey ?? name;
      if (!groups.has(key)) groups.set(key, { key, name, rows: [] });
      groups.get(key)!.rows.push({ item, index });
    });
    return [...groups.values()];
  }, [items, draft?.space]);
  const quantityByProduct = useMemo(() => {
    const sums = new Map<string, number>();
    for (const it of items) sums.set(it.product_id, (sums.get(it.product_id) ?? 0) + (Number(it.plates) || 0));
    return sums;
  }, [items]);
  function addRoom() {
    let n = roomGroups.length + 1;
    while (roomGroups.some((g) => g.name === `Ambiente ${n}`)) n++;
    setItems((cur) => [...cur, { product_id: "", plates: 1, space: `Ambiente ${n}`, _roomKey: crypto.randomUUID() }]);
  }
  function removeItem(index: number) {
    setItems((cur) => cur.filter((_, i) => i !== index));
    // Calculators use row indexes, so discard helpers after a deletion.
    setAreaCalcOpen({}); setAreaCalcValue({}); setAreaCalcW({}); setAreaCalcH({}); setAreaCalcMode({});
  }
  const legacyWithoutMaterials = Boolean(draft?.id && legacyOrderId === draft.id && !items.some((it) => it.product_id));
  const hasIncompleteItems = !legacyWithoutMaterials && items.some((it) => !it.product_id || !Number.isInteger(it.plates) || it.plates <= 0);
  const hasInvalidRooms = roomGroups.some((g) => !g.name.trim()) || new Set(roomGroups.map((g) => g.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR"))).size !== roomGroups.length;
  // Regras comerciais do orçamento (desconto à vista, parcelas por placas),
  // as mesmas que o cliente vê no simulador. Padrão do código até carregar.
  const [orcCfg, setOrcCfg] = useState<OrcamentoConfig>(DEFAULT_CONFIG);
  useEffect(() => {
    fetch("/api/admin/orcamento-config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!c) return;
        setOrcCfg({
          ...DEFAULT_CONFIG,
          discountPct: Number(c.discountPct ?? DEFAULT_CONFIG.discountPct),
          discountMinPlates: Number(c.discountMinPlates ?? DEFAULT_CONFIG.discountMinPlates),
          installmentTiers: Array.isArray(c.installmentTiers) && c.installmentTiers.length ? c.installmentTiers : DEFAULT_CONFIG.installmentTiers,
        });
      })
      .catch(() => {});
  }, []);
  // Wizard step for the create/edit modal (1 Cliente · 2 Itens · 3 Comercial ·
  // 4 Revisar/Enviar). Reset to 1 whenever a different order opens.
  const [formStep, setFormStep] = useState(1);
  // Discount calculator mode: percent of the gross, fixed R$ value, or the
  // desired final total (back-calculated). `discountRaw` is what's typed in the
  // active mode; it resolves to draft.discount_amount (always stored in R$).
  const [discountMode, setDiscountMode] = useState<"percent" | "value" | "final">("value");
  const [discountRaw, setDiscountRaw] = useState("");
  // Per-item "calcular pela área" inline helper (index → desired m² typed, and
  // whether that helper is expanded for that row).
  const [areaCalcOpen, setAreaCalcOpen] = useState<Record<number, boolean>>({});
  const [areaCalcValue, setAreaCalcValue] = useState<Record<number, string>>({});
  // Medir por largura × altura ou por m² — os dois modos do simulador, para o
  // admin que pula o orçamento e cria o pedido direto obter a MESMA contagem.
  const [areaCalcMode, setAreaCalcMode] = useState<Record<number, "lxa" | "m2">>({});
  const [areaCalcW, setAreaCalcW] = useState<Record<number, string>>({});
  const [areaCalcH, setAreaCalcH] = useState<Record<number, string>>({});
  const restoringEditor = useRef(false);
  const editorIdentity = useRef<string | undefined>(undefined);
  useLayoutEffect(() => { editorIdentity.current = draft?._autosaveId; }, [draft?._autosaveId]);
  function restoreEditor(record: SavedEditorDraft) {
    const saved = record.content;
    restoringEditor.current = true;
    setDraft({ ...saved.draft, _autosaveId: record.id } as PedidoDraft);
    setItems(saved.items as OrderItem[]);
    setItemsReady(saved.ui.itemsReady !== false);
    setFormStep(saved.step);
    setFreteManual(saved.ui.freteManual === true);
    setLegacyOrderId(typeof saved.ui.legacyOrderId === "string" ? saved.ui.legacyOrderId : null);
    setDiscountMode(saved.ui.discountMode === "percent" || saved.ui.discountMode === "final" ? saved.ui.discountMode : "value");
    setDiscountRaw(typeof saved.ui.discountRaw === "string" ? saved.ui.discountRaw : "");
    const dict = (value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
    setAreaCalcOpen(dict(saved.ui.areaCalcOpen) as Record<number, boolean>);
    setAreaCalcValue(dict(saved.ui.areaCalcValue) as Record<number, string>);
    setAreaCalcW(dict(saved.ui.areaCalcW) as Record<number, string>);
    setAreaCalcH(dict(saved.ui.areaCalcH) as Record<number, string>);
    setAreaCalcMode(dict(saved.ui.areaCalcMode) as Record<number, "lxa" | "m2">);
    if (saved.ui.itemsReady === false && typeof saved.draft.id === "string") {
      void fetch(`/api/admin/pedidos/${saved.draft.id}`).then(async (r) => r.ok ? r.json() : null).then((full) => {
        if (editorIdentity.current !== record.id || !Array.isArray(full?.items)) return;
        setItems(full.items.map((it: OrderItem) => ({ product_id: it.product_id, plates: Number(it.plates), unit_price: it.unit_price, space: it.space ?? String(saved.draft.space || "Ambiente 1"), expected_delivery_month: it.expected_delivery_month })));
        setItemsReady(true);
      }).catch(() => {});
    }
  }
  const autosaveContent = useMemo(() => draft ? ({ draft: { ...draft }, items: items.map((it) => ({ ...it })), step: formStep,
    ui: { itemsReady, freteManual, legacyOrderId, discountMode, discountRaw, areaCalcOpen, areaCalcValue, areaCalcW, areaCalcH, areaCalcMode } }) : null, [draft, items, itemsReady, formStep, freteManual, legacyOrderId, discountMode, discountRaw, areaCalcOpen, areaCalcValue, areaCalcW, areaCalcH, areaCalcMode]);
  const autosave = usePedidoAutosave(autosaveContent, restoreEditor, Boolean(leadPrefill || quotePrefill || focusPedidoId));
  function closeDraft() {
    if (saving || sendDoc.busy) return;
    if (autosave.status.kind === "error" && !confirm("Não foi possível guardar o rascunho neste dispositivo. Fechar mesmo assim?")) return;
    autosave.close();
    setDraft(null);
  }
  const modalOpen = Boolean(draft);
  useEffect(() => {
    if (!modalOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    editorRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const keyboard = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = Array.from(editorRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]') ?? []).filter((el) => el.getClientRects().length > 0);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", keyboard);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", keyboard);
      previous?.focus();
    };
  }, [modalOpen]);

  // Reusable presets ("cadastrar") for Condição de pagamento and custom Forma
  // de pagamento, so the admin doesn't retype the same wording every order.
  type Preset = { id: string; kind: "payment_terms" | "payment_method"; label: string };
  const [paymentTermsPresets, setPaymentTermsPresets] = useState<Preset[]>([]);
  const [paymentMethodPresets, setPaymentMethodPresets] = useState<Preset[]>([]);
  const [newPaymentMethod, setNewPaymentMethod] = useState("");

  const fetchPresets = useCallback(async () => {
    const [terms, methods] = await Promise.all([
      fetch("/api/admin/pedido-presets?kind=payment_terms").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch("/api/admin/pedido-presets?kind=payment_method").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]);
    setPaymentTermsPresets(Array.isArray(terms) ? terms : []);
    setPaymentMethodPresets(Array.isArray(methods) ? methods : []);
  }, []);

  async function savePreset(kind: "payment_terms" | "payment_method", label: string) {
    const trimmed = label.trim();
    if (!trimmed) return;
    const res = await fetch("/api/admin/pedido-presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, label: trimmed }),
    });
    if (res.ok) await fetchPresets();
  }

  async function deletePreset(id: string) {
    await fetch(`/api/admin/pedido-presets/${id}`, { method: "DELETE" });
    await fetchPresets();
  }

  // Rename a saved preset in place, and keep the current draft in sync — if the
  // old wording was already applied to this order, swap it for the new one.
  async function renamePreset(id: string, oldLabel: string, kind: "payment_terms" | "payment_method") {
    const next = window.prompt("Renomear:", oldLabel);
    if (next == null) return;
    const label = next.trim();
    if (!label || label === oldLabel) return;
    const res = await fetch(`/api/admin/pedido-presets/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label }),
    });
    if (!res.ok) { alert("Não foi possível renomear."); return; }
    await fetchPresets();
    setDraft((d) => {
      if (!d) return d;
      if (kind === "payment_terms") {
        const lines = (d.payment_terms ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
        return lines.includes(oldLabel) ? { ...d, payment_terms: lines.map((l) => (l === oldLabel ? label : l)).join("\n") } : d;
      }
      const methods = d.payment_methods ?? [];
      return methods.includes(oldLabel) ? { ...d, payment_methods: methods.map((m) => (m === oldLabel ? label : m)) } : d;
    });
  }

  // Real panel size for a stock product (falls back to the Visualizador's
  // default panel dimensions when the product has none set), so a desired m²
  // can be converted into a plate count.
  const panelAreaM2 = useCallback((prod: StockProduct | undefined): number => {
    const w = Number(prod?.render_panel_width_m) || DEFAULT_PANEL_WIDTH_M;
    const h = Number(prod?.render_panel_height_m) || DEFAULT_PANEL_HEIGHT_M;
    return w * h;
  }, []);

  /**
   * Placas para uma parede de largura × altura.
   *
   * Usa panelGrid — a MESMA função do simulador. Dividir área por área da placa
   * conta menos: uma parede de 3,00 × 2,50 m tem 7,5 m² (≈ 2,2 placas por área),
   * mas o recorte real exige 3. O admin que cria o pedido direto precisa da
   * contagem do orçamento, não de uma aproximação diferente.
   */
  const platesForDimensions = useCallback((prod: StockProduct | undefined, widthM: number, heightM: number): number => {
    if (!Number.isFinite(widthM) || !Number.isFinite(heightM) || widthM <= 0 || heightM <= 0) return 0;
    const pw = Number(prod?.render_panel_width_m) || DEFAULT_PANEL_WIDTH_M;
    const ph = Number(prod?.render_panel_height_m) || DEFAULT_PANEL_HEIGHT_M;
    return panelGrid(widthM, heightM, pw, ph).count;
  }, []);
  const [partners, setPartners] = useState<PartnerOption[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRepOption[]>([]);
  const repNome = useMemo(() => new Map(salesReps.map((r) => [r.id, r.name])), [salesReps]);
  const [quoteImportOpen, setQuoteImportOpen] = useState(false);
  const [quoteOptions, setQuoteOptions] = useState<QuoteOption[]>([]);
  const [quoteImportLoading, setQuoteImportLoading] = useState(false);
  const [quoteImportError, setQuoteImportError] = useState("");

  const [stockLoaded, setStockLoaded] = useState(false);
  // O erro precisa ser guardado: sem ele, uma falha ao carregar os produtos
  // fazia o bloco de itens (modelo, placas, atacado/varejo) sumir inteiro e o
  // modal ficava só com os campos livres, sem explicação nenhuma.
  const [stockError, setStockError] = useState<string | null>(null);

  const loadStockProducts = useCallback(() =>
    fetch("/api/admin/stock")
      .then(async (res) => {
        const j = await res.json().catch(() => null);
        if (res.status === 401) { setStockError("Sessão de admin expirada — entre novamente."); return; }
        if (!res.ok) { setStockError(j?.error ?? `Falha ao carregar os produtos (HTTP ${res.status}).`); return; }
        setStockError(null);
        setStockProducts(Array.isArray(j?.products) ? j.products : []);
      })
      .catch(() => setStockError("Sem conexão com o servidor."))
      .finally(() => setStockLoaded(true))
  , []);

  useEffect(() => { loadStockProducts(); }, [loadStockProducts]);

  // Preços tab's rate card (special_price = atacado, public_price = varejo),
  // keyed by linha — used by itemPricing to price items when a pedido is
  // tagged atacado. Best-effort: if it fails to load, atacado just falls back
  // to each product's own price (itemPricing already guards for this).
  type PricingRow = { linha: string; special_price: number; public_price: number };
  const [pricingByLinha, setPricingByLinha] = useState<Record<string, PricingRow>>({});
  useEffect(() => {
    fetch("/api/admin/pricing")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: PricingRow[]) => {
        const map: Record<string, PricingRow> = {};
        for (const r of rows) map[r.linha] = r;
        setPricingByLinha(map);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/partners")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setPartners(Array.isArray(rows) ? rows : []))
      .catch(() => setPartners([]));
    fetch("/api/sales-reps")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setSalesReps(Array.isArray(rows) ? rows : []))
      .catch(() => setSalesReps([]));
  }, []);

  useEffect(() => { fetchPresets(); }, [fetchPresets]);

  const fetchPedidos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/pedidos");
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data)) {
        setPedidos(data);
      } else {
        const msg =
          res.status === 401
            ? "sessão de admin expirada ou inválida (401) — faça login novamente"
            : data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `HTTP ${res.status}`;
        setError(`Falha ao carregar pedidos (/api/admin/pedidos): ${msg}`);
      }
    } catch (e) {
      setError(`Falha ao carregar pedidos: ${e instanceof Error ? e.message : "erro de rede"}`);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchPedidos();
  }, [fetchPedidos]);

  // Consume a "Converter em Pedido" prefill from the Leads tab: open the
  // create form seeded from that lead, then tell the parent to clear it so
  // navigating back to Leads and converting again doesn't re-trigger.
  const leadPrefillConsumed = useRef<typeof leadPrefill>(null);
  useEffect(() => {
    if (!leadPrefill || !stockLoaded) return;
    if (leadPrefillConsumed.current === leadPrefill) return;
    leadPrefillConsumed.current = leadPrefill;
    startDraftFromLead(leadPrefill);
    onLeadPrefillConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadPrefill, stockLoaded]);

  // Same idea, but for a "Converter em Pedido" prefill from the Orçamentos
  // tab (a quote, not a lead) — seeds the create form via startDraftFromQuote.
  // WAIT for the stock catalog to load first: otherwise the quote's model can't
  // be matched, the line item lands empty and the plate count silently resets
  // to 1 (the "placas sumiram" bug). Guarded by a ref so it runs once.
  const quotePrefillConsumed = useRef<QuoteOption | null>(null);
  useEffect(() => {
    if (!quotePrefill || !stockLoaded) return;
    if (quotePrefillConsumed.current === quotePrefill) return;
    quotePrefillConsumed.current = quotePrefill;
    startDraftFromQuote(quotePrefill);
    onQuotePrefillConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotePrefill, stockLoaded]);

  // Consume a "Ver pedido" focus request from the Leads tab: open that
  // pedido's editor once it's in the fetched list.
  useEffect(() => {
    if (!focusPedidoId) return;
    const found = pedidos.find((p) => p.id === focusPedidoId);
    if (!found) return;
    // Cancelado não aparece em "Em andamento": a lista atrás do editor vai para a aba dele.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pedido de foco vindo de outra aba, consumido uma vez
    if (found.status === "cancelado") setVista("cancelados");
    openEdit(found);
    onPedidoFocusConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPedidoId, pedidos]);

  // "Lead de origem" — resolve the lead's name for display in the editor when
  // the open draft has a lead_id (either just-converted, or an older order
  // that already had one from a prior version of this flow).
  const [originLeadName, setOriginLeadName] = useState<string | null>(null);
  useEffect(() => {
    const leadId = draft?.lead_id;
    if (!leadId) { setOriginLeadName(null); return; }
    let cancelled = false;
    fetch(`/api/admin/leads/${leadId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!cancelled) setOriginLeadName(j?.name ?? null); })
      .catch(() => { if (!cancelled) setOriginLeadName(null); });
    return () => { cancelled = true; };
  }, [draft?.lead_id]);

  // ── Derived ────────────────────────────────────────────────────────────────
  // Cada contador respeita o OUTRO filtro: com "Pago" marcado, os números dos
  // status contam só os pedidos pagos (e vice-versa).
  const passaPagamento = useCallback((p: Pedido) =>
    payFilter === "all" || (payFilter === "a_receber" ? p.payment_status !== "pago" : p.payment_status === payFilter), [payFilter]);
  // O filtro de status só vale em "Em andamento"; em "Cancelados" todos têm o mesmo status.
  const statusAtivo = vista === "andamento" ? statusFilter : "all";
  const statusCounts = useMemo(() => {
    const base = pedidosDaVista.filter(passaPagamento);
    const c = { all: base.length } as Record<string, number>;
    for (const p of base) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [pedidosDaVista, passaPagamento]);
  const payCounts = useMemo(() => {
    const base = pedidosDaVista.filter((p) => statusAtivo === "all" || p.status === statusAtivo);
    const c = { all: base.length, a_receber: 0 } as Record<string, number>;
    for (const p of base) {
      c[p.payment_status] = (c[p.payment_status] ?? 0) + 1;
      if (p.payment_status !== "pago") c.a_receber += 1;
    }
    return c;
  }, [pedidosDaVista, statusAtivo]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return pedidosDaVista.filter((p) => {
      if (statusAtivo !== "all" && p.status !== statusAtivo) return false;
      if (!passaPagamento(p)) return false;
      if (s) {
        const hay = `${p.client_name} ${p.client_email ?? ""} ${p.client_phone ?? ""} ${p.product_name ?? ""} ${p.partner_name ?? ""} ${(p.sales_rep_id && repNome.get(p.sales_rep_id)) || ""}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  }, [pedidosDaVista, statusAtivo, passaPagamento, search, repNome]);

  const stats = useMemo(() => {
    const ativos = filtered.filter((p) => p.status === "em_producao" || p.status === "pronto");
    const emProducao = filtered.filter((p) => p.status === "em_producao").length;
    const prontos = filtered.filter((p) => p.status === "pronto").length;
    const entregues = filtered.filter((p) => p.status === "entregue").length;
    // Money still owed across non-cancelled orders that aren't fully paid.
    // Net of any discount given — the discount reduces what the client owes.
    // Boleto: conta só as parcelas ainda não pagas.
    const aReceber = filtered
      .filter((p) => p.status !== "cancelado" && p.payment_status !== "pago")
      .reduce((a, p) => a + (p.payment_status === "boleto" && p.boletos?.length
        ? p.boletos.filter((b) => !b.pago).reduce((s, b) => s + (Number(b.valor) || 0), 0)
        : Math.max(0, (p.total ?? 0) - (p.discount_amount ?? 0))), 0);
    const atrasados = ativos.filter(
      (p) => p.expected_delivery_at && new Date(p.expected_delivery_at).getTime() < Date.now()
    ).length;
    return { emProducao, prontos, entregues, aReceber, atrasados };
  }, [filtered]);

  // The tier price for a product: atacado substitutes the linha's special_price
  // (Preços tab), falling back to the product's own price if that linha has no
  // rate-card row yet. Varejo is always the product's own price.
  const tierUnitPrice = useCallback((product: StockProduct): number | null => {
    if (draft?.price_tier === "atacado") return pricingByLinha[product.linha ?? ""]?.special_price ?? product.price;
    return product.price;
  }, [draft?.price_tier, pricingByLinha]);

  // The price actually charged for a line: the manual per-item override when set,
  // otherwise the tier price. Single source of truth for the total, the row UI
  // and what gets saved onto pedido_items.
  const effectiveUnitPrice = useCallback((item: OrderItem, product: StockProduct): number | null => {
    if (item.unit_price != null && Number.isFinite(item.unit_price)) return item.unit_price;
    return tierUnitPrice(product);
  }, [tierUnitPrice]);

  const itemPricing = useMemo(() => {
    let total = 0;
    let cost = 0;
    let areaM2 = 0;
    let missingPrice = false;
    let missingCost = false;
    for (const item of items) {
      if (!item.product_id || !item.plates) continue;
      const product = stockProducts.find((p) => p.id === item.product_id);
      if (!product) continue;
      const unitPrice = effectiveUnitPrice(item, product);
      if (unitPrice == null) missingPrice = true;
      else total += unitPrice * item.plates;
      if (product.cost_price == null) missingCost = true;
      else cost += product.cost_price * item.plates;
      if (!product.sale_unit || /placa/i.test(product.sale_unit)) areaM2 += item.plates * panelAreaM2(product);
    }
    return { total, cost, areaM2, grossProfit: total - cost, missingPrice, missingCost };
  }, [items, stockProducts, panelAreaM2, effectiveUnitPrice]);

  // Placas do pedido (itens vendidos por placa) → base das regras de pagamento.
  const orderPlates = useMemo(() => {
    let n = 0;
    for (const item of items) {
      if (!item.product_id || !item.plates) continue;
      const product = stockProducts.find((p) => p.id === item.product_id);
      if (!product || (product.sale_unit && !/placa/i.test(product.sale_unit))) continue;
      n += item.plates;
    }
    return n;
  }, [items, stockProducts]);
  const autoTerms = useMemo(() => autoPaymentTerms(orderPlates, orcCfg, draft?.payment_methods ?? ["Pix"]), [orderPlates, orcCfg, draft?.payment_methods]);
  // Linhas de condição tiradas ao desmarcar uma forma (voltam ao remarcar).
  const condMemo = useRef<{ desconto?: string; cartao?: string }>({});
  // Troca as formas de pagamento e leva a condição junto.
  function aplicarFormas(d: NonNullable<typeof draft>, methods: string[]) {
    const nextM = methods.length ? methods : ["Pix"];
    const novoAuto = autoPaymentTerms(orderPlates, orcCfg, nextM);
    const terms = d._isNew && !d._termsTouched && novoAuto
      ? novoAuto
      : ajustarCondicao(d.payment_terms ?? "", nextM, novoAuto, condMemo.current);
    setDraft({ ...d, payment_methods: nextM, payment_terms: terms });
  }

  // Value + estimated area follow the items live: whenever the quantity of
  // panels changes, the total and m² recompute automatically — no manual
  // "use this total" step.
  useEffect(() => {
    const hasValidItems = items.some((it) => it.product_id && it.plates > 0);
    if (!hasValidItems || itemPricing.total <= 0) return;
    setDraft((d) => {
      if (!d) return d;
      const total = itemPricing.total;
      const net = Math.max(0, total - (Math.max(0, Number(d.discount_amount) || 0)));
      return {
        ...d,
        total,
        area_m2: Math.round(itemPricing.areaM2 * 100) / 100,
        partner_commission_amount: moneyFromPct(Number(d.partner_commission_pct) || 0, net),
        sales_rep_commission_amount: moneyFromPct(Number(d.sales_rep_commission_pct) || 0, net),
        // Pedido novo: a condição acompanha a quantidade de placas até o admin
        // editar o texto à mão.
        ...(d._isNew && !d._termsTouched && autoTerms ? { payment_terms: autoTerms } : {}),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemPricing.total, itemPricing.areaM2, items, draft?.discount_amount, autoTerms]);

  // Reset to the first step whenever a different order opens (new vs an edit of
  // a specific id) — not on every keystroke, so the deps are stable identifiers.
  useEffect(() => {
    if (draft) {
      if (restoringEditor.current) { restoringEditor.current = false; return; }
      setFormStep(reviewAfterSave.current ? 4 : 1);
      reviewAfterSave.current = false;
      condMemo.current = {};
      // Seed the discount calculator from the stored R$ value (value mode).
      setDiscountMode("value");
      setDiscountRaw(draft.discount_amount ? String(draft.discount_amount) : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id, draft?._isNew]);

  // Gross = sum of line items. Net receivable = gross − discount. Commissions and
  // "valores a receber" are based on the NET (the discount reflects everywhere),
  // while `total` stays gross (Financeiro/documents subtract the discount
  // themselves). currentTotal is the commission base → net.
  const grossTotal = Math.max(0, Number(draft?.total) || 0);
  const discountAmount = Math.max(0, Number(draft?.discount_amount) || 0);
  const netTotal = Math.max(0, grossTotal - discountAmount);
  const currentTotal = netTotal;
  const selectedPartner = partners.find((p) => p.id === draft?.partner_id) ?? null;
  const selectedRep = salesReps.find((r) => r.id === draft?.sales_rep_id) ?? null;

  // ── Discount calculator ─────────────────────────────────────────────────────
  const round2 = (n: number) => Math.round(n * 100) / 100;
  // Resolve the typed value (in the active mode) to a R$ discount, clamped to
  // [0, gross]. percent = % of gross; value = R$ directly; final = gross − final.
  function resolveDiscount(raw: string, mode: "percent" | "value" | "final", gross: number): number {
    const n = Number(String(raw).replace(",", "."));
    if (!Number.isFinite(n) || n < 0) return 0;
    const d = mode === "percent" ? (gross * n) / 100 : mode === "final" ? gross - n : n;
    return Math.min(gross, Math.max(0, round2(d)));
  }
  function applyDiscountInput(raw: string) {
    setDiscountRaw(raw);
    const d = resolveDiscount(raw, discountMode, grossTotal);
    setDraft((cur) => (cur ? { ...cur, discount_amount: d } : cur));
  }
  function switchDiscountMode(mode: "percent" | "value" | "final") {
    // Convert the current R$ discount into the new mode's field representation.
    let raw = "";
    if (discountAmount > 0 && grossTotal > 0) {
      raw = mode === "percent"
        ? String(round2((discountAmount / grossTotal) * 100))
        : mode === "final"
          ? String(round2(grossTotal - discountAmount))
          : String(round2(discountAmount));
    } else if (mode === "final" && grossTotal > 0) {
      raw = String(round2(grossTotal));
    }
    setDiscountMode(mode);
    setDiscountRaw(raw);
  }
  const discountPct = grossTotal > 0 ? Math.round((discountAmount / grossTotal) * 1000) / 10 : 0;

  function moneyFromPct(pct: number, total = currentTotal) {
    return Math.round((Math.max(0, total) * Math.max(0, pct)) / 100);
  }

  function pctFromMoney(amount: number, total = currentTotal) {
    return total > 0 ? Math.round((Math.max(0, amount) / total) * 10_000) / 100 : 0;
  }

  /** Link de cadastro do arquiteto com cadastro pendente (gerado no pedido). */
  const [linkCadastro, setLinkCadastro] = useState<{ para: string; link?: string; texto: string; carregando?: boolean; erro?: string; copiado?: boolean } | null>(null);
  // Só vale para o parceiro para quem foi gerado (trocar de pedido/parceiro não mostra link alheio).
  const linkAtual = linkCadastro && linkCadastro.para === draft?.partner_id ? linkCadastro : null;

  /** Arquiteto que ainda não tem cadastro: entra só com o nome, como pendente. */
  async function cadastrarArquitetoPendente(nome: string) {
    const res = await fetch("/api/admin/parceiros/pendente", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: nome }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (res?.status === 409 && j?.partner_id) { setLinkCadastro(null); applyPartnerSelection(j.partner_id); return; }
    if (!res || !res.ok || !j?.partner) { alert(j?.error || "Não foi possível cadastrar o arquiteto."); return; }
    const novo = j.partner as PartnerOption;
    setPartners((cur) => [novo, ...cur]);
    applyPartnerSelection(novo.id, novo);
    setLinkCadastro({ para: novo.id, link: j.link, texto: j.whatsapp_text });
  }

  async function gerarLinkCadastro(p: PartnerOption) {
    setLinkCadastro({ para: p.id, texto: "", carregando: true });
    const res = await fetch(`/api/admin/parceiros/${p.id}/link-cadastro`, { method: "POST" }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (!res || !res.ok || !j?.link) { setLinkCadastro({ para: p.id, texto: "", erro: j?.error || "Não foi possível gerar o link." }); return; }
    setLinkCadastro({ para: p.id, link: j.link, texto: j.whatsapp_text });
  }

  function applyPartnerSelection(partnerId: string, recemCriado?: PartnerOption) {
    if (!draft) return;
    const partner = recemCriado ?? partners.find((p) => p.id === partnerId) ?? null;
    if (!partner) {
      setDraft({ ...draft, partner_id: null, partner_name: null, partner_commission_pct: 0, partner_commission_amount: 0 });
      return;
    }
    const linkedRep = partner.partner_sales_reps?.map((l) => l.sales_reps).find(Boolean) ?? null;
    const pct = partner.commission_type === "percentage" ? Number(partner.commission_value) || 0 : pctFromMoney(Number(partner.commission_value) || 0);
    const next: PedidoDraft = {
      ...draft,
      partner_id: partner.id,
      partner_name: partner.name,
      partner_commission_pct: pct,
      partner_commission_amount: partner.commission_type === "percentage" ? moneyFromPct(pct) : Number(partner.commission_value) || 0,
    };
    if (linkedRep && !draft.sales_rep_id) {
      const rep = salesReps.find((r) => r.id === linkedRep.id);
      const repPct = rep?.commission_type === "percentage" ? Number(rep.commission_value) || 0 : pctFromMoney(Number(rep?.commission_value) || 0);
      next.sales_rep_id = linkedRep.id;
      next.sales_rep_commission_pct = repPct;
      next.sales_rep_commission_amount = rep?.commission_type === "percentage" ? moneyFromPct(repPct) : Number(rep?.commission_value) || 0;
    }
    setDraft(next);
  }

  function applySalesRepSelection(repId: string) {
    if (!draft) return;
    const rep = salesReps.find((r) => r.id === repId) ?? null;
    if (!rep) {
      setDraft({ ...draft, sales_rep_id: null, sales_rep_commission_pct: 0, sales_rep_commission_amount: 0 });
      return;
    }
    const pct = rep.commission_type === "percentage" ? Number(rep.commission_value) || 0 : pctFromMoney(Number(rep.commission_value) || 0);
    setDraft({
      ...draft,
      sales_rep_id: rep.id,
      sales_rep_commission_pct: pct,
      sales_rep_commission_amount: rep.commission_type === "percentage" ? moneyFromPct(pct) : Number(rep.commission_value) || 0,
    });
  }

  // Frete sugerido para o CEP/bairro, ou null quando não deve mexer no valor:
  // a pessoa já digitou o frete, ou o pedido salvo tem um frete fora do padrão.
  function freteAuto(d: NonNullable<typeof draft>, cep: string, bairro?: string | null): number | null {
    if (freteManual) return null;
    const atual = Number(d.freight_amount) || 0;
    const sugerido = fretePedido({ cep, bairro }, freteZonas);
    const automaticos = new Set([0, FRETE_PADRAO, ...freteZonas.map((z) => Number(z.value) || 0), fretePedido({ bairro: "Ponta Negra" }).value]);
    if (!d._isNew) {
      // Pedido já salvo: só recalcula se o CEP mudou e o frete era automático.
      const salvo = String(pedidos.find((x) => x.id === d.id)?.client_zip ?? "").replace(/\D/g, "");
      if (salvo === cep || !automaticos.has(atual)) return null;
    }
    setFreteMotivo(sugerido.motivo);
    return sugerido.value;
  }

  async function lookupCep() {
    if (!draft) return;
    const cep = String(draft.client_zip ?? "").replace(/\D/g, "");
    if (cep.length !== 8) {
      setCepError("Digite um CEP com 8 números.");
      return;
    }
    setCepLoading(true);
    setCepError("");
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (!res.ok || data?.erro) {
        setCepError("CEP não encontrado.");
        return;
      }
      const frete = freteAuto(draft, cep, data.bairro);
      setDraft({
        ...draft,
        client_zip: cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
        client_address: data.logradouro || draft.client_address || "",
        client_address_complement: draft.client_address_complement || data.bairro || "",
        client_city: data.localidade || draft.client_city || "",
        client_state: data.uf || draft.client_state || "",
        ...(frete !== null ? { freight_amount: frete } : {}),
      });
    } catch {
      setCepError("Não foi possível buscar o CEP agora.");
    } finally {
      setCepLoading(false);
    }
  }

  // Busca o CNPJ na BrasilAPI (dados públicos da Receita) e preenche nome,
  // endereço e cidade — como a busca de CEP. E-mail e telefone só entram se
  // estiverem vazios, para não trocar o contato da pessoa pelo da empresa.
  async function lookupCnpj() {
    if (!draft) return;
    const cnpj = String(draft.client_document ?? "").replace(/\D/g, "");
    // CPF: não existe consulta pública de CPF — valida, formata e guarda.
    if (cnpj.length === 11) {
      if (!isValidCpf(cnpj)) {
        setCnpjMsg({ doc: draft.client_document ?? "", error: "CPF inválido. Confira os números." });
        return;
      }
      const cpf = cnpj.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
      setDraft((d) => d && { ...d, client_document: cpf });
      setCnpjMsg({ doc: cpf, info: "CPF válido e guardado no pedido. Não existe consulta pública de CPF: nome e endereço ficam como você preencher." });
      return;
    }
    if (cnpj.length !== 14) {
      setCnpjMsg({ doc: draft.client_document ?? "", error: "Digite um CPF (11 números) ou CNPJ (14 números)." });
      return;
    }
    setCnpjLoading(true);
    setCnpjMsg(null);
    // E-mail: a BrasilAPI não devolve; a publica.cnpj.ws traz o da Receita.
    // Busca em paralelo e, se falhar, segue sem e-mail.
    const emailPromise: Promise<string> = fetch(`https://publica.cnpj.ws/cnpj/${cnpj}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => String(j?.estabelecimento?.email ?? "").trim().toLowerCase())
      .catch(() => "");
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.cnpj) {
        setCnpjMsg({ doc: draft.client_document ?? "", error: res.status === 404 ? "CNPJ não encontrado." : "Não foi possível buscar o CNPJ agora." });
        return;
      }
      const street = [data.descricao_tipo_de_logradouro, data.logradouro].filter(Boolean).join(" ");
      const address = [street, data.numero].filter(Boolean).join(", ");
      const complement = [data.complemento, data.bairro].map((x: unknown) => String(x ?? "").trim()).filter(Boolean).join(" · ");
      const zip = String(data.cep ?? "").replace(/\D/g, "");
      const phone = String(data.ddd_telefone_1 ?? "").replace(/\D/g, "");
      const phoneFmt = /^[1-9]\d{9,10}$/.test(phone) ? phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3") : "";
      const formatted = cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
      const receitaEmail = (await emailPromise) || (data.email ? String(data.email).toLowerCase() : "");
      const freteCnpj = zip.length === 8 ? freteAuto(draft, zip, data.bairro) : null;
      // Atualização funcional: não perde o que foi digitado durante a busca.
      setDraft((d) => d && {
        ...d,
        client_document: formatted,
        client_name: data.razao_social || d.client_name || "",
        client_email: d.client_email || receitaEmail || null,
        client_phone: d.client_phone || phoneFmt || null,
        client_zip: zip.length === 8 ? zip.replace(/^(\d{5})(\d{3})$/, "$1-$2") : d.client_zip ?? "",
        client_address: address || d.client_address || "",
        client_address_complement: complement || d.client_address_complement || "",
        client_city: data.municipio || d.client_city || "",
        client_state: data.uf || d.client_state || "",
        ...(freteCnpj !== null ? { freight_amount: freteCnpj } : {}),
      });
      setCepError("");
      const situacao = String(data.descricao_situacao_cadastral ?? "").toUpperCase();
      setCnpjMsg({
        doc: formatted,
        error: situacao && situacao !== "ATIVA" ? `Atenção: CNPJ com situação ${situacao} na Receita.` : undefined,
        info: [
          "Dados preenchidos.",
          data.nome_fantasia ? `Nome fantasia: ${data.nome_fantasia}.` : "",
          receitaEmail && !draft.client_email ? "E-mail da Receita (às vezes é o do contador, confira)." : "",
        ].filter(Boolean).join(" "),
      });
    } catch {
      setCnpjMsg({ doc: draft.client_document ?? "", error: "Não foi possível buscar o CNPJ agora." });
    } finally {
      setCnpjLoading(false);
    }
  }

  function openDocument(id: string, tipo: "orcamento" | "pedido" | "nota" | "recibo" | "termo") {
    window.open(`/admin/pedidos/${id}/documento?tipo=${tipo}`, "_blank", "noopener,noreferrer");
  }
  async function previewDraftDocument(tipo: "orcamento" | "pedido" | "nota") {
    if (!draft?.id || saving || sendDoc.busy) return;
    if (!itemsReady || hasIncompleteItems || hasInvalidRooms || itemPricing.missingPrice) { setFormStep(2); return; }
    const preview = window.open("about:blank", "_blank");
    if (preview) preview.opener = null;
    setSaving(true);
    try {
      const { payload, cleanItems } = buildDraftPayload(draft);
      if (!await patchPedido(draft.id, { ...payload, items: cleanItems })) { preview?.close(); return; }
      const url = `/admin/pedidos/${draft.id}/documento?tipo=${tipo}`;
      if (preview) preview.location.href = url;
      else openDocument(draft.id, tipo);
    } finally { setSaving(false); }
  }

  async function openQuoteImport() {
    setQuoteImportOpen(true);
    setQuoteImportLoading(true);
    setQuoteImportError("");
    try {
      const [usesRes, clientsRes] = await Promise.all([fetch("/api/coupons/use"), fetch("/api/admin/clients")]);
      const uses = usesRes.ok ? await usesRes.json().catch(() => []) : [];
      const clients = clientsRes.ok ? await clientsRes.json().catch(() => []) : [];
      const seenCouponUseIds = new Set<string>();

      const fromUses: QuoteOption[] = Array.isArray(uses)
        ? uses.map((u: Record<string, unknown>) => {
            const couponCode = typeof u.coupon_code === "string" ? u.coupon_code : null;
            const partner = couponCode ? partners.find((p) => p.coupon_code === couponCode) : null;
            const id = String(u.id ?? "");
            if (id) seenCouponUseIds.add(id);
            return {
              id: `coupon:${id}`,
              source: "coupon",
              client_name: String(u.architect_name || u.client_name || "Cliente"),
              client_email: typeof u.client_email === "string" ? u.client_email : null,
              client_phone: typeof u.client_phone === "string" ? u.client_phone : null,
              space: typeof u.space === "string" ? u.space : null,
              product_name: typeof u.product_name === "string" ? u.product_name : null,
              product_code: typeof u.product_code === "string" ? u.product_code : null,
              area_m2: u.area_m2 == null ? null : Number(u.area_m2),
              plates: u.plates == null ? null : Number(u.plates),
              total: u.material_discounted == null && u.material_total == null ? null : Number(u.material_discounted ?? u.material_total),
              coupon_code: couponCode,
              partner_name: partner?.name ?? (typeof u.partner_name === "string" ? u.partner_name : null),
              coupon_use_id: id || null,
              sales_rep_referral_code: typeof u.sales_rep_referral_code === "string" ? u.sales_rep_referral_code : null,
              created_at: String(u.created_at ?? new Date().toISOString()),
            };
          })
        : [];

      const fromClients: QuoteOption[] = Array.isArray(clients)
        ? clients
            .filter((c: Record<string, unknown>) => {
              const couponUseId = typeof c.coupon_use_id === "string" ? c.coupon_use_id : null;
              return !couponUseId || !seenCouponUseIds.has(couponUseId);
            })
            .map((c: Record<string, unknown>) => ({
              id: `client:${String(c.id ?? "")}`,
              source: "client",
              client_name: String(c.client_name || "Cliente"),
              client_email: typeof c.client_email === "string" ? c.client_email : null,
              client_phone: typeof c.client_phone === "string" ? c.client_phone : null,
              space: typeof c.space === "string" ? c.space : null,
              product_name: typeof c.model === "string" ? c.model : null,
              product_code: null,
              area_m2: c.area_m2 == null ? null : Number(c.area_m2),
              plates: c.plates == null ? null : Number(c.plates),
              total: c.total == null ? null : Number(c.total),
              coupon_code: null,
              partner_name: typeof c.partner_name === "string" ? c.partner_name : null,
              coupon_use_id: typeof c.coupon_use_id === "string" ? c.coupon_use_id : null,
              sales_rep_referral_code: null,
              created_at: String(c.created_at ?? new Date().toISOString()),
            }))
        : [];

      setQuoteOptions([...fromUses, ...fromClients].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    } catch (e) {
      setQuoteImportError(e instanceof Error ? e.message : "Não foi possível carregar os orçamentos.");
    } finally {
      setQuoteImportLoading(false);
    }
  }

  function startDraftFromQuote(q: QuoteOption) {
    const partner =
      (q.coupon_code ? partners.find((p) => p.coupon_code === q.coupon_code) : null) ??
      (q.partner_name ? partners.find((p) => p.name === q.partner_name) : null) ??
      null;
    const linkedRep = partner?.partner_sales_reps?.map((l) => l.sales_reps).find(Boolean) ?? null;
    const salesRep =
      (q.sales_rep_referral_code ? salesReps.find((r) => r.referral_code === q.sales_rep_referral_code) : null) ??
      (linkedRep ? salesReps.find((r) => r.id === linkedRep.id) : null) ??
      null;
    // Quote product names often carry the code baked in, e.g. "Louro Freijó
    // (ORB-004)" — comparing that whole string against the stock product's
    // bare name ("Louro Freijó") always failed, silently leaving the items
    // list empty even when the model clearly exists in stock. Strip a
    // trailing "(CODE)" before comparing, and also try the code it contains.
    const norm = (s: string) => s.trim().toLowerCase();
    const parenCode = q.product_name?.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() ?? null;
    const nameOnly = q.product_name?.replace(/\s*\([^)]*\)\s*$/, "").trim() || null;
    const product =
      (q.product_code ? stockProducts.find((p) => p.code && norm(p.code) === norm(q.product_code!)) : null) ??
      (parenCode ? stockProducts.find((p) => p.code && norm(p.code) === norm(parenCode)) : null) ??
      (nameOnly ? stockProducts.find((p) => norm(p.name) === norm(nameOnly)) : null) ??
      (q.product_name ? stockProducts.find((p) => norm(p.name) === norm(q.product_name!)) : null) ??
      null;
    const total = q.total ?? null;
    const partnerPct = partner?.commission_type === "percentage" ? Number(partner.commission_value) || 0 : pctFromMoney(Number(partner?.commission_value) || 0, Number(total) || 0);
    const repPct = salesRep?.commission_type === "percentage" ? Number(salesRep.commission_value) || 0 : pctFromMoney(Number(salesRep?.commission_value) || 0, Number(total) || 0);

    // Plates: trust the quote's own count when it has one; otherwise derive it
    // from the imported area so a 206 m² quote doesn't silently become "1
    // placa" just because the original quote never recorded a plate count.
    // Match a stock product from a free-text name/code (handles "Nome (CODE)").
    const matchProduct = (name?: string | null, code?: string | null): StockProduct | null => {
      const pc = code?.trim() || name?.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() || null;
      const nm = name?.replace(/\s*\([^)]*\)\s*$/, "").trim() || null;
      return (
        (pc ? stockProducts.find((p) => p.code && norm(p.code) === norm(pc)) : null) ??
        (nm ? stockProducts.find((p) => norm(p.name) === norm(nm)) : null) ??
        (name ? stockProducts.find((p) => norm(p.name) === norm(name)) : null) ??
        null
      );
    };
    const platesFor = (plates?: number | null, prod?: StockProduct | null, area?: number | null) =>
      plates && plates > 0
        ? Math.max(1, Math.round(plates))
        : (prod && area && area > 0 ? Math.max(1, Math.ceil(area / panelAreaM2(prod))) : 1);

    // Multi-ambiente quote → one line item per ambiente (model + placas).
    const breakdown = (q.space_breakdown ?? []).filter((b) => b && (b.productName || (b.plates ?? 0) > 0));
    const seededItems: OrderItem[] = breakdown.length > 0
      ? breakdown.map((b) => {
          const prod = matchProduct(b.productName, b.productCode ?? null);
          return { product_id: prod?.id ?? "", plates: platesFor(b.plates, prod, b.area_m2), space: b.spaceName || "Ambiente 1" };
        })
      // Single-ambiente (or no breakdown): keep the plate count from the quote
      // even when the model didn't match, so it never silently resets to 1.
      : [{ product_id: product?.id ?? "", plates: platesFor(q.plates, product, q.area_m2) }];
    setItems(seededItems);
    setItemsReady(true);
    setFreteManual(false);
    setFreteMotivo("padrão (sem CEP)");
    setDraft({
      _isNew: true,
      client_name: q.client_name,
      client_email: q.client_email,
      client_phone: q.client_phone,
      partner_id: partner?.id ?? null,
      partner_name: partner?.name ?? q.partner_name,
      sales_rep_id: salesRep?.id ?? null,
      space: q.space,
      product_name: q.product_name,
      area_m2: q.area_m2,
      total,
      status: "em_producao",
      payment_status: "pendente",
      payment_methods: DEFAULT_PAYMENT_METHODS,
      payment_terms: DEFAULT_PAYMENT_TERMS,
      freight_amount: FRETE_PADRAO,
      freight_is_revenue: false,
      other_costs: [],
      quote_valid_until: plusDays(QUOTE_VALIDITY_DAYS),
      price_tier: "varejo",
      // Leave document_notes UNSET — the documento page already falls back to
      // the legal boilerplate for Pedido/Nota on its own; pre-seeding it here
      // baked the boilerplate into every order's actual saved data, which
      // defeated the per-document-type suppression on Orçamento (it was never
      // "empty", just full of legal text from the moment the order was made).
      coupon_use_id: q.coupon_use_id,
      partner_commission_pct: partnerPct,
      partner_commission_amount: partner?.commission_type === "fixed" ? Number(partner.commission_value) || 0 : moneyFromPct(partnerPct, Number(total) || 0),
      sales_rep_commission_pct: repPct,
      sales_rep_commission_amount: salesRep?.commission_type === "fixed" ? Number(salesRep.commission_value) || 0 : moneyFromPct(repPct, Number(total) || 0),
    });
    setQuoteImportOpen(false);
  }

  // Same idea as startDraftFromQuote, but seeded from a won LEAD instead of a
  // quote — the "Converter em Pedido" action. A lead carries no area/plate
  // count the way a quote does, so we seed one row (matched product if found)
  // with a single plate; the admin fills in the real quantity once known.
  function startDraftFromLead(lead: Lead) {
    const partner =
      (lead.partner_id ? partners.find((p) => p.id === lead.partner_id) : null) ??
      (lead.partner_name ? partners.find((p) => p.name === lead.partner_name) : null) ??
      null;
    const linkedRep = partner?.partner_sales_reps?.map((l) => l.sales_reps).find(Boolean) ?? null;
    const salesRep = linkedRep ? salesReps.find((r) => r.id === linkedRep.id) ?? null : null;

    const norm = (s: string) => s.trim().toLowerCase();
    const parenCode = lead.product_name?.match(/\(([^)]+)\)\s*$/)?.[1]?.trim() ?? null;
    const nameOnly = lead.product_name?.replace(/\s*\([^)]*\)\s*$/, "").trim() || null;
    const product =
      (parenCode ? stockProducts.find((p) => p.code && norm(p.code) === norm(parenCode)) : null) ??
      (nameOnly ? stockProducts.find((p) => norm(p.name) === norm(nameOnly)) : null) ??
      (lead.product_name ? stockProducts.find((p) => norm(p.name) === norm(lead.product_name!)) : null) ??
      null;

    const total = lead.estimated_value ?? null;
    const partnerPct = partner?.commission_type === "percentage" ? Number(partner.commission_value) || 0 : pctFromMoney(Number(partner?.commission_value) || 0, Number(total) || 0);
    const repPct = salesRep?.commission_type === "percentage" ? Number(salesRep.commission_value) || 0 : pctFromMoney(Number(salesRep?.commission_value) || 0, Number(total) || 0);

    setItems([{ product_id: product?.id ?? "", plates: 1 }]);
    setItemsReady(true);
    setFreteManual(false);
    setFreteMotivo("padrão (sem CEP)");
    setDraft({
      _isNew: true,
      lead_id: lead.id,
      client_name: lead.name,
      client_email: lead.email,
      client_phone: lead.phone,
      partner_id: partner?.id ?? null,
      partner_name: partner?.name ?? lead.partner_name,
      sales_rep_id: salesRep?.id ?? null,
      space: lead.space,
      product_name: lead.product_name,
      total,
      status: "em_producao",
      payment_status: "pendente",
      payment_methods: DEFAULT_PAYMENT_METHODS,
      payment_terms: DEFAULT_PAYMENT_TERMS,
      freight_amount: FRETE_PADRAO,
      freight_is_revenue: false,
      other_costs: [],
      quote_valid_until: plusDays(QUOTE_VALIDITY_DAYS),
      price_tier: "varejo",
      partner_commission_pct: partnerPct,
      partner_commission_amount: partner?.commission_type === "fixed" ? Number(partner.commission_value) || 0 : moneyFromPct(partnerPct, Number(total) || 0),
      sales_rep_commission_pct: repPct,
      sales_rep_commission_amount: salesRep?.commission_type === "fixed" ? Number(salesRep.commission_value) || 0 : moneyFromPct(repPct, Number(total) || 0),
    });
  }

  // Pedido novo em branco; com `cliente`, já vem com os dados de quem está comprando de novo.
  function novoPedido(cliente?: Cliente) {
    setItems([{ product_id: "", plates: 1, space: "Ambiente 1" }]);
    setItemsReady(true);
    setFreteManual(false);
    setFreteMotivo("padrão (sem CEP)");
    const base: PedidoDraft = { _isNew: true, status: "em_producao", payment_status: "pendente", payment_methods: DEFAULT_PAYMENT_METHODS, payment_terms: DEFAULT_PAYMENT_TERMS, freight_amount: FRETE_PADRAO, freight_is_revenue: false, other_costs: [], quote_valid_until: plusDays(QUOTE_VALIDITY_DAYS), price_tier: "varejo" };
    if (!cliente) { setDraft(base); return; }
    const dados = dadosDoCliente(cliente);
    // Pedido novo: o frete segue o CEP/bairro guardado do cliente.
    const frete = fretePedido({ cep: dados.client_zip, bairro: dados.client_address_complement }, freteZonas);
    setFreteMotivo(frete.motivo);
    setDraft({ ...base, ...dados, freight_amount: frete.value });
  }

  // Opens the edit modal for an existing pedido, fetching its current line
  // items (model + plate qty) so the quantity editor is pre-filled instead of
  // starting empty — without this, editing an order never showed its items.
  const openEdit = useCallback(async (p: Pedido) => {
    setItems([]);
    setItemsReady(false);
    setAreaCalcOpen({});
    setAreaCalcValue({});
    setFreteManual(false);
    setFreteMotivo(null);
    setDraft({ ...p });
    try {
      const res = await fetch(`/api/admin/pedidos/${p.id}`);
      if (!res.ok) return; // itemsReady stays false — save() won't touch items
      const full = await res.json().catch(() => null);
      const rows = Array.isArray(full?.items) ? full.items : [];
      const mapped: OrderItem[] = rows
        .filter((it: { product_id?: string; plates?: number }) => it.product_id && Number(it.plates) > 0)
        .map((it: { product_id?: string; plates?: number; unit_price?: number | null; space?: string | null; expected_delivery_month?: string | null }) => ({
          product_id: it.product_id as string,
          plates: Math.round(Number(it.plates)),
          unit_price: it.unit_price == null ? null : Number(it.unit_price),
          space: it.space || p.space || "Ambiente 1",
          expected_delivery_month: it.expected_delivery_month ?? null,
        }));
      // No real items yet (a legacy order created via the old Área/Total
      // fields) — still seed one blank row so the quantity editor is visible
      // and usable right away, instead of hiding behind "+ Adicionar modelo"
      // with the old freeform boxes left looking unchanged.
      setLegacyOrderId(mapped.length === 0 ? p.id : null);
      setItems(mapped.length > 0 ? mapped : [{ product_id: "", plates: 1, space: p.space || "Ambiente 1" }]);
      setItemsReady(true); // authoritative now, even if mapped is empty
    } catch { /* itemsReady stays false — best-effort, save() won't touch items */ }
    // stockProducts in deps: this closure reads it for the blank-row fallback
    // above — without it, the check would always see the empty initial array
    // from before the /api/admin/stock fetch resolved.
  }, [stockProducts]);

  // Duplicar: cria na hora um pedido NOVO com cliente, itens e condições
  // comerciais do original e abre a cópia para ajustes. Antes só abria um
  // formulário "Novo pedido" que ainda precisava passar pelos 4 passos — e
  // parecia que nada tinha acontecido. Zera o que é da vida daquele pedido:
  // status, pagamento, boletos, entrega, cupom e vínculo com lead.
  const [duplicandoId, setDuplicandoId] = useState<string | null>(null);
  async function duplicarPedido(p: Pedido) {
    if (duplicandoId) return;
    if (!window.confirm(`Duplicar o pedido de ${p.client_name}? Uma cópia nova será criada com os mesmos itens.`)) return;
    setDuplicandoId(p.id);
    try {
      const res = await fetch(`/api/admin/pedidos/${p.id}`);
      const full = res.ok ? await res.json().catch(() => null) : null;
      const rows = Array.isArray(full?.items) ? full.items : [];
      const itens = rows
        .filter((it: { product_id?: string; plates?: number }) => it.product_id && Number(it.plates) > 0)
        .map((it: { product_id?: string; plates?: number; unit_price?: number | null; space?: string | null; expected_delivery_month?: string | null }) => ({
          product_id: it.product_id as string,
          plates: Math.round(Number(it.plates)),
          unit_price: it.unit_price == null ? null : Number(it.unit_price),
          space: it.space ?? p.space ?? null,
          expected_delivery_month: it.expected_delivery_month ?? null,
        }));
      const base: PedidoDraft = { ...(full ?? p) };
      const { payload } = buildDraftPayload({
        ...base,
        status: "em_producao",
        payment_status: "pendente",
        boletos: null,
        expected_delivery_at: null,
        quote_valid_until: plusDays(QUOTE_VALIDITY_DAYS),
        coupon_use_id: null,
        lead_id: null,
      });
      const criar = await fetch("/api/admin/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, items: itens }),
      });
      const created = await criar.json().catch(() => null);
      if (!criar.ok || !created?.id) {
        alert(`Não foi possível duplicar: ${created?.error ?? criar.status}`);
        return;
      }
      setPedidos((prev) => [created as Pedido, ...prev]);
      openEdit(created as Pedido);
    } catch {
      alert("Não foi possível duplicar agora. Verifique a conexão e tente de novo.");
    } finally {
      setDuplicandoId(null);
    }
  }

  /** Seletor de pagamento do cartão: "Boleto" abre a janela das parcelas. */
  function mudarPagamento(p: Pedido, v: PaymentStatus) {
    if (v === "boleto") {
      const total = Math.max(0, (p.total ?? 0) - (p.discount_amount ?? 0));
      setBoletoDraft(p.boletos?.length ? p.boletos : gerarBoletos(1, plusDays(30).slice(0, 10), total));
      setBoletoPedido(p);
      return;
    }
    patchPedido(p.id, { payment_status: v });
  }

  function salvarBoletos() {
    if (!boletoPedido) return;
    // Todas pagas → o pedido vira "Pago" (as parcelas ficam guardadas).
    const todasPagas = boletoDraft.length > 0 && boletoDraft.every((b) => b.pago);
    patchPedido(boletoPedido.id, { payment_status: todasPagas ? "pago" : "boleto", boletos: boletoDraft });
    setBoletoPedido(null);
  }

  // ── Mutations ────────────────────────────────────────────────────────────────
  async function patchPedido(id: string, patch: Partial<Pedido> & { items?: OrderItem[] }) {
    // optimistic
    setPedidos((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    try {
      const res = await fetch(`/api/admin/pedidos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        alert(j?.error || `Não foi possível salvar o pedido (HTTP ${res.status}).`);
        await fetchPedidos(); // revert to server truth
        return false;
      } else {
        const updated = await res.json().catch(() => null);
        if (updated && typeof updated === "object" && "id" in updated) {
          setPedidos((prev) => prev.map((p) => (p.id === id ? (updated as Pedido) : p)));
        }
      }
      return true;
    } catch {
      await fetchPedidos();
      alert("Não foi possível salvar o pedido. Confira a conexão e tente novamente.");
      return false;
    }
  }

  async function deletePedido(id: string) {
    if (!confirm("Excluir este pedido permanentemente? Esta ação não pode ser desfeita.")) return;
    const res = await fetch(`/api/admin/pedidos/${id}`, { method: "DELETE" });
    if (res.ok) setPedidos((prev) => prev.filter((p) => p.id !== id));
    else await fetchPedidos();
  }

  // Re-send the document to the client — for when the admin changes the client's
  // name/WhatsApp/e-mail and wants to push the updated link again, without walking
  // through the whole review/send step. Uses the saved order data.
  const [resendingId, setResendingId] = useState<string | null>(null);
  // "Pendente de entrega" pede a data do lembrete (vira um evento na Agenda).
  const [entregaPedido, setEntregaPedido] = useState<Pedido | null>(null);
  const [entregaData, setEntregaData] = useState("");
  function mudarStatus(p: Pedido, status: PedidoStatus) {
    if (status === "pendente_entrega") {
      setEntregaData(p.expected_delivery_at ? toDateInput(p.expected_delivery_at) : plusDays(1));
      setEntregaPedido(p);
      return;
    }
    patchPedido(p.id, { status });
  }
  // Volta um cancelado para a produção; a API refaz estoque e comissões na troca de status.
  function reativarPedido(p: Pedido) {
    if (!window.confirm(`Reativar o pedido de ${p.client_name}? Ele volta para Em produção.`)) return;
    patchPedido(p.id, { status: "em_producao" });
  }
  function salvarEntrega() {
    if (!entregaPedido || !entregaData) return;
    // 9h de Manaus no dia escolhido.
    patchPedido(entregaPedido.id, { status: "pendente_entrega", expected_delivery_at: new Date(`${entregaData}T09:00:00-04:00`).toISOString() });
    setEntregaPedido(null);
  }
  // Janela de boletos aberta a partir do seletor de pagamento do cartão.
  const [boletoPedido, setBoletoPedido] = useState<Pedido | null>(null);
  const [boletoDraft, setBoletoDraft] = useState<Boleto[]>([]);
  // Re-send by the explicitly chosen channel(s). Shows the exact destination
  // (number/e-mail) in the confirm so a wrong/edited number is caught before it
  // goes out. Uses the SAVED order data — save the editor first if you changed it.
  async function resendToClient(p: Pedido, channels: Array<"whatsapp" | "email">) {
    const wantsWa = channels.includes("whatsapp");
    const wantsEmail = channels.includes("email");
    if (wantsWa && !p.client_phone) { alert("Este pedido não tem WhatsApp do cliente."); return; }
    if (wantsEmail && !p.client_email) { alert("Este pedido não tem e-mail do cliente."); return; }
    const tipo = p.status === "entregue" ? "nota" : "orcamento";
    const dest = [wantsWa ? `WhatsApp ${p.client_phone}` : null, wantsEmail ? `e-mail ${p.client_email}` : null].filter(Boolean).join(" e ");
    if (!confirm(`Reenviar o documento ao cliente por ${dest}?\n\nConfira se o número/e-mail está correto.`)) return;
    setResendingId(p.id);
    const done: string[] = [];
    const post = (channel: "whatsapp" | "email") =>
      fetch(`/api/admin/pedidos/${p.id}/send-document`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel, tipo }) });
    try {
      if (wantsWa) { const r = await post("whatsapp"); done.push(r.ok ? "WhatsApp ✓" : `WhatsApp: ${(await r.json().catch(() => ({}))).error ?? r.status}`); }
      if (wantsEmail) { const r = await post("email"); done.push(r.ok ? "E-mail ✓" : `E-mail: ${(await r.json().catch(() => ({}))).error ?? r.status}`); }
      alert(`Reenvio: ${done.join(" · ")}`);
    } catch { alert("Falha ao reenviar."); }
    setResendingId(null);
  }

  // Step 4 "Enviar ao cliente": choose the document + channels, then fire them.
  // ONE action → ONE communication per channel: the document link on WhatsApp
  // and/or the formal PDF by e-mail. Deliberately does NOT enrol the client in
  // the website simulador flow (/api/client-email-sequences) — that endpoint
  // fires "Recebemos sua simulação" + product-education + CTA messages and owner
  // alerts, which flooded the client's chat with 3–4 messages for a single send.
  type SendDocType = "orcamento" | "pedido" | "nota";
  const [sendDoc, setSendDoc] = useState<{ tipo: SendDocType; email: boolean; whatsapp: boolean; busy: boolean; done: string | null }>(
    { tipo: "orcamento", email: true, whatsapp: true, busy: false, done: null }
  );

  async function sendToClient() {
    if (!draft?.id) return;
    if (!draft.client_name?.trim()) { alert("Informe o nome do cliente antes de enviar."); return; }
    if (!itemsReady || hasIncompleteItems || hasInvalidRooms || itemPricing.missingPrice) { setFormStep(2); return; }
    setSendDoc((s) => ({ ...s, busy: true, done: null }));
    const results: string[] = [];
    const post = (url: string, payload: unknown) =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    try {
      // Persist the current form (contact, totals, items) FIRST so the server
      // sends to exactly the name/WhatsApp/e-mail shown on screen — otherwise a
      // just-edited but unsaved number would be ignored and the document would
      // go to the previously saved number. Keeps the editor open.
      const { payload, cleanItems } = buildDraftPayload(draft);
      const saved = await patchPedido(draft.id, itemsReady ? { ...payload, items: cleanItems } : payload);
      if (!saved) { setSendDoc((s) => ({ ...s, busy: false, done: "Envio interrompido. Salve as alterações antes de enviar." })); return; }
      if (sendDoc.email) {
        const r = await post(`/api/admin/pedidos/${draft.id}/send-document`, { channel: "email", tipo: sendDoc.tipo });
        results.push(r.ok ? "E-mail enviado ✓" : `E-mail: ${(await r.json().catch(() => ({}))).error ?? r.status}`);
      }
      if (sendDoc.whatsapp) {
        const r = await post(`/api/admin/pedidos/${draft.id}/send-document`, { channel: "whatsapp", tipo: sendDoc.tipo });
        results.push(r.ok ? "WhatsApp enviado ✓" : `WhatsApp: ${(await r.json().catch(() => ({}))).error ?? r.status}`);
      }
      setSendDoc((s) => ({ ...s, busy: false, done: results.join(" · ") || "Nada selecionado." }));
    } catch {
      setSendDoc((s) => ({ ...s, busy: false, done: "Falha ao enviar." }));
    }
  }

  // Build the PATCH/POST payload + line-item snapshot from the current draft +
  // items state. Shared by saveDraft (which then closes the editor) and
  // sendToClient (which persists WITHOUT closing, so the server sends to exactly
  // the client name/number/e-mail and totals shown on screen).
  function buildDraftPayload(d: NonNullable<typeof draft>) {
    const payload = {
      client_name: d.client_name?.trim(),
      client_email: d.client_email ?? null,
      client_phone: d.client_phone ?? null,
      partner_id: d.partner_id ?? null,
      sales_rep_id: d.sales_rep_id ?? null,
      partner_name: d.partner_name ?? null,
      space: draft && d.id === draft.id && items.some((it) => it.product_id) ? [...new Set(roomGroups.map((g) => g.name.trim()))].join(", ") : d.space ?? null,
      product_name: d.product_name ?? null,
      area_m2: d.area_m2 ?? null,
      total: d.total ?? null,
      status: d.status ?? "em_producao",
      payment_status: d.payment_status ?? "pendente",
      boletos: d.payment_status === "boleto" || d.boletos?.length ? d.boletos ?? null : null,
      notes: d.notes ?? null,
      expected_delivery_at: d.expected_delivery_at ?? null,
      client_document: d.client_document ?? null,
      client_zip: d.client_zip ?? null,
      client_address: d.client_address ?? null,
      client_address_complement: d.client_address_complement ?? null,
      client_city: d.client_city ?? null,
      client_state: d.client_state ?? null,
      discount_amount: d.discount_amount ?? 0,
      freight_amount: d.freight_amount ?? 0,
      freight_is_revenue: d.freight_is_revenue === true,
      other_costs: cleanDraftOtherCosts(d.other_costs),
      payment_methods: d.payment_methods?.length ? d.payment_methods : ["Pix"],
      payment_terms: d.payment_terms ?? null,
      quote_valid_until: d.quote_valid_until ?? null,
      warranty_terms: d.warranty_terms ?? null,
      document_notes: d.document_notes ?? null,
      show_legal_terms: d.show_legal_terms !== false,
      partner_commission_pct: d.partner_commission_pct ?? 0,
      partner_commission_amount: d.partner_commission_amount ?? moneyFromPct(Number(d.partner_commission_pct) || 0),
      sales_rep_commission_pct: d.sales_rep_commission_pct ?? 0,
      sales_rep_commission_amount: d.sales_rep_commission_amount ?? moneyFromPct(Number(d.sales_rep_commission_pct) || 0),
      coupon_use_id: d.coupon_use_id ?? null,
      lead_id: d.lead_id ?? null,
      price_tier: (d.price_tier === "atacado" ? "atacado" : "varejo") as "varejo" | "atacado",
    };
    // Snapshot the price actually charged per line (tier price or manual
    // override) so the saved pedido_items match the total shown here — the API
    // stores this unit_price instead of blindly re-reading the varejo price.
    const cleanItems = items
      .filter((it) => it.product_id && it.plates > 0)
      .map((it) => {
        const prod = stockProducts.find((p) => p.id === it.product_id);
        const eff = prod ? effectiveUnitPrice(it, prod) : (it.unit_price ?? null);
        return { product_id: it.product_id, plates: it.plates, unit_price: eff, space: (it.space ?? (d.space || "Ambiente 1")).trim(), expected_delivery_month: it.expected_delivery_month ?? prod?.expected_delivery_month ?? null };
      });
    return { payload, cleanItems };
  }

  async function saveDraft() {
    if (!draft || !draft.client_name?.trim()) return;
    if (itemsReady && (hasIncompleteItems || hasInvalidRooms || itemPricing.missingPrice || (draft._isNew && items.length === 0))) {
      setFormStep(2); return;
    }
    setSaving(true);
    const { payload, cleanItems } = buildDraftPayload(draft);
    try {
      if (draft._isNew) {
        const res = await fetch("/api/admin/pedidos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, items: cleanItems }),
        });
        if (res.ok) {
          const created = await res.json();
          setPedidos((prev) => [created as Pedido, ...prev]);
          if (draft._autosaveId) autosave.clear(draft._autosaveId);
          reviewAfterSave.current = true;
          setDraft({ ...draft, ...created, _isNew: false, _autosaveId: crypto.randomUUID() });
          setFormStep(4);
        } else {
          const d = await res.json().catch(() => null);
          alert(`Erro ao salvar: ${d?.error ?? res.status}`);
        }
      } else if (draft.id) {
        if (await patchPedido(draft.id, itemsReady ? { ...payload, items: cleanItems } : payload)) {
          if (draft._autosaveId) autosave.clear(draft._autosaveId);
          setDraft(null);
        }
      }
    } catch {
      alert("Não foi possível salvar o pedido. Confira a conexão e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const cnpjShown = draft && cnpjMsg && cnpjMsg.doc === (draft.client_document ?? "") ? cnpjMsg : null;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div>
      {!draft && autosave.recoverable.length > 0 && <aside className={editor.recovery} aria-label="Rascunhos salvos">
        <p>Seus rascunhos estão guardados.</p>
        {autosave.recoverable.map((record) => <div key={record.id}>
          <button type="button" onClick={() => restoreEditor(record)}>Continuar {String(record.content.draft.client_name || "novo pedido")}</button>
          <button type="button" aria-label={`Descartar rascunho de ${String(record.content.draft.client_name || "novo pedido")}`} onClick={() => { if (confirm("Descartar este rascunho? O pedido salvo, se existir, não será alterado.")) autosave.clear(record.id); }}>Descartar</button>
        </div>)}
      </aside>}
      {/* Header */}
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-serif text-[#0B1F45] text-xl font-normal">Pedidos / Produção</h2>
            {!loading && (
              <span className="bg-[#eef2f8] text-[#0B1F45] text-[10px] font-bold tracking-wider px-2 py-0.5">
                {vista === "clientes" ? clientesFiltrados.length : filtered.length}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowAi((v) => !v)}
              aria-pressed={showAi}
              className={`border text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 transition-colors ${showAi ? "bg-[#0B1F45] text-white border-[#0B1F45]" : "bg-white text-[#0B1F45] border-[#0B1F45] hover:bg-[#eef2f8]"}`}
            >
              Gerados pela IA{aiCount ? ` (${aiCount})` : ""}
            </button>
            <button
              onClick={openQuoteImport}
              className="border border-[#0B1F45] text-[#0B1F45] bg-white text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:bg-[#eef2f8] transition-colors"
            >
              Importar orçamento
            </button>
            <button
              onClick={() => novoPedido()}
              className="bg-[#0B1F45] text-white text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:bg-[#2347A0] transition-colors"
            >
              + Novo pedido
            </button>
          </div>
        </div>

        {/* Abas: pedidos em andamento, cancelados (com Reativar) e o cadastro de clientes. */}
        {/* Três colunas iguais: cabem nos 390 px do celular sem rolagem lateral. */}
        <div role="tablist" aria-label="Ver" className="grid grid-cols-3 sm:flex border-b border-[#e2e2e2]">
          {([
            ["andamento", "Em andamento", null],
            ["cancelados", "Cancelados", canceladosCount],
            ["clientes", "Clientes", clientes.length],
          ] as const).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={vista === key}
              onClick={() => setVista(key)}
              className={`-mb-px px-1 sm:px-4 py-2.5 text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.1em] uppercase font-bold border-b-2 whitespace-nowrap transition-colors ${
                vista === key ? "border-[#0B1F45] text-[#0B1F45]" : "border-transparent text-[#74777f] hover:text-[#0B1F45]"
              }`}
            >
              {label}
              {n !== null && <span className="ml-1 font-semibold text-[#b0b0b0]">{n}</span>}
            </button>
          ))}
        </div>

        {vista === "clientes" ? (
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Nome, telefone, e-mail ou CPF/CNPJ"
              value={buscaCliente}
              onChange={(e) => setBuscaCliente(e.target.value)}
              className="w-full sm:w-auto border border-[#e2e2e2] px-3 py-2 text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45] sm:min-w-[380px]"
            />
          </div>
        ) : (<>
        {/* Filtros: status do pedido e pagamento — todas as opções à vista. */}
        <div className="space-y-2">
          {([
            {
              titulo: "Status",
              valor: statusFilter as string,
              set: (k: string) => setStatusFilter(k as typeof statusFilter),
              contagem: statusCounts,
              opcoes: [["all", "Todos"], ["em_producao", "Em produção"], ["pronto", "Prontos"], ["pendente_entrega", "Pend. entrega"], ["entregue", "Entregues"]],
            },
            {
              titulo: "Pagamento",
              valor: payFilter as string,
              set: (k: string) => setPayFilter(k as typeof payFilter),
              contagem: payCounts,
              opcoes: [["all", "Todos"], ["a_receber", "A receber"], ["pago", "Pagos"], ["pendente", "Pendentes"], ["parcial", "Parciais"], ["boleto", "Boleto"]],
            },
          ]).filter((f) => vista === "andamento" || f.titulo !== "Status").map((f) => (
            <div key={f.titulo} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
              <span className="flex-shrink-0 sm:w-[92px] text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">{f.titulo}</span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2 min-w-0">
                {f.opcoes.map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => f.set(key)}
                    className={`px-3 sm:px-3.5 py-2 text-xs font-bold tracking-wide border transition-colors whitespace-nowrap ${
                      f.valor === key
                        ? "bg-[#0B1F45] text-white border-[#0B1F45]"
                        : "bg-white text-[#74777f] border-[#e2e2e2] hover:text-[#0B1F45]"
                    }`}
                  >
                    {label}
                    <span className="ml-1.5 opacity-70">{f.contagem[key] ?? 0}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {(statusAtivo !== "all" || payFilter !== "all") && (
            <button
              onClick={() => { setStatusFilter("all"); setPayFilter("all"); }}
              className="text-[11px] text-[#74777f] underline underline-offset-2 hover:text-[#0B1F45]"
            >
              Limpar filtros
            </button>
          )}
        </div>

        {/* Search */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            placeholder="Buscar por cliente, e-mail, telefone, produto…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-auto border border-[#e2e2e2] px-3 py-2 text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45] sm:min-w-[280px]"
          />
        </div>
        </>)}
      </div>

      {/* Stats */}
      {!loading && !error && vista === "andamento" && filtered.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {[
            { label: "Em produção", value: stats.emProducao, sub: "na oficina" },
            { label: "Prontos", value: stats.prontos, sub: "para entrega" },
            { label: "Entregues", value: stats.entregues, sub: "concluídos" },
            { label: "A receber", value: fmtBRL(stats.aReceber), sub: "não pagos" },
            { label: "Atrasados", value: stats.atrasados, sub: "prazo vencido" },
          ].map((s) => (
            <div key={s.label} className="bg-white border border-[#e2e2e2] px-4 py-3">
              <p className="text-[9px] tracking-[0.1em] uppercase font-bold text-[#74777f]">{s.label}</p>
              <p className="text-lg font-semibold text-[#0B1F45] mt-0.5 leading-none">{s.value}</p>
              <p className="text-[9px] text-[#b0b0b0] mt-0.5">{s.sub}</p>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-[#74777f] text-sm">Carregando...</p>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 px-6 py-8 text-center">
          <p className="text-red-800 text-sm font-semibold">Não foi possível carregar os pedidos</p>
          <p className="text-red-700 text-xs mt-1 break-words">{error}</p>
          <button
            onClick={fetchPedidos}
            className="mt-4 inline-block border border-red-300 text-red-800 px-4 py-2 text-[10px] tracking-[0.12em] uppercase font-bold hover:bg-red-100 transition-colors"
          >
            Tentar novamente
          </button>
        </div>
      ) : vista === "clientes" ? (
        clientesFiltrados.length === 0 ? (
          <div className="bg-white border border-[#e2e2e2] px-6 py-12 text-center">
            <p className="text-[#74777f] text-sm">
              {clientes.length === 0 ? "Nenhum cliente ainda. Cada pedido salvo já guarda o cliente aqui." : "Nenhum cliente encontrado."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {clientesFiltrados.map((c) => {
              const aberto = clienteAberto === c.chave;
              const contato = [telefoneLegivel(c.dados.client_phone), c.dados.client_email].filter(Boolean).join(" · ");
              const cidade = [c.dados.client_city, c.dados.client_state].filter(Boolean).join(" / ");
              return (
                <div key={c.chave} className="bg-white border border-[#e2e2e2]"
                  style={c.pedidos.some((p) => p.partner_name) ? { backgroundImage: FUNDO_ARQUITETO, borderColor: BORDA_ARQUITETO } : undefined}>
                  <button type="button" onClick={() => setClienteAberto(aberto ? null : c.chave)} aria-expanded={aberto}
                    className="w-full text-left p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="min-w-0 max-w-full">
                      <p className="font-semibold text-[#0B1F45] text-sm truncate">{c.nome}</p>
                      {contato && <p className="text-[11px] text-[#74777f] truncate">{contato}</p>}
                      {cidade && <p className="text-[10px] text-[#b0b0b0] mt-0.5 truncate">{cidade}</p>}
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p className="text-xs text-[#0B1F45] font-semibold">{c.quantidade} {c.quantidade === 1 ? "pedido" : "pedidos"} · {fmtBRL(c.totalGasto)}{c.cancelados > 0 && <span className="font-normal text-[#74777f]"> · {c.cancelados} {c.cancelados === 1 ? "cancelado" : "cancelados"}</span>}</p>
                      <p className="text-[10px] text-[#74777f] mt-0.5">Último pedido {fmtDate(c.ultimoPedidoEm)}</p>
                    </div>
                  </button>
                  {aberto && (
                    <div className="border-t border-[#e2e2e2] px-4 pb-4 pt-3 space-y-2">
                      <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Histórico</p>
                      {c.pedidos.map((p) => (
                        <button key={p.id} type="button" onClick={() => openEdit(p)}
                          className="w-full text-left bg-white border border-[#e2e2e2] px-3 py-2 flex items-start justify-between gap-3 hover:border-[#0B1F45]"
                          style={p.partner_name ? { backgroundImage: FUNDO_ARQUITETO, borderColor: BORDA_ARQUITETO } : undefined}>
                          <div className="min-w-0">
                            <p className="text-[10px] text-[#74777f]">{fmtDate(p.created_at)}</p>
                            <p className="text-xs text-[#0B1F45] truncate">{[p.space, p.product_name].filter(Boolean).join(" · ") || "Pedido"}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs text-[#0B1F45] font-semibold">{fmtBRL(Math.max(0, (p.total ?? 0) - (p.discount_amount ?? 0)))}</p>
                            <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 ${STATUS_META[p.status].cls}`}>{STATUS_META[p.status].label}</span>
                          </div>
                        </button>
                      ))}
                      <button type="button" onClick={() => novoPedido(c)}
                        className="w-full sm:w-auto mt-1 bg-[#0B1F45] text-white text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:bg-[#2347A0] transition-colors">
                        Novo pedido para este cliente
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#e2e2e2] px-6 py-12 text-center">
          <p className="text-[#74777f] text-sm">
            {pedidos.length === 0
              ? "Nenhum pedido ainda. Crie um pedido ao fechar uma venda para acompanhar produção e entrega."
              : vista === "cancelados" && pedidosDaVista.length === 0
                ? "Nenhum pedido cancelado."
                : "Nenhum pedido corresponde aos filtros."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden sm:block bg-white border border-[#e2e2e2]">
            <table className="w-full text-sm table-fixed">
              <colgroup>
                <col style={{ width: "9%" }} />
                <col style={{ width: "24%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "14%" }} />
              </colgroup>
              <thead>
                <tr className="border-b border-[#e2e2e2]">
                  {["Criado em", "Cliente", "Produção", "Pagamento", "Valor", "Entrega", ""].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-[10px] tracking-[0.1em] uppercase font-bold text-[#74777f]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const db = deliveryBadge(p.expected_delivery_at);
                  const waHref = p.client_phone ? `https://wa.me/55${p.client_phone.replace(/\D/g, "")}` : null;
                  return (
                    <tr key={p.id} className="border-b border-[#f0f0f0] hover:bg-[#F6F5F2] align-top" style={p.partner_name ? { backgroundImage: FUNDO_ARQUITETO } : undefined}>
                      <td className="px-4 py-3">
                        <p className="text-xs text-[#74777f]">{fmtDate(p.created_at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => openEdit(p)} className="font-semibold text-[#0B1F45] text-xs truncate hover:underline text-left block max-w-full">{p.client_name}</button>
                        {p.partner_name ? (
                          <p className="text-[10px] text-[#1F7A44] truncate">Arquiteto: {p.partner_name}</p>
                        ) : p.sales_rep_id && repNome.get(p.sales_rep_id) && (
                          <p className="text-[10px] text-[#1F7A44] truncate">Representante: {repNome.get(p.sales_rep_id)}</p>
                        )}
                        {p.client_email && <p className="text-[10px] text-[#74777f] truncate">{p.client_email}</p>}
                        <div className="flex items-center gap-2 mt-0.5">
                          {waHref && (
                            <a href={waHref} target="_blank" rel="noopener noreferrer" className="text-[9px] text-[#1F7A44] font-bold hover:underline">
                              WhatsApp
                            </a>
                          )}
                        </div>
                        {(p.product_name || p.space) && (
                          <p className="text-[9px] text-[#b0b0b0] mt-0.5 truncate">
                            {[p.space, p.product_name].filter(Boolean).join(" · ")}
                            {p.area_m2 ? ` · ${p.area_m2} m²` : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {vista === "cancelados" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-[10px] font-bold px-2 py-1 ${STATUS_META.cancelado.cls}`}>Cancelado</span>
                            <button type="button" onClick={() => reativarPedido(p)} className="text-[10px] font-bold uppercase tracking-wider text-[#1F7A44] border border-[#1F7A44] px-2.5 py-1 hover:bg-[#1F7A44] hover:text-white transition-colors">Reativar</button>
                          </div>
                        ) : (
                        <select
                          value={p.status}
                          onChange={(e) => mudarStatus(p, e.target.value as PedidoStatus)}
                          className={`text-[10px] font-bold border-0 px-2 py-1 cursor-pointer focus:outline-none ${STATUS_META[p.status].cls}`}
                        >
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>{STATUS_META[s].label}</option>
                          ))}
                        </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={p.payment_status}
                          onChange={(e) => mudarPagamento(p, e.target.value as PaymentStatus)}
                          className={`text-[10px] font-bold border-0 px-2 py-1 cursor-pointer focus:outline-none ${PAYMENT_META[p.payment_status]?.cls ?? ""}`}
                        >
                          {PAYMENT_ORDER.map((s) => (
                            <option key={s} value={s}>{PAYMENT_META[s].label}</option>
                          ))}
                        </select>
                        {!!p.boletos?.length && (
                          <button type="button" onClick={() => { setBoletoDraft(p.boletos!); setBoletoPedido(p); }} className="block mt-1 text-[9px] text-[#2F5FD0] hover:underline text-left">
                            {resumoBoletos(p.boletos)}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs text-[#0B1F45] font-semibold">{fmtBRL(Math.max(0, (p.total ?? 0) - (p.discount_amount ?? 0)))}</p>
                        {(p.discount_amount ?? 0) > 0 && (
                          <p className="text-[9px] text-[#74777f] mt-0.5">bruto {fmtBRL(p.total)} · desc. {fmtBRL(p.discount_amount ?? 0)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {p.status === "entregue" ? (
                          <p className="text-[10px] text-[#1F7A44]">Entregue {fmtDate(p.delivered_at)}</p>
                        ) : db ? (
                          <p className={`text-[10px] ${db.cls}`}>{db.label}</p>
                        ) : (
                          <span className="text-[10px] text-[#b0b0b0]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <RowActions p={p} resending={resendingId === p.id}
                          onEdit={() => openEdit(p)} onDuplicate={() => duplicarPedido(p)} onResend={(ch) => resendToClient(p, ch)}
                          onDocument={(t) => openDocument(p.id, t)} onDelete={() => deletePedido(p.id)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-3">
            {filtered.map((p) => {
              const db = deliveryBadge(p.expected_delivery_at);
              return (
                <div key={p.id} className="bg-white border border-[#e2e2e2] p-4"
                  style={p.partner_name ? { backgroundImage: FUNDO_ARQUITETO, borderColor: BORDA_ARQUITETO } : undefined}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button onClick={() => openEdit(p)} className="font-semibold text-[#0B1F45] text-sm truncate hover:underline text-left block max-w-full">{p.client_name}</button>
                      {p.partner_name ? (
                        <p className="text-[11px] text-[#1F7A44] truncate">Arquiteto: {p.partner_name}</p>
                      ) : p.sales_rep_id && repNome.get(p.sales_rep_id) && (
                        <p className="text-[11px] text-[#1F7A44] truncate">Representante: {repNome.get(p.sales_rep_id)}</p>
                      )}
                      {p.client_email && <p className="text-[11px] text-[#74777f] truncate">{p.client_email}</p>}
                      {(p.product_name || p.space) && (
                        <p className="text-[10px] text-[#b0b0b0] mt-0.5 truncate">{[p.space, p.product_name].filter(Boolean).join(" · ")}</p>
                      )}
                      <p className="text-[10px] text-[#74777f] mt-0.5">Criado em {fmtDate(p.created_at)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs text-[#0B1F45] font-semibold">{fmtBRL(Math.max(0, (p.total ?? 0) - (p.discount_amount ?? 0)))}</span>
                      {(p.discount_amount ?? 0) > 0 && <p className="text-[9px] text-[#74777f]">desc. {fmtBRL(p.discount_amount ?? 0)}</p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    {vista === "cancelados" ? (<>
                      <span className={`text-[10px] font-bold px-2 py-1 ${STATUS_META.cancelado.cls}`}>Cancelado</span>
                      <button type="button" onClick={() => reativarPedido(p)} className="text-[10px] font-bold uppercase tracking-wider text-[#1F7A44] border border-[#1F7A44] px-2.5 py-1 hover:bg-[#1F7A44] hover:text-white transition-colors">Reativar</button>
                    </>) : (
                    <select
                      value={p.status}
                      onChange={(e) => mudarStatus(p, e.target.value as PedidoStatus)}
                      className={`text-[10px] font-bold border-0 px-2 py-1 ${STATUS_META[p.status].cls}`}
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>{STATUS_META[s].label}</option>
                      ))}
                    </select>
                    )}
                    <select
                      value={p.payment_status}
                      onChange={(e) => mudarPagamento(p, e.target.value as PaymentStatus)}
                      className={`text-[10px] font-bold border-0 px-2 py-1 ${PAYMENT_META[p.payment_status]?.cls ?? ""}`}
                    >
                      {PAYMENT_ORDER.map((s) => (
                        <option key={s} value={s}>{PAYMENT_META[s].label}</option>
                      ))}
                    </select>
                  </div>
                  {!!p.boletos?.length && (
                    <button type="button" onClick={() => { setBoletoDraft(p.boletos!); setBoletoPedido(p); }} className="block mt-2 text-[11px] text-[#2F5FD0] hover:underline text-left">
                      {resumoBoletos(p.boletos)}
                    </button>
                  )}
                  {p.status === "entregue" ? (
                    <p className="text-[10px] text-[#1F7A44] mt-2">Entregue {fmtDate(p.delivered_at)}</p>
                  ) : db ? (
                    <p className={`text-[10px] mt-2 ${db.cls}`}>📦 {db.label}</p>
                  ) : null}
                  <div className="mt-3 pt-3 border-t border-[#f0f0f0]">
                    <RowActions p={p} resending={resendingId === p.id}
                      onEdit={() => openEdit(p)} onDuplicate={() => duplicarPedido(p)} onResend={(ch) => resendToClient(p, ch)}
                      onDocument={(t) => openDocument(p.id, t)} onDelete={() => deletePedido(p.id)} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {entregaPedido && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={() => setEntregaPedido(null)}>
          <div className="bg-white w-full sm:max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#0B1F45] px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-white font-serif text-lg leading-tight">Pendente de entrega</p>
                <p className="text-white/60 text-xs truncate">{entregaPedido.client_name}</p>
              </div>
              <button onClick={() => setEntregaPedido(null)} className="text-white/60 hover:text-white text-xl leading-none">×</button>
            </div>
            <div className="p-5 space-y-2">
              <label className="block">
                <span className="block text-[10px] tracking-[0.1em] uppercase font-bold text-[#74777f] mb-1">Lembrar de entregar em</span>
                <input type="date" value={entregaData} onChange={(e) => setEntregaData(e.target.value)}
                  className="w-full border border-[#e2e2e2] px-3 py-2.5 text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />
              </label>
              <p className="text-[11px] text-[#74777f] leading-relaxed">
                Entra como lembrete na sua Agenda do admin (e no calendário do celular, se você assinou a agenda), às 9h.
              </p>
            </div>
            <div className="border-t border-[#f0f0f0] px-5 py-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" onClick={() => setEntregaPedido(null)} className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold uppercase tracking-wider border border-[#e2e2e2] text-[#43474e]">Cancelar</button>
              <button type="button" onClick={salvarEntrega} disabled={!entregaData} className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#0B1F45] text-white hover:bg-[#2347A0] disabled:opacity-50">Salvar</button>
            </div>
          </div>
        </div>
      )}

      {boletoPedido && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4" onClick={() => setBoletoPedido(null)}>
          <div className="bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#0B1F45] px-5 py-4 flex items-start justify-between gap-3 sticky top-0 z-10">
              <div className="min-w-0">
                <p className="text-white font-serif text-lg leading-tight">Pagamento em boleto</p>
                <p className="text-white/60 text-xs truncate">
                  {boletoPedido.client_name} · {fmtBRL(Math.max(0, (boletoPedido.total ?? 0) - (boletoPedido.discount_amount ?? 0)))}
                </p>
              </div>
              <button onClick={() => setBoletoPedido(null)} className="text-white/60 hover:text-white text-xl leading-none">×</button>
            </div>
            <div className="p-4 sm:p-5">
              <BoletosEditor
                boletos={boletoDraft}
                total={Math.max(0, (boletoPedido.total ?? 0) - (boletoPedido.discount_amount ?? 0))}
                onChange={setBoletoDraft}
              />
              <p className="text-[10px] text-[#74777f] mt-3">
                Quando todos estiverem marcados como pagos, o pedido passa para &quot;Pago&quot;.
              </p>
            </div>
            <div className="sticky bottom-0 bg-white border-t border-[#f0f0f0] px-4 sm:px-5 py-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button type="button" onClick={() => setBoletoPedido(null)} className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold uppercase tracking-wider border border-[#e2e2e2] text-[#43474e]">Cancelar</button>
              <button type="button" onClick={salvarBoletos} className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#0B1F45] text-white hover:bg-[#2347A0]">Salvar boletos</button>
            </div>
          </div>
        </div>
      )}

      {quoteImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setQuoteImportOpen(false)}>
          <div className="bg-white w-full max-w-3xl max-h-[86vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#0B1F45] px-6 py-4 flex items-center justify-between sticky top-0">
              <p className="text-white text-lg">Importar orçamento para pedido</p>
              <button onClick={() => setQuoteImportOpen(false)} className="text-white/60 hover:text-white text-xl leading-none">×</button>
            </div>
            <div className="p-6">
              {quoteImportLoading ? (
                <p className="text-sm text-[#74777f]">Carregando orçamentos...</p>
              ) : quoteImportError ? (
                <p className="text-sm text-red-700">{quoteImportError}</p>
              ) : quoteOptions.length === 0 ? (
                <p className="text-sm text-[#74777f]">Nenhum orçamento encontrado para importar.</p>
              ) : (
                <div className="space-y-2">
                  {quoteOptions.map((q) => (
                    <button
                      key={q.id}
                      onClick={() => startDraftFromQuote(q)}
                      className="w-full text-left border border-[#e2e2e2] bg-white px-4 py-3 hover:border-[#0B1F45] hover:bg-[#F6F5F2] transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0B1F45]">{q.client_name}</p>
                          <p className="text-xs text-[#74777f] truncate">
                            {[q.client_email, q.client_phone, q.space, q.product_name].filter(Boolean).join(" · ")}
                          </p>
                          <p className="text-[10px] text-[#74777f] mt-1">
                            {q.partner_name ? `Parceiro: ${q.partner_name}` : "Sem parceiro identificado"}
                            {q.coupon_code ? ` · Cupom ${q.coupon_code}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-[#0B1F45]">{fmtBRL(q.total)}</p>
                          <p className="text-[10px] text-[#74777f]">{fmtDate(q.created_at)}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / edit modal. No backdrop-click-to-close: this form holds a lot
          of typed-in data, and any ambient click landing on the backdrop (a
          native date-picker popup, a stray tap while scrolling, etc.) used to
          silently discard everything. Only the explicit × / Cancelar buttons
          close it now. */}
      {draft && (
        <div className={editor.overlay}>
          <div ref={editorRef} role="dialog" aria-modal="true" aria-labelledby="pedido-editor-title" className={editor.dialog}>
            <div className={editor.header}>
              <div><h2 id="pedido-editor-title">{draft._isNew ? "Novo pedido" : "Editar pedido"}</h2><p>{draft.client_name || "Do quantitativo ao orçamento"}</p></div>
              <button aria-label="Fechar pedido" onClick={() => !saving && closeDraft()} className={editor.close}>×</button>
            </div>
            {/* Wizard progress */}
            <nav aria-label="Etapas do pedido" className={editor.steps}>
              {([["Cliente", 1], ["Ambientes", 2], ["Comercial", 3], ["Revisar", 4]] as const).map(([label, n]) => (
                <button
                  key={n}
                  type="button"
                  aria-current={formStep === n ? "step" : undefined}
                  onClick={() => setFormStep(n)}
                  className={`flex-1 text-[9px] tracking-[0.08em] uppercase font-bold py-1.5 border-b-2 transition-colors ${
                    formStep === n ? "border-[#0B1F45] text-[#0B1F45]" : formStep > n ? "border-[#36A35C] text-[#1F7A44]" : "border-[#e2e2e2] text-[#b0b0b0]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className={editor.body} key={`${draft.id || "novo"}-${formStep}`}>
              {formStep === 1 && (
              <div className="space-y-4">
              <NomeClienteInput
                label="Cliente *"
                value={draft.client_name ?? ""}
                clientes={clientes}
                onChange={(v) => setDraft({ ...draft, client_name: v })}
                onPick={(c) => {
                  // Cliente que já comprou: traz contato, documento e endereço do último pedido dele.
                  const dados = dadosDoCliente(c);
                  const cep = String(dados.client_zip ?? "").replace(/\D/g, "");
                  const frete = cep.length === 8 ? freteAuto(draft, cep, dados.client_address_complement) : null;
                  setCnpjMsg(null);
                  setCepError("");
                  setDraft({ ...draft, ...dados, ...(frete !== null ? { freight_amount: frete } : {}) });
                }}
              />
              <div className="grid grid-cols-2 gap-3">
                <Field label="E-mail">
                  <input className={inputCls} value={draft.client_email ?? ""} onChange={(e) => setDraft({ ...draft, client_email: e.target.value })} />
                </Field>
                <Field label="Telefone / WhatsApp">
                  <input className={inputCls} value={draft.client_phone ?? ""} onChange={(e) => setDraft({ ...draft, client_phone: e.target.value })} />
                </Field>
              </div>
              <div className="border border-[#e2e2e2] p-3 space-y-3">
                <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Dados do cliente no documento</p>
                <Field label="CNPJ / CPF">
                  <div className="flex gap-2">
                    <input
                      className={inputCls}
                      inputMode="numeric"
                      value={draft.client_document ?? ""}
                      onChange={(e) => { setCnpjMsg(null); setDraft({ ...draft, client_document: e.target.value }); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookupCnpj(); } }}
                      placeholder="00.000.000/0000-00"
                    />
                    <button
                      type="button"
                      onClick={lookupCnpj}
                      disabled={cnpjLoading}
                      className="shrink-0 border border-[#0B1F45] text-[#0B1F45] disabled:opacity-50 px-3 text-[10px] uppercase tracking-[0.08em] font-bold hover:bg-[#eef2f8]"
                    >
                      {cnpjLoading ? "..." : "Buscar"}
                    </button>
                  </div>
                  {cnpjShown?.error && <p className="text-red-600 text-[10px] mt-1">{cnpjShown.error}</p>}
                  {cnpjShown?.info && <p className="text-[#1F7A44] text-[10px] mt-1 break-words">{cnpjShown.info}</p>}
                  {!cnpjShown && <p className="text-[#74777f] text-[10px] mt-1">Com CNPJ, a busca preenche nome, e-mail e endereço. CPF é validado e guardado.</p>}
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="CEP">
                    <div className="flex gap-2">
                      <input
                        className={inputCls}
                        value={draft.client_zip ?? ""}
                        onChange={(e) => { setCepError(""); setDraft({ ...draft, client_zip: e.target.value }); }}
                        onBlur={() => {
                          const cep = String(draft.client_zip ?? "").replace(/\D/g, "");
                          if (cep.length === 8) lookupCep();
                        }}
                        placeholder="69000-000"
                      />
                      <button
                        type="button"
                        onClick={lookupCep}
                        disabled={cepLoading}
                        className="border border-[#0B1F45] text-[#0B1F45] disabled:opacity-50 px-3 text-[10px] uppercase tracking-[0.08em] font-bold hover:bg-[#eef2f8]"
                      >
                        {cepLoading ? "..." : "Buscar"}
                      </button>
                    </div>
                    {cepError && <p className="text-red-600 text-[10px] mt-1">{cepError}</p>}
                  </Field>
                  <Field label="Cidade / UF">
                    <div className="grid grid-cols-[1fr_64px] gap-2">
                      <input className={inputCls} value={draft.client_city ?? ""} onChange={(e) => setDraft({ ...draft, client_city: e.target.value })} placeholder="Manaus" />
                      <input className={inputCls} value={draft.client_state ?? ""} onChange={(e) => setDraft({ ...draft, client_state: e.target.value.toUpperCase().slice(0, 2) })} placeholder="AM" />
                    </div>
                  </Field>
                </div>
                <Field label="Endereço">
                  <input className={inputCls} value={draft.client_address ?? ""} onChange={(e) => setDraft({ ...draft, client_address: e.target.value })} placeholder="Rua, avenida, número" />
                </Field>
                <Field label="Complemento">
                  <input className={inputCls} value={draft.client_address_complement ?? ""} onChange={(e) => setDraft({ ...draft, client_address_complement: e.target.value })} placeholder="Bairro, sala, referência" />
                </Field>
              </div>
              </div>
              )}

              {formStep === 2 && (
              <div className="space-y-4">
              <div className={editor.intro}><h3>Ambientes e materiais</h3><p>Separe as quantidades de cada ambiente. O orçamento leva essa divisão ao cliente.</p></div>
              <ImportarQuantitativo products={stockProducts.map((p) => ({ id: p.id, name: p.name, sku: p.code, sale_unit: p.sale_unit }))} disabled={!itemsReady || saving} onApply={(rows) => {
                setItems((cur) => [...cur.filter((it) => it.product_id), ...rows.map((r) => {
                  const name = r.space.trim() || "Ambiente 1";
                  const existing = roomGroups.find((g) => g.name.trim().toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"));
                  return { product_id: r.product_id, plates: r.quantity, space: existing?.name ?? name, _roomKey: existing?.key };
                })]);
              }} />
              {!itemsReady && !draft._isNew && <p role="alert">Os itens ainda não carregaram. Feche e abra o pedido novamente antes de editar os materiais.</p>}

              {/* Stock-aware line items (model + plate qty). Reserves/baixa de
                  estoque; the editable quantity here — not a freeform m² box —
                  drives both the estimated area and the total automatically. */}
              {/* Nunca esconder este bloco: ele É o pedido. Se os produtos não
                  carregarem, dizemos por quê e oferecemos recarregar — antes
                  ele sumia inteiro e o modal parecia ter perdido a função. */}
              {stockProducts.length === 0 && (
                <div className="border border-amber-300 bg-amber-50 px-3 py-3">
                  <p className="text-amber-900 text-xs font-bold">
                    {stockError ? "Não foi possível carregar os produtos" : stockLoaded ? "Nenhum produto cadastrado" : "Carregando produtos…"}
                  </p>
                  {stockError && <p className="text-amber-800 text-[11px] mt-1 break-words">{stockError}</p>}
                  {stockLoaded && (
                    <p className="text-amber-800 text-[11px] mt-1">
                      Sem eles não dá para escolher modelo, quantidade de placas nem preço de atacado/varejo.
                    </p>
                  )}
                  {stockLoaded && (
                    <button type="button" onClick={loadStockProducts}
                      className="mt-2 border border-amber-400 text-amber-900 px-3 py-1.5 text-[10px] tracking-[0.1em] uppercase font-bold hover:bg-amber-100 transition-colors">
                      Tentar novamente
                    </button>
                  )}
                </div>
              )}
              {stockProducts.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    {([["varejo", "Varejo"], ["atacado", "Atacado"]] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setDraft({ ...draft, price_tier: val })}
                        className={`text-[10px] tracking-[0.08em] uppercase font-bold px-3 py-1.5 border transition-colors ${
                          (draft.price_tier ?? "varejo") === val
                            ? "bg-[#0B1F45] text-white border-[#0B1F45]"
                            : "text-[#74777f] border-[#e2e2e2] hover:border-[#0B1F45] hover:text-[#0B1F45]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                    {draft.price_tier === "atacado" && (
                      <span className="text-[10px] text-[#74777f]">
                        Usa o preço especial da linha (aba Preços)
                      </span>
                    )}
                  </div>
                  <div className={editor.rooms}>
                  {roomGroups.map((group, roomIndex) => <section key={group.key} className={editor.room} aria-label={`Ambiente ${roomIndex + 1}`}>
                    <div className={editor.roomHeader}>
                      <label><span>Nome do ambiente</span><input aria-label={`Nome do ambiente ${roomIndex + 1}`} maxLength={120} value={group.name} placeholder="Ex.: Lavabo" onChange={(e) => {
                        const name = e.target.value;
                        const indices = new Set(group.rows.map((r) => r.index));
                        setItems((cur) => cur.map((it, i) => indices.has(i) ? { ...it, space: name, _roomKey: group.key } : it));
                      }} /></label>
                      <button type="button" aria-label={`Remover ambiente ${group.name}`} onClick={() => {
                        if (group.rows.some((r) => r.item.product_id) && !confirm(`Remover ${group.name} e seus materiais?`)) return;
                        const indices = new Set(group.rows.map((r) => r.index));
                        setItems((cur) => cur.filter((_, i) => !indices.has(i)));
                        setAreaCalcOpen({}); setAreaCalcValue({}); setAreaCalcW({}); setAreaCalcH({}); setAreaCalcMode({});
                      }}>Remover</button>
                    </div>
                    {group.rows.map(({ item: it, index: idx }) => {
                      const prod = stockProducts.find((p) => p.id === it.product_id);
                      const unit = prod?.sale_unit || "placa";
                      const over = prod && (quantityByProduct.get(prod.id) ?? 0) > prod.available;
                      const isPanel = !prod?.sale_unit || /placa/i.test(prod.sale_unit);
                      const calcOpen = !!areaCalcOpen[idx];
                      const calcM2 = areaCalcValue[idx] ?? "";
                      const calcMode = areaCalcMode[idx] ?? "lxa";
                      const num = (s: string) => Number(String(s ?? "").replace(",", "."));
                      const calcW = num(areaCalcW[idx] ?? "");
                      const calcH = num(areaCalcH[idx] ?? "");
                      // Prévia ao vivo: o admin vê quantas placas sairão ANTES de
                      // aplicar, e continua livre para digitar outro número depois.
                      const suggestedPlates = calcMode === "lxa"
                        ? platesForDimensions(prod, calcW, calcH)
                        : (num(calcM2) > 0 && prod ? Math.max(1, Math.ceil(num(calcM2) / panelAreaM2(prod))) : 0);
                      const applyAreaCalc = () => {
                        if (!prod || suggestedPlates <= 0) return;
                        setItems((cur) => cur.map((x, i) => i === idx ? { ...x, plates: suggestedPlates } : x));
                        setAreaCalcOpen((cur) => ({ ...cur, [idx]: false }));
                      };
                      return (
                        <div key={idx} className={editor.item}>
                          <div className={editor.itemFields}>
                          <div className={editor.productField}><span className={editor.fieldLabel}>Produto</span>
                          <SearchSelect
                            ariaLabel={`Produto do item ${idx + 1}`}
                            value={it.product_id}
                            onChange={(id) => setItems((cur) => cur.map((x, i) => i === idx ? { ...x, product_id: id, unit_price: null, expected_delivery_month: stockProducts.find((p) => p.id === id)?.expected_delivery_month ?? null } : x))}
                            placeholder="Selecione o modelo…"
                            options={stockProducts.map((p) => ({
                              id: p.id,
                              label: `${p.name}${p.code ? ` (${p.code})` : ""}`,
                              search: `${p.name} ${p.code ?? ""} ${p.linha ?? ""}`,
                              hint: `${p.available} ${p.sale_unit || "placa"} disp. · venda/${p.sale_unit || "placa"} ${p.price != null ? fmtBRL(p.price) : "definir preço"}${p.expected_delivery_month ? ` · ${expectedDeliveryLabel(p.expected_delivery_month)}` : ""}`,
                            }))}
                          />
                          </div>
                          <label><span className={editor.fieldLabel}>Quantidade</span><div className="flex">
                            <input aria-label={`Quantidade do item ${idx + 1}`} type="number" min="1" step="1" inputMode="numeric" value={it.plates || ""} placeholder="Qtd."
                              onChange={(e) => setItems((cur) => cur.map((x, i) => i === idx ? { ...x, plates: Number(e.target.value) } : x))}
                              className={`${inputCls} rounded-none`} />
                            <span className="border border-l-0 border-[#e2e2e2] px-2 flex items-center text-[10px] font-bold text-[#74777f] bg-[#F6F5F2] min-w-[52px] justify-center">
                              {unit}
                            </span>
                          </div></label>
                          <button type="button" aria-label={`Remover item ${idx + 1}`} onClick={() => removeItem(idx)}
                            className={editor.removeItem} title="Remover item">×</button>
                          </div>
                          {prod && (
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[10px] text-[#74777f]">
                              <span className="font-semibold text-[#0B1F45]">{prod.name}{prod.code ? ` · ${prod.code}` : ""}</span>
                              {(it.expected_delivery_month || prod.expected_delivery_month) && <span className={editor.delivery}>{expectedDeliveryLabel(it.expected_delivery_month ?? prod.expected_delivery_month)}</span>}
                              <span>{prod.available} {unit} disponíveis</span>
                              <span className="flex items-center gap-1">
                                Venda/{unit}: R$
                                <input
                                  type="number" min="0" step="0.01"
                                  aria-label={`Preço unitário do item ${idx + 1}`}
                                  value={it.unit_price != null ? it.unit_price : (tierUnitPrice(prod) ?? "")}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    setItems((cur) => cur.map((x, i) => i === idx ? { ...x, unit_price: v === "" ? null : Number(v) } : x));
                                  }}
                                  className="w-20 border border-[#e2e2e2] px-1.5 py-0.5 text-[10px] text-right text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]"
                                  title="Preço por placa desta linha — edite para ajustar manualmente"
                                />
                                {it.unit_price != null ? (
                                  <button type="button" title="Voltar ao preço da tabela"
                                    onClick={() => setItems((cur) => cur.map((x, i) => i === idx ? { ...x, unit_price: null } : x))}
                                    className="text-[#2F5FD0] font-bold hover:underline">padrão</button>
                                ) : draft.price_tier === "atacado" ? (
                                  <span className="text-[#1F7A44] font-bold">(atacado)</span>
                                ) : (
                                  <span className="text-[#9aa3b3]">(varejo)</span>
                                )}
                              </span>
                              <span>Subtotal: {(() => { const u = effectiveUnitPrice(it, prod); return u != null ? fmtBRL(u * (it.plates || 0)) : "—"; })()}</span>
                              {isPanel && <span>≈ {(it.plates * panelAreaM2(prod)).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m²</span>}
                              {over && <span className="text-amber-700 font-bold">A soma deste produto nos ambientes excede o estoque disponível. O pedido pode ser criado para reposição.</span>}
                              {isPanel && <button type="button" onClick={() => setAreaCalcOpen((cur) => ({ ...cur, [idx]: !cur[idx] }))}
                                className="text-[#2F5FD0] font-bold hover:underline">
                                Calcular pela área
                              </button>}
                            </div>
                          )}
                          {calcOpen && prod && (
                            <div className="mt-2 bg-[#F6F5F2] border border-[#f0f0f0] px-2 py-2 space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {([["lxa", "Largura × altura"], ["m2", "Metros quadrados"]] as const).map(([m, label]) => (
                                  <button key={m} type="button"
                                    onClick={() => setAreaCalcMode((cur) => ({ ...cur, [idx]: m }))}
                                    className={`text-[10px] tracking-[0.06em] uppercase font-bold px-2.5 py-1 border transition-colors ${
                                      calcMode === m ? "bg-[#0B1F45] text-white border-[#0B1F45]" : "text-[#74777f] border-[#e2e2e2] hover:border-[#0B1F45]"
                                    }`}>
                                    {label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {calcMode === "lxa" ? (
                                  <>
                                    <input aria-label={`Largura da parede do item ${idx + 1} em metros`} type="number" min="0" step="0.01" value={areaCalcW[idx] ?? ""}
                                      onChange={(e) => setAreaCalcW((cur) => ({ ...cur, [idx]: e.target.value }))}
                                      placeholder="largura (m)"
                                      className="w-28 border border-[#e2e2e2] px-2 py-1 text-xs text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />
                                    <span className="text-[10px] text-[#74777f]">×</span>
                                    <input aria-label={`Altura da parede do item ${idx + 1} em metros`} type="number" min="0" step="0.01" value={areaCalcH[idx] ?? ""}
                                      onChange={(e) => setAreaCalcH((cur) => ({ ...cur, [idx]: e.target.value }))}
                                      placeholder="altura (m)"
                                      className="w-28 border border-[#e2e2e2] px-2 py-1 text-xs text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />
                                  </>
                                ) : (
                                  <input aria-label={`Área do item ${idx + 1} em metros quadrados`} type="number" min="0" step="0.01" value={calcM2}
                                    onChange={(e) => setAreaCalcValue((cur) => ({ ...cur, [idx]: e.target.value }))}
                                    placeholder="m² desejado"
                                    className="w-28 border border-[#e2e2e2] px-2 py-1 text-xs text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />
                                )}
                                <button type="button" onClick={applyAreaCalc} disabled={suggestedPlates <= 0}
                                  className="bg-[#0B1F45] text-white text-[10px] font-bold px-3 py-1.5 hover:bg-[#2347A0] disabled:opacity-40">
                                  → {suggestedPlates > 0 ? `${suggestedPlates} ${unit}${suggestedPlates !== 1 ? "s" : ""}` : "placas"}
                                </button>
                              </div>

                              <p className="text-[10px] text-[#74777f]">
                                Placa de {(Number(prod.render_panel_width_m) || DEFAULT_PANEL_WIDTH_M).toFixed(2)} × {(Number(prod.render_panel_height_m) || DEFAULT_PANEL_HEIGHT_M).toFixed(2)} m ({panelAreaM2(prod).toFixed(2)} m²).
                                {calcMode === "lxa"
                                  ? " Mesmo cálculo do orçamento — considera o recorte real, não só a área."
                                  : " Pela área; para o recorte real use largura × altura."}
                                {" A quantidade continua editável depois."}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <button type="button" disabled={!itemsReady} className={editor.addMaterial} onClick={() => setItems((cur) => [...cur, { product_id: "", plates: 1, space: group.name, _roomKey: group.key }])}>+ Adicionar material</button>
                    <div className={editor.roomTotal}><span>Subtotal {group.name || "do ambiente"}</span><strong>{fmtBRL(group.rows.reduce((sum, { item }) => { const p = stockProducts.find((p) => p.id === item.product_id); return sum + (p ? (effectiveUnitPrice(item, p) ?? 0) * (item.plates || 0) : 0); }, 0))}</strong></div>
                  </section>)}
                  </div>
                  <button type="button" disabled={!itemsReady} onClick={addRoom} className={editor.addRoom}>
                    + Adicionar ambiente
                  </button>
                  {hasInvalidRooms && <p role="alert" className={editor.validation}>Dê um nome diferente a cada ambiente antes de salvar.</p>}
                  {hasIncompleteItems && <p className={editor.validation}>Selecione um produto e uma quantidade inteira maior que zero em cada material, ou remova a linha vazia.</p>}
                  {itemPricing.missingPrice && <p className={editor.validation}>Defina o preço de venda de cada material antes de salvar o pedido. Você pode preencher o valor por unidade na própria linha.</p>}
                  {items.some((it) => it.product_id && it.plates > 0) && (
                    <div className="mt-3 border-t border-[#f0f0f0] pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Total calculado pelos itens</p>
                          <p className="text-sm font-semibold text-[#0B1F45]">
                            {itemPricing.total > 0 ? fmtBRL(itemPricing.total) : "Defina preço de venda no Estoque"}
                          </p>
                          {itemPricing.total > 0 && discountAmount > 0 && (
                            <p className="text-[11px] mt-0.5">
                              <span className="text-[#b42318]">− Desconto {fmtBRL(discountAmount)}</span>
                              <span className="text-[#0B1F45] font-bold ml-2">A receber (líquido): {fmtBRL(Math.max(0, itemPricing.total - discountAmount))}</span>
                            </p>
                          )}
                          <p className="text-[10px] text-[#74777f]">
                            ≈ {itemPricing.areaM2.toFixed(2)} m² no total
                            {itemPricing.total > 0 && !itemPricing.missingCost ? ` · Margem bruta estimada: ${fmtBRL(Math.max(0, itemPricing.total - discountAmount) - itemPricing.cost)}` : ""}
                          </p>
                        </div>
                      </div>
                      {(itemPricing.missingPrice || itemPricing.missingCost) && (
                        <p className="text-amber-700 text-[10px] mt-2">
                          {itemPricing.missingPrice ? "Há modelo sem preço de venda. " : ""}
                          {itemPricing.missingCost ? "Há modelo sem custo para margem." : ""}
                        </p>
                      )}
                      <p className="text-[#74777f] text-[10px] mt-2">
                        {(draft.status ?? "em_producao") === "cancelado"
                          ? "Pedido cancelado não mexe no estoque (se já tinha baixado, as placas voltam)."
                          : (draft.status ?? "em_producao") === "entregue" || ["pago", "boleto", "parcial"].includes(draft.payment_status ?? "pendente")
                          ? "Estoque será baixado ao salvar (pedido pago, no boleto, parcial ou entregue)."
                          : "Estoque só baixa quando o pagamento for marcado como pago, boleto ou parcial — ou quando o pedido for entregue."}
                      </p>
                    </div>
                  )}
                </div>
              )}
              {/* Área/Total only need a manual box when there are no items to
                  compute them from — once a model+quantity is picked, the
                  "Total calculado pelos itens" summary above already shows
                  both, so repeating them here was just duplicate clutter. */}
              {!items.some((it) => it.product_id && it.plates > 0) && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Área (m²)">
                    <input
                      type="number"
                      className={inputCls}
                      value={draft.area_m2 ?? ""}
                      onChange={(e) => setDraft({ ...draft, area_m2: e.target.value === "" ? null : Number(e.target.value) })}
                    />
                  </Field>
                  <Field label="Valor total (R$)">
                    <input
                      type="number"
                      className={inputCls}
                      value={draft.total ?? ""}
                      onChange={(e) => {
                        const total = e.target.value === "" ? null : Number(e.target.value);
                        setDraft({
                          ...draft,
                          total,
                          // Comissão sobre o faturado: total − desconto, sem frete (dono, 18/12/2026).
                          partner_commission_amount: moneyFromPct(Number(draft.partner_commission_pct) || 0, Math.max(0, (Number(total) || 0) - (Number(draft.discount_amount) || 0))),
                          sales_rep_commission_amount: moneyFromPct(Number(draft.sales_rep_commission_pct) || 0, Math.max(0, (Number(total) || 0) - (Number(draft.discount_amount) || 0))),
                        });
                      }}
                    />
                  </Field>
                </div>
              )}
              </div>
              )}

              {formStep === 3 && (
              <div className="space-y-4">
              <div className="border border-[#e2e2e2] p-3 space-y-3">
                <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Vínculos comerciais e comissões</p>
                {draft.lead_id && (
                  <button
                    type="button"
                    onClick={() => onViewLead?.(draft.lead_id as string)}
                    disabled={!onViewLead}
                    className="text-left text-xs text-[#0B1F45] underline decoration-dotted disabled:no-underline disabled:cursor-default"
                  >
                    Lead de origem: {originLeadName ?? "carregando…"}
                  </button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Arquiteto / parceiro">
                    <SearchSelect
                      value={draft.partner_id ?? ""}
                      onChange={(id) => { setLinkCadastro(null); applyPartnerSelection(id); }}
                      placeholder="Sem parceiro"
                      emptyOption={{ id: "", label: "Sem parceiro" }}
                      options={partners.map((p) => ({
                        id: p.id,
                        label: p.name,
                        search: `${p.name} ${p.coupon_code ?? ""}`,
                        hint: [cadastroPendente(p) ? "Cadastro pendente" : null, p.coupon_code].filter(Boolean).join(" · ") || undefined,
                      }))}
                      onCreate={cadastrarArquitetoPendente}
                      createLabel={(t) => `+ Cadastrar “${t}” (cadastro pendente)`}
                    />
                  </Field>
                  <Field label="Representante">
                    <select className={inputCls} value={draft.sales_rep_id ?? ""} onChange={(e) => applySalesRepSelection(e.target.value)}>
                      <option value="">Sem representante</option>
                      {salesReps.map((r) => (
                        <option key={r.id} value={r.id}>{r.name} · {r.referral_code}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                {selectedPartner && cadastroPendente(selectedPartner) && (
                  <div className="border border-amber-200 bg-amber-50 p-3 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-xs text-amber-900">
                        <strong>{selectedPartner.name}</strong> está com <strong>cadastro pendente</strong>. Mande o link para completar e-mail, aniversário e senha — sem precisar escolher representante.
                      </p>
                      <button type="button" onClick={() => gerarLinkCadastro(selectedPartner)} disabled={linkAtual?.carregando}
                        className="flex-shrink-0 text-[10px] uppercase tracking-wide font-bold border border-amber-800 text-amber-900 px-3 py-2 hover:bg-amber-100 disabled:opacity-50">
                        {linkAtual?.carregando ? "Gerando…" : linkAtual?.link ? "Gerar novo link" : "Gerar link de cadastro"}
                      </button>
                    </div>
                    {linkAtual?.erro && <p className="text-xs text-red-700">{linkAtual.erro}</p>}
                    {linkAtual?.link && (
                      <div className="space-y-2">
                        <input readOnly value={linkAtual.link} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} text-xs`} aria-label="Link de cadastro" />
                        <div className="flex flex-col sm:flex-row gap-2">
                          <button type="button" onClick={() => { void navigator.clipboard?.writeText(linkAtual.texto); setLinkCadastro({ ...linkAtual, copiado: true }); }}
                            className="text-[10px] uppercase tracking-wide font-bold border border-[#0B1F45] text-[#0B1F45] px-3 py-2 hover:bg-[#0B1F45] hover:text-white">
                            {linkAtual.copiado ? "Mensagem copiada ✓" : "Copiar mensagem com o link"}
                          </button>
                          <a href={`https://wa.me/${waDigits(selectedPartner.phone)}?text=${encodeURIComponent(linkAtual.texto)}`} target="_blank" rel="noopener noreferrer"
                            className="text-center text-[10px] uppercase tracking-wide font-bold bg-[#1f7a3d] text-white px-3 py-2 hover:bg-[#17612f]">
                            Enviar pelo WhatsApp
                          </a>
                        </div>
                        <p className="text-[10px] text-[#74777f]">O link vale por 14 dias. Gerar um novo invalida o anterior.</p>
                      </div>
                    )}
                  </div>
                )}
                {(selectedPartner || selectedRep) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedPartner && (
                      <div className="border border-[#f0f0f0] p-3">
                        <p className="text-[10px] uppercase tracking-[0.1em] font-bold text-[#0B1F45] mb-2">Repasse parceiro</p>
                        <div className="grid grid-cols-2 gap-2">
                          <Field label="% do pedido">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputCls}
                              value={draft.partner_commission_pct ?? 0}
                              onChange={(e) => {
                                const pct = Number(e.target.value) || 0;
                                setDraft({ ...draft, partner_commission_pct: pct, partner_commission_amount: moneyFromPct(pct) });
                              }}
                            />
                          </Field>
                          <Field label="Valor (R$)">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputCls}
                              value={draft.partner_commission_amount ?? 0}
                              onChange={(e) => {
                                const amount = Number(e.target.value) || 0;
                                setDraft({ ...draft, partner_commission_amount: amount, partner_commission_pct: pctFromMoney(amount) });
                              }}
                            />
                          </Field>
                        </div>
                      </div>
                    )}
                    {selectedRep && (
                      <div className="border border-[#f0f0f0] p-3">
                        <p className="text-[10px] uppercase tracking-[0.1em] font-bold text-[#0B1F45] mb-2">Comissão representante</p>
                        <div className="grid grid-cols-2 gap-2">
                          <Field label="% do pedido">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputCls}
                              value={draft.sales_rep_commission_pct ?? 0}
                              onChange={(e) => {
                                const pct = Number(e.target.value) || 0;
                                setDraft({ ...draft, sales_rep_commission_pct: pct, sales_rep_commission_amount: moneyFromPct(pct) });
                              }}
                            />
                          </Field>
                          <Field label="Valor (R$)">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputCls}
                              value={draft.sales_rep_commission_amount ?? 0}
                              onChange={(e) => {
                                const amount = Number(e.target.value) || 0;
                                setDraft({ ...draft, sales_rep_commission_amount: amount, sales_rep_commission_pct: pctFromMoney(amount) });
                              }}
                            />
                          </Field>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <Field label="Desconto">
                <div className="flex gap-1 mb-2">
                  {([["percent", "%"], ["value", "R$"], ["final", "Total final"]] as const).map(([m, l]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => switchDiscountMode(m)}
                      className={`flex-1 text-[10px] tracking-[0.06em] uppercase font-bold px-2 py-1.5 border transition-colors ${
                        discountMode === m ? "bg-[#0B1F45] text-white border-[#0B1F45]" : "text-[#74777f] border-[#e2e2e2] hover:border-[#0B1F45] hover:text-[#0B1F45]"
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className={inputCls}
                  value={discountRaw}
                  onChange={(e) => applyDiscountInput(e.target.value)}
                  placeholder={discountMode === "percent" ? "% do total dos produtos" : discountMode === "final" ? "total final desejado (R$)" : "valor do desconto (R$)"}
                />
                {grossTotal > 0 && (
                  <div className="mt-2 bg-[#f7f8fa] border border-[#eef0f3] px-3 py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#74777f]">Total dos produtos</span>
                      <span className={discountAmount > 0 ? "text-[#74777f] line-through" : "text-[#0B1F45] font-semibold"}>{fmtBRL(grossTotal)}</span>
                    </div>
                    {discountAmount > 0 && (
                      <>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className="text-[#b42318]">Desconto ({discountPct}%)</span>
                          <span className="text-[#b42318]">− {fmtBRL(discountAmount)}</span>
                        </div>
                        <div className="flex items-center justify-between mt-1 pt-1 border-t border-[#e6e8ec]">
                          <span className="text-[#0B1F45] font-bold">Novo total (a receber)</span>
                          <span className="text-[#0B1F45] font-bold">{fmtBRL(netTotal)}</span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Frete (R$)">
                  <input
                    type="number"
                    min="0"
                    className={inputCls}
                    value={draft.freight_amount ?? ""}
                    onChange={(e) => { setFreteManual(true); setFreteMotivo(null); setDraft({ ...draft, freight_amount: e.target.value === "" ? 0 : Number(e.target.value) }); }}
                  />
                  {freteMotivo && !freteManual && (
                    <p className="text-[#1F7A44] text-[10px] mt-1">Automático: {freteMotivo}. Pode alterar.</p>
                  )}
                </Field>
                <label className="border border-[#e2e2e2] px-3 py-2 flex items-center gap-2 min-h-[42px] mt-5">
                  <input
                    type="checkbox"
                    checked={draft.freight_is_revenue === true}
                    onChange={(e) => setDraft({ ...draft, freight_is_revenue: e.target.checked })}
                  />
                  <span className="text-xs text-[#43474e]">Frete entra como receita</span>
                </label>
              </div>
              <div className="border border-[#e2e2e2] p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Custos extras do pedido</p>
                    <p className="text-[11px] text-[#74777f] mt-1">Mão de obra, perdas, embalagens ou custos internos que reduzem a margem.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, other_costs: [...(draft.other_costs ?? []), { label: "", amount: 0 }] })}
                    className="border border-[#0B1F45] px-3 py-1.5 text-[10px] uppercase tracking-[0.08em] font-bold text-[#0B1F45] hover:bg-[#eef2f8] whitespace-nowrap"
                  >
                    + Custo
                  </button>
                </div>
                {(draft.other_costs ?? []).length === 0 ? (
                  <p className="text-xs text-[#9aa3b3]">Nenhum custo extra cadastrado para este pedido.</p>
                ) : (
                  <div className="space-y-2">
                    {(draft.other_costs ?? []).map((cost, index) => {
                      const costs = draft.other_costs ?? [];
                      return (
                        <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2 items-center">
                          <input
                            className={inputCls}
                            value={cost.label ?? ""}
                            placeholder="Ex: mão de obra terceirizada"
                            onChange={(e) => {
                              const next = [...costs];
                              next[index] = { ...next[index], label: e.target.value };
                              setDraft({ ...draft, other_costs: next });
                            }}
                          />
                          <input
                            type="number"
                            min="0"
                            className={inputCls}
                            value={cost.amount ?? ""}
                            placeholder="Valor"
                            onChange={(e) => {
                              const next = [...costs];
                              next[index] = { ...next[index], amount: e.target.value === "" ? 0 : Number(e.target.value) };
                              setDraft({ ...draft, other_costs: next });
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, other_costs: costs.filter((_, i) => i !== index) })}
                            className="px-2 py-2 text-[#b42318] hover:bg-red-50"
                            title="Remover custo"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="border border-[#e2e2e2] p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Documento comercial</p>
                  {draft.id && (
                    <div className="flex flex-wrap gap-2">
                      {(["orcamento", "pedido", "nota", "recibo", "termo"] as const).map((tipo) => (
                        // A plain <a target="_blank"> here was navigating the
                        // CURRENT tab away on some mobile browsers instead of
                        // opening a new one — looked exactly like the form
                        // crashing/closing without saving. window.open is reliable.
                        <button
                          key={tipo}
                          type="button"
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); openDocument(draft.id as string, tipo); }}
                          className="border border-[#e2e2e2] px-2 py-1 text-[9px] uppercase tracking-[0.08em] font-bold text-[#0B1F45] hover:border-[#0B1F45]"
                        >
                          {tipo === "orcamento" ? "Orçamento" : tipo === "pedido" ? "Pedido" : tipo === "nota" ? "Nota" : tipo === "recibo" ? "Recibo" : "Termo de recebimento"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <Field label="Formas de pagamento">
                  <div className="grid grid-cols-2 gap-2">
                    {[...PAYMENT_METHODS, ...paymentMethodPresets.map((p) => p.label)].map((method) => {
                      const selected = (draft.payment_methods ?? ["Pix"]).includes(method);
                      const isCustom = !(PAYMENT_METHODS as readonly string[]).includes(method);
                      const preset = isCustom ? paymentMethodPresets.find((p) => p.label === method) : null;
                      return (
                        <div key={method} className="flex items-center gap-1">
                          <label className="flex items-center gap-2 text-xs text-[#43474e]">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(e) => {
                                const current = draft.payment_methods ?? ["Pix"];
                                const next = e.target.checked ? [...current, method] : current.filter((m) => m !== method);
                                aplicarFormas(draft, next);
                              }}
                            />
                            {method}
                          </label>
                          {preset && (
                            <>
                              <button type="button" onClick={() => renamePreset(preset.id, preset.label, "payment_method")} title="Renomear esta forma"
                                className="text-[#b0b0b0] hover:text-[#0B1F45] text-[10px] leading-none">✎</button>
                              <button type="button" onClick={() => deletePreset(preset.id)} title="Remover esta forma cadastrada"
                                className="text-[#b0b0b0] hover:text-[#b42318] text-[10px] leading-none">×</button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <input value={newPaymentMethod} onChange={(e) => setNewPaymentMethod(e.target.value)}
                      placeholder="Cadastrar nova forma (ex: Crediário próprio)"
                      className={`${inputCls} flex-1`} />
                    <button type="button"
                      onClick={async () => {
                        const label = newPaymentMethod.trim();
                        if (!label) return;
                        await savePreset("payment_method", label);
                        const current = draft.payment_methods ?? ["Pix"];
                        if (!current.includes(label)) aplicarFormas(draft, [...current, label]);
                        setNewPaymentMethod("");
                      }}
                      className="border border-[#0B1F45] text-[#0B1F45] text-[10px] uppercase tracking-[0.08em] font-bold px-3 hover:bg-[#eef2f8]"
                    >
                      + Cadastrar
                    </button>
                  </div>
                </Field>
                <Field label="Condição de pagamento">
                  <textarea className={`${inputCls} min-h-[72px]`} value={draft.payment_terms ?? ""} onChange={(e) => setDraft({ ...draft, payment_terms: e.target.value, _termsTouched: true })} placeholder={`${DEFAULT_PAYMENT_TERMS}\n(uma condição por linha — clique nas predefinições abaixo para adicionar)`} />
                  {autoTerms && (
                    (draft.payment_terms ?? "").trim() === autoTerms ? (
                      <p className="text-[#1F7A44] text-[10px] mt-1">
                        Pelas regras do orçamento para {orderPlates} {orderPlates === 1 ? "placa" : "placas"}.
                      </p>
                    ) : (
                      <button type="button"
                        onClick={() => setDraft({ ...draft, payment_terms: autoTerms, _termsTouched: false })}
                        className="mt-1 text-left text-[10px] font-bold text-[#1F7A44] hover:underline">
                        ↺ Usar a regra do orçamento para {orderPlates} {orderPlates === 1 ? "placa" : "placas"}: {autoTerms.replace(/\n/g, " · ")}
                      </button>
                    )
                  )}
                  {paymentTermsPresets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {paymentTermsPresets.map((p) => {
                        // Clicking a preset TOGGLES its line in payment_terms (one
                        // condition per line), so several can be combined instead
                        // of each click replacing the field.
                        const lines = (draft.payment_terms ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
                        const selected = lines.includes(p.label);
                        return (
                          <span key={p.id} className={`inline-flex items-center gap-1 text-[10px] pl-2 pr-1 py-1 ${selected ? "bg-[#0B1F45] text-white" : "bg-[#f0f0f0] text-[#43474e]"}`}>
                            <button type="button"
                              onClick={() => {
                                const next = selected ? lines.filter((l) => l !== p.label) : [...lines, p.label];
                                setDraft({ ...draft, payment_terms: next.join("\n"), _termsTouched: true });
                              }}
                              className="hover:underline text-left">
                              {selected ? "✓ " : "+ "}{p.label}
                            </button>
                            <button type="button" onClick={() => renamePreset(p.id, p.label, "payment_terms")} title="Renomear esta condição"
                              className={`px-1 ${selected ? "text-white/70 hover:text-white" : "text-[#b0b0b0] hover:text-[#0B1F45]"}`}>✎</button>
                            <button type="button" onClick={() => deletePreset(p.id)} title="Remover esta predefinição"
                              className={`px-1 ${selected ? "text-white/70 hover:text-white" : "text-[#b0b0b0] hover:text-[#b42318]"}`}>×</button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  <button type="button"
                    onClick={() => savePreset("payment_terms", (draft.payment_terms ?? "").split("\n").map((s) => s.trim()).filter(Boolean).pop() || "")}
                    disabled={!draft.payment_terms?.trim()}
                    className="mt-2 text-[10px] font-bold text-[#0B1F45] hover:underline disabled:opacity-40 disabled:cursor-default"
                  >
                    + Cadastrar a última linha como predefinição
                  </button>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Validade do orçamento">
                    <input type="date" className={inputCls} value={toDateInput(draft.quote_valid_until)} onChange={(e) => setDraft({ ...draft, quote_valid_until: e.target.value || null })} />
                  </Field>
                  <Field label="Garantia">
                    <input className={inputCls} value={draft.warranty_terms ?? ""} onChange={(e) => setDraft({ ...draft, warranty_terms: e.target.value })} placeholder="Garantia legal conforme CDC" />
                  </Field>
                </div>
                <Field label="Observações do documento">
                  <textarea className={`${inputCls} min-h-[120px]`} value={draft.document_notes ?? ""} onChange={(e) => setDraft({ ...draft, document_notes: e.target.value })} placeholder={DEFAULT_DOCUMENT_NOTES} />
                  <p className="text-[#b0b0b0] text-[10px] mt-1">
                    Se vazio, Pedido de Venda e Nota de Venda usam as cláusulas padrão; Orçamento não mostra cláusula nenhuma por padrão.
                  </p>
                </Field>
                <label className="flex items-center gap-2 text-xs text-[#43474e]">
                  <input
                    type="checkbox"
                    checked={draft.show_legal_terms !== false}
                    onChange={(e) => setDraft({ ...draft, show_legal_terms: e.target.checked })}
                  />
                  Mostrar a seção "Condições" (cláusulas) nos documentos deste pedido
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Status da produção">
                  <select className={inputCls} value={draft.status ?? "em_producao"} onChange={(e) => setDraft({ ...draft, status: e.target.value as PedidoStatus })}>
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Pagamento">
                  <select
                    className={inputCls}
                    value={draft.payment_status ?? "pendente"}
                    onChange={(e) => {
                      const v = e.target.value as PaymentStatus;
                      setDraft({
                        ...draft,
                        payment_status: v,
                        // Boleto sem parcelas ainda: começa com 1, vencendo em 30 dias.
                        boletos: v === "boleto" && !draft.boletos?.length ? gerarBoletos(1, plusDays(30).slice(0, 10), netTotal) : draft.boletos,
                      });
                    }}
                  >
                    {PAYMENT_ORDER.map((s) => (
                      <option key={s} value={s}>{PAYMENT_META[s].label}</option>
                    ))}
                  </select>
                </Field>
              </div>
              {draft.payment_status === "boleto" && (
                <BoletosEditor boletos={draft.boletos ?? []} total={netTotal} onChange={(b) => setDraft({ ...draft, boletos: b })} />
              )}
              <Field label="Previsão de entrega">
                <input
                  type="datetime-local"
                  className={inputCls}
                  value={toLocalInput(draft.expected_delivery_at)}
                  onChange={(e) => setDraft({ ...draft, expected_delivery_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                />
              </Field>
              <Field label="Anotações">
                <textarea className={`${inputCls} min-h-[80px]`} value={draft.notes ?? ""} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Ex: medidas, detalhes de acabamento, instruções de instalação" />
              </Field>
              </div>
              )}

              {formStep === 4 && (
              <div className="space-y-4">
                {/* Resumo */}
                <div className="border border-[#e2e2e2] p-4 space-y-3">
                  <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Revisão do pedido</p>
                  <div>
                    <p className="text-sm font-semibold text-[#0B1F45]">{draft.client_name || "—"}</p>
                    <p className="text-[11px] text-[#74777f]">{[draft.client_email, draft.client_phone].filter(Boolean).join(" · ") || "sem contato"}</p>
                  </div>
                  <div className="border-t border-[#f0f0f0] pt-2 space-y-1">
                    {items.filter((it) => it.product_id && it.plates > 0).map((it, i) => {
                      const p = stockProducts.find((x) => x.id === it.product_id);
                      const u = p ? effectiveUnitPrice(it, p) : null;
                      return (
                        <div key={i} className="flex justify-between text-xs">
                          <span className="text-[#43474e]"><strong className="block">{it.space ?? (draft.space || "Ambiente 1")}</strong>{p?.name ?? "—"} × {it.plates} {p?.sale_unit || "placa"}</span>
                          <span className="text-[#0B1F45]">{u != null ? fmtBRL(u * it.plates) : "—"}</span>
                        </div>
                      );
                    })}
                    {items.filter((it) => it.product_id && it.plates > 0).length === 0 && (
                      <p className="text-[11px] text-[#b42318]">Nenhum item adicionado (volte à etapa Itens).</p>
                    )}
                  </div>
                  <div className="border-t border-[#f0f0f0] pt-2 space-y-1 text-xs">
                    <div className="flex justify-between"><span className="text-[#74777f]">Bruto</span><span className="text-[#43474e]">{fmtBRL(grossTotal)}</span></div>
                    {discountAmount > 0 && <div className="flex justify-between"><span className="text-[#b42318]">Desconto</span><span className="text-[#b42318]">− {fmtBRL(discountAmount)}</span></div>}
                    <div className="flex justify-between font-bold text-[#0B1F45]"><span>A receber</span><span>{fmtBRL(netTotal)}</span></div>
                    {selectedPartner && <div className="flex justify-between"><span className="text-[#74777f]">Comissão parceiro</span><span className="text-[#43474e]">{fmtBRL(Number(draft.partner_commission_amount) || 0)}</span></div>}
                    {selectedRep && <div className="flex justify-between"><span className="text-[#74777f]">Comissão representante</span><span className="text-[#43474e]">{fmtBRL(Number(draft.sales_rep_commission_amount) || 0)}</span></div>}
                  </div>
                </div>

                {/* Enviar ao cliente */}
                <div className="border border-[#e2e2e2] p-4 space-y-3">
                  <p className="text-[10px] tracking-[0.12em] uppercase font-bold text-[#74777f]">Enviar ao cliente</p>
                  {!draft.id ? (
                    <p className="text-xs text-[#74777f]">Crie o pedido primeiro (botão abaixo) para revisar a prévia e enviar o documento ao cliente.</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {([["orcamento", "Orçamento"], ["pedido", "Pedido de venda"], ["nota", "Nota de venda"]] as const).map(([v, l]) => (
                          <button key={v} type="button" onClick={() => setSendDoc((s) => ({ ...s, tipo: v, done: null }))}
                            className={`text-[10px] uppercase tracking-[0.08em] font-bold px-3 py-1.5 border transition-colors ${sendDoc.tipo === v ? "bg-[#0B1F45] text-white border-[#0B1F45]" : "text-[#74777f] border-[#e2e2e2] hover:border-[#0B1F45]"}`}>
                            {l}
                          </button>
                        ))}
                      </div>
                      <button type="button" disabled={saving || sendDoc.busy} onClick={() => previewDraftDocument(sendDoc.tipo)} className="text-[11px] font-bold text-[#2F5FD0] hover:underline disabled:opacity-50">{saving ? "Preparando prévia…" : "Ver prévia"}</button>
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-2 text-xs text-[#43474e]"><input type="checkbox" checked={sendDoc.email} disabled={!draft.client_email} onChange={(e) => setSendDoc((s) => ({ ...s, email: e.target.checked }))} /> E-mail {draft.client_email ? `(${draft.client_email})` : "— sem e-mail"}</label>
                        <label className="flex items-center gap-2 text-xs text-[#43474e]"><input type="checkbox" checked={sendDoc.whatsapp} disabled={!draft.client_phone} onChange={(e) => setSendDoc((s) => ({ ...s, whatsapp: e.target.checked }))} /> WhatsApp {draft.client_phone ? `(${draft.client_phone})` : "— sem telefone"}</label>
                      </div>
                      <p className="text-[10px] text-[#a0a3a8]">Uma mensagem objetiva por canal: o link do documento no WhatsApp e o PDF por e-mail.</p>
                      <button type="button" onClick={sendToClient} disabled={sendDoc.busy || (!sendDoc.email && !sendDoc.whatsapp)}
                        className="bg-[#36A35C] text-[#0B1F45] px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#4BB571] disabled:opacity-50">
                        {sendDoc.busy ? "Enviando…" : "Enviar ao cliente"}
                      </button>
                      {sendDoc.done && <p className="text-[11px] text-[#1F7A44] font-semibold">{sendDoc.done}</p>}
                    </>
                  )}
                </div>
              </div>
              )}
            </div>
            <div className={editor.footer}>
              <div className={editor.saveStatus} role="status" aria-live="polite">
                {autosave.status.kind === "saved" ? `Salvo automaticamente${autosave.status.at ? ` às ${new Date(autosave.status.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}`
                  : autosave.status.kind === "saving" ? "Salvando rascunho…"
                  : autosave.status.kind === "local" ? "Salvo neste dispositivo. Sincronização pendente."
                  : autosave.status.kind === "conflict" ? "Cópia local guardada. Há outra versão no servidor."
                  : "Não foi possível salvar o rascunho."}
                {(autosave.status.kind === "local" || autosave.status.kind === "error") && <button type="button" onClick={() => void autosave.retry()}>Tentar novamente</button>}
              </div>
              <button onClick={closeDraft} className={editor.cancel}>Fechar</button>
              <div className="flex items-center gap-2">
                {formStep > 1 && (
                  <button type="button" onClick={() => setFormStep((s) => Math.max(1, s - 1))} className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#e2e2e2] text-[#43474e] hover:border-[#0B1F45]">← Voltar</button>
                )}
                {formStep < 4 ? (
                  <button type="button" onClick={() => setFormStep((s) => Math.min(4, s + 1))} disabled={(formStep === 1 && !draft.client_name?.trim()) || (formStep === 2 && (!itemsReady || !items.length || hasIncompleteItems || hasInvalidRooms || itemPricing.missingPrice))}
                    className="bg-[#0B1F45] text-white px-5 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#2347A0] disabled:opacity-50">Próximo →</button>
                ) : (
                  <button onClick={saveDraft} disabled={saving || sendDoc.busy || !draft.client_name?.trim() || !itemsReady || !items.length || hasIncompleteItems || hasInvalidRooms || itemPricing.missingPrice}
                    className="bg-[#0B1F45] text-white px-5 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#2347A0] disabled:opacity-50">
                    {saving ? "Salvando…" : draft._isNew ? "Salvar e revisar envio" : "Salvar"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls =
  "w-full border border-[#e2e2e2] px-3 py-2 text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[10px] tracking-[0.1em] uppercase font-bold text-[#74777f] mb-1">{label}</span>
      {children}
    </label>
  );
}

// Nome do cliente com sugestões do cadastro (quem já comprou): a partir de 2 letras mostra até 6
// clientes; escolher um preenche contato e endereço. Opções usam onMouseDown para valer antes do blur.
function NomeClienteInput({ label, value, clientes, onChange, onPick }: {
  label: string;
  value: string;
  clientes: Cliente[];
  onChange: (v: string) => void;
  onPick: (c: Cliente) => void;
}) {
  const [open, setOpen] = useState(false);
  // -1 = nenhuma sugestão marcada: Enter só escolhe depois de seta ou mouse, para
  // um Enter por hábito não trocar os dados de um pedido pelos de outro cliente.
  const [ativo, setAtivo] = useState(-1);
  const id = useId();
  const sugestoes = useMemo(() => {
    if (value.trim().length < 2) return [];
    const achados = buscarClientes(clientes, value, 6);
    // Nome já digitado por inteiro: nada a sugerir.
    if (achados.length === 1 && normalizarNome(achados[0].nome) === normalizarNome(value)) return [];
    return achados;
  }, [clientes, value]);
  const aberto = open && sugestoes.length > 0;
  const atual = Math.min(ativo, sugestoes.length - 1);
  function escolher(c: Cliente) { onPick(c); setOpen(false); }
  return (
    <div className="block">
      <label htmlFor={`${id}-nome`} className="block text-[10px] tracking-[0.1em] uppercase font-bold text-[#74777f] mb-1">{label}</label>
      <div className="relative">
        <input
          id={`${id}-nome`}
          className={inputCls}
          value={value}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={aberto}
          aria-controls={`${id}-lista`}
          aria-activedescendant={aberto && atual >= 0 ? `${id}-op-${atual}` : undefined}
          onChange={(e) => { onChange(e.target.value); setOpen(true); setAtivo(-1); }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (!aberto) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setAtivo((atual + 1) % sugestoes.length); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAtivo(atual <= 0 ? sugestoes.length - 1 : atual - 1); }
            else if (e.key === "Enter") {
              if (atual >= 0) { e.preventDefault(); escolher(sugestoes[atual]); }
              else setOpen(false);
            }
            else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
          }}
        />
        {aberto && (
          <ul id={`${id}-lista`} role="listbox" aria-label="Clientes cadastrados"
            className="absolute left-0 right-0 top-full z-20 max-h-[300px] overflow-y-auto bg-white border border-t-0 border-[#0B1F45]">
            {sugestoes.map((c, i) => (
              <li
                key={c.chave}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={i === atual}
                onMouseDown={(e) => { e.preventDefault(); escolher(c); }}
                onMouseEnter={() => setAtivo(i)}
                className={`px-3 py-2 cursor-pointer border-b border-[#f0f0f0] last:border-b-0 ${i === atual ? "bg-[#eef2f8]" : ""}`}
              >
                <p className="text-sm font-bold text-[#0B1F45] truncate">{c.nome}</p>
                <p className="text-[11px] text-[#74777f] truncate">
                  {[telefoneLegivel(c.dados.client_phone) || c.dados.client_email, `${c.quantidade} ${c.quantidade === 1 ? "pedido" : "pedidos"}`].filter(Boolean).join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Parceiro cadastrado pela Orbital (ou convidado) que ainda não criou a senha. */
function cadastroPendente(p: PartnerOption): boolean {
  return p.status === "pending" && !p.has_portal_password;
}

/** Dígitos para wa.me; sem número conhecido, o WhatsApp deixa escolher o contato. */
function waDigits(phone?: string | null): string {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length < 10) return "";
  return d.length <= 11 ? `55${d}` : d;
}

// Searchable single-select (combobox). For long lists (products, partners) the
// client/admin types to filter by name/code instead of scrolling a native
// <select>. Filters on each option's `search` string.
function SearchSelect({
  value, onChange, options, placeholder, emptyOption, onCreate, createLabel, ariaLabel,
}: {
  value: string;
  onChange: (id: string) => void;
  options: Array<{ id: string; label: string; search: string; hint?: string }>;
  placeholder: string;
  ariaLabel?: string;
  emptyOption?: { id: string; label: string };
  /** Sem opção com esse nome exato: oferece criar (ex.: arquiteto com cadastro pendente). */
  onCreate?: (texto: string) => void;
  createLabel?: (texto: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(false); setQ(""); } };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  const selected = value ? options.find((o) => o.id === value) : null;
  const selectedLabel = selected ? selected.label : (emptyOption && value === emptyOption.id ? emptyOption.label : "");
  const ql = q.trim().toLowerCase();
  const filtered = ql ? options.filter((o) => o.search.toLowerCase().includes(ql)) : options;
  return (
    // preventDefault: o SearchSelect fica dentro do <label> do Field; sem isto,
    // clicar numa opção "ativava" o rótulo e reabria a lista na hora.
    <div className="relative min-w-0" ref={ref} onClick={(e) => e.preventDefault()}>
      <button type="button" aria-label={ariaLabel} aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className={`${inputCls} text-left flex items-center justify-between gap-2`}>
        <span className={`truncate ${selectedLabel ? "" : "text-[#a0a3a8]"}`}>{selectedLabel || placeholder}</span>
        <span className="text-[#74777f] flex-shrink-0 text-xs">▾</span>
      </button>
      {open && (
        <div className="absolute z-30 mt-1 left-0 right-0 bg-white border border-[#e2e2e2] shadow-lg max-h-72 overflow-y-auto">
          <input aria-label="Buscar por nome ou código" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou código…"
            className="sticky top-0 w-full border-b border-[#e2e2e2] px-3 py-2 text-sm text-[#0B1F45] focus:outline-none bg-white" />
          {emptyOption && (
            <button type="button" onClick={() => { onChange(emptyOption.id); setOpen(false); setQ(""); }}
              className="block w-full text-left px-3 py-2 text-sm text-[#74777f] hover:bg-[#EFEDE8]">{emptyOption.label}</button>
          )}
          {filtered.map((o) => (
            <button key={o.id} type="button" onClick={() => { onChange(o.id); setOpen(false); setQ(""); }}
              className={`block w-full text-left px-3 py-2 text-sm hover:bg-[#EFEDE8] ${o.id === value ? "bg-[#eef2f8] text-[#0B1F45] font-semibold" : "text-[#0B1F45]"}`}>
              {o.label}{o.hint ? <span className="block text-[10px] text-[#74777f] font-normal">{o.hint}</span> : null}
            </button>
          ))}
          {onCreate && q.trim().length >= 2 && !options.some((o) => o.label.trim().toLowerCase() === ql) && (
            <button type="button" onClick={() => { onCreate(q.trim().replace(/\s+/g, " ")); setOpen(false); setQ(""); }}
              className="block w-full text-left px-3 py-2.5 text-sm font-semibold text-[#1f7a3d] hover:bg-[#EFEDE8] border-t border-[#f0f0f0]">
              {createLabel ? createLabel(q.trim()) : `+ Criar “${q.trim()}”`}
            </button>
          )}
          {filtered.length === 0 && !onCreate && <p className="px-3 py-3 text-xs text-[#74777f]">Nada encontrado.</p>}
        </div>
      )}
    </div>
  );
}

// Compact per-row actions menu. A single "Ações ▾" button so the row never
// overflows horizontally (previously Editar/Reenviar/Excluir/PDF sat inline and
// pushed the row off-screen). Reenviar exposes an explicit channel choice
// (WhatsApp / E-mail / Ambos), each showing the exact destination so a wrong
// number is caught before it goes out.
function RowActions({ p, resending, onEdit, onDuplicate, onResend, onDocument, onDelete }: {
  p: Pedido;
  resending: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onResend: (channels: Array<"whatsapp" | "email">) => void;
  onDocument: (tipo: "orcamento" | "pedido" | "nota" | "recibo" | "termo") => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);
  const close = () => setOpen(false);
  const hasWa = !!p.client_phone;
  const hasEmail = !!p.client_email;
  const item = "block w-full text-left px-3 py-1.5 text-xs hover:bg-[#f7f7f7] break-words";
  const label = "px-3 pt-2 pb-1 text-[9px] uppercase tracking-wider text-[#b0b0b0]";
  return (
    <div className="relative inline-block text-left" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={resending}
        className="text-xs font-bold text-[#0B1F45] px-3 py-1.5 border border-[#e2e2e2] hover:bg-[#f7f7f7] disabled:opacity-50 whitespace-nowrap"
      >
        {resending ? "Enviando…" : "Ações ▾"}
      </button>
      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 z-30 mt-1 w-56 max-w-[calc(100vw-2.5rem)] bg-white border border-[#e2e2e2] shadow-lg py-1">
          <button onClick={() => { close(); onEdit(); }} className={`${item} text-[#0B1F45] font-semibold`}>Editar</button>
          <button onClick={() => { close(); onDuplicate(); }} className={`${item} text-[#0B1F45]`}>Duplicar</button>

          <div className={label}>Reenviar ao cliente</div>
          <button disabled={!hasWa} onClick={() => { close(); onResend(["whatsapp"]); }} className={`${item} text-[#1F7A44] disabled:text-[#c9c9c9] disabled:hover:bg-white`}>WhatsApp{hasWa ? ` · ${p.client_phone}` : " — sem número"}</button>
          <button disabled={!hasEmail} onClick={() => { close(); onResend(["email"]); }} className={`${item} text-[#1F7A44] disabled:text-[#c9c9c9] disabled:hover:bg-white`}>E-mail{hasEmail ? ` · ${p.client_email}` : " — sem e-mail"}</button>
          <button disabled={!hasWa || !hasEmail} onClick={() => { close(); onResend(["whatsapp", "email"]); }} className={`${item} text-[#1F7A44] disabled:text-[#c9c9c9] disabled:hover:bg-white`}>Ambos</button>

          <div className={label}>Documento (PDF)</div>
          <button onClick={() => { close(); onDocument("orcamento"); }} className={`${item} text-[#2F5FD0]`}>Orçamento</button>
          <button onClick={() => { close(); onDocument("pedido"); }} className={`${item} text-[#2F5FD0]`}>Pedido de venda</button>
          <button onClick={() => { close(); onDocument("nota"); }} className={`${item} text-[#2F5FD0]`}>Nota de venda</button>
          <button onClick={() => { close(); onDocument("recibo"); }} className={`${item} text-[#2F5FD0]`}>Recibo</button>
          <button onClick={() => { close(); onDocument("termo"); }} className={`${item} text-[#2F5FD0]`}>Termo de recebimento</button>

          <div className="border-t border-[#f0f0f0] mt-1 pt-1">
            <button onClick={() => { close(); onDelete(); }} className={`${item} text-red-600 hover:bg-red-50`}>Excluir</button>
          </div>
        </div>
      )}
    </div>
  );
}
