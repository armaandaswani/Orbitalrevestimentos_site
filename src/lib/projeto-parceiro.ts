/**
 * "Enviar projeto à Orbital" (portal do parceiro, dono, 05/12/2026).
 *
 * O arquiteto passa o projeto do cliente adiante pelo portal: nome e WhatsApp
 * do cliente, produto, ambientes e os arquivos (PDF ou fotos). Os arquivos sobem
 * direto ao storage privado (bucket projetos-parceiros) por URL assinada; o
 * pedido vira uma linha em partner_project_requests com um código curto
 * (/p/<12 base62>) e a folha abre o WhatsApp de vendas com a mensagem pronta.
 *
 * Mesmo arquivo para a folha (EnviarProjetoSheet) e para as rotas: o servidor
 * revalida tudo com as mesmas regras que a tela mostra. Sem import nenhum (roda
 * no node --test, no navegador e no servidor). O parceiro NUNCA vem do corpo da
 * requisição: as rotas passam o id da sessão para validarProjeto.
 */

// ── Opções ───────────────────────────────────────────────────────────────────

export type ProdutoProjeto = "prime" | "luxury" | "techstone" | "nao_sei";

export const PRODUTOS_PROJETO: readonly { readonly value: ProdutoProjeto; readonly label: string }[] = [
  { value: "prime", label: "PFB Prime" },
  { value: "luxury", label: "PFB Luxury" },
  { value: "techstone", label: "TechStone" },
  { value: "nao_sei", label: "Ainda não sei" },
];

/** Linha de apoio do produto, onde houver. */
export const APOIO_PRODUTO: Partial<Record<ProdutoProjeto, string>> = {
  luxury: "Disponível em fevereiro de 2027",
};

export function produtoValido(v: unknown): v is ProdutoProjeto {
  return typeof v === "string" && PRODUTOS_PROJETO.some((p) => p.value === v);
}

export function rotuloProduto(v: unknown): string {
  return PRODUTOS_PROJETO.find((p) => p.value === v)?.label ?? "";
}

export type SituacaoProjeto = "enviado" | "em_atendimento" | "orcamento_enviado" | "fechado" | "nao_seguiu";

export const SITUACOES_PROJETO: readonly SituacaoProjeto[] = ["enviado", "em_atendimento", "orcamento_enviado", "fechado", "nao_seguiu"];

const ROTULO_SITUACAO: Record<SituacaoProjeto, string> = {
  enviado: "Enviado",
  em_atendimento: "Em atendimento",
  orcamento_enviado: "Orçamento enviado",
  fechado: "Fechado",
  nao_seguiu: "Não seguiu",
};

export function situacaoValida(v: unknown): v is SituacaoProjeto {
  return typeof v === "string" && (SITUACOES_PROJETO as readonly string[]).includes(v);
}

export function rotuloSituacao(v: unknown): string {
  return situacaoValida(v) ? ROTULO_SITUACAO[v] : "";
}

// ── Limites ──────────────────────────────────────────────────────────────────

/** Bucket privado dos arquivos (migração 090). */
export const BUCKET_PROJETOS = "projetos-parceiros";

export const MAX_ARQUIVOS = 8;
/** 25 MB, igual ao file_size_limit do bucket. */
export const MAX_BYTES_ARQUIVO = 25 * 1024 * 1024;
export const MIMES_PROJETO: readonly string[] = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
/** O que o seletor de arquivos aceita (tipos e extensões, para o HEIC do iPhone). */
export const ACEITA_ARQUIVOS = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const NOME_CLIENTE_MAX = 80;
export const AMBIENTES_MAX = 400;
export const NOME_ARQUIVO_MAX = 120;

// ── Texto e telefone ─────────────────────────────────────────────────────────

