/**
 * Conversas da Ste com arquitetos na linha do tempo da aba Arquitetos do
 * portal dos representantes. Etapa 2 (13/12/2026): WhatsApp. Etapa 3
 * (13/12/2026): Direct e comentários do Instagram. A VM manda só contagens por
 * dia (quantas mensagens do arquiteto, da Ste e da equipe) e a hora da última;
 * nenhum texto de conversa ou de comentário sai da VM.
 *
 * Regras (as mesmas da etapa 1):
 * - Conta como contato: alguém da equipe escreveu, ou o arquiteto escreveu e a
 *   Ste respondeu.
 * - O arquiteto escreveu e ninguém respondeu no dia: sinal (interesse), não zera
 *   o contador; aparece como "Mandou mensagem e ninguém respondeu".
 * - Só a Ste escreveu (boas-vindas fixa, lembrete): mensagem automática, não conta.
 * - Comentário num post: sinal de interesse, não é conversa.
 * Puro, para testar com node --test.
 */
import { chaveInstagram, chaveTelefone } from "./identidade.ts";
import type { Evento } from "./eventos.ts";

export const FONTE_STE = "ste";

export type Canal = "whatsapp" | "instagram";

export interface DiaConversa {
  canal: Canal;
  /** Últimos 8 dígitos (WhatsApp) ou o @ sem arroba (Instagram). */
  chave: string;
  /** AAAA-MM-DD no horário de Manaus. */
  dia: string;
  /** ISO da última mensagem do dia. */
  ultima_em: string;
  cliente: number;
  ste: number;
  equipe: number;
  link?: string | null;
}

export interface Comentario {
  chave: string;
  id: string;
  em: string;
  tipo: string;
}

const n = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(v as number, 10_000) : 0);
const plural = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const iso = (v: unknown): string | null => {
  const t = Date.parse(String(v ?? ""));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/** Valida e normaliza um dia de conversa da VM; o que não serve volta como null. */
export function lerDia(x: unknown): DiaConversa | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const canal: Canal = o.canal === "instagram" ? "instagram" : "whatsapp";
  const chave = canal === "instagram" ? chaveInstagram(o.instagram) : chaveTelefone(o.telefone);
  const dia = String(o.dia ?? "");
  const ultima = iso(o.ultima_em);
  if (!chave || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || !ultima) return null;
  const d: DiaConversa = { canal, chave, dia, ultima_em: ultima, cliente: n(o.cliente), ste: n(o.ste), equipe: n(o.equipe) };
  if (d.cliente + d.ste + d.equipe === 0) return null;
  const link = String(o.link ?? "");
  if (/^https:\/\/[^\s]{1,300}$/.test(link)) d.link = link;
  return d;
}

/** Um dia de conversa → o registro da linha do tempo da ficha. */
export function eventoDoDia(arquitetoId: string, d: DiaConversa): Evento {
  const ig = d.canal === "instagram";
  const onde = ig ? "no Direct" : "no WhatsApp";
  const partes = [
    d.cliente ? plural(d.cliente, "mensagem do(a) arquiteto(a)", "mensagens do(a) arquiteto(a)") : "",
    d.equipe ? `${d.equipe} da equipe` : "",
    d.ste ? `${d.ste} da Ste` : "",
  ].filter(Boolean);
  const contagem = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0];
  const base = {
    arquiteto_id: arquitetoId, origem: `${ig ? "ig" : "wa"}:${d.chave}:${d.dia}`, canal: d.canal, ocorrido_em: d.ultima_em,
    link: d.link ?? null, fonte: FONTE_STE,
  };
  if (d.equipe > 0 || (d.cliente > 0 && d.ste > 0)) {
    return { ...base, tipo: ig ? "direct" : "whatsapp", conta_contato: true, interesse: false, autor: d.equipe > 0 ? "Equipe" : "Ste (IA)", resumo: `Conversa ${onde}: ${contagem}` };
  }
  if (d.cliente > 0) {
    return { ...base, tipo: ig ? "direct_sem_resposta" : "whatsapp_sem_resposta", conta_contato: false, interesse: true, autor: null, resumo: `Mandou ${plural(d.cliente, "mensagem", "mensagens")} ${onde} e ninguém respondeu no dia` };
  }
  return { ...base, tipo: "mensagem_automatica", conta_contato: false, interesse: false, autor: "Ste (IA)", resumo: `Mensagem automática da Ste ${onde} (${d.ste})` };
}

