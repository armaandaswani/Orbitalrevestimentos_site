/**
 * Cota diária dos e-mails aos arquitetos. O plano grátis da Resend manda até
 * 100 e-mails por dia somando TODOS os e-mails do sistema (orçamentos,
 * resumos, clientes). A campanha usa só uma parte e, quando a lista passa da
 * cota, o mesmo e-mail continua nos dias seguintes até chegar a todos.
 */
export const COTA_PADRAO = 60;
/** Item que ficou na fila sem sair (mês não aprovado, cron fora) não sai atrasado depois disso. */
export const ATRASO_MAXIMO_DIAS = 14;

export function cotaDoDia(valor?: string | null): number {
  const n = Math.floor(Number(valor));
  if (!Number.isFinite(n) || n < 1) return COTA_PADRAO;
  return Math.min(n, 100);
}

export interface ItemCandidato {
  id: string;
  envio_em: string;
  status: string;
}

/**
 * Qual item da fila anda hoje: primeiro termina o que já começou a sair
 * ("enviando"); depois o mais antigo "na_fila" cuja data já chegou, desde que
 * não esteja atrasado demais.
 */
export function itemDaVez<T extends ItemCandidato>(itens: T[], hoje: string): T | null {
  const ord = [...itens].sort((a, b) => a.envio_em.localeCompare(b.envio_em));
  const andando = ord.find((i) => i.status === "enviando");
  if (andando) return andando;
  const limite = new Date(`${hoje}T12:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() - ATRASO_MAXIMO_DIAS);
  const desde = limite.toISOString().slice(0, 10);
  return ord.find((i) => i.status === "na_fila" && i.envio_em <= hoje && i.envio_em >= desde) ?? null;
}
