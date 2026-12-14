/**
 * Pré-contato — o único caminho do cliente até o WhatsApp da Orbital.
 *
 * Todo botão comercial do site (e o assistente de IA) abre a aba de
 * pré-contato: o cliente escolhe o revestimento (ou já chega com ele, vindo da
 * página do produto), diz se já conhece o Painel Flexível em Fibra de Bambu (se
 * não, vê uma apresentação de 3 pontos), responde perfil (o proprietário diz
 * se tem arquiteto ou profissional acompanhando), o que mais valoriza, quando
 * pretende fazer o projeto e a cidade (obrigatórios), medidas e nome (opcionais), e cai no WhatsApp com uma
 * mensagem organizada para o consultor. O WhatsApp do
 * cliente não é pedido: a própria conversa já traz o número. Cada envio fica
 * registrado (POST /api/contato → tabela site_contatos).
 *
 * Sem import nenhum: roda no navegador (aba de contato, botões) e pode ser
 * usado no servidor.
 */

export const WHATSAPP_VENDAS = "5592988150149";

/**
 * Orçamento instantâneo (/montar-orcamento, antes /simulador) visível para o cliente? A página e todo o
 * código continuam funcionando; com false, os caminhos que levavam o cliente
 * até ele mostram "Falar com um consultor". Para voltar, true.
 */
export const ORCAMENTO_INSTANTANEO_VISIVEL = false;

/** Revestimento que o cliente estava vendo quando pediu contato. */
export interface ProdutoContato {
  code?: string | null;
  name?: string | null;
  linha?: string | null;
  /** Miniatura mostrada na aba (não vai para a mensagem). */
  image?: string | null;
}

export const PERFIS = [
  { value: "proprietario", label: "Sou proprietário" },
  { value: "arquiteto", label: "Sou arquiteto" },
] as const;

/**
 * Só para proprietário (dono, 08/12/2026): tem arquiteto ou profissional
 * acompanhando? É o que decide o caminho da Ste: com profissional, o
 * atendimento da Orbital; por conta própria, a revenda. Entrou no lugar de
 * "O que te trouxe até aqui?": o motivo a Ste pergunta na conversa, aberto,
 * com as palavras do cliente.
 */
export const ACOMPANHA = [
  { value: "sim", label: "Sim, tenho" },
  { value: "nao", label: "Não, vou cuidar da obra por conta própria" },
] as const;
/**
 * "Ainda não, estou procurando" saiu da tela (dono, 14/12/2026). Fica aqui só
 * para o envio de uma aba aberta antes da troca não ser recusado nem perder o rótulo.
 */
export const ACOMPANHA_LEGADO = [{ value: "procurando", label: "Ainda não, estou procurando" }] as const;
export const ACOMPANHA_ACEITOS = [...ACOMPANHA, ...ACOMPANHA_LEGADO] as const;

/**
 * Arquiteto (dono, 09/12/2026): o formulário do arquiteto pula o que é de
 * cliente final (o que valoriza, quando, medidas) e pergunta se tem projeto
 * agora. Quem vem do botão "Receber as amostras" do e-mail também pula o
 * perfil, o "conhece" e a cidade, e chega com o nome preenchido.
 */
export const PROJETO_ARQ = [
  { value: "especificando", label: "Sim, estou especificando" },
  { value: "proximos", label: "Para os próximos projetos" },
] as const;
/** Origem "email": veio do e-mail aos arquitetos (amostras no escritório). */
export const ORIGEM_EMAIL = "email";
/**
 * Origem "instagram": veio do link da bio, dos Stories ou do anúncio (/ig).
 * Primeiro pergunta se a pessoa já escolheu um modelo, e só mostra o catálogo
 * a quem disser que sim (dono, 14/12/2026).
 */
export const ORIGEM_INSTAGRAM = "instagram";
export const TEM_MODELO = [
  { value: "sim", label: "Sim, já escolhi" },
  { value: "nao", label: "Ainda não" },
] as const;
export const ESCRITORIO_MAX = 80;

/**
 * Visita das amostras (dono, 09/12/2026): uma tela antes do resumo com onde,
 * dias e período (obrigatórios desde 11/12/2026, com "Tanto faz"). Só preferência: o consultor confirma o dia
 * (a Ste nunca confirma agenda). Começa em "No meu escritório", que é o que o
 * botão do e-mail promete.
 */
