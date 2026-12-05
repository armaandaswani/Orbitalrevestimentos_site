/**
 * PFB Luxury (o antigo Carbon, renomeado pelo dono em 02/12/2026): a variante de luxo do Painel Flexível em Fibra de
 * Bambu, disponível em fevereiro de 2027. Fonte única da página (/pfb-carbon), do catálogo e da
 * lista de espera.
 *
 * Só entra aqui o que o dono afirmou (15/11/2026): uso interno em parede e
 * teto, substrato em fibra de bambu carbonizado, SPC dos dois lados, adesivo
 * de alta aderência e filme PET, mais estável em temperaturas altas, medida e
 * espessura (densidade fora do site, dono 04/12/2026). Não há laudo do Carbon: nenhum número de temperatura, umidade,
 * fogo ou resistência, e nada herdado da ficha do PFB.
 *
 * Sem import nenhum: roda no navegador, no servidor e no teste (node --test).
 * Imagem nova = nome novo (cache de 1 ano): troque o sufixo -v1.
 */
export interface ModeloCarbon {
  slug: string;
  nome: string;
}

/** Os modelos da pasta do dono. Louro Freijó abre a página. */
export const MODELOS_CARBON: ModeloCarbon[] = [
  { slug: "louro-freijo", nome: "Louro Freijó" },
  { slug: "carvalho-natural", nome: "Carvalho Natural" },
  { slug: "imbuia", nome: "Imbuia" },
  { slug: "jatoba", nome: "Jatobá" },
  { slug: "pau-ferro", nome: "Pau Ferro" },
];

export const MEDIDA = "2,80 × 1,20 m";
export const ESPESSURA = "5 mm";
/** De cima para baixo, nos termos do dono: nunca "cola", nunca só "bambu carbonizado". */
export const CAMADAS_CARBON = [
  "Filme PET",
  "Adesivo de alta aderência",
  "SPC",
  "Substrato em fibra de bambu carbonizado",
  "SPC",
] as const;

export const PAGINA_CARBON = "/produtos/pfb/luxury";
export const CATALOGO_CARBON = "/catalogo/luxury";

/** Textura na proporção da placa (600 × 1400), para a tela. */
export function textura(m: ModeloCarbon): string {
  return `/images/pfb-carbon/texturas/${m.slug}-v1.webp`;
}

/** Arquivo do dono, inteiro, para o arquiteto usar em render. */
export function texturaDownload(m: ModeloCarbon): string {
  return `/images/pfb-carbon/download/pfb-carbon-${m.slug}.jpg`;
}

/**
 * Código do modelo no detalhe (ModeloAberto) e no QR Code: /api/product-qr/luxury-jatoba
 * aponta para o modelo no catálogo do Luxury (o Luxury não mora no banco).
 */
export function codigoLuxury(m: ModeloCarbon): string {
  return `luxury-${m.slug}`;
}

/** O modelo de um código do QR ("luxury-jatoba"), ou nada. */
export function modeloDoCodigo(codigo: string): ModeloCarbon | undefined {
  const c = codigo.trim().toLowerCase();
  return MODELOS_CARBON.find((m) => codigoLuxury(m) === c);
}

/** Endereço curto do modelo: o catálogo do Luxury, já no cartão dele. */
export function linkModelo(m: ModeloCarbon): string {
  return `${CATALOGO_CARBON}#${m.slug}`;
}

/**
 * Fila de madeiras (pfb-carbon/Modelos): cada madeira ocupa PASSO_MADEIRA do
 * --p. As frações fixas de --i em globals.css (PFB Luxury: modelos) saem daqui:
 * se mudar, mude lá também.
 */
export const PASSO_MADEIRA = 0.18;

/** Ponto do --p em que a madeira k fica no centro, acesa e parada (marcas e arrasto). */
export function pontoDaMadeira(k: number): number {
  return k * PASSO_MADEIRA + 0.065;
}

/** Madeira no centro da fila num ponto do --p: a mesma conta do --i do CSS, arredondada. */
export function madeiraNoCentro(p: number): number {
  const c = (x: number) => Math.min(1, Math.max(0, x));
  const i = c((p - 0.18) / 0.06) + c((p - 0.36) / 0.06) + c((p - 0.54) / 0.06) + c((p - 0.72) / 0.06)
    - 2 * c((p - 0.92) / 0.06);
  return Math.round(i);
}

/**
 * Imagens do miolo (dono, 15/11/2026). `faixa` e `grao` são a foto real do corte,
 * só com cor e recorte tratados. `estudio` é ilustrativa: o canto da placa em
 * fundo escuro, montado com a foto real do miolo (trocou a foto da mão).
 */
export const FOTO_MIOLO = {
  faixa: { src: "/images/pfb-carbon/miolo-faixa-v1.webp", largura: 1190, altura: 550 },
  estudio: { src: "/images/pfb-carbon/miolo-estudio-v1.webp", largura: 1800, altura: 1233 },
  /** Só o miolo da foto do corte, em mosaico que repete sem emenda (desenho das camadas). */
  grao: { src: "/images/pfb-carbon/miolo-grao-v1.webp", largura: 1024, altura: 293 },
};

/** Modelos como a lista de espera mostra. */
export const CATALOGO_ESPERA_CARBON: { nome: string; imagem: string; detalhe?: string }[] = MODELOS_CARBON.map((m) => ({
  nome: m.nome,
  imagem: textura(m),
  detalhe: MEDIDA,
}));

/**
 * Todo texto público da página e do catálogo. Passado por orbital-marca e
 * humanizer; o teste (pfb-carbon.test.mjs) barra os termos vetados.
 */
