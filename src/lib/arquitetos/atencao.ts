/**
 * Quem precisa de atenção na aba Arquitetos e o que fazer (dono, 12/12/2026:
 * "Alexandre não é contatado há mais de um mês → mandar mensagem perguntando
 * como ele está"). Roda no navegador do representante e na planilha CSV.
 *
 * Ordem da lista:
 *  1. interesse   abriu ou clicou um e-mail nos últimos 14 dias, depois da última conversa;
 *  2. aniversario aniversário de hoje a 7 dias;
 *  3. esfriando   já conversou, mas não há N dias (padrão 30), quem está há mais tempo primeiro;
 *  4. nunca       nunca conversou (quem já abriu e-mail e quem é parceiro primeiro);
 *  5. em_dia      conversa recente ou reunião marcada.
 * Puro, sem dependências: só datas no fuso de Manaus.
 */

export const DIAS_PADRAO = 30;
export const SINAL_RECENTE_DIAS = 14;
export const ANIVERSARIO_JANELA = 7;

export interface ArquitetoLista {
  id: string;
  nome: string;
  profissao?: string | null;
  escritorio?: string | null;
  instagram?: string | null;
  instagrams?: string[] | null;
  email?: string | null;
  emails?: string[] | null;
  aniversario_dia?: number | null;
  aniversario_mes?: number | null;
  cupom?: string | null;
  sales_rep_id?: string | null;
  ultimo_contato_em?: string | null;
  ultimo_contato_tipo?: string | null;
  ultimo_sinal_em?: string | null;
  ultimo_sinal_resumo?: string | null;
  proxima_reuniao_em?: string | null;
  /** Status da planilha mestre ("Prioridade 1"…), etapa 4 */
  prioridade?: string | null;
}

export type Nivel = "interesse" | "aniversario" | "esfriando" | "nunca" | "em_dia";
export interface Situacao {
  nivel: Nivel;
  titulo: string;
  sugestao: string;
  tom: "quente" | "alerta" | "calmo";
  diasSemContato: number | null;
  diasDoSinal: number | null;
  diasAteAniversario: number | null;
}

const DIA = 86_400_000;
const MANAUS = 4 * 3_600_000; // UTC-4, sem horário de verão
const diaManaus = (t: number) => Math.floor((t - MANAUS) / DIA);
const tempo = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
};
const dd = (n: number) => String(n).padStart(2, "0");

