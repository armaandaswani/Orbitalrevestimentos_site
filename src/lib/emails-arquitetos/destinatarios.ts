/**
 * Quem recebe os e-mails aos arquitetos.
 *
 * Decisão do dono (02/12/2026): todo mundo que tem e-mail. Junta a base de
 * profissionais (tabela `aniversarios`, espelho da planilha) com os parceiros
 * ativos, um e-mail por pessoa, e tira quem saiu da lista ou não aceita
 * e-mail (`relacionamento_permissoes.pode_email = false`).
 * Puro, para testar com `node --test`.
 */

export interface Contato {
  email: string;
  nome: string | null;
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailValido(e: string | null | undefined): e is string {
  return !!e && EMAIL_OK.test(e.trim());
}

/**
 * Empresas que nunca recebem os e-mails aos arquitetos (dono, 07/12/2026):
 * concorrentes e lojas de acabamento. A Haza saiu depois de receber o 1º e-mail.
 * Cada termo é comparado, sem acento, espaço nem pontuação, com o e-mail e o
 * nome. Termo curto demais pegaria gente que não é empresa.
 */
export const EMPRESAS_FORA = ["grupohaza", "mercatto", "mdrevestimentos", "cocil", "comac"];
const EMAILS_FORA = new Set(["compras@grupohaza.com.br"]);

const compacto = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function empresaFora(c: Contato): boolean {
  const e = c.email.trim().toLowerCase();
  if (EMAILS_FORA.has(e)) return true;
  const alvo = `${compacto(e)}|${compacto(c.nome ?? "")}`;
  return EMPRESAS_FORA.some((t) => alvo.includes(t));
}

/**
 * Junta as listas na ordem dada (a primeira que trouxer o e-mail dá o nome),
 * sem repetir e-mail, sem os bloqueados e sem as empresas de fora.
 */
export function juntaDestinatarios(listas: Contato[][], bloqueados: Set<string>): Contato[] {
  const vistos = new Set<string>();
  const out: Contato[] = [];
  for (const lista of listas) {
    for (const c of lista) {
      if (!emailValido(c.email)) continue;
      const e = c.email.trim().toLowerCase();
      if (vistos.has(e) || bloqueados.has(e) || empresaFora(c)) continue;
      vistos.add(e);
      out.push({ email: e, nome: c.nome?.trim() || null });
    }
  }
  return out;
}
