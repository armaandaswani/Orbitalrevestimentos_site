/**
 * Cupom de indicação do parceiro (dono, 07/12/2026): o link do portal
 * (/visualizador?cupom=CÓDIGO, ou o /simulador antigo, que agora leva ao
 * Visualizador) guarda o cupom no navegador por 30 dias. O pré-contato manda o
 * cupom junto na mensagem do WhatsApp e no registro do contato, para a
 * indicação do parceiro não se perder.
 */
export const CHAVE_CUPOM = "orbital-cupom";
export const DIAS_CUPOM = 30;

/** Código em maiúsculas, só letras, números, _ e -, de 2 a 30 caracteres; senão null. */
export function normalizarCupom(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const c = v.trim().toUpperCase();
  return /^[A-Z0-9_-]{2,30}$/.test(c) ? c : null;
}

/** Guarda o cupom do endereço (?cupom=) se houver um válido. */
export function guardarCupomDaUrl(search: string, agora = Date.now()): string | null {
  const codigo = normalizarCupom(new URLSearchParams(search).get("cupom"));
  if (!codigo) return null;
  try {
    localStorage.setItem(CHAVE_CUPOM, JSON.stringify({ codigo, ate: agora + DIAS_CUPOM * 86_400_000 }));
  } catch {}
  return codigo;
}

/** O cupom guardado, se ainda vale. */
export function lerCupom(agora = Date.now()): string | null {
  try {
    const bruto = localStorage.getItem(CHAVE_CUPOM);
    if (!bruto) return null;
    const { codigo, ate } = JSON.parse(bruto) as { codigo?: unknown; ate?: unknown };
    if (typeof ate !== "number" || ate < agora) {
      localStorage.removeItem(CHAVE_CUPOM);
      return null;
    }
    return normalizarCupom(codigo);
  } catch {
    return null;
  }
}