export function haQuanto(dias: number): string {
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

/** Dias até o próximo aniversário (0 = hoje), no calendário de Manaus. */
export function diasAteAniversario(dia: number | null | undefined, mes: number | null | undefined, agora: Date): number | null {
  if (!dia || !mes || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const hoje = new Date(agora.getTime() - MANAUS);
  const y = hoje.getUTCFullYear();
  const base = Date.UTC(y, hoje.getUTCMonth(), hoje.getUTCDate());
  let alvo = Date.UTC(y, mes - 1, dia);
  if (alvo < base) alvo = Date.UTC(y + 1, mes - 1, dia);
  return Math.round((alvo - base) / DIA);
}

function dataHora(t: number): string {
  const d = new Date(t - MANAUS);
  return `${dd(d.getUTCDate())}/${dd(d.getUTCMonth() + 1)} às ${dd(d.getUTCHours())}h${d.getUTCMinutes() ? dd(d.getUTCMinutes()) : ""}`;
}

export function situacao(a: ArquitetoLista, agora: Date, dias = DIAS_PADRAO): Situacao {
  const hoje = diaManaus(agora.getTime());
  const contato = tempo(a.ultimo_contato_em);
  const sinal = tempo(a.ultimo_sinal_em);
  const reuniao = tempo(a.proxima_reuniao_em);
  const diasSemContato = contato !== null ? Math.max(0, hoje - diaManaus(contato)) : null;
  const diasDoSinal = sinal !== null ? Math.max(0, hoje - diaManaus(sinal)) : null;
  const niver = diasAteAniversario(a.aniversario_dia, a.aniversario_mes, agora);
  const base = { diasSemContato, diasDoSinal, diasAteAniversario: niver };
  const temReuniao = reuniao !== null && reuniao > agora.getTime();

  if (sinal !== null && diasDoSinal !== null && diasDoSinal <= SINAL_RECENTE_DIAS && (contato === null || sinal > contato) && !temReuniao) {
    const oque = a.ultimo_sinal_resumo?.trim() || "Abriu um e-mail da Orbital";
    // Etapas 2 e 3: o arquiteto escreveu no WhatsApp ou no Direct e ninguém respondeu.
    if (oque.startsWith("Mandou ")) {
      const onde = oque.includes("no Direct") ? "Responda no Direct 📸" : "Responda no WhatsApp 💬";
      return { ...base, nivel: "interesse", tom: "alerta", titulo: "Mensagem sem resposta 📩", sugestao: `${oque.replace(/ no dia$/, "")} ${haQuanto(diasDoSinal)}. ${onde}` };
    }
    return { ...base, nivel: "interesse", tom: "quente", titulo: "Mostrou interesse 👀", sugestao: `${oque} ${haQuanto(diasDoSinal)}. Bom momento para puxar conversa 💬` };
  }
  if (niver !== null && niver <= ANIVERSARIO_JANELA) {
    const quando = `${dd(a.aniversario_dia!)}/${dd(a.aniversario_mes!)}`;
    return {
      ...base, nivel: "aniversario", tom: "quente",
      titulo: niver === 0 ? "Aniversário hoje 🎂" : niver === 1 ? "Aniversário amanhã 🎂" : `Aniversário dia ${quando} 🎂`,
      sugestao: "Mande os parabéns e pergunte como vão os projetos 🥳",
    };
  }
  if (temReuniao) {
    return { ...base, nivel: "em_dia", tom: "calmo", titulo: "Reunião marcada 📅", sugestao: `Dia ${dataHora(reuniao!)}. Vale confirmar na véspera.` };
  }
  if (diasSemContato !== null && diasSemContato >= dias) {
    return { ...base, nivel: "esfriando", tom: "alerta", titulo: `Sem contato há ${diasSemContato} dias`, sugestao: "Mande uma mensagem perguntando como vão as coisas e os projetos 💬" };
  }
  if (contato === null) {
    return {
      ...base, nivel: "nunca", tom: "calmo", titulo: "Ainda sem conversa",
      sugestao: sinal !== null ? "Já abriu e-mail nosso. Que tal se apresentar? 👋" : "Que tal se apresentar e contar da Orbital? 👋",
    };
  }
  return { ...base, nivel: "em_dia", tom: "calmo", titulo: "Conversa em dia ✨", sugestao: `Último contato ${haQuanto(diasSemContato!)}.` };
}

const colar = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function ordenar<T extends ArquitetoLista>(lista: T[], agora: Date, dias = DIAS_PADRAO): (T & { situacao: Situacao })[] {
  const comSit = lista.map((a) => ({ ...a, situacao: situacao(a, agora, dias) }));
  const chave = (a: (typeof comSit)[number]): number[] => {
    const s = a.situacao;
    const sinal = tempo(a.ultimo_sinal_em) ?? 0;
    switch (s.nivel) {
      case "interesse": return [0, -sinal];
      case "aniversario": return [1, s.diasAteAniversario ?? 99];
      case "esfriando": return [2, -(s.diasSemContato ?? 0)];
      case "nunca": return [3, sinal ? 0 : 1, -sinal, a.cupom ? 0 : 1];
      default: return [4, tempo(a.proxima_reuniao_em) && tempo(a.proxima_reuniao_em)! > agora.getTime() ? 1 : 0, -(s.diasSemContato ?? 0)];
    }
  };
  return comSit.sort((a, b) => {
    const x = chave(a), y = chave(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? 0) - (y[i] ?? 0);
      if (d) return d;
    }
    return colar.compare(a.nome, b.nome) || (a.id < b.id ? -1 : 1);
  });
}

export type FiltroSituacao = "todos" | "atencao" | "sem_contato" | "nunca" | "sinal" | "prioridade";
export interface Filtros {
  situacao: FiltroSituacao;
  dias: number;
  escritorio: string;
  /** "todos" | "meus" | "sem" | id de um representante */
  responsavel: string;
  busca: string;
  meuId: string | null;
}

export const semAcento = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function passaFiltro(a: ArquitetoLista & { situacao: Situacao }, f: Filtros, agora: Date): boolean {
  const s = a.situacao;
  if (f.situacao === "atencao" && !["interesse", "aniversario", "esfriando"].includes(s.nivel)) return false;
  if (f.situacao === "sem_contato" && !(s.diasSemContato !== null && s.diasSemContato >= f.dias)) return false;
  if (f.situacao === "nunca" && s.diasSemContato !== null) return false;
  if (f.situacao === "prioridade" && !/^prioridade/i.test(a.prioridade?.trim() ?? "")) return false;
  if (f.situacao === "sinal") {
    const t = tempo(a.ultimo_sinal_em);
    if (t === null || agora.getTime() - t > SINAL_RECENTE_DIAS * DIA) return false;
  }
  if (f.escritorio && semAcento(a.escritorio) !== semAcento(f.escritorio)) return false;
  if (f.responsavel === "meus" && (!f.meuId || a.sales_rep_id !== f.meuId)) return false;
  if (f.responsavel === "sem" && a.sales_rep_id) return false;
  if (!["todos", "meus", "sem"].includes(f.responsavel) && a.sales_rep_id !== f.responsavel) return false;
  const q = semAcento(f.busca).replace(/^@+/, "");
  if (q) {
    const alvo = [a.nome, a.escritorio, a.instagram, ...(a.instagrams ?? []), a.email, ...(a.emails ?? [])].map(semAcento).join(" ");
    if (!q.split(/\s+/).every((p) => alvo.includes(p))) return false;
  }
  return true;
}
