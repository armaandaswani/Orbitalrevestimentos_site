/**
 * Textos da página da tecnologia PFB (/produtos/pfb), dono, 02/12/2026.
 *
 * A parte comum diz só o que vale para as duas variantes (texto aprovado pelo dono
 * em 02/12/2026): placa de 5 mm com substrato em fibra de bambu, para paredes e
 * tetos de ambientes internos; camadas unidas por adesivo de alta aderência;
 * pensada para o clima de Manaus; fibra de bambu renovável. O que vem da ficha
 * técnica do Prime (água, mofo e cupim, chamas, formaldeído, números) fica só no
 * cartão do PFB Prime: o PFB Luxury não tem laudo.
 *
 * Módulo puro, sem import: roda também no node --test.
 */
export const TEXTOS_TECNOLOGIA = {
  abertura: {
    titulo: "Painel Flexível em Fibra de Bambu (PFB)",
    lead: "Uma tecnologia, duas variantes. Escolha a sua.",
    conhecer: "Conhecer a tecnologia",
  },
  comum: {
    titulo: "O que as duas têm em comum.",
    pontos: [
      { rotulo: "5 mm", texto: "Placa de 5 mm com substrato em fibra de bambu." },
      { rotulo: "Onde vai", texto: "Para paredes e tetos de ambientes internos." },
      { rotulo: "Camadas", texto: "Camadas unidas por adesivo de alta aderência." },
      { rotulo: "Manaus", texto: "Pensada para o clima de Manaus." },
    ],
    // fonte: vault 03 Produto, nota do PFB Luxury ("A mensagem que o dono quer martelar").
    fecho: "A Orbital muda a composição dos materiais para resistirem cada vez mais ao clima amazônico. O PFB Luxury é o passo seguinte.",
  },
  escolha: {
    titulo: "Agora, escolha a sua variante.",
    catalogo: "Ver no catálogo",
  },
  prime: {
    nome: "PFB Prime",
    situacao: "Pronta-entrega em Manaus",
    resumo: "Mármore e madeira, nas linhas Classic, Brilliance e Elegance.",
    medida: "Placa de 1,20 × 2,90 m · 5 mm",
    ver: "Ver o PFB Prime",
    alt: "Escadaria residencial com paredes em PFB Prime",
  },
  luxury: {
    nome: "PFB Luxury",
    situacao: "Em chegada · lista de espera",
    resumo: "Cinco madeiras com a tecnologia Bambu Carbon: substrato em fibra de bambu carbonizado e SPC dos dois lados.",
    medida: "Placa de 1,20 × 2,80 m · 5 mm",
    ver: "Ver o PFB Luxury",
    alt: "Placa do PFB Luxury em corte, com o miolo escuro de fibra de bambu carbonizado",
  },
  fechamento: {
    titulo: "Ficou alguma dúvida?",
    frase: "Um consultor da Orbital ajuda você a escolher a variante certa para o seu projeto.",
    consultor: "Falar com um consultor",
    ondeVer: "Onde ver o PFB Prime",
  },
} as const;
