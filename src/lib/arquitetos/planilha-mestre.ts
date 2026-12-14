/**
 * Etapa 4 da aba Arquitetos no portal dos representantes (dono, 14/12/2026):
 * "ler o sheets atualizado para entender o que aconteceu em cada caso e
 * entregar toda a informação em um local só para o meu RP".
 *
 * A planilha mestre "Aniversários Profissionais – Arquitetos" (aba
 * Profissionais) é a única que guarda Status (Prioridade 1…), Próxima ação,
 * Observações, Fonte e "Pontuou (Metropolitano)". Um script dentro da própria
 * planilha manda essas colunas, de hora em hora, para
 * /api/arquitetos/planilha-mestre, que grava em arquiteto_planilha (migração
 * 099). A ficha lê de lá, pela ref (P123) ou pelo e-mail da linha. As colunas
 * de e-mail da planilha são cópia do próprio site e não voltam por aqui.
 * Puro, para testar com node --test.
 */
import { chaveEmail } from "./identidade.ts";

export interface LinhaMestre {
  ref: string;
  email: string | null;
  status: string | null;
  proxima_acao: string | null;
  observacoes: string | null;
  fonte: string | null;
  pontuou: string | null;
}

const CAMPOS = ["status", "proxima_acao", "observacoes", "fonte", "pontuou"] as const;
const MAX_TEXTO = 2000;
export const MAX_LINHAS = 5000;
/** Abaixo disso a leitura da planilha é tida como quebrada e nada é apagado (a aba tem ~700 linhas). */
export const MINIMO_PARA_APAGAR = 300;

const texto = (v: unknown): string | null => {
  const s = typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "";
  return s ? s.slice(0, MAX_TEXTO) : null;
};

export function validarLinhas(x: unknown): { ok: true; linhas: LinhaMestre[]; ignoradas: number } | { ok: false; erro: string } {
  const brutas = (x && typeof x === "object" ? (x as { linhas?: unknown }).linhas : null);
  if (!Array.isArray(brutas)) return { ok: false, erro: "linhas: lista obrigatória" };
  if (brutas.length > MAX_LINHAS) return { ok: false, erro: `no máximo ${MAX_LINHAS} linhas` };
  const porRef = new Map<string, LinhaMestre>();
  let ignoradas = 0;
  for (const b of brutas) {
    const r = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
    const ref = String(r.ref ?? "").trim().toUpperCase();
    if (!/^P\d{3,5}$/.test(ref)) { ignoradas++; continue; }
    const l: LinhaMestre = { ref, email: chaveEmail(texto(r.email)), status: null, proxima_acao: null, observacoes: null, fonte: null, pontuou: null };
    for (const c of CAMPOS) l[c] = texto(r[c]);
    porRef.delete(ref); // a última linha com a mesma ref vale, no lugar dela
    porRef.set(ref, l);
  }
  return { ok: true, linhas: [...porRef.values()], ignoradas };
}

const igual = (a: LinhaMestre, b: LinhaMestre) => a.email === b.email && CAMPOS.every((c) => (a[c] ?? null) === (b[c] ?? null));

/** O que muda no banco. Idempotente: rodar de novo com o mesmo conteúdo não grava nada. */
export function planoPlanilha(novas: LinhaMestre[], banco: LinhaMestre[]): { gravar: LinhaMestre[]; apagar: string[] } {
  const doBanco = new Map(banco.map((l) => [l.ref, l]));
  const gravar = novas.filter((l) => { const ja = doBanco.get(l.ref); return !ja || !igual(ja, l); });
  const refs = new Set(novas.map((l) => l.ref));
  const apagar = novas.length >= MINIMO_PARA_APAGAR ? banco.filter((l) => !refs.has(l.ref)).map((l) => l.ref).sort() : [];
  return { gravar, apagar };
}

