/**
 * Perfil de quem deixa o contato no fim do Visualizador (dono, 11/12/2026):
 * além do nome e do WhatsApp, a pessoa escolhe se é arquiteto ou proprietário.
 * Mesmos rótulos do pré-contato (`PERFIS` em `contato.ts`).
 */
export const PERFIS_LEAD = [
  { value: "proprietario", label: "Sou proprietário" },
  { value: "arquiteto", label: "Sou arquiteto" },
] as const;

export type PerfilLead = (typeof PERFIS_LEAD)[number]["value"];

/** Aceita só os dois valores conhecidos; qualquer outra coisa vira null. */
export function perfilLead(v: unknown): PerfilLead | null {
  return v === "arquiteto" || v === "proprietario" ? v : null;
}

/** Rótulo curto para o painel: "Arquiteto" ou "Proprietário". */
export function rotuloPerfilLead(v: unknown): string {
  return v === "arquiteto" ? "Arquiteto" : v === "proprietario" ? "Proprietário" : "";
}
