/**
 * "Sair da lista" passo a passo (página /sair): as opções de cada pergunta,
 * a validação das respostas no servidor e o resumo em palavras simples para a
 * planilha e o admin. A página e a API usam as mesmas listas.
 * O caminho de telas (cada resposta decide a próxima pergunta) está em
 * saida-caminho.ts; as regras de quais respostas valem em cada caminho ficam
 * aqui, em podaRespostas, usadas pela página e pelo servidor.
 * Puro, para testar com `node --test`.
 */

export interface OpcaoSaida {
  readonly value: string;
  readonly label: string;
  /** Como aparece na planilha e no admin. */
  readonly curto: string;
  /** Campo que abre embaixo da opção escolhida ("Quem indicou?"); pode ficar em branco. */
  readonly detalhe?: string;
  /** Como fica no resumo quando o campo foi preenchido: prefixo + texto ("indicação de Maria"). */
  readonly comDetalhe?: string;
  /** Rótulo curto da contagem do admin ("Instagram 12 · Indicação 5"). */
  readonly total?: string;
}

/** Pergunta 1: já conhecia a Orbital antes dos e-mails? */
export const CONHECIA: readonly OpcaoSaida[] = [
  { value: "sim", label: "Sim, já acompanhava 💚", curto: "já conhecia", total: "já conheciam" },
  { value: "ouviu", label: "Já tinha ouvido falar", curto: "já tinha ouvido falar", total: "tinham ouvido falar" },
  { value: "nao", label: "Não conhecia", curto: "não conhecia", total: "não conheciam" },
];

/** Quem já conhecia ou tinha ouvido falar segue pelas perguntas de canal e do painel. */
export const CONHECIA_JA: readonly string[] = ["sim", "ouviu"];

/** Pergunta 2 (só para quem já conhecia ou tinha ouvido falar): como chegou até a Orbital. */
export const COMO_CONHECEU: readonly OpcaoSaida[] = [
  { value: "instagram", label: "Pelo Instagram", curto: "veio pelo Instagram", total: "Instagram" },
  { value: "indicacao", label: "Indicação de alguém", curto: "veio por indicação", detalhe: "Quem indicou?", comDetalhe: "indicação de ", total: "Indicação" },
  { value: "revenda", label: "Numa loja ou revenda", curto: "veio por loja ou revenda", detalhe: "Qual?", comDetalhe: "loja ou revenda: ", total: "Revenda" },
  { value: "obra", label: "Vi numa obra ou projeto", curto: "viu numa obra ou projeto", total: "Obra ou projeto" },
  { value: "evento", label: "Num evento", curto: "veio por evento", detalhe: "Qual?", comDetalhe: "evento: ", total: "Evento" },
  { value: "google", label: "Pelo Google", curto: "veio pelo Google", total: "Google" },
  { value: "outro", label: "Outro jeito", curto: "outro jeito", detalhe: "Qual?", comDetalhe: "outro jeito: ", total: "Outro" },
];

/** Pergunta do painel (só para quem já conhecia ou tinha ouvido falar). */
export const VIU_PAINEL: readonly OpcaoSaida[] = [
  { value: "especificou", label: "Já especifiquei em projeto", curto: "já especificou" },
  { value: "viu_aplicado", label: "Já vi aplicado numa obra ou loja", curto: "viu aplicado" },
  { value: "fotos", label: "Só por fotos e vídeos", curto: "só viu por fotos" },
  { value: "nao", label: "Ainda não", curto: "não viu o painel" },
];
export const VIU_ESPECIFICOU = "especificou";
export const VIU_AINDA_NAO = "nao";

/** Só para quem já especificou: como ficou o resultado. */
export const RESULTADO: readonly OpcaoSaida[] = [
  { value: "otimo", label: "Ficou ótimo 😍", curto: "ficou ótimo" },
  { value: "bom", label: "Ficou bom", curto: "ficou bom" },
  { value: "problema", label: "Teve algum problema", curto: "teve problema", detalhe: "O que aconteceu?" },
];
export const RESULTADO_PROBLEMA = "problema";

/** Só para quem não conhecia (depois da apresentação): faz sentido para os projetos? */
export const INTERESSE: readonly OpcaoSaida[] = [
  { value: "sim", label: "Sim, quero saber mais", curto: "quer saber mais" },
  { value: "talvez", label: "Talvez no futuro", curto: "talvez no futuro" },
  { value: "nao_area", label: "Não é a minha área", curto: "não é a área" },
];
export const INTERESSE_SIM = "sim";

/** O que fez querer sair (até 2). */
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
export const MOTIVO_REDES = "prefere_redes";
export const MOTIVO_OUTRO_MAX = 200;
export const COMO_DETALHE_MAX = 120;
export const RESULTADO_DETALHE_MAX = 600;
export const RECADO_MAX = 1000;