export const VISITA_LOCAL = [
  { value: "escritorio", label: "No meu escritório" },
  { value: "outro", label: "Em outro local" },
] as const;
export const VISITA_DIAS = [
  { value: "seg", label: "Seg", nome: "segunda" },
  { value: "ter", label: "Ter", nome: "terça" },
  { value: "qua", label: "Qua", nome: "quarta" },
  { value: "qui", label: "Qui", nome: "quinta" },
  { value: "sex", label: "Sex", nome: "sexta" },
  { value: "sab", label: "Sáb", nome: "sábado" },
] as const;
export const VISITA_PERIODO = [
  { value: "manha", label: "Manhã", texto: "de manhã" },
  { value: "tarde", label: "Tarde", texto: "à tarde" },
  { value: "tanto", label: "Tanto faz", texto: "tanto faz" },
] as const;
/** "Tanto faz" nos dias: sai sozinho, sem os dias marcados (dono, 11/12/2026). */
export const VISITA_DIA_TANTO = "tanto";

/** Dia e período são obrigatórios desde 11/12/2026 (dono): "Tanto faz" vale como resposta. */
export function visitaRespondida(r: RespostasContato): boolean {
  return (r.visitaDias?.length ?? 0) > 0 && !!r.visitaPeriodo;
}
export const VISITA_LOCAL_MAX = 80;