export const TEXTOS = {
  rotulo: "Tecnologia Bambu Carbon",
  nome: "PFB Luxury",
  abertura: {
    frases: [
      "Painel Flexível em Fibra de Bambu.",
      "Por dentro, bambu carbonizado.",
      "Feito para o clima da Amazônia.",
    ],
    convite: "Disponível em fevereiro de 2027.",
    apoio: "Entre na lista e fique sabendo primeiro.",
    botao: "Entrar na lista de espera",
    modelos: "Ver os modelos",
  },
  miolo: {
    titulo: "O núcleo Bambu Carbon.",
    // Dono, 05/12/2026: a linha logo abaixo do título.
    evolucao: "A evolução do PFB, feita para o calor e a umidade da Amazônia.",
    texto: "O miolo escuro é fibra de bambu carbonizado. É ele que deixa a placa mais estável quando a temperatura sobe.",
    legenda: "Foto real da placa em corte.",
    alt: "Placa do PFB Luxury em corte: miolo escuro de fibra de bambu carbonizado entre duas camadas claras de SPC",
  },
  camadas: {
    titulo: "Cinco camadas em 5 mm.",
    nota: "Desenho ilustrativo das camadas.",
  },
  clima: {
    titulo: "Aqui o clima é outro.",
    frases: [
      "A umidade fica alta o ano inteiro.",
      "O calor também.",
      "Por isso a Orbital altera a composição dos materiais, para ficarem cada vez mais resistentes ao clima amazônico.",
    ],
    fecho: "Conheça o PFB Luxury, com a nova tecnologia Bambu Carbon.",
  },
  numeros: {
    titulo: "A placa em números.",
    itens: [
      { valor: MEDIDA, rotulo: "Altura e largura" },
      { valor: ESPESSURA, rotulo: "Espessura" },
    ],
    uso: "Para paredes e tetos, em ambientes internos.",
    alt: "Canto de uma placa do PFB Luxury sobre fundo escuro, com a madeira Jatobá em cima e, na face cortada, o miolo escuro de fibra de bambu carbonizado entre duas camadas claras de SPC",
    nota: "Imagem ilustrativa feita com a foto real do miolo.",
  },
  modelos: {
    titulo: "Cinco madeiras.",
    link: "Ver o catálogo",
    /** Detalhe de um modelo (o mesmo ModeloAberto do catálogo do PFB Prime). */
    rotulo: "PFB Luxury · Tecnologia Bambu Carbon",
    atributos: ["Tecnologia Bambu Carbon", "Feito para o clima da Amazônia", "Paredes e tetos internos", "Disponível em fevereiro de 2027"],
  },
  /**
   * Subseção depois dos seis selos (dono, 05/12/2026): o que a tecnologia Bambu
   * Carbon acrescenta. Sem número, sem laudo e sem comparar com outro material.
   */
  bambuCarbon: {
    titulo: "E fica ainda melhor com a tecnologia Bambu Carbon.",
    itens: [
      { icone: "ciclos", nome: "Mais estável em ciclos térmicos" },
      { icone: "capacidade", nome: "Maior capacidade térmica" },
      { icone: "deformacao", nome: "Mais resistente a deformações" },
      { icone: "durabilidade", nome: "Maior durabilidade" },
    ],
  },
  lista: {
    titulo: "Quer saber quando chegar?",
    texto: "Deixe seu contato e o modelo de que gostou. A Orbital avisa pelo WhatsApp e pelo e-mail assim que o PFB Luxury estiver em Manaus.",
    botao: "Entrar na lista de espera",
  },
  perguntas: [
    {
      q: "Quando o PFB Luxury chega?",
      a: "Fica disponível em fevereiro de 2027. Quem está na lista de espera é avisado antes, pelo WhatsApp e pelo e-mail, assim que o material estiver em pronta-entrega em Manaus.",
    },
    {
      q: "Onde posso usar?",
      a: "Em paredes e tetos de ambientes internos.",
    },
    {
      q: "O que muda em relação ao PFB?",
      a: "O PFB Luxury é a variante de luxo do Painel Flexível em Fibra de Bambu. O substrato é de fibra de bambu carbonizado e a placa leva SPC dos dois lados, o que a deixa mais estável em temperaturas altas. O PFB Prime continua em pronta-entrega em Manaus.",
    },
    {
      // Dono, 05/12/2026: responde só a pergunta, sem dizer quem instala. A única
      // resposta que pode dizer "cola" (o nome do produto de instalação).
      q: "Como é instalado?",
      a: "É feito para instalar de forma rápida e prática. Na parede, a placa é colada direto com cola PU-40 de alta aderência, sem quebradeira. No teto, a fixação é com cola de contato e parafusos.",
    },
    {
      q: "Qual o valor?",
      a: "Os valores são passados por um consultor.",
      // Abre o pré-contato (ContatoCta), o caminho de todo WhatsApp do site.
      consultor: "Falar com um consultor",
    },
    {
      q: "Posso usar as texturas no meu projeto?",
      a: "Pode. Cada modelo tem a textura para baixar, para renders e apresentações. A cor real pode variar um pouco em relação à tela.",
    },
  ],
  catalogo: {
    titulo: "Catálogo PFB Luxury",
    lead: "Cinco madeiras em placas de 2,80 × 1,20 m. Baixe a textura e veja o modelo no seu projeto.",
    voltar: "Voltar para o PFB Luxury",
    baixar: "Baixar textura",
    interesse: "Tenho interesse",
    aviso: "A cor real pode variar um pouco em relação à tela.",
  },
};
