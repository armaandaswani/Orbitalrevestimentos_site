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
 * Junta as listas na ordem dada (a primeira que trouxer o e-mail dá o nome),
 * sem repetir e-mail e sem os bloqueados.
 */
export function juntaDestinatarios(listas: Contato[][], bloqueados: Set<string>): Contato[] {
  const vistos = new Set<string>();
  const out: Contato[] = [];
  for (const lista of listas) {
    for (const c of lista) {
      if (!emailValido(c.email)) continue;
      const e = c.email.trim().toLowerCase();
      if (vistos.has(e) || bloqueados.has(e)) continue;
      vistos.add(e);
      out.push({ email: e, nome: c.nome?.trim() || null });
    }
  }
  return out;
}