/** "a, b ou c" */
function listaOu(itens: string[]): string {
  return itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} ou ${itens[itens.length - 1]}`;
}

/** A preferência da visita em pedaços de texto; vazio no que não foi escolhido. */
export function visitaTexto(r: RespostasContato): { outro: boolean; local: string; dias: string; periodo: string } {
  const outro = r.visitaLocal === "outro";
  const detalhe = String(r.visitaLocalDetalhe ?? "").replace(/\s+/g, " ").trim().slice(0, VISITA_LOCAL_MAX);
  const local = outro ? detalhe || "fora do escritório, a combinar" : r.visitaLocal === "escritorio" ? "no escritório" : "";
  const dias = r.visitaDias?.includes(VISITA_DIA_TANTO)
    ? "tanto faz"
    : listaOu(VISITA_DIAS.filter((d) => r.visitaDias?.includes(d.value)).map((d) => d.nome));
  const periodo = VISITA_PERIODO.find((p) => p.value === r.visitaPeriodo)?.texto ?? "";
  return { outro, local, dias, periodo };
}

/** Uma linha para o banco ("Visita: no escritório; terça; à tarde"); vazia sem escolha. */
export function visitaLinha(r: RespostasContato): string {
  const v = visitaTexto(r);
  const partes = [v.local, v.dias === "tanto faz" ? "qualquer dia" : v.dias, v.periodo === "tanto faz" ? "qualquer período" : v.periodo].filter(Boolean);
  return partes.length ? `Visita: ${partes.join("; ")}` : "";
}

/** Estágio da obra — pergunta antiga (até out/2026); fica para ler envios antigos. */
export const ETAPAS = [
  { value: "inicial", label: "Inicial" },
  { value: "final", label: "Final" },
  { value: "ideacao", label: "Em ideação" },
] as const;

/** Já conhece o Painel Flexível em Fibra de Bambu? "nao" mostra a apresentação rápida. */
export const CONHECE = [
  { value: "sim", label: "Sim, já conheço" },
  { value: "nao", label: "Não, quero conhecer" },
] as const;

export const VALORIZA = [
  { value: "sofisticacao_durabilidade", label: "Sofisticação e Durabilidade" },
  { value: "qualidade_custo_beneficio", label: "Qualidade e Custo-Benefício" },
  { value: "agilidade_praticidade", label: "Agilidade e Praticidade" },
  { value: "preco", label: "Preço" },
] as const;

/**
 * Opções de "o que valoriza" até out/2026. Ficam para ler envios antigos e
 * aceitar uma aba aberta antes da troca ("preco" continua igual).
 */
export const VALORIZA_LEGADO = [
  { value: "sofisticacao", label: "Sofisticação & durabilidade" },
  { value: "custo_beneficio", label: "Custo-benefício e praticidade" },
] as const;

/**
 * Legado (fora do formulário desde 08/12/2026, trocado pela pergunta do
 * arquiteto): o servidor ainda aceita de uma aba aberta antes. O que trouxe o cliente até aqui: até MAX_ESPERA, na ordem da tela (dono,
 * 08/12/2026: era "O que você espera do PFB?", e 3 de 4 que marcavam "resolver
 * um problema" não contavam qual; agora o motivo vem na própria opção). O passo
 * é opcional (Pular, como nas medidas) e tem sempre a caixa "Quer contar com
 * suas palavras?" embaixo das opções. O banco guarda os rótulos, então os
 * contatos antigos continuam com as frases antigas.
 */
export const ESPERA = [
  { value: "umidade_mofo", label: "Minha parede tem umidade, mofo ou infiltração" },
  { value: "cara_nova", label: "Quero dar uma cara nova ao ambiente" },
  { value: "construindo_reformando", label: "Estou construindo ou reformando" },
  { value: "obra_rapida", label: "Preciso de uma obra rápida, sem quebra-quebra" },
  { value: "mais_em_conta", label: "Procuro a opção mais em conta" },
] as const;
export const MAX_ESPERA = 3;
export const ESPERA_DETALHE_MAX = 200;

export const PRAZOS = [
  { value: "30_dias", label: "Nos próximos 30 dias" },
  { value: "3_meses", label: "Nos próximos 3 meses" },
  { value: "planejando", label: "Ainda estou planejando" },
] as const;

export const CIDADES = [
  { value: "manaus", label: "Manaus" },
  { value: "outra", label: "Outra" },
] as const;

export interface RespostasContato {
  /** Já conhece o Painel Flexível em Fibra de Bambu (CONHECE: "sim" | "nao"). */
  conhece?: string;
  perfil?: string;
  /** Proprietário: tem arquiteto ou profissional acompanhando (ACOMPANHA). */
  acompanha?: string;
  /** Arquiteto: tem projeto agora (PROJETO_ARQ). */
  projeto?: string;
  /** Arquiteto: nome do escritório. */
  escritorio?: string;
  /** ORIGEM_EMAIL: veio do botão do e-mail aos arquitetos; ORIGEM_INSTAGRAM: do link do Instagram. */
  origem?: string;
  /** Instagram: já escolheu um modelo (TEM_MODELO: "sim" | "nao"). */
  temModelo?: string;
  /** E-mail de quem clicou no e-mail (lido do link assinado). */
  email?: string;
  /** Visita das amostras (VISITA_LOCAL, VISITA_DIAS, VISITA_PERIODO): só preferência. */
  visitaLocal?: string;
  visitaLocalDetalhe?: string;
  visitaDias?: string[];
  visitaPeriodo?: string;
  /** O que o cliente mais valoriza num revestimento (VALORIZA). */
  valoriza?: string;
  /** O que trouxe o cliente (valores de ESPERA, até MAX_ESPERA). */
  espera?: string[];
  /** O motivo nas palavras do cliente (caixa do passo, opcional). */
  esperaDetalhe?: string;
  /** Quando pretende fazer o projeto (PRAZOS). */
  prazo?: string;
  nome?: string;
  /** Legado: o pré-contato não pede mais WhatsApp nem estágio da obra. */
  whatsapp?: string;
  etapa?: string;
  largura?: string;
  altura?: string;
  cidade?: string;
  cidadeOutra?: string;
  /** Várias áreas medidas no Visualizador ("Sala: 3 × 2,6 m"). */
  areasDetalhe?: string[];
  /** Cupom de indicação do parceiro, guardado do link (src/lib/cupom-indicacao.ts). */
  cupom?: string;
}

export type CampoObrigatorio = "conhece" | "perfil" | "acompanha" | "valoriza" | "prazo" | "projeto" | "cidade" | "nome";

/**
 * Perguntas que entraram depois (conhece em out/2026, arquiteto em dez/2026).
 * O formulário exige; o servidor aceita sem elas, para não perder o envio de uma aba aberta antes da troca.
 */
export const CAMPOS_NOVOS: readonly CampoObrigatorio[] = ["conhece", "acompanha", "projeto", "nome"];

/** (92) 9 0000-0000 — só formata o que foi digitado, nunca bloqueia. */
export function mascaraWhatsapp(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 3) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
}

/** WhatsApp com DDD: 10 ou 11 dígitos. */
export function whatsappValido(v?: string): boolean {
  const d = String(v ?? "").replace(/\D/g, "");
  return d.length === 10 || d.length === 11;
}

/**
 * O que falta para enviar, na ordem das telas: se conhece o painel, perfil,
 * se tem arquiteto (só proprietário), o que valoriza, prazo e cidade (com o
 * nome, se "Outra").
 */
export function pendenciasContato(r: RespostasContato): CampoObrigatorio[] {
  const faltam: CampoObrigatorio[] = [];
  // Arquiteto: projeto agora e o nome; quem veio do e-mail não responde
  // "conhece" nem cidade.
  if (r.perfil === "arquiteto") {
    const doEmail = r.origem === ORIGEM_EMAIL;
    if (!doEmail && !r.conhece) faltam.push("conhece");
    if (!r.projeto) faltam.push("projeto");
    if (!doEmail && (!r.cidade || (r.cidade === "outra" && !r.cidadeOutra?.trim()))) faltam.push("cidade");
    if (!r.nome?.trim()) faltam.push("nome");
    return faltam;
  }
  if (!r.conhece) faltam.push("conhece");
  if (!r.perfil) faltam.push("perfil");
  if (r.perfil === "proprietario" && !r.acompanha) faltam.push("acompanha");
  if (!r.valoriza) faltam.push("valoriza");
  if (!r.prazo) faltam.push("prazo");
  if (!r.cidade || (r.cidade === "outra" && !r.cidadeOutra?.trim())) faltam.push("cidade");
  return faltam;
}

function rotulo(lista: ReadonlyArray<{ value: string; label: string }>, v?: string): string {
  return lista.find((o) => o.value === v)?.label ?? "";
}

/** Rótulo do que valoriza, inclusive das opções antigas. */
export function rotuloValoriza(v?: string): string {
  return rotulo(VALORIZA, v) || rotulo(VALORIZA_LEGADO, v);
}

/** Rótulos do que trouxe o cliente, na ordem da tela; ignora valor desconhecido. */
export function rotulosEspera(v?: readonly string[]): string[] {
  if (!v?.length) return [];
  return ESPERA.filter((o) => v.includes(o.value)).map((o) => o.label);
}

/** O que o cliente escreveu com as palavras dele, numa linha e no limite. */
export function detalheEspera(r: RespostasContato): string {
  return String(r.esperaDetalhe ?? "").replace(/\s+/g, " ").trim().slice(0, ESPERA_DETALHE_MAX);
}

/** Nome do revestimento como o consultor reconhece: "Nome (CÓDIGO) · Linha". */
export function nomeProduto(p: ProdutoContato): string {
  const nome = p.name?.trim();
  const code = p.code?.trim();
  const base = nome && code ? `${nome} (${code})` : nome || code || "";
  if (!base) return p.linha ? `Linha ${p.linha}` : "";
  return p.linha ? `${base} · Linha ${p.linha}` : base;
}

export function numero(v?: string): number | null {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function fmt(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

/** "3 m × 2,6 m (7,8 m²)" quando as duas medidas vieram; senão a que veio. */
export function areaTexto(r: RespostasContato): string {
  const l = numero(r.largura);
  const a = numero(r.altura);
  if (l && a) return `${fmt(l)} m × ${fmt(a)} m (${fmt(Math.round(l * a * 100) / 100)} m²)`;
  if (l) return `largura ${fmt(l)} m`;
  if (a) return `altura ${fmt(a)} m`;
  return "";
}

/**
 * Mensagem do WhatsApp. Só entra o que o cliente informou — nenhuma linha
 * vazia ou "não informado" para o consultor decifrar.
 */
export function mensagemContato(produtos: ProdutoContato[], r: RespostasContato): string {
  if (r.perfil === "arquiteto" && r.origem === ORIGEM_EMAIL) return mensagemAmostras(produtos, r);
  const arq = r.perfil === "arquiteto";
  const itens = produtos.map(nomeProduto).filter(Boolean);
  const linhas: string[] = [];

  if (itens.length === 1) {
    linhas.push("Olá! Vim pelo site da Orbital e tenho interesse no revestimento:", `*${itens[0]}*`);
  } else if (itens.length > 1) {
    linhas.push("Olá! Vim pelo site da Orbital e tenho interesse nestes revestimentos:", ...itens.map((i) => `• *${i}*`));
  } else {
    linhas.push("Olá! Vim pelo site da Orbital e gostaria de ajuda para escolher o revestimento.");
  }

  const dados: string[] = [];
  const nome = r.nome?.trim();
  if (nome) dados.push(`• Nome: ${nome}`);
  const escritorio = arq ? r.escritorio?.trim() : "";
  if (escritorio) dados.push(`• Escritório: ${escritorio}`);
  const perfil = r.perfil === "arquiteto" ? "Arquiteto(a)" : r.perfil === "proprietario" ? "Proprietário(a)" : "";
  if (perfil) dados.push(`• Perfil: ${perfil}`);
  const acompanha = r.perfil === "proprietario" ? rotulo(ACOMPANHA_ACEITOS, r.acompanha) : "";
  if (acompanha) dados.push(`• Arquiteto ou profissional: ${acompanha}`);
  const conhece = r.conhece === "sim" ? "Sim" : r.conhece === "nao" ? "Ainda não" : "";
  if (conhece) dados.push(`• Já conheço o Painel Flexível em Fibra de Bambu: ${conhece}`);
  const projeto = arq ? rotulo(PROJETO_ARQ, r.projeto) : "";
  if (projeto) dados.push(`• Projeto agora: ${projeto}`);
  // O que valoriza e quando são perguntas de cliente final.
  const valoriza = arq ? "" : rotuloValoriza(r.valoriza);
  if (valoriza) dados.push(`• O que mais valorizo: ${valoriza}`);
  const prazo = arq ? "" : rotulo(PRAZOS, r.prazo);
  if (prazo) dados.push(`• Quando: ${prazo}`);
  const etapa = rotulo(ETAPAS, r.etapa);
  if (etapa) dados.push(`• Estágio da obra: ${etapa}`);
  const area = areaTexto(r);
  if (area) dados.push(`• Área: ${area}`);
  if (r.areasDetalhe?.length) dados.push(`• Áreas simuladas: ${r.areasDetalhe.join("; ")}`);
  const cidade = r.cidade === "outra" ? r.cidadeOutra?.trim() : rotulo(CIDADES, r.cidade);
  if (cidade) dados.push(`• Cidade: ${cidade}`);
  const cupom = r.cupom?.trim();
  if (cupom) dados.push(`• Indicação de parceiro: cupom ${cupom}`);
  // "Vim pelo site" fica na abertura: é por ela que a Ste reconhece o formulário (parseSiteForm).
  if (r.origem === ORIGEM_INSTAGRAM) dados.push("• Cheguei pelo: Instagram");

  if (dados.length) linhas.push("", "*Sobre o projeto*", ...dados);
  return linhas.join("\n");
}

/**
 * Mensagem de quem tocou em "Receber as amostras" no e-mail: o pedido vem
 * primeiro, depois os modelos (ou o mostruário) e o que ajuda a Ste.
 */
function mensagemAmostras(produtos: ProdutoContato[], r: RespostasContato): string {
  const nome = r.nome?.trim();
  const itens = produtos.map(nomeProduto).filter(Boolean);
  const visita = visitaTexto(r);
  const pedido = visita.outro ? "quero ver as amostras." : "quero receber as amostras no meu escritório.";
  const linhas = [`Olá! ${nome ? `Aqui é ${nome}. ` : ""}Recebi o e-mail da Orbital e ${pedido}`];
  if (itens.length) linhas.push("", itens.length === 1 ? "Quero ver este modelo:" : "Quero ver estes modelos:", ...itens.map((i) => `• *${i}*`));
  else linhas.push("", "Pode trazer o mostruário.");
  const dados: string[] = [];
  const escritorio = r.escritorio?.trim();
  if (escritorio) dados.push(`• Escritório: ${escritorio}`);
  const email = r.email?.trim();
  if (email) dados.push(`• E-mail: ${email}`);
  const projeto = rotulo(PROJETO_ARQ, r.projeto);
  if (projeto) dados.push(`• Projeto agora: ${projeto}`);
  const cupom = r.cupom?.trim();
  if (cupom) dados.push(`• Indicação de parceiro: cupom ${cupom}`);
  if (dados.length) linhas.push("", "*Sobre mim*", ...dados);
  const prefere: string[] = [];
  if (visita.outro) prefere.push(`• Local: ${visita.local}`);
  if (visita.dias) prefere.push(`• Melhor dia: ${visita.dias}`);
  if (visita.periodo) prefere.push(`• Melhor período: ${visita.periodo}`);
  if (prefere.length) linhas.push("", "*Para a visita*", ...prefere);
  return linhas.join("\n");
}

export function linkWhatsappContato(produtos: ProdutoContato[], r: RespostasContato): string {
  return `https://wa.me/${WHATSAPP_VENDAS}?text=${encodeURIComponent(mensagemContato(produtos, r))}`;
}

// ── Abrir a aba de contato de qualquer lugar ─────────────────────────────────
// Evento de janela em vez de contexto React: assim um botão dentro de página
// server-side (home, sobre) abre a aba sem virar provider.

export const EVENTO_CONTATO = "orbital:contato";

/** `inicial` pré-preenche respostas já conhecidas (ex.: metragem do Visualizador). */
export function abrirContato(produtos: ProdutoContato[] = [], inicial: RespostasContato = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENTO_CONTATO, { detail: { produtos, inicial } }));
}
