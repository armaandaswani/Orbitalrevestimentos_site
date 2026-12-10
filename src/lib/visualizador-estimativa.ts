/**
 * Medidas que a IA de análise estima na foto (largura e altura da superfície a revestir, em metros).
 * Servem só para o render contar placas e emendas (dono, 05/12/2026); nunca entram como medida do
 * cliente na metragem do consultor. Sem React e sem servidor: roda na rota e no node --test.
 */

const medida = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(",", ".")) : NaN;
  return isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
};

/** Largura até 30 m e altura até 10 m, a partir de 0,3 m; se uma falta, as duas ficam de fora. */
export function medidasDaArea(a: unknown): { larguraM: number | null; alturaM: number | null } {
  const o = (a && typeof a === "object" ? a : {}) as { larguraM?: unknown; alturaM?: unknown };
  const larguraM = medida(o.larguraM, 0.3, 30);
  const alturaM = medida(o.alturaM, 0.3, 10);
  return larguraM !== null && alturaM !== null ? { larguraM, alturaM } : { larguraM: null, alturaM: null };
}

/**
 * Quanto da largura da superfície aparece na foto (dono, 10/12/2026): a parede pode continuar fora do
 * quadro, e o render desenha as emendas só no pedaço visível. Nunca passa da largura inteira.
 */
export function larguraVisivelDaArea(a: unknown, larguraM: number | null): number | null {
  if (!larguraM) return null;
  const o = (a && typeof a === "object" ? a : {}) as { larguraVisivelM?: unknown };
  const v = medida(o.larguraVisivelM, 0.3, 30);
  return v === null ? null : Math.min(v, larguraM);
}
