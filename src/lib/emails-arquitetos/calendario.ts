/**
 * Calendário dos e-mails aos arquitetos.
 *
 * Aprovação uma vez por mês (dono, 02/12/2026). No dia 2 o sistema monta a fila do mês e manda a revisão; no dia 4 vai
 * um lembrete. Nada sai sem o OK do dono (desde 06/12/2026 o silêncio não
 * aprova mais). Os envios do mês começam no dia 6.
 *
 * Dias (dono, 07/12/2026): segunda a sábado, 10h em Manaus (14h UTC), em fluxo
 * contínuo (agendaFluxo, no fim do arquivo). Domingo, feriado, 24/12 e a virada
 * do ano (31/12 e 1/1) não mandam nada, nem continuação. Substitui terça e quinta (02–06/12/2026), que
 * deixava dias da cota parados.
 *
 * Tudo aqui é puro (sem banco), para testar com `node --test`.
 */

/** Dia do mês em que a revisão é enviada ao dono. */
export const DIA_REVISAO = 2;
/** Dia do lembrete, se o mês ainda não foi aprovado. */
export const DIA_LEMBRETE = 4;
/** Primeiro dia do mês em que um e-mail pode sair. */
export const PRIMEIRO_DIA_DE_ENVIO = 6;
/** Data "AAAA-MM-DD" de hoje em Manaus (UTC-4 o ano todo, sem horário de verão). */
export function hojeEmManaus(agora: Date = new Date()): string {
  return new Date(agora.getTime() - 4 * 3600e3).toISOString().slice(0, 10);
}

function data(ano: number, mes: number, dia: number): Date {
  return new Date(Date.UTC(ano, mes - 1, dia));
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return data(ano, mes, dia);
}

function somaDias(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86400e3);
}

/**
 * Feriados nacionais, do Amazonas e de Manaus, mais Carnaval, Quinta e Sexta
 * Santa e Corpus Christi. Dia de feriado não recebe e-mail.
 */
export function feriados(ano: number): Set<string> {
  const p = pascoa(ano);
  const fixos: [number, number][] = [
    [1, 1], // Confraternização
    [4, 21], // Tiradentes
    [5, 1], // Trabalho
    [9, 5], // Elevação do Amazonas
    [9, 7], // Independência
    [10, 12], // Nossa Senhora Aparecida
    [10, 24], // Aniversário de Manaus
    [11, 2], // Finados
    [11, 15], // Proclamação da República
    [11, 20], // Consciência Negra
    [12, 8], // Nossa Senhora da Conceição, padroeira de Manaus
    [12, 25], // Natal
  ];
  const s = new Set(fixos.map(([m, d]) => iso(data(ano, m, d))));
  s.add(iso(somaDias(p, -48))); // segunda de Carnaval
  s.add(iso(somaDias(p, -47))); // terça de Carnaval
  s.add(iso(somaDias(p, -46))); // quarta de Cinzas
  s.add(iso(somaDias(p, -3))); // Quinta Santa
  s.add(iso(somaDias(p, -2))); // Sexta Santa
  s.add(iso(somaDias(p, 60))); // Corpus Christi
  return s;
}

/**
 * Virada do ano (31/12 e 1/1): nada sai, e nenhum e-mail atravessa o ano (o
 * e-mail que não termina antes fica para o ciclo novo). Dono, 07/12/2026:
 * substitui o recesso de 20/12 a 5/1, que parava a jornada por duas semanas.
 */
export function emRecesso(diaIso: string): boolean {
  const [, m, d] = diaIso.split("-").map(Number);
  return (m === 12 && d === 31) || (m === 1 && d === 1);
}

/** Vésperas sem envio (dono, 07/12/2026): 24/12, além de 8 e 25/12 (feriados) e da virada. */
function vesperaSemEnvio(diaIso: string): boolean {
  return diaIso.slice(5) === "12-24";
}

/**
 * Dia em que a campanha não manda nada, nem continuação: domingo (dono,
 * 07/12/2026: "jamais num domingo"), feriado, 24/12 ou a virada do ano.
 */