/** sair: tira da lista; mensal: fica, com 1 e-mail por mês; voltar: desfaz a saída. */
export const ACOES = ["sair", "mensal", "voltar"] as const;
export type AcaoSaida = (typeof ACOES)[number];

/** Origens de descadastro que a própria pessoa pode desfazer. "reclamacao" (spam) nunca. */
export const ORIGENS_QUE_VOLTAM = ["link", "pagina", "botao_do_provedor"] as const;

export interface RespostasSaida {
  conhecia: string | null;
  como_conheceu: string | null;
  como_detalhe: string | null;
  viu_painel: string | null;
  resultado: string | null;
  resultado_detalhe: string | null;
  interesse: string | null;
  motivos: string[];
  motivo_outro: string | null;
  recado: string | null;
}

export const RESPOSTAS_VAZIAS: RespostasSaida = {
  conhecia: null, como_conheceu: null, como_detalhe: null, viu_painel: null, resultado: null,
  resultado_detalhe: null, interesse: null, motivos: [], motivo_outro: null, recado: null,
};

const valores = (lista: readonly OpcaoSaida[]) => lista.map((o) => o.value);
const opcaoDe = (lista: readonly OpcaoSaida[], v: string | null | undefined) => lista.find((o) => o.value === v);

/** A opção escolhida abre um campo embaixo dela? */
export function temDetalhe(lista: readonly OpcaoSaida[], v: string | null | undefined): boolean {
  return !!opcaoDe(lista, v)?.detalhe;
}

/** Texto livre: sem caracteres de controle (menos quebra de linha), aparado e com teto. */
export function limpaTexto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, max).trim();
  return s || null;
}

/**
 * Tira as respostas que não valem no caminho de quem respondeu (a página chama
 * a cada resposta, o servidor antes de gravar): o canal e o painel só para
 * quem já conhecia ou tinha ouvido falar; o resultado só para quem especificou;
 * o "faz sentido?" só para quem não conhecia; o texto de cada campo só com a
 * opção que o abre. Não falha: o que não cabe no caminho some.
 */
export function podaRespostas(r: RespostasSaida): RespostasSaida {
  const conheceu = !!r.conhecia && CONHECIA_JA.includes(r.conhecia);
  const como = conheceu ? r.como_conheceu : null;
  const viu = conheceu ? r.viu_painel : null;
  const resultado = viu === VIU_ESPECIFICOU ? r.resultado : null;
  return {
    conhecia: r.conhecia,
    como_conheceu: como,
    como_detalhe: temDetalhe(COMO_CONHECEU, como) ? r.como_detalhe : null,
    viu_painel: viu,
    resultado,
    resultado_detalhe: resultado === RESULTADO_PROBLEMA ? r.resultado_detalhe : null,
    interesse: r.conhecia === "nao" ? r.interesse : null,
    motivos: r.motivos,
    motivo_outro: r.motivos.includes(MOTIVO_OUTRO) ? r.motivo_outro : null,
    recado: r.recado,
  };
}

/**
 * Confere as respostas que vieram da página. Tudo é opcional ("Sair agora"
 * pode chegar sem nada), mas o que vier tem de ser uma das opções. Resposta
 * fora do caminho (ex.: resultado sem ter especificado) é descartada, não falha.
 */
export function validaRespostas(x: unknown): { ok: true; respostas: RespostasSaida } | { ok: false; erro: string } {
  const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const escolhas: [keyof RespostasSaida, readonly OpcaoSaida[]][] = [
    ["conhecia", CONHECIA], ["como_conheceu", COMO_CONHECEU], ["viu_painel", VIU_PAINEL], ["resultado", RESULTADO], ["interesse", INTERESSE],
  ];
  const lidas: Record<string, string | null> = {};
  for (const [campo, lista] of escolhas) {
    const v = r[campo];
    if (v == null || v === "") lidas[campo] = null;
    else if (typeof v === "string" && valores(lista).includes(v)) lidas[campo] = v;
    else return { ok: false, erro: `${campo} inválido` };
  }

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
    respostas: podaRespostas({
      conhecia: lidas.conhecia,
      como_conheceu: lidas.como_conheceu,
      como_detalhe: limpaTexto(r.como_detalhe, COMO_DETALHE_MAX),
      viu_painel: lidas.viu_painel,
      resultado: lidas.resultado,
      resultado_detalhe: limpaTexto(r.resultado_detalhe, RESULTADO_DETALHE_MAX),
      interesse: lidas.interesse,
      motivos: ordenados,
      motivo_outro: limpaTexto(r.motivo_outro, MOTIVO_OUTRO_MAX),
      recado: limpaTexto(r.recado, RECADO_MAX),
    }),
  };
}

/** Respondeu alguma coisa? ("Sair agora" logo na abertura chega vazio.) */
export function respondeuAlgo(r: Partial<RespostasSaida> | null | undefined): boolean {
  return !!r && !!(
    r.conhecia || r.como_conheceu || r.como_detalhe || r.viu_painel || r.resultado || r.resultado_detalhe ||
    r.interesse || r.motivos?.length || r.motivo_outro || r.recado
  );
}

