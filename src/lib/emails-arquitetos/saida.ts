/**
 * "Sair da lista" passo a passo (página /sair): as opções de cada pergunta,
 * a validação das respostas no servidor e o resumo em palavras simples para a
 * planilha e o admin. A página e a API usam as mesmas listas.
 * Puro, para testar com `node --test`.
 */

export interface OpcaoSaida {
  readonly value: string;
  readonly label: string;
  /** Como aparece na planilha e no admin. */
  readonly curto: string;
}

/** Pergunta 1: já conhecia a Orbital antes dos e-mails? */
export const CONHECIA: readonly OpcaoSaida[] = [
  { value: "sim", label: "Sim, já acompanhava 💚", curto: "já conhecia" },
  { value: "ouviu", label: "Já tinha ouvido falar", curto: "já tinha ouvido falar" },
  { value: "nao", label: "Não conhecia", curto: "não conhecia" },
];

/** Pergunta 2 (só para quem já conhecia ou tinha ouvido falar). */
export const VIU_PAINEL: readonly OpcaoSaida[] = [
  { value: "especificou", label: "Já especifiquei em projeto", curto: "já especificou" },
  { value: "viu_aplicado", label: "Já vi aplicado numa obra ou loja", curto: "viu aplicado" },
  { value: "fotos", label: "Só por fotos e vídeos", curto: "só viu por fotos" },
  { value: "nao", label: "Ainda não", curto: "não viu o painel" },
];

/** Pergunta 3: o que fez querer sair (até 2). */
export const MOTIVOS: readonly OpcaoSaida[] = [
  { value: "demais", label: "Recebo e-mails demais", curto: "e-mails demais" },
  { value: "assunto", label: "O assunto não tem a ver com o meu trabalho", curto: "assunto fora do trabalho" },
  { value: "nao_projeta", label: "Não trabalho mais com projetos", curto: "não faz mais projetos" },
  { value: "prefere_redes", label: "Prefiro falar pelo WhatsApp ou Instagram", curto: "prefere WhatsApp ou Instagram" },
  { value: "outro", label: "Outro motivo", curto: "outro motivo" },
];

export const MAX_MOTIVOS = 2;
export const MOTIVO_DEMAIS = "demais";
export const MOTIVO_OUTRO = "outro";
export const MOTIVO_OUTRO_MAX = 200;
export const RECADO_MAX = 1000;

/** sair: tira da lista; mensal: fica, com 1 e-mail por mês; voltar: desfaz a saída. */
export const ACOES = ["sair", "mensal", "voltar"] as const;
export type AcaoSaida = (typeof ACOES)[number];

/** Origens de descadastro que a própria pessoa pode desfazer. "reclamacao" (spam) nunca. */
export const ORIGENS_QUE_VOLTAM = ["link", "pagina", "botao_do_provedor"] as const;

export interface RespostasSaida {
  conhecia: string | null;
  viu_painel: string | null;
  motivos: string[];
  motivo_outro: string | null;
  recado: string | null;
}

const valores = (lista: readonly OpcaoSaida[]) => lista.map((o) => o.value);

/** Texto livre: sem caracteres de controle (menos quebra de linha), aparado e com teto. */
export function limpaTexto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, max).trim();
  return s || null;
}

/**
 * Confere as respostas que vieram da página. Tudo é opcional ("Sair agora"
 * pode chegar sem nada), mas o que vier tem de ser uma das opções.
 */