/** Texto de uma linha, sem caracteres de controle, no limite. */
function limpo(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/**
 * Só os dígitos do WhatsApp, sem o 55 do Brasil quando ele veio junto. Mesma
 * regra de digitosFone (lib/parceiro-contato); o teste confere as duas.
 */
export function digitosFoneCliente(v?: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  return (d.length === 12 || d.length === 13) && d.startsWith("55") ? d.slice(2) : d;
}

/** WhatsApp com DDD: 10 ou 11 dígitos (mesma regra de foneValido). */
export function foneClienteValido(v?: unknown): boolean {
  const d = digitosFoneCliente(v);
  return d.length === 10 || d.length === 11;
}

/** (92) 99123-4567 para a mensagem e o painel. */
function foneLegivel(d: string): string {
  if (d.length < 10) return d;
  const corte = d.length === 11 ? 5 : 4;
  return `(${d.slice(0, 2)}) ${d.slice(2, 2 + corte)}-${d.slice(2 + corte)}`;
}

// ── Arquivos ─────────────────────────────────────────────────────────────────

const POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  webp: "image/webp", heic: "image/heic", heif: "image/heif",
};

/**
 * Tipo aceito do arquivo, ou "" se não for aceito. Usa o tipo do navegador e,
 * quando ele vem vazio (HEIC no Chrome), deduz pela extensão. Tipo e extensão
 * precisam concordar: um .pdf que o navegador diz ser HTML não passa.
 */
export function mimeDoArquivo(nome: unknown, tipo: unknown): string {
  const ext = String(nome ?? "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const pelaExt = POR_EXTENSAO[ext] ?? "";
  const t = String(tipo ?? "").toLowerCase().trim().replace("image/jpg", "image/jpeg");
  if (!t) return pelaExt;
  if (!MIMES_PROJETO.includes(t)) return "";
  // Extensão desconhecida com tipo aceito vale (foto sem extensão); conhecida tem de bater.
  if (pelaExt && pelaExt !== t && !(pelaExt.startsWith("image/hei") && t.startsWith("image/hei"))) return "";
  return t;
}

/** Nome seguro para o caminho no storage: sem acento, só [a-z0-9._-], até 100. */
export function nomeSaneado(nome: unknown): string {
  const base = String(nome ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/-*\.-*/g, ".")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "");
  if (!base) return "arquivo";
  if (base.length <= 100) return base;
  const ext = base.match(/\.[a-z0-9]{1,5}$/)?.[0] ?? "";
  return base.slice(0, 100 - ext.length).replace(/[.-]+$/, "") + ext;
}

const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** <partner_id>/<uuid>/<nome saneado> */
export function caminhoArquivo(partnerId: string, uuid: string, nome: string): string {
  return `${partnerId}/${uuid}/${nomeSaneado(nome)}`;
}

/** O caminho está exatamente na pasta deste parceiro, no formato que a rota assina? */
export function caminhoDoParceiro(caminho: unknown, partnerId: unknown): boolean {
  if (typeof caminho !== "string" || typeof partnerId !== "string" || !partnerId) return false;
  if (!new RegExp(`^${UUID_RE}$`, "i").test(partnerId)) return false;
  if (!caminho.startsWith(`${partnerId}/`)) return false;
  const resto = caminho.slice(partnerId.length + 1);
  const m = new RegExp(`^(${UUID_RE})/([a-z0-9._-]{1,100})$`).exec(resto);
  if (!m) return false;
  const nome = m[2];
  return !nome.includes("..") && !nome.startsWith(".");
}

export interface ArquivoPedido { name: string; size: number; mime: string }
export interface ArquivoProjeto extends ArquivoPedido { path: string }

type Erro = { ok: false; erro: string };

function tamanhoValido(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_BYTES_ARQUIVO;
}

