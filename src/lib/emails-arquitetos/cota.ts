/**
 * Cota diária dos e-mails aos arquitetos. Desde 04/12/2026 a campanha sai pelo
 * Brevo grátis (300 por dia, só dela): padrão 295 desde 07/12/2026 (dono; antes 280), com folga para o teste do
 * dono. Sem BREVO_API_KEY ela volta para a Resend grátis, cujos 100 por dia
 * são de TODOS os e-mails do sistema: aí o padrão é 60. Quando a lista passa
 * da cota, o mesmo e-mail continua nos dias seguintes até chegar a todos, e o
 * que sobra da cota do dia já começa o próximo e-mail da fila.
 */
export type Provedor = "brevo" | "resend";
export const COTA: Record<Provedor, { padrao: number; teto: number }> = {
  brevo: { padrao: 295, teto: 300 },
  resend: { padrao: 60, teto: 100 },
};
/** Item que ficou na fila sem sair (mês não aprovado, cron fora) não sai atrasado depois disso. */
export const ATRASO_MAXIMO_DIAS = 14;

export function cotaDoDia(valor?: string | null, provedor: Provedor = "brevo"): number {
  const { padrao, teto } = COTA[provedor];
  const n = Math.floor(Number(valor));
  if (!Number.isFinite(n) || n < 1) return padrao;
  return Math.min(n, teto);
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
