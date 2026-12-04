/**
 * Links curtos que o site manda a pessoas (convite de parceiro, criar ou trocar
 * a senha). Dono, 04/12/2026: "todo link que meu site gera tem que ser um link
 * curto que não seja assustador". Sem import nenhum: roda no servidor, no
 * navegador e no `node --test`.
 *
 * O token continua sendo a credencial (uso único, com validade, guardado em
 * partners.reset_token), só que em base62 e curto: 12 caracteres = 62^12 ≈ 2^71
 * combinações, sorteadas pelo crypto do sistema.
 */

export const ALFABETO_BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Convite de parceiro: 12 caracteres (≈ 71 bits). */
export const TAMANHO_TOKEN_CONVITE = 12;
/** Criar/trocar a senha do portal: 16 caracteres (≈ 95 bits). */
export const TAMANHO_TOKEN_SENHA = 16;

/**
 * Token aleatório em base62. Sorteio com rejeição (só bytes < 248 = 4 × 62),
 * para que cada caractere tenha a mesma chance — sem o viés do `byte % 62`.
 */
export function tokenBase62(tamanho: number): string {
  if (!Number.isInteger(tamanho) || tamanho < 1) throw new Error("tamanho inválido");
  let out = "";
  while (out.length < tamanho) {
    const bytes = new Uint8Array(Math.min((tamanho - out.length) * 2 + 8, 4096));
    globalThis.crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b >= 248) continue;
      out += ALFABETO_BASE62[b % 62];
      if (out.length === tamanho) break;
    }
  }
  return out;
}

/** Token do convite novo (12 base62). */
const CONVITE_NOVO = /^[0-9A-Za-z]{12}$/;
/**
 * Token do convite antigo, já enviado antes de 04/12/2026: UUID + 32 hex (68).
 * Folga de 40 a 100 caracteres hex/hífen para qualquer variação; o UUID de 36
 * do "esqueci a senha" continua fora.
 */
const CONVITE_ANTIGO = /^[0-9a-f-]{40,100}$/i;

/**
 * O texto tem cara de token de convite (novo ou antigo)? Barra lixo antes de ir
 * ao banco, e não deixa o token de "esqueci a senha" (16 base62 ou UUID) valer
 * como convite.
 */
export function formatoTokenConvite(token: string | null | undefined): boolean {
  const t = String(token ?? "");
  return CONVITE_NOVO.test(t) || CONVITE_ANTIGO.test(t);
}

/** Token de senha: o novo (16 base62) ou o UUID dos e-mails antigos. */
export function formatoTokenSenha(token: string | null | undefined): boolean {
  const t = String(token ?? "");
  return /^[0-9A-Za-z]{16}$/.test(t) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t);
}

/** Caminho curto do convite: /convite/<token>. */
export const caminhoConvite = (token: string) => `/convite/${encodeURIComponent(token)}`;
/** Caminho curto para criar/trocar a senha: /senha/<token>. */
export const caminhoSenha = (token: string) => `/senha/${encodeURIComponent(token)}`;

/**
 * Caminho curto da simulação do parceiro: /s/<12 primeiros hex do id>. A rota
 * /s/[code] busca a simulação gravada (partner_simulations) e abre o simulador
 * com tudo preenchido. Não é credencial (o link longo já mostrava tudo na URL);
 * 48 bits só evitam colisão e adivinhação casual. Id fora do formato → null.
 */
export function caminhoSimulacao(id: string | null | undefined): string | null {
  const hex = String(id ?? "").replace(/-/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(hex) ? `/s/${hex.slice(0, 12)}` : null;
}