const COMENTARIO: Record<string, string> = {
  question: "Comentou num post do Instagram com uma pergunta",
  interest: "Comentou num post do Instagram mostrando interesse",
  praise: "Elogiou um post do Instagram",
  complaint: "Comentou num post do Instagram com uma reclamação",
};

/** Valida um comentário da VM; spam fica fora. */
export function lerComentario(x: unknown): Comentario | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const chave = chaveInstagram(o.instagram);
  const id = String(o.id ?? "");
  const em = iso(o.em);
  const tipo = String(o.tipo ?? "other");
  if (!chave || !/^[\w-]{1,64}$/.test(id) || !em || tipo === "spam") return null;
  return { chave, id, em, tipo };
}

export function eventoDoComentario(arquitetoId: string, c: Comentario): Evento {
  return {
    arquiteto_id: arquitetoId, origem: `igc:${c.id}`, tipo: "comentario", canal: "instagram", ocorrido_em: c.em,
    resumo: COMENTARIO[c.tipo] ?? "Comentou num post do Instagram", link: null, autor: null, fonte: FONTE_STE,
    conta_contato: false, interesse: true,
  };
}

type FichaChaves = { id: string; whatsapp?: string | null; telefones?: string[] | null; instagram?: string | null; instagrams?: string[] | null };

/**
 * Chave → ficha. Uma chave que está em duas fichas não decide de quem é a
 * conversa (mesma regra do e-mail na etapa 1).
 */
function unicos(pares: [string | null, string][]): Map<string, string> {
  const ids = new Map<string, Set<string>>();
  for (const [k, id] of pares) if (k) ids.set(k, (ids.get(k) ?? new Set()).add(id));
  return new Map([...ids].filter(([, s]) => s.size === 1).map(([k, s]) => [k, [...s][0]]));
}
/** Telefone pelos últimos 8 dígitos. */
export function fichasPorTelefone(fichas: FichaChaves[]): Map<string, string> {
  return unicos(fichas.flatMap((f) => [f.whatsapp, ...(f.telefones ?? [])].map((t) => [chaveTelefone(t), f.id] as [string | null, string])));
}
/** Todos os @ de uma ficha (o principal e os outros), sem arroba e em minúsculas. */
export function arrobasDaFicha(f: Pick<FichaChaves, "instagram" | "instagrams">): string[] {
  return [...new Set([f.instagram, ...(f.instagrams ?? [])].map(chaveInstagram).filter((v): v is string => !!v))];
}
/** @ do Instagram → ficha; vale o principal e os outros (o pessoal da Bianca cai na ficha dela). */
export function fichasPorInstagram(fichas: FichaChaves[]): Map<string, string> {
  return unicos(fichas.flatMap((f) => arrobasDaFicha(f).map((k) => [k, f.id] as [string, string])));
}

/** O lote da VM → eventos a gravar e o que ficou sem ficha (a VM reenvia na próxima rodada). */
export function eventosDoLote(
  dias: unknown[], porTelefone: Map<string, string>, porInstagram: Map<string, string> = new Map(), comentarios: unknown[] = [],
) {
  const eventos = new Map<string, Evento>();
  let invalidos = 0, semFicha = 0;
  for (const x of dias) {
    const d = lerDia(x);
    if (!d) { invalidos++; continue; }
    const id = (d.canal === "instagram" ? porInstagram : porTelefone).get(d.chave);
    if (!id) { semFicha++; continue; }
    const e = eventoDoDia(id, d);
    eventos.set(e.origem, e);
  }
  for (const x of comentarios) {
    const c = lerComentario(x);
    if (!c) { invalidos++; continue; }
    const id = porInstagram.get(c.chave);
    if (!id) { semFicha++; continue; }
    const e = eventoDoComentario(id, c);
    eventos.set(e.origem, e);
  }
  return { eventos: [...eventos.values()], invalidos, semFicha };
}
