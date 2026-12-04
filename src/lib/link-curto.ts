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

/*
 * Link do documento para o cliente (dono, 04/12/2026: "encurtar"). Antes:
 * /o/<32 hex>?tipo=pedido&imagens=1. Agora: /o/<22 base62>/pedido(/fotos).
 * O id inteiro do pedido continua sendo a credencial da visão do cliente
 * (128 bits, só escrito em base62); nada muda no banco e o formato antigo
 * continua aceito pela rota /o.
 */

/** Tamanho do id do pedido em base62: 62^22 > 2^128. */
export const TAMANHO_ID_BASE62 = 22;
export const TIPOS_DOCUMENTO = ["orcamento", "pedido", "nota", "recibo", "termo"] as const;

/** UUID (com ou sem hífens) → 22 caracteres base62. null se não for UUID. */
export function uuidParaBase62(uuid: string | null | undefined): string | null {
  const hex = String(uuid ?? "").replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  let n = BigInt(`0x${hex}`);
  let out = "";
  for (let i = 0; i < TAMANHO_ID_BASE62; i++) {
    out = ALFABETO_BASE62[Number(n % BigInt(62))] + out;
    n /= BigInt(62);
  }
  return out;
}

/** 22 caracteres base62 → UUID com hífens. null se o texto não couber num UUID. */
export function base62ParaUuid(s: string | null | undefined): string | null {
  const t = String(s ?? "");
  if (!/^[0-9A-Za-z]{22}$/.test(t)) return null;
  let n = BigInt(0);
  for (const c of t) n = n * BigInt(62) + BigInt(ALFABETO_BASE62.indexOf(c));
  if (n >= BigInt(2) ** BigInt(128)) return null;
  const hex = n.toString(16).padStart(32, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Caminho curto do documento: /o/<id base62>, /o/<id>/pedido, /o/<id>/pedido/fotos,
 * /o/<id>/pedido/textos ou /o/<id>/pedido/fotos-textos. O orçamento sem opções
 * fica só /o/<id>. null se o id não for UUID.
 */
export function caminhoDocumento(
  id: string | null | undefined,
  opcoes: { tipo?: string | null; imagens?: boolean; descricoes?: boolean } = {},
): string | null {
  const curto = uuidParaBase62(id);
  if (!curto) return null;
  const tipo = (TIPOS_DOCUMENTO as readonly string[]).includes(String(opcoes.tipo)) ? String(opcoes.tipo) : "orcamento";
  const extras = [opcoes.imagens ? "fotos" : "", opcoes.descricoes ? "textos" : ""].filter(Boolean).join("-");
  if (!extras) return tipo === "orcamento" ? `/o/${curto}` : `/o/${curto}/${tipo}`;
  return `/o/${curto}/${tipo}/${extras}`;
}

/**
 * Lê o link do documento, curto (/o/<22>[/tipo[/fotos-textos]]) ou antigo
 * (/o/<32 hex>?tipo=…&imagens=1&descricoes=1), e devolve o endereço da página
 * do documento. null se o código não for de documento.
 */
export function destinoDocumento(codigo: string, resto: string[], buscaAntiga: URLSearchParams): string | null {
  const hex = codigo.toLowerCase();
  const id = /^[0-9a-f]{32}$/.test(hex)
    ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    : base62ParaUuid(codigo);
  if (!id || resto.length > 2) return null;
  const busca = new URLSearchParams(buscaAntiga);
  if (resto[0] !== undefined) {
    if (!(TIPOS_DOCUMENTO as readonly string[]).includes(resto[0])) return null;
    busca.set("tipo", resto[0]);
  }
  if (resto[1] !== undefined) {
    const extras = resto[1].split("-");
    if (!extras.every((e) => e === "fotos" || e === "textos")) return null;
    if (extras.includes("fotos")) busca.set("imagens", "1");
    if (extras.includes("textos")) busca.set("descricoes", "1");
  }
  if (!busca.get("tipo")) busca.set("tipo", "orcamento");
  return `/admin/pedidos/${id}/documento?${busca.toString()}`;
}
