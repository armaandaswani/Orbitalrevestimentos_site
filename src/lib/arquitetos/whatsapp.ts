/**
 * Etapa 2 da aba Arquitetos (dono, 13/12/2026): cada dia de conversa no
 * WhatsApp da Ste com um arquiteto vira um registro na linha do tempo. A VM
 * manda só contagens por dia (quantas mensagens do arquiteto, da Ste e da
 * equipe) e a hora da última; nenhum texto de conversa sai da VM.
 *
 * Regras (as mesmas da etapa 1):
 * - Conta como contato: alguém da equipe escreveu, ou o arquiteto escreveu e a
 *   Ste respondeu.
 * - O arquiteto escreveu e ninguém respondeu no dia: sinal (interesse), não zera
 *   o contador; aparece como "Mandou mensagem e ninguém respondeu".
 * - Só a Ste escreveu (boas-vindas fixa, lembrete): mensagem automática, não conta.
 * Puro, para testar com node --test.
 */
import { chaveTelefone } from "./identidade.ts";
import type { Evento } from "./eventos.ts";

export const FONTE_WHATSAPP = "ste";

export interface DiaWhatsapp {
  telefone: string;
  /** AAAA-MM-DD no horário de Manaus. */
  dia: string;
  /** ISO da última mensagem do dia. */
  ultima_em: string;
  cliente: number;
  ste: number;
  equipe: number;
  link?: string | null;
}

const n = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, 10_000) : 0);
const plural = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** Valida e normaliza o que a VM mandou; o que não serve volta como null. */
export function lerDia(x: unknown): DiaWhatsapp | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const tel = chaveTelefone(o.telefone);
  const dia = String(o.dia ?? "");
  const t = Date.parse(String(o.ultima_em ?? ""));
  if (!tel || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || !Number.isFinite(t)) return null;
  const d: DiaWhatsapp = { telefone: tel, dia, ultima_em: new Date(t).toISOString(), cliente: n(o.cliente), ste: n(o.ste), equipe: n(o.equipe) };
  if (d.cliente + d.ste + d.equipe === 0) return null;
  const link = String(o.link ?? "");
  if (/^https:\/\/[^\s]{1,300}$/.test(link)) d.link = link;
  return d;
}

/** Um dia de conversa → o registro da linha do tempo da ficha. */
export function eventoDoDia(arquitetoId: string, d: DiaWhatsapp): Evento {
  const partes = [
    d.cliente ? plural(d.cliente, "mensagem do(a) arquiteto(a)", "mensagens do(a) arquiteto(a)") : "",
    d.equipe ? `${d.equipe} da equipe` : "",
    d.ste ? `${d.ste} da Ste` : "",
  ].filter(Boolean);
  const contagem = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0];
  const base = {
    arquiteto_id: arquitetoId, origem: `wa:${d.telefone}:${d.dia}`, canal: "whatsapp", ocorrido_em: d.ultima_em,
    link: d.link ?? null, fonte: FONTE_WHATSAPP,
  };
  if (d.equipe > 0 || (d.cliente > 0 && d.ste > 0)) {
    return { ...base, tipo: "whatsapp", conta_contato: true, interesse: false, autor: d.equipe > 0 ? "Equipe" : "Ste (IA)", resumo: `Conversa no WhatsApp: ${contagem}` };
  }
  if (d.cliente > 0) {
    return { ...base, tipo: "whatsapp_sem_resposta", conta_contato: false, interesse: true, autor: null, resumo: `Mandou ${plural(d.cliente, "mensagem", "mensagens")} no WhatsApp e ninguém respondeu no dia` };
  }
  return { ...base, tipo: "mensagem_automatica", conta_contato: false, interesse: false, autor: "Ste (IA)", resumo: `Mensagem automática da Ste no WhatsApp (${d.ste})` };
}

/**
 * Telefone (últimos 8) → ficha. Um número que está em duas fichas não decide
 * de quem é a conversa (mesma regra do e-mail na etapa 1).
 */
export function fichasPorTelefone(fichas: { id: string; whatsapp: string | null; telefones: string[] | null }[]): Map<string, string> {
  const ids = new Map<string, Set<string>>();
  for (const f of fichas) {
    for (const t of [f.whatsapp, ...(f.telefones ?? [])]) {
      const k = chaveTelefone(t);
      if (k) ids.set(k, (ids.get(k) ?? new Set()).add(f.id));
    }
  }
  return new Map([...ids].filter(([, s]) => s.size === 1).map(([k, s]) => [k, [...s][0]]));
}

/** O lote da VM → eventos a gravar e o que ficou sem ficha (a VM reenvia na próxima rodada). */
export function eventosDoLote(dias: unknown[], porTelefone: Map<string, string>) {
  const eventos = new Map<string, Evento>();
  let invalidos = 0, semFicha = 0;
  for (const x of dias) {
    const d = lerDia(x);
    if (!d) { invalidos++; continue; }
    const id = porTelefone.get(d.telefone);
    if (!id) { semFicha++; continue; }
    const e = eventoDoDia(id, d);
    eventos.set(e.origem, e);
  }
  return { eventos: [...eventos.values()], invalidos, semFicha };
}
