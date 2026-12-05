/**
 * Textos da página do PFB (/produtos/pfb). Dono, 02/12/2026, 2ª rodada: o PFB é a base
 * da tecnologia, a mesma no PFB Prime e no PFB Luxury. A página apresenta a solução
 * primeiro (os seis selos valem para as duas variantes, palavra do dono) e deixa a
 * escolha da variante para o fim, enxuta. Linguagem profissional, do que a Orbital faz.
 *
 * Números da ficha técnica (absorção, resistência, densidade) e "sem formaldeído" são
 * do PFB Prime: ficam na página dele, não aqui.
 *
 * Módulo puro, sem import: roda também no node --test.
 */
export const TEXTOS_TECNOLOGIA = {
  abertura: {
    titulo: "Painel Flexível em Fibra de Bambu (PFB)",
    lead: "Revestimento para paredes e tetos internos, com acabamento de mármore e madeira, pensado para o clima de Manaus.",
    legenda: "Aplicação rápida, sem quebradeira.",
    conhecer: "Conhecer a tecnologia",
    consultor: "Falar com um consultor",
  },
  solucao: {
    titulo: "Uma base em fibra de bambu, feita para o clima de Manaus.",
    lead: "A mesma tecnologia está em todas as placas do PFB.",
    especificacoes: [
      "Placa de 5 mm com substrato em fibra de bambu.",
      "Camadas unidas por adesivo de alta aderência.",
      "Para paredes e tetos de ambientes internos.",
    ],
    // fonte: vault 03 Produto, nota do PFB Luxury ("A mensagem que o dono quer martelar").
    fecho: "A Orbital altera a composição dos materiais para resistirem cada vez mais ao clima amazônico.",
  },
  escolha: {
    titulo: "Duas variantes, a mesma tecnologia.",
    lead: "Escolha o acabamento do seu projeto.",
    catalogo: "Ver no catálogo",
  },
  prime: {
    nome: "PFB Prime",
    situacao: "Pronta-entrega em Manaus",
    resumo: "Mármore e madeira, nas linhas Classic, Brilliance e Elegance.",
    medida: "Placa de 1,20 × 2,90 m · 5 mm",
    ver: "Conhecer o PFB Prime",
    alt: "Escadaria residencial com paredes em PFB Prime",
  },
  luxury: {
    nome: "PFB Luxury",
    situacao: "Disponível em fevereiro de 2027",
    resumo: "Cinco madeiras com a tecnologia Bambu Carbon.",
    medida: "Placa de 1,20 × 2,80 m · 5 mm",
    ver: "Conhecer o PFB Luxury",
    alt: "Placa do PFB Luxury em corte, com o miolo escuro de fibra de bambu carbonizado",
  },
  fechamento: {
    titulo: "Fale com a Orbital.",
    frase: "Um consultor ajuda você a escolher a variante e o modelo certos para o seu projeto.",
    consultor: "Falar com um consultor",
    ondeVer: "Onde ver o PFB Prime",
  },
} as const;