/** O final troca "Ver os projetos" por "Falar com um consultor": quer saber mais ou prefere WhatsApp/Instagram. */
export function querConsultor(r: Partial<RespostasSaida> | null | undefined): boolean {
  return !!r && (r.interesse === INTERESSE_SIM || !!r.motivos?.includes(MOTIVO_REDES));
}

const curtoDe = (lista: readonly OpcaoSaida[], v: string | null | undefined) => opcaoDe(lista, v)?.curto ?? "";
const umaLinha = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max).trim();

/** Canal em palavras simples: "veio pelo Instagram", "indicação de Maria", "evento: Casa Cor". */
export function canalDe(r: Partial<RespostasSaida> | null | undefined, max = 40): string {
  const o = opcaoDe(COMO_CONHECEU, r?.como_conheceu);
  if (!o) return "";
  const d = o.comDetalhe && r?.como_detalhe ? umaLinha(r.como_detalhe, max) : "";
  return d ? `${o.comDetalhe}${d}` : o.curto;
}

/**
 * Resumo em palavras simples para a planilha:
 * "já conhecia · indicação de Maria · já especificou · teve problema · e-mails demais".
 * O recado e o "o que aconteceu" não entram (só "deixou recado"); o texto do
 * "Outro motivo" e o do canal entram curtos.
 */
export function resumoSaida(r: Partial<RespostasSaida> | null | undefined): string {
  if (!r) return "";
  const partes = [
    curtoDe(CONHECIA, r.conhecia),
    canalDe(r),
    curtoDe(VIU_PAINEL, r.viu_painel),
    curtoDe(RESULTADO, r.resultado),
    curtoDe(INTERESSE, r.interesse),
  ];
  for (const m of r.motivos ?? []) {
    if (m === MOTIVO_OUTRO && r.motivo_outro) partes.push(`outro: ${umaLinha(r.motivo_outro, 60)}`);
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
  /** Marcou "Sim, quero saber mais": é contato para o consultor. */
  lead: boolean;
  /** Especificou e marcou "Teve algum problema". */
  problema: boolean;
  /** O que a pessoa contou do problema (pode vir vazio). */
  problemaTexto: string | null;
}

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
  if (s.conhecia) respostas.push(`Orbital: ${curtoDe(CONHECIA, s.conhecia)}`);
  const canal = canalDe(s, COMO_DETALHE_MAX);
  if (canal) respostas.push(`Como conheceu: ${canal}`);
  if (s.viu_painel) respostas.push(`Painel: ${curtoDe(VIU_PAINEL, s.viu_painel)}`);
  if (s.resultado) respostas.push(`Resultado: ${curtoDe(RESULTADO, s.resultado)}`);
  if (s.interesse) respostas.push(`Para os projetos: ${curtoDe(INTERESSE, s.interesse)}`);
  if (s.motivos?.length) {
    const m = s.motivos.map((v) => (v === MOTIVO_OUTRO && s.motivo_outro ? `outro: “${s.motivo_outro}”` : curtoDe(MOTIVOS, v)));
    respostas.push(`Motivo: ${m.join(", ")}`);
  }
  const problema = s.resultado === RESULTADO_PROBLEMA;
  return {
    email, nome, quando: s.atualizado_em, situacao, respostas, recado: s.recado ?? null,
    lead: s.interesse === INTERESSE_SIM,
    problema,
    problemaTexto: problema ? s.resultado_detalhe ?? null : null,
  };
}

export interface TotalSaida {
  rotulo: string;
  n: number;
}

/** A linha de totais do topo do "Quem saiu e por quê" (todas as respostas, não só as 40 da lista). */
export interface TotaisSaidas {
  /** Por canal, do maior para o menor; só os que têm alguém. */
  canais: TotalSaida[];
  /** Já conhecia / ouviu falar / não conhecia, nessa ordem; só os que têm alguém. */
  conhecia: TotalSaida[];
  querSaberMais: number;
  problemas: number;
}

export function totaisSaidas(linhas: readonly Partial<RespostasSaida>[]): TotaisSaidas {
  const conta = (lista: readonly OpcaoSaida[], campo: "como_conheceu" | "conhecia") =>
    lista
      .map((o) => ({ rotulo: o.total ?? o.curto, n: linhas.filter((l) => l[campo] === o.value).length }))
      .filter((t) => t.n > 0);
  return {
    // sort estável: empate fica na ordem das opções.
    canais: conta(COMO_CONHECEU, "como_conheceu").sort((a, b) => b.n - a.n),
    conhecia: conta(CONHECIA, "conhecia"),
    querSaberMais: linhas.filter((l) => l.interesse === INTERESSE_SIM).length,
    problemas: linhas.filter((l) => l.resultado === RESULTADO_PROBLEMA).length,
  };
}