export interface DaPlanilha {
  refs: string[];
  prioridade: string | null;
  proximas_acoes: string[];
  observacoes: string[];
  fontes: string[];
  pontuou_metropolitano: boolean;
}

const unicos = (l: (string | null)[]) => [...new Set(l.filter((x): x is string => !!x))];

/** Quem mais existe: refs das outras fichas e e-mails que estão em mais de uma ficha. */
export interface OutrasFichas { refs: Set<string>; emailsAmbiguos: Set<string> }

export function outrasFichas(fichas: { id: string; ref?: string | null; email?: string | null; emails?: string[] | null }[], exceto?: string): OutrasFichas {
  const refs = new Set<string>();
  const conta = new Map<string, number>();
  for (const f of fichas) {
    if (f.id !== exceto && f.ref?.trim()) refs.add(f.ref.trim().toUpperCase());
    for (const e of new Set([f.email, ...(f.emails ?? [])].map(chaveEmail).filter((x): x is string => !!x))) conta.set(e, (conta.get(e) ?? 0) + 1);
  }
  return { refs, emailsAmbiguos: new Set([...conta].filter(([, n]) => n > 1).map(([e]) => e)) };
}

/**
 * As linhas da planilha de uma ficha: a da ref primeiro, depois as que casam pelo e-mail
 * (2º e-mail da mesma pessoa). Pelo e-mail só entra linha cuja ref não é de outra ficha e
 * cujo e-mail não está em duas fichas (e-mail de escritório dividido não decide).
 */
export function daFicha(linhas: LinhaMestre[], ficha: { ref: string | null | undefined; emails: (string | null)[] }, outras?: OutrasFichas): DaPlanilha {
  const ref = ficha.ref?.trim().toUpperCase() || null;
  const emails = new Set(ficha.emails.map((e) => chaveEmail(e)).filter(Boolean));
  const peloEmail = (l: LinhaMestre) => !!l.email && emails.has(l.email) && !outras?.refs.has(l.ref) && !outras?.emailsAmbiguos.has(l.email);
  const minhas = linhas
    .filter((l) => (ref && l.ref === ref) || peloEmail(l))
    .sort((a, b) => (a.ref === ref ? -1 : b.ref === ref ? 1 : a.ref < b.ref ? -1 : 1));
  return {
    refs: minhas.map((l) => l.ref),
    prioridade: minhas.map((l) => l.status).find(Boolean) ?? null,
    proximas_acoes: unicos(minhas.map((l) => l.proxima_acao)),
    observacoes: unicos(minhas.map((l) => l.observacoes)),
    fontes: unicos(minhas.map((l) => l.fonte)),
    pontuou_metropolitano: minhas.some((l) => /^sim/i.test(l.pontuou ?? "")),
  };
}

/** Índice para a lista: ficha → status da planilha, com a mesma regra de daFicha. */
export function indicePorFicha(linhas: LinhaMestre[], fichas: { id: string; ref?: string | null; email?: string | null; emails?: string[] | null }[]) {
  const { refs, emailsAmbiguos } = outrasFichas(fichas);
  const porRef = new Map(linhas.map((l) => [l.ref, l]));
  const porEmail = new Map<string, LinhaMestre>();
  // Pelo e-mail, só linha sem ficha própria (ref fora das fichas) e e-mail de uma ficha só.
  for (const l of linhas) if (l.email && !refs.has(l.ref) && !emailsAmbiguos.has(l.email) && !porEmail.has(l.email)) porEmail.set(l.email, l);
  return (ficha: { ref: string | null | undefined; email?: string | null; emails?: string[] | null }): string | null => {
    const r = ficha.ref ? porRef.get(ficha.ref.trim().toUpperCase()) : undefined;
    if (r?.status) return r.status;
    for (const e of [ficha.email, ...(ficha.emails ?? [])]) {
      const l = porEmail.get(chaveEmail(e) ?? "");
      if (l?.status) return l.status;
    }
    return null;
  };
}
