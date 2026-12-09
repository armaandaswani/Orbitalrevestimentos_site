/**
 * Links assinados dos e-mails aos arquitetos (sair da lista e "foi útil?").
 *
 * A assinatura (HMAC) impede que alguém tire outra pessoa da lista trocando o
 * e-mail na URL. O segredo é o CRON_SECRET do site, que já existe na Vercel.
 * Puro (só node:crypto), para testar com `node --test`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SITE_LINKS = "https://orbitalrevestimentos.com.br";

function b64url(s: string): string {
  return Buffer.from(s, "utf8").toString("base64url");
}

export function deB64url(s: string): string | null {
  try {
    return Buffer.from(s, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

export function assina(segredo: string, ...partes: string[]): string {
  return createHmac("sha256", segredo).update(partes.join("|")).digest("base64url").slice(0, 22);
}

export function confere(segredo: string, assinatura: string | null | undefined, ...partes: string[]): boolean {
  if (!assinatura) return false;
  const esperado = Buffer.from(assina(segredo, ...partes));
  const veio = Buffer.from(assinatura);
  return esperado.length === veio.length && timingSafeEqual(esperado, veio);
}

export function normalizaEmail(e: string): string {
  return e.trim().toLowerCase();
}

/**
 * Link "Sair da lista" de uma pessoa: a página /sair, passo a passo (dono,
 * 07/12/2026). O token é o mesmo de antes; os e-mails já enviados apontam para
 * /api/emails-arquitetos/sair, que redireciona para cá. Um cabeçalho
 * List-Unsubscribe (hoje desligado) teria de apontar para a rota da API, que
 * aceita o POST de um clique (RFC 8058), e não para a página.
 */
export function linkSair(segredo: string, email: string): string {
  const e = normalizaEmail(email);
  return `${SITE_LINKS}/sair?e=${b64url(e)}&t=${assina(segredo, "sair", e)}`;
}

/** Links "Útil" e "Pouco útil" de uma pessoa num e-mail da fila. */
export function linksUtil(segredo: string, filaId: string, email: string): { utilSim: string; utilNao: string } {
  const e = normalizaEmail(email);
  const base = `${SITE_LINKS}/api/emails-arquitetos/util?f=${filaId}&e=${b64url(e)}&t=${assina(segredo, "util", filaId, e)}`;
  return { utilSim: `${base}&v=1`, utilNao: `${base}&v=0` };
}

/**
 * Parâmetros do botão "Receber as amostras" de uma pessoa (dono, 09/12/2026):
 * o pré-contato do site lê o e-mail assinado, busca o nome na base e abre o
 * formulário do arquiteto já com o nome preenchido. Mesmo token do "Sair da
 * lista", com outro propósito na assinatura.
 */
export function paramsAmostras(segredo: string, email: string): string {
  const e = normalizaEmail(email);
  return `a=${b64url(e)}&k=${assina(segredo, "amostras", e)}`;
}