/** POST /api/parceiro/projetos/assinar: { arquivos: [{name,size,mime}] }. */
export function validarPedidoAssinatura(bruto: unknown): { ok: true; arquivos: ArquivoPedido[] } | Erro {
  const b = (bruto && typeof bruto === "object" && !Array.isArray(bruto) ? bruto : {}) as Record<string, unknown>;
  if (!Array.isArray(b.arquivos) || !b.arquivos.length) return { ok: false, erro: "Nenhum arquivo." };
  if (b.arquivos.length > MAX_ARQUIVOS) return { ok: false, erro: `Até ${MAX_ARQUIVOS} arquivos.` };
  const arquivos: ArquivoPedido[] = [];
  for (const a of b.arquivos) {
    const x = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
    const name = limpo(x.name, NOME_ARQUIVO_MAX);
    if (!name) return { ok: false, erro: "Arquivo sem nome." };
    if (!tamanhoValido(x.size)) return { ok: false, erro: "Cada arquivo pode ter até 25 MB." };
    const mime = mimeDoArquivo(name, x.mime);
    if (!mime) return { ok: false, erro: "Envie PDF ou fotos (JPG, PNG, WEBP, HEIC)." };
    arquivos.push({ name, size: x.size, mime });
  }
  return { ok: true, arquivos };
}

// ── Validação do envio ───────────────────────────────────────────────────────

export interface DadosProjeto {
  client_name: string;
  client_phone: string;
  produto: ProdutoProjeto;
  ambientes: string | null;
  arquivos: ArquivoProjeto[];
}

/**
 * Confere um envio de POST /api/parceiro/projetos. `partnerId` vem SÓ da
 * sessão; qualquer partner_id do corpo é ignorado. Devolve os dados limpos
 * (só os campos conhecidos) ou a mensagem de erro.
 */
export function validarProjeto(bruto: unknown, partnerId: unknown): { ok: true; dados: DadosProjeto } | Erro {
  if (typeof partnerId !== "string" || !partnerId) return { ok: false, erro: "Sessão expirada." };
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return { ok: false, erro: "Requisição inválida." };
  const b = bruto as Record<string, unknown>;

  const client_name = limpo(b.client_name, NOME_CLIENTE_MAX);
  if (!client_name) return { ok: false, erro: "Falta o nome do cliente." };
  const fone = limpo(b.client_phone, 30);
  if (!foneClienteValido(fone)) return { ok: false, erro: "Confira o WhatsApp do cliente." };
  if (!produtoValido(b.produto)) return { ok: false, erro: "Produto inválido." };
  const ambientes = limpo(b.ambientes, AMBIENTES_MAX) || null;

  const brutos = b.arquivos == null ? [] : b.arquivos;
  if (!Array.isArray(brutos)) return { ok: false, erro: "Arquivos inválidos." };
  if (brutos.length > MAX_ARQUIVOS) return { ok: false, erro: `Até ${MAX_ARQUIVOS} arquivos.` };
  const arquivos: ArquivoProjeto[] = [];
  const vistos = new Set<string>();
  for (const a of brutos) {
    const x = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
    if (!caminhoDoParceiro(x.path, partnerId)) return { ok: false, erro: "Arquivo fora da sua pasta." };
    const path = x.path as string;
    if (vistos.has(path)) return { ok: false, erro: "Arquivo repetido." };
    vistos.add(path);
    if (!tamanhoValido(x.size)) return { ok: false, erro: "Cada arquivo pode ter até 25 MB." };
    const mime = mimeDoArquivo(path, x.mime);
    if (!mime) return { ok: false, erro: "Tipo de arquivo não aceito." };
    const name = limpo(x.name, NOME_ARQUIVO_MAX) || path.split("/").pop()!;
    arquivos.push({ path, name, size: x.size, mime });
  }

  return { ok: true, dados: { client_name, client_phone: digitosFoneCliente(fone), produto: b.produto, ambientes, arquivos } };
}

// ── Código curto e links ─────────────────────────────────────────────────────

export const TAMANHO_CODIGO_PROJETO = 12;

export function formatoCodigo(c: unknown): c is string {
  return typeof c === "string" && /^[0-9A-Za-z]{12}$/.test(c);
}

export const caminhoProjeto = (codigo: string) => `/p/${codigo}`;

/** Link curto dos arquivos, na origem da página (nunca domínio fixo). */
export function linkProjeto(origem: string, codigo: string): string {
  return `${origem.replace(/\/+$/, "")}${caminhoProjeto(codigo)}`;
}

/** Para onde o login do admin volta: só /p/<12 base62>, nada de redirecionamento aberto. */
export function voltaDoLoginAdmin(v: unknown): string | null {
  return typeof v === "string" && /^\/p\/[0-9A-Za-z]{12}$/.test(v) ? v : null;
}

