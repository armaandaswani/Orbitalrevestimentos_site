/**
 * Calendário dos e-mails aos arquitetos.
 *
 * Regra do dono (02/12/2026): duas mensagens por semana, aprovadas uma vez por
 * mês. No dia 2 o sistema monta a fila do mês e manda a revisão; no dia 4 vai
 * um lembrete. Nada sai sem o OK do dono (desde 06/12/2026 o silêncio não
 * aprova mais). Os envios do mês começam no dia 6.
 *
 * Dias: terça e quinta, 10h em Manaus (14h UTC). Feriado não recebe nada
 * (dono, 06/12/2026): o envio passa para o dia útil anterior e, se não der,
 * para o seguinte. Ex.: terça 8/12 (Conceição) vira segunda 7/12.
 *
 * Tudo aqui é puro (sem banco), para testar com `node --test`.
 */

/** Dia do mês em que a revisão é enviada ao dono. */
export const DIA_REVISAO = 2;
/** Dia do lembrete, se o mês ainda não foi aprovado. */
export const DIA_LEMBRETE = 4;
/** Primeiro dia do mês em que um e-mail pode sair. */
export const PRIMEIRO_DIA_DE_ENVIO = 6;
/** Terça (2) e quinta (4), como em Date.getUTCDay(). */
export const DIAS_DA_SEMANA = [2, 4] as const;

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

/** Recesso de fim de ano: de 20/12 a 5/1 ninguém lê e-mail de fornecedor. */
export function emRecesso(diaIso: string): boolean {
  const [, m, d] = diaIso.split("-").map(Number);
  return (m === 12 && d >= 20) || (m === 1 && d <= 5);
}

/** O dia pode receber e-mail? (terça ou quinta, sem feriado e fora do recesso) */
export function diaDeEnvio(diaIso: string): boolean {
  const d = new Date(`${diaIso}T00:00:00Z`);
  if (!(DIAS_DA_SEMANA as readonly number[]).includes(d.getUTCDay())) return false;
  if (feriados(d.getUTCFullYear()).has(diaIso)) return false;
  return !emRecesso(diaIso);
}

/**
 * Dia em que a campanha não manda nada, nem continuação: domingo (dono,
 * 07/12/2026: "jamais num domingo"), feriado ou recesso.
 */
export function diaSemEnvio(diaIso: string): boolean {
  if (new Date(`${diaIso}T00:00:00Z`).getUTCDay() === 0) return true;
  return feriados(Number(diaIso.slice(0, 4))).has(diaIso) || emRecesso(diaIso);
}

/** Dia útil: segunda a sexta, sem feriado e fora do recesso. */
function diaUtil(diaIso: string): boolean {
  const dow = new Date(`${diaIso}T00:00:00Z`).getUTCDay();
  return dow >= 1 && dow <= 5 && !diaSemEnvio(diaIso);
}

/**
 * Datas de envio de um mês ("AAAA-MM"), a partir de `aPartirDe` (inclusive).
 * Por padrão, do dia 6 ao fim do mês. Terça ou quinta de feriado vai para o
 * dia útil anterior ou, se não der, para o seguinte, dentro do mesmo mês e
 * sem cair em outra terça ou quinta. No recesso não há troca: não sai nada.
 */
export function datasDoMes(mes: string, aPartirDe?: string): string[] {
  const [ano, m] = mes.split("-").map(Number);
  const inicio = aPartirDe ?? iso(data(ano, m, PRIMEIRO_DIA_DE_ENVIO));
  const out: string[] = [];
  for (let d = data(ano, m, 1); d.getUTCMonth() === m - 1; d = somaDias(d, 1)) {
    const s = iso(d);
    if (!(DIAS_DA_SEMANA as readonly number[]).includes(d.getUTCDay())) continue;
    if (diaDeEnvio(s)) {
      if (s >= inicio) out.push(s);
      continue;
    }
    if (emRecesso(s)) continue;
    const troca = [iso(somaDias(d, -1)), iso(somaDias(d, 1))].find(
      (t) => t.slice(0, 7) === mes && t >= inicio && diaUtil(t) && !diaDeEnvio(t) && !out.includes(t),
    );
    if (troca) out.push(troca);
  }
  return out.sort();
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