export function diaSemEnvio(diaIso: string): boolean {
  if (new Date(`${diaIso}T00:00:00Z`).getUTCDay() === 0) return true;
  return feriados(Number(diaIso.slice(0, 4))).has(diaIso) || vesperaSemEnvio(diaIso) || emRecesso(diaIso);
}

/** "2027-01-07" → "qui., 7 de jan." (para a revisão do dono). */
export function dataCurta(diaIso: string): string {
  const d = new Date(`${diaIso}T12:00:00Z`);
  return d.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** "2027-01" → "janeiro de 2027". */
export function nomeDoMes(mes: string): string {
  const d = new Date(`${mes}-15T12:00:00Z`);
  return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Fluxo contínuo (proposta de 07/12/2026, pedido do dono): todo dia de segunda
 * a sábado, fora de feriado, 24/12 e virada, sai a cota inteira. Um e-mail começa no
 * mesmo dia em que o anterior termina, com a sobra da cota; a lista vai sempre
 * na mesma ordem, então ninguém recebe dois no mesmo dia e todos recebem o
 * e-mail N antes do N+1. Um e-mail não começa se não termina antes da virada
 * do ano: fica para o primeiro dia de envio depois dela.
 */
export interface JanelaFluxo {
  inicio: string;
  fim: string;
}

function proximoDia(diaIso: string): string {
  return iso(somaDias(new Date(`${diaIso}T00:00:00Z`), 1));
}

/** Dias com envio a partir de `de` (inclusive), até achar um dia sem envio que seja recesso. */
function capacidadeAteRecesso(de: string, cota: number, limite = 400): number {
  let total = 0;
  for (let d = de, i = 0; i < limite; d = proximoDia(d), i++) {
    if (emRecesso(d)) return total;
    if (!diaSemEnvio(d)) total += cota;
  }
  return Infinity;
}

export function agendaFluxo(opts: { aPartirDe: string; itens: number; pessoas: number; cota: number; jaNaFrente?: number }): JanelaFluxo[] {
  const { itens, pessoas, cota } = opts;
  if (pessoas < 1 || cota < 1) throw new Error("pessoas e cota precisam ser positivas");
  const out: JanelaFluxo[] = [];
  // Um e-mail que já começou antes (de outro mês) e ainda falta terminar.
  let atual: { inicio: string | null; falta: number } | null = opts.jaNaFrente ? { inicio: null, falta: opts.jaNaFrente } : null;
  let d = opts.aPartirDe;
  for (let guarda = 0; out.length < itens && guarda < 2000; d = proximoDia(d), guarda++) {
    if (diaSemEnvio(d)) continue;
    let resta = cota;
    let receberamHoje = 0;
    if (atual) {
      const n = Math.min(resta, atual.falta);
      atual.falta -= n;
      resta -= n;
      receberamHoje = n;
      if (atual.falta > 0) continue;
      if (atual.inicio) out.push({ inicio: atual.inicio, fim: d });
      atual = null;
    }
    // Um começo por dia, e só para quem não recebeu nada hoje.
    const hoje = Math.min(resta, pessoas - receberamHoje);
    if (hoje <= 0 || out.length >= itens) continue;
    // Só começa se cabe inteiro antes do recesso (contando a parte de hoje).
    if (hoje + capacidadeAteRecesso(proximoDia(d), cota) < pessoas) continue;
    atual = { inicio: d, falta: pessoas - hoje };
    if (atual.falta === 0) {
      out.push({ inicio: d, fim: d });
      atual = null;
    }
  }
  return out;
}

/**
 * Um e-mail para `pessoas`, começando hoje com `hojeCabe` envios, termina antes
 * do próximo recesso? (Usado pelo cron antes de começar um e-mail novo.)
 */
export function cabeAntesDoRecesso(hoje: string, pessoas: number, hojeCabe: number, cota: number): boolean {
  return hojeCabe > 0 && hojeCabe + capacidadeAteRecesso(proximoDia(hoje), cota) >= pessoas;
}