// ── Mensagem do WhatsApp ─────────────────────────────────────────────────────

export interface MensagemProjeto {
  arquiteto: string;
  cupom: string;
  cliente: string;
  foneCliente: string;
  produto: string;
  ambientes?: string | null;
  /** Link curto (/p/<código>), só quando o pedido foi gravado. */
  link?: string | null;
  /** Os arquivos subiram junto (sem eles, a mensagem pede o anexo na conversa). */
  comArquivos: boolean;
}

export const LINHA_ANEXE = "Anexe o projeto aqui na conversa 📎";

export function mensagemProjeto(m: MensagemProjeto): string {
  const nome = limpo(m.arquiteto, 80);
  const cupom = limpo(m.cupom, 40);
  const produto = rotuloProduto(m.produto);
  const apoio = APOIO_PRODUTO[m.produto as ProdutoProjeto];
  const ambientes = limpo(m.ambientes, AMBIENTES_MAX);
  const linhas = [
    `Olá! Aqui é ${nome || "um parceiro da Orbital"}${cupom ? ` (cupom ${cupom})` : ""}, pelo portal de parceiros. Tenho um projeto para vocês:`,
    "",
    `Cliente: ${limpo(m.cliente, NOME_CLIENTE_MAX)}`,
    `WhatsApp do cliente: ${foneLegivel(digitosFoneCliente(m.foneCliente))}`,
    `Produto: ${produto}${apoio ? ` (${apoio.charAt(0).toLowerCase()}${apoio.slice(1)})` : ""}`,
    `Ambientes e medidas: ${ambientes || "estão no projeto"}`,
  ];
  if (m.link && m.comArquivos) linhas.push(`Projeto: ${m.link}`);
  else if (m.link) linhas.push(`Ficha do pedido: ${m.link}`);
  if (!m.link || !m.comArquivos) linhas.push("", LINHA_ANEXE);
  return linhas.join("\n");
}

/** `numero`: o WhatsApp de vendas (WHATSAPP_VENDAS, lib/contato). */
export function linkWhatsappProjeto(numero: string, m: MensagemProjeto): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagemProjeto(m))}`;
}

// ── Rascunho (sessão expirada no meio) ───────────────────────────────────────

export const CHAVE_RASCUNHO_PROJETO = "orbital_projeto_rascunho";
const RASCUNHO_VALE_MS = 24 * 3600 * 1000;

export interface RascunhoProjeto {
  cliente: string;
  fone: string;
  produto: ProdutoProjeto | "";
  ambientes: string;
  /** Havia arquivos escolhidos (eles não cabem no rascunho: a tela pede de novo). */
  tinhaArquivos: boolean;
}

export function rascunhoParaTexto(partnerId: string, d: RascunhoProjeto, agora = Date.now()): string {
  return JSON.stringify({ p: partnerId, t: agora, d });
}

/** Lê o rascunho só do mesmo parceiro e dentro de 24 h; limpa cada campo. */
export function rascunhoDeTexto(txt: string | null | undefined, partnerId: string, agora = Date.now()): RascunhoProjeto | null {
  if (!txt) return null;
  try {
    const j = JSON.parse(txt) as { p?: unknown; t?: unknown; d?: Record<string, unknown> };
    if (j.p !== partnerId || typeof j.t !== "number" || agora - j.t > RASCUNHO_VALE_MS || !j.d) return null;
    const d = j.d;
    return {
      cliente: typeof d.cliente === "string" ? d.cliente.slice(0, NOME_CLIENTE_MAX) : "",
      fone: digitosFoneCliente(typeof d.fone === "string" ? d.fone : "").slice(0, 11),
      produto: produtoValido(d.produto) ? d.produto : "",
      ambientes: typeof d.ambientes === "string" ? d.ambientes.slice(0, AMBIENTES_MAX) : "",
      tinhaArquivos: d.tinhaArquivos === true,
    };
  } catch {
    return null;
  }
}