export function validaRespostas(x: unknown): { ok: true; respostas: RespostasSaida } | { ok: false; erro: string } {
  const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const escolha = (v: unknown, lista: readonly OpcaoSaida[], campo: string): string | null | Error => {
    if (v == null || v === "") return null;
    return typeof v === "string" && valores(lista).includes(v) ? v : new Error(campo);
  };
  const conhecia = escolha(r.conhecia, CONHECIA, "conhecia");
  if (conhecia instanceof Error) return { ok: false, erro: "conhecia inválido" };
  const viu = escolha(r.viu_painel, VIU_PAINEL, "viu_painel");
  if (viu instanceof Error) return { ok: false, erro: "viu_painel inválido" };

  const brutos = r.motivos == null ? [] : r.motivos;
  if (!Array.isArray(brutos)) return { ok: false, erro: "motivos inválidos" };
  const motivos = [...new Set(brutos)];
  if (motivos.length > MAX_MOTIVOS || motivos.some((m) => typeof m !== "string" || !valores(MOTIVOS).includes(m))) {
    return { ok: false, erro: "motivos inválidos" };
  }
  // Ordem fixa (a das opções), para o resumo sair sempre igual.
  const ordenados = valores(MOTIVOS).filter((v) => motivos.includes(v));

  return {
    ok: true,
    respostas: {
      conhecia,
      // A pergunta do painel só existe para quem já conhecia a Orbital.
      viu_painel: conhecia === "nao" ? null : viu,
      motivos: ordenados,
      motivo_outro: ordenados.includes(MOTIVO_OUTRO) ? limpaTexto(r.motivo_outro, MOTIVO_OUTRO_MAX) : null,
      recado: limpaTexto(r.recado, RECADO_MAX),
    },
  };
}

/** Respondeu alguma coisa? ("Sair agora" logo na abertura chega vazio.) */
export function respondeuAlgo(r: Partial<RespostasSaida> | null | undefined): boolean {
  return !!r && !!(r.conhecia || r.viu_painel || r.motivos?.length || r.motivo_outro || r.recado);
}

const curtoDe = (lista: readonly OpcaoSaida[], v: string | null | undefined) => lista.find((o) => o.value === v)?.curto ?? "";

/**
 * Resumo em palavras simples: "já conhecia · viu aplicado · e-mails demais".
 * O recado não entra (só "deixou recado"); o texto do "Outro motivo" entra curto.
 */
export function resumoSaida(r: Partial<RespostasSaida> | null | undefined): string {
  if (!r) return "";
  const partes = [curtoDe(CONHECIA, r.conhecia), curtoDe(VIU_PAINEL, r.viu_painel)];
  for (const m of r.motivos ?? []) {
    if (m === MOTIVO_OUTRO && r.motivo_outro) partes.push(`outro: ${r.motivo_outro.replace(/\s+/g, " ").slice(0, 60)}`);
    else partes.push(curtoDe(MOTIVOS, m));
  }
  if (r.recado) partes.push("deixou recado");
  return partes.filter(Boolean).join(" · ");
}

/** Uma linha do bloco "Quem saiu e por quê" (aba Campanhas do admin). */
export interface SaidaPainel {
  email: string;
  nome: string | null;
  quando: string;
  situacao: string;
  respostas: string[];
  recado: string | null;
}

const rotuloDe = (lista: readonly OpcaoSaida[], v: string | null | undefined) => lista.find((o) => o.value === v)?.curto ?? "";

/**
 * Linhas do admin em palavras simples. `fora` = quem está em
 * arq_email_descadastros; `mensais` = quem está em arq_email_mensais.
 */
export function linhaSaidaPainel(
  s: Partial<RespostasSaida> & { email: string; escolha: string; atualizado_em: string },
  nome: string | null,
  fora: Set<string>,
  mensais: Set<string>,
): SaidaPainel {
  const email = s.email.toLowerCase();
  const situacao =
    s.escolha === "mensal"
      ? mensais.has(email) ? "Ficou com 1 e-mail por mês" : "Voltou a receber todos"
      : fora.has(email) ? "Saiu da lista" : "Voltou para a lista";
  const respostas: string[] = [];
  if (s.conhecia) respostas.push(`Orbital: ${rotuloDe(CONHECIA, s.conhecia)}`);
  if (s.viu_painel) respostas.push(`Painel: ${rotuloDe(VIU_PAINEL, s.viu_painel)}`);
  if (s.motivos?.length) {
    const m = s.motivos.map((v) => (v === MOTIVO_OUTRO && s.motivo_outro ? `outro: “${s.motivo_outro}”` : rotuloDe(MOTIVOS, v)));
    respostas.push(`Motivo: ${m.join(", ")}`);
  }
  return { email, nome, quando: s.atualizado_em, situacao, respostas, recado: s.recado ?? null };
}
