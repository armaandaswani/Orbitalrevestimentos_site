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

// ── Quem conversou e ainda não tem ficha (dono, 14/12/2026) ─────────────────
// A VM manda o dia de toda conversa que a Ste marcou como arquiteto. Quando o
// número ou o @ não está em ficha nenhuma, o dia fica guardado (só contagens e
// horas, como veio) em arquiteto_sem_ficha e aparece no topo da aba com os
// botões Ligar a uma ficha, Criar ficha e Não é arquiteto. Ao resolver, os dias
// guardados entram na linha do tempo, mesmo os que já saíram da janela da VM.

/** Um dia como a VM manda (o formato que eventosDoLote lê). */
export type DiaVm = { canal: Canal; instagram?: string; telefone?: string; dia: string; ultima_em: string; cliente: number; ste: number; equipe: number; link?: string | null };

export interface SemFicha {
  /** 'ig:<@>' ou 'wa:<8 últimos dígitos>'. */
  chave: string;
  canal: Canal;
  /** O @ sem arroba, ou o número como veio (só dígitos). */
  contato: string;
  dias: DiaVm[];
}

const MAX_DIAS_GUARDADOS = 400;

/**
 * Dias do lote cuja conversa não é de ficha nenhuma, por contato. `conhecidos`
 * tem as chaves de todas as fichas ativas, também as que estão em duas fichas
 * (essas não são "sem ficha": são de um escritório e não decidem sozinhas).
 */
export function semFichaDoLote(dias: unknown[], conhecidos: { telefones: Set<string>; instagrams: Set<string> }): SemFicha[] {
  const por = new Map<string, SemFicha>();
  for (const x of dias) {
    const d = lerDia(x);
    if (!d) continue;
    const ig = d.canal === "instagram";
    if ((ig ? conhecidos.instagrams : conhecidos.telefones).has(d.chave)) continue;
    const chave = `${ig ? "ig" : "wa"}:${d.chave}`;
    const contato = ig ? d.chave : String((x as Record<string, unknown>).telefone ?? "").replace(/\D/g, "");
    const item = por.get(chave) ?? { chave, canal: d.canal, contato, dias: [] };
    item.dias.push({
      canal: d.canal, ...(ig ? { instagram: d.chave } : { telefone: contato }), dia: d.dia, ultima_em: d.ultima_em,
      cliente: d.cliente, ste: d.ste, equipe: d.equipe, link: d.link ?? null,
    });
    por.set(chave, item);
  }
  return [...por.values()];
}

/** Junta os dias guardados com os novos: o mesmo dia fica com a versão mais nova; ordem por dia. */
export function juntarDias(antigos: DiaVm[], novos: DiaVm[]): DiaVm[] {
  const m = new Map<string, DiaVm>();
  for (const d of [...antigos, ...novos]) {
    const ja = m.get(d.dia);
    if (!ja || Date.parse(d.ultima_em) >= Date.parse(ja.ultima_em)) m.set(d.dia, d);
  }
  return [...m.values()].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)).slice(-MAX_DIAS_GUARDADOS);
}

/** O que a aba mostra de cada contato sem ficha. */
export function resumoSemFicha(dias: DiaVm[]) {
  const ultima = dias.reduce((m, d) => (d.ultima_em > m ? d.ultima_em : m), "");
  return {
    dias: dias.length,
    mensagens: dias.reduce((s, d) => s + d.cliente, 0),
    ultima_em: ultima || null,
    respondido: dias.some((d) => d.equipe > 0 || (d.cliente > 0 && d.ste > 0)),
  };
}

/** Membro estável da ficha para guardar a ligação: planilha, parceiro, CRM ou e-mail antes do @/número. */
export function membroEstavel(chave: string, fontes: string[] | null | undefined): string {
  const l = [chave, ...(fontes ?? [])];
  for (const p of ["ani:", "par:", "crm:", "mail:"]) { const m = l.find((x) => x.startsWith(p)); if (m) return m; }
  return chave;
}

/** Os mesmos dias, campo a campo (o banco devolve o jsonb com as chaves em outra ordem). */
export function mesmosDias(a: DiaVm[] | null | undefined, b: DiaVm[] | null | undefined): boolean {
  const x = a ?? [], y = b ?? [];
  if (x.length !== y.length) return false;
  const um = (d: DiaVm) => [d.canal, d.instagram ?? "", d.telefone ?? "", d.dia, Date.parse(d.ultima_em), d.cliente, d.ste, d.equipe, d.link ?? ""].join("|");
  return x.every((d, i) => um(d) === um(y[i]));
}
