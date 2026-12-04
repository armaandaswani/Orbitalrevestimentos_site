/**
 * E-mail devolvido (bounce permanente): tirar da lista e, se a pessoa tem
 * outro e-mail anotado na observação da base (alternativo, "antes:", outro
 * perfil do ClubOne...), trocar sozinho pelo próximo que ainda não devolveu.
 * Sem alternativa: e-mail fica vazio e a observação ganha a marca CORRIGIR
 * para a busca no navegador (bio → Facebook → Google → ClubOne).
 */
export const MARCA_CORRIGIR = "CORRIGIR E-MAIL";

const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** E-mails citados na observação, na ordem, sem o morto nem os já devolvidos. */
export function alternativas(observacoes: string | null | undefined, morto: string, devolvidos: Iterable<string> = []): string[] {
  const fora = new Set([morto.toLowerCase(), ...[...devolvidos].map((e) => e.toLowerCase())]);
  const vistos: string[] = [];
  for (const m of (observacoes ?? "").matchAll(RE_EMAIL)) {
    const e = m[0].toLowerCase().replace(/\.+$/, "");
    if (!fora.has(e) && !vistos.includes(e)) vistos.push(e);
  }
  return vistos;
}

/** Texto que entra na observação. `data` em AAAA-MM-DD. */
export function notaDevolvido(morto: string, motivo: string, data: string, novo: string | null): string {
  const quando = `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
  const base = `E-mail ${morto} devolveu (${motivo || "caixa inexistente"}) em ${quando}`;
  return novo ? `${base}; trocado sozinho por ${novo}` : `${base}; ${MARCA_CORRIGIR}: buscar o novo (bio, Facebook, Google, ClubOne)`;
}
