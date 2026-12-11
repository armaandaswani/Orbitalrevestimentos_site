/**
 * Jornada de e-mails para arquitetos e designers (Temporada 1, dez/2026).
 *
 * Como funciona: é uma transmissão, não uma régua por pessoa. Todos recebem o
 * mesmo e-mail no mesmo dia, e cada um entra na jornada num ponto diferente.
 * Por isso cada e-mail fecha o círculo sozinho: uma ideia, uma prova, um
 * convite, e o rodapé fixo diz em uma linha quem é a Orbital.
 *
 * Formato (dono, 05 e 06/12/2026; molde em ./render.ts): pouco texto, em
 * blocos; manchete em 2 linhas de até 26 letras; abertura curta; até 4 blocos
 * de uma linha; um destaque com números grandes; um convite com um botão.
 * Assunto igual em todos ("Novas possibilidades para seus projetos"); o que
 * muda na caixa de entrada é a prévia.
 *
 * Regras que valem para todo texto daqui (vault 02 Marca):
 * - "Painel Flexível em Fibra de Bambu (PFB)" por extenso na 1ª vez de cada e-mail;
 * - nunca citar outro material, concorrente, "mais caro" ou onde o Painel não vai;
 * - a Orbital fornece; quem aplica é o profissional que o cliente escolhe;
 * - "2 a 3 horas*" sempre com a nota do asterisco;
 * - sem número da ART, sem oferecer o manual técnico, sem percentual de parceria;
 * - fogo: só "não propaga chamas" (não há laudo de reação ao fogo);
 * - fora do catálogo (não citar): ORB-004 Louro Freijó, ORB-011 Carvalho Branco.
 *
 * Para trocar um texto: edite aqui. O que já foi para a fila do mês guarda a
 * versão que o dono aprovou (a fila congela assunto e HTML).
 */

export type Icone = "agua" | "chamas" | "eco" | "flex" | "pragas" | "pu" | "curadoria" | "fabrica" | "validado" | "logistica";

export interface Bloco {
  /** Ícone à esquerda; num e-mail, ou todos os blocos têm ícone ou nenhum. */
  icone?: Icone;
  titulo: string;
  /** Uma ou duas frases curtas. HTML simples. */
  texto: string;
}

import { comunicadoMetropolitanoHtml, COMUNICADO_METROPOLITANO_TEXTO } from "../comunicado-metropolitano-email.ts";

export interface EmailArquiteto {
  /** Identificador estável: vai na fila, no UTM e no histórico. */
  slug: string;
  /** Posição na jornada. */
  ordem: number;
  /** Rótulo pequeno acima da manchete. */
  pilar: string;
  /** Duas linhas, cada uma com até 26 letras (cabe no celular). */
  manchete: [string, string];
  /** 60 a 110 caracteres: o que aparece ao lado do assunto na caixa de entrada. */
  preview: string;
  foto?: { src: string; alt: string };
  /** Vem logo depois da saudação. Uma a três frases, com o PFB por extenso. */
  abertura: string;
  blocos?: Bloco[];
  /** O único destaque do e-mail: 1 a 3 números grandes. */
  destaque?: { titulo: string; numeros: { valor: string; rotulo: string }[]; texto?: string; imagem?: { src: string; alt: string } };
  convite: { titulo: string; texto: string; botao: string; caminho: string; outro?: { texto: string; caminho: string } };
  /** Nota de rodapé do próprio e-mail (ex.: o asterisco das 2 a 3 horas). */
  nota?: string;
  /**
   * E-mail com layout próprio, que sai exatamente assim, sem o modelo padrão
   * (ex.: o comunicado do Metropolitano aprovado pelo dono em out/2026).
   * Os outros campos servem só para a revisão do mês e os testes.
   */
  pronto?: { html: () => string; texto: string };
  /** Layout do e-mail (ver ./estilos.ts). Sem estilo = modelo padrão. Dois seguidos nunca repetem. */
  estilo?: "dado" | "historia" | "galeria" | "passos" | "carta" | "visualizador";
  /** Fotos com legenda do estilo "galeria"; se um item tem foto, todos têm (teste). */
  galeria?: { titulo: string; texto: string; foto?: { src: string; alt: string } }[];
  /**
   * Estilo "visualizador": a simulação feita no Visualizador (uma imagem com os
   * acabamentos e a plaquinha de cada modelo), a legenda e o print da tela.
   */
  simulacao?: { imagem: { src: string; alt: string }; legenda: string; tela?: { src: string; alt: string } };
}

const IMG = "https://orbitalrevestimentos.com.br/images/email";
const PFB = "<strong>Painel Flexível em Fibra de Bambu (PFB)</strong>";

export const NOTA_TEMPO = "*É uma média e varia de projeto para projeto.";

/** Abre o pré-contato do arquiteto: com utm_medium=arquitetos são 3 telas (modelos, projeto, visita), com o nome já preenchido pela assinatura a/k que o envio põe no link. */
const VISITA = "/?contato";
const CATALOGO = "/catalogo/prime";
const AMOSTRAS = { texto: "Ou receba as amostras no escritório", caminho: VISITA };
const VER_CATALOGO = { texto: "Ou veja o catálogo", caminho: CATALOGO };

export const JORNADA: EmailArquiteto[] = [
  {
    slug: "por-que-existimos",
    ordem: 1,
    pilar: "Quem somos",
    manchete: ["Marca amazônica fabricante", "de revestimentos inovadores."],
    preview: "Mármore e madeira para parede e teto, feitos para o clima de Manaus.",
    foto: { src: `${IMG}/ambiente-escada.jpg`, alt: "Escadaria com as paredes revestidas com o Painel em madeira" },
    abertura: `Somos a Orbital Revestimentos, de Manaus. O nosso ${PFB} traz mármore e madeira para parede e teto.`,
    blocos: [
      { icone: "agua", titulo: "Feito para o nosso clima", texto: "Base em fibra de bambu, resistente à água, à umidade, ao mofo e ao cupim." },
      { icone: "chamas", titulo: "Testado antes de chegar aqui", texto: "Não propaga chamas e tem ART para parede e forro de teto, com a Werk Engenharia." },
      { icone: "eco", titulo: "Pronta-entrega em Manaus", texto: "Estoque na cidade. Aplicação rápida, sem quebradeira." },
    ],
    destaque: {
      titulo: "A placa",
      numeros: [
        { valor: "2,9&nbsp;m", rotulo: "de altura" },
        { valor: "1,2&nbsp;m", rotulo: "de largura" },
        { valor: "5&nbsp;mm", rotulo: "de espessura" },
      ],
      texto: "Placas leves e grandes, para parede e teto.",
      imagem: { src: `${IMG}/pfb-leque-email.jpg`, alt: "Placas do Painel em mármores e madeiras, abertas em leque" },
    },
    convite: {
      titulo: "Acabamento se escolhe de perto.",
      texto: "Um consultor leva as amostras ao seu escritório, no horário que ficar melhor.",
      botao: "Receber as amostras",
      caminho: VISITA,
      outro: VER_CATALOGO,
    },
  },
  {
    slug: "cinco-milimetros",
    ordem: 2,
    estilo: "dado",
    pilar: "O material",
    manchete: ["Leve, flexível e à", "pronta entrega em Manaus."],
    preview: "O que muda no projeto e na obra, e a textura de cada modelo para usar no seu render.",
    foto: { src: `${IMG}/ambiente-sala-jantar-faixa.jpg`, alt: "Sala de jantar com a parede revestida com o Painel" },
    abertura: `Hoje mostramos o que o nosso ${PFB} muda no projeto e na obra, com mármore e madeira para parede e teto.`,
    blocos: [
      { icone: "flex", titulo: "Flexível", texto: "A placa acompanha curvas e formas orgânicas, e o desenho do projeto vai além da parede reta." },
      { icone: "pu", titulo: "Obra ágil", texto: "Colada com cola PU-40 e cortada com estilete, sem quebradeira." },
      { icone: "eco", titulo: "Bambu ecológico", texto: "Fibra renovável, sem formaldeído e com composição adaptada à Amazônia. Resiste a água, umidade, mofo e cupim, e não propaga chamas." },
    ],
    destaque: {
      titulo: "Cada placa",
      numeros: [
        { valor: "2,9&nbsp;m", rotulo: "de altura" },
        { valor: "1,2&nbsp;m", rotulo: "de largura" },
        { valor: "5&nbsp;mm", rotulo: "de espessura" },
        { valor: "11&nbsp;kg", rotulo: "de peso" },
      ],
      texto: "Cada placa rende 3,48&nbsp;m², com poucas emendas numa parede inteira.",
    },
    convite: {
      titulo: "Leve o Painel para o render.",
      texto: "Cada modelo do catálogo tem a textura para baixar e usar direto no projeto.",
      botao: "Baixar as texturas",
      caminho: CATALOGO,
      outro: AMOSTRAS,
    },
  },
  {
    slug: "consultorio-domingo",
    ordem: 3,
    estilo: "historia",
    pilar: "Projeto",
    manchete: ["Lavabo pronto de", "sábado para segunda."],
    preview: "Um consultório no Millenium, do primeiro contato na sexta ao atendimento na segunda.",
    foto: { src: `${IMG}/projeto-consultorio-antes-depois.jpg`, alt: "Antes e depois do lavabo do consultório, revestido com o Painel em Branco Calacatta" },
    abertura: `Um consultório no Millenium precisava do lavabo pronto sem fechar as portas. Foi feito com o nosso ${PFB} em Branco Calacatta, num fim de semana.`,
    blocos: [
      { titulo: "Sexta de manhã", texto: "O contato chegou e o pedido foi fechado no mesmo dia." },
      { titulo: "Sábado", texto: "O material foi entregue no consultório pela manhã. À noite, a aplicação começou." },
      { titulo: "Domingo", texto: "Manhã e tarde de aplicação, e o lavabo ficou pronto." },
      { titulo: "Segunda", texto: "O consultório abriu normalmente." },
    ],
    convite: {
      titulo: "Projeto com prazo apertado?",
      texto: "Me conta respondendo este e-mail, ou veja o projeto completo na galeria.",
      botao: "Ver o projeto",
      caminho: "/projetos?projeto=rascunho-ms67nwho",
      outro: AMOSTRAS,
    },
  },
  {
    slug: "onde-ver-de-perto",
    ordem: 4,
    estilo: "galeria",
    pilar: "Ver de perto",
    manchete: ["Onde ver o Painel", "aplicado em Manaus."],
    preview: "Quatro showrooms parceiros e uma visita no seu escritório, com as amostras na mão.",
    foto: { src: `${IMG}/projeto-dinamica.jpg`, alt: "Showroom da Dinâmica Design com o paredão revestido com o Painel em Terracota" },
    abertura: `Revestimento se escolhe de perto: a cor sob a luz, a textura na mão, a emenda e a quina. O nosso ${PFB} está aplicado em quatro showrooms parceiros em Manaus.`,
    galeria: [
      { titulo: "Dinâmica Design", texto: "Na Chapada. Paredão em Terracota, com a emenda e a quina à vista.", foto: { src: `${IMG}/projeto-dinamica.jpg`, alt: "Showroom da Dinâmica Design com o paredão revestido com o Painel em Terracota" } },
      { titulo: "Foston Home", texto: "No Vieiralves. Calacatta Michelangelo na parede e no teto.", foto: { src: `${IMG}/projeto-foston.jpg`, alt: "Showroom da Foston Home com o Painel em Calacatta Michelangelo" } },
      { titulo: "Ornare", texto: "Em Adrianópolis. Bege Travertino e Bronze Armani, com hora marcada.", foto: { src: `${IMG}/projeto-ornare.jpg`, alt: "Coluna da Ornare revestida com o Painel em Bege Travertino" } },
      { titulo: "Sierra Móveis", texto: "Em Nossa Senhora das Graças. Imbuia, da linha Elegance, em madeira texturizada.", foto: { src: `${IMG}/projeto-sierra.jpg`, alt: "Parede da Sierra Móveis revestida com o Painel em Imbuia" } },
    ],
    // Dono, 11/12/2026: as 4 lojas com foto e o "mais de 50 projetos em Manaus, muitos no site".
    destaque: {
      titulo: "Projetos",
      numeros: [{ valor: "+50", rotulo: "projetos entregues em Manaus" }],
      texto: "Muitos deles estão na galeria do nosso site.",
    },
    convite: {
      titulo: "Ou a gente vai até você.",
      texto: "Um consultor leva as amostras ao seu escritório, no horário que ficar melhor.",
      botao: "Agendar a visita",
      caminho: VISITA,
      outro: { texto: "Ou veja os projetos no site", caminho: "/projetos" },
    },
  },
  {
    slug: "nucleo-metropolitano",
    ordem: 5,
    pilar: "Comunicado",
    manchete: ["A Orbital agora faz parte", "do Núcleo Metropolitano."],
    preview: "A fornecedora direta do Painel Flexível em Fibra de Bambu em Manaus agora é parceira do Metropolitano.",
    foto: { src: `${IMG}/orbital-metropolitano.jpg`, alt: "Logos da Orbital Revestimentos e do Núcleo Metropolitano" },
    // Dono, 07/12/2026: "quero exatamente como aquele era", igualzinho, com "workshops".
    pronto: { html: comunicadoMetropolitanoHtml, texto: COMUNICADO_METROPOLITANO_TEXTO },
    abertura: `Temos a satisfação de contar que a Orbital Revestimentos, fabricante do ${PFB}, agora faz parte do Núcleo Metropolitano.`,
    blocos: [
      { titulo: "O Núcleo Metropolitano", texto: "Promove viagens, palestras e encontros com conteúdo técnico e cultural, e aproxima empresas parceiras dos profissionais de Manaus." },
      { titulo: "A Orbital", texto: "Marca amazônica fabricante de revestimentos inovadores, feitos para o clima de Manaus." },
      { titulo: "O nosso primeiro produto", texto: "Mármore e madeira para parede e teto, com pronta entrega em Manaus." },
    ],
    destaque: {
      titulo: "A placa",
      numeros: [
        { valor: "2,9&nbsp;m", rotulo: "de altura" },
        { valor: "1,2&nbsp;m", rotulo: "de largura" },
        { valor: "5&nbsp;mm", rotulo: "de espessura" },
      ],
    },
    convite: {
      titulo: "Nos vemos nos encontros.",
      texto: "Até lá, conheça os modelos do Painel no catálogo.",
      botao: "Ver o catálogo",
      caminho: CATALOGO,
      outro: { texto: "Conheça o programa de parcerias", caminho: "/parcerias" },
    },
  },
  {
    slug: "visualizador",
    ordem: 6,
    // Dono, 11/12/2026: o "passos" ficou "muito text heavy". Agora a imagem conta: a mesma parede em três acabamentos, feita por ele no Visualizador.
    estilo: "visualizador",
    pilar: "Tecnologia",
    manchete: ["Veja o Painel no", "ambiente antes da obra."],
    preview: "Uma foto do ambiente basta para ver o acabamento aplicado, antes de decidir.",
    simulacao: {
      imagem: { src: `${IMG}/visualizador-tres-acabamentos.jpg`, alt: "A mesma parede de academia simulada no Visualizador em três acabamentos do Painel, um mármore e duas madeiras" },
      legenda: "Simulação feita no Visualizador, na mesma parede: PFB Prime Bianco Statuario Venato, à esquerda; PFB Luxury Louro Freijó e PFB Luxury Jatobá, à direita.",
      tela: { src: `${IMG}/visualizador-tela.jpg`, alt: "Tela do Visualizador no site da Orbital, com as etapas Foto, Marcar, Acabamento e Resultado" },
    },
    abertura: `Basta uma foto do ambiente para ver o nosso ${PFB} aplicado, antes da obra.`,
    blocos: [
      { titulo: "Foto", texto: "Do ambiente, de frente e bem iluminada." },
      { titulo: "Marcar", texto: "Toque na parede, no teto ou no móvel." },
      { titulo: "Acabamento", texto: "Escolha o modelo de cada área." },
      { titulo: "Resultado", texto: "A IA aplica o Painel na foto." },
    ],
    convite: {
      titulo: "Experimente com o seu projeto.",
      texto: "Funciona no celular e no computador, e o consultor recebe os acabamentos que você escolheu.",
      botao: "Abrir o Visualizador",
      caminho: "/visualizador",
      outro: VER_CATALOGO,
    },
  },
  {
    slug: "padrao-orbital",
    ordem: 7,
    estilo: "carta",
    pilar: "Qualidade",
    // Dono, 11/12/2026: orgulho de ser fabricante, mexemos na composição, foco no controle de
    // qualidade e no altíssimo padrão. NÃO inventar: nada de certificada, legislação, nossa
    // fábrica, produção própria, "tudo nosso". Bloco "Testado duplamente" com as palavras dele.
    manchete: ["Somos fornecedores", "e fabricantes."],
    preview: "Mexemos na composição do Painel, com controle de qualidade e testes duplos.",
    foto: { src: `${IMG}/pfb-leque-carta.jpg`, alt: "Placas do Painel em mármores e madeiras, abertas em leque" },
    abertura: `Temos orgulho de ser fabricantes do nosso ${PFB}. Mexemos na composição do material e focamos no altíssimo padrão, com controle de qualidade.`,
    blocos: [
      { icone: "fabrica", titulo: "Composição ajustada", texto: "Mexemos na fórmula do Painel para o calor e a umidade de Manaus." },
      { icone: "curadoria", titulo: "Controle de qualidade", texto: "Nosso material é controlado na qualidade, no altíssimo padrão." },
      { icone: "validado", titulo: "Testado duplamente", texto: "Em laboratório na fábrica e novamente em Manaus, com geração de ART, especialmente visando o ciclo térmico." },
      { icone: "logistica", titulo: "Até a sua obra", texto: "Cuidamos da logística, da distribuição e da venda." },
    ],
    convite: {
      titulo: "Quer ver como o Painel é feito?",
      texto: "Responda este e-mail que eu lhe mando os vídeos da fabricação. E, para sentir o material, a gente leva as amostras.",
      botao: "Receber as amostras",
      caminho: VISITA,
    },
  },
  {
    slug: "clima-de-manaus",
    ordem: 8,
    estilo: "galeria",
    pilar: "Clima",
    manchete: ["Pensado para a", "umidade daqui."],
    preview: "Lavabo, cozinha, escadaria e box, com fotos de obras entregues.",
    foto: { src: `${IMG}/projeto-cozinha.jpg`, alt: "Cozinha revestida com o Painel em Calacatta Michelangelo" },
    abertura: `Manaus é úmida o ano todo. Por isso escolhemos o ${PFB}: resistente a água, umidade, mofo e cupim, com limpeza de pano úmido.`,
    galeria: [
      { titulo: "Lavabos", texto: "Nas paredes e no forro, como este em mármore.", foto: { src: `${IMG}/projeto-lavabo.jpg`, alt: "Lavabo com as paredes revestidas com o Painel em mármore" } },
      { titulo: "Cozinhas", texto: "Na parede, no roda-banca e no roda-pia, como esta em Calacatta Michelangelo.", foto: { src: `${IMG}/projeto-cozinha.jpg`, alt: "Cozinha revestida com o Painel em Calacatta Michelangelo" } },
      { titulo: "Escadarias e halls", texto: "A madeira acompanha a subida, como nesta escadaria.", foto: { src: `${IMG}/ambiente-escada.jpg`, alt: "Escadaria com as paredes revestidas com o Painel em madeira" } },
      { titulo: "Banheiro e box", texto: "Com a base impermeabilizada e a vedação contínua nas juntas, o Painel pode receber água direto.", foto: { src: `${IMG}/projeto-banheiro-box.jpg`, alt: "Banheiro com box do Instituto Kleicy Abreu, paredes no Painel em Bianco Oro Supremo e forro em Louro Freijó" } },
    ],
    destaque: {
      titulo: "Em ensaio",
      numeros: [{ valor: "0,2%", rotulo: "de absorção de água em 48 horas" }],
      texto: "Resultado do PFB Prime, a versão em pronta-entrega.",
    },
    convite: {
      titulo: "Tem um lavabo no próximo projeto?",
      texto: "Responda este e-mail que eu lhe mostro outros parecidos.",
      botao: "Ver os projetos",
      caminho: "/projetos",
      outro: AMOSTRAS,
    },
  },
  {
    // O e-mail forte da volta do recesso: sai em sáb., 2/1/2027 (linha de 2026-12 na fila).
    slug: "novidades-2027",
    ordem: 9,
    estilo: "passos",
    pilar: "Novidades",
    manchete: ["Três novidades", "para 2027."],
    preview: "PFB Luxury, TechStone e perfis de alumínio ficam disponíveis em fevereiro. O Prime segue em pronta-entrega.",
    abertura: `Feliz 2027! O nosso ${PFB} na versão Prime segue em pronta-entrega em Manaus. E em fevereiro ficam disponíveis mais três materiais para os seus projetos.`,
    blocos: [
      { titulo: "PFB Luxury", texto: "O Painel com a tecnologia Bambu Carbon. O miolo em fibra de bambu carbonizado deixa a placa mais estável no calor e na umidade da Amazônia. Para paredes e tetos internos." },
      { titulo: "TechStone", texto: "Pedra flexível de 3,5 mm para fachadas e interiores, inclusive colunas e superfícies curvas." },
      { titulo: "Perfis de alumínio", texto: "Para a junção das placas, as bordas e as quinas, em preto fosco e dourado fosco." },
    ],
    convite: {
      titulo: "Quer saber primeiro?",
      texto: "Quem entra na lista de espera é avisado antes, pelo WhatsApp e pelo e-mail, assim que o material estiver em Manaus.",
      botao: "Conhecer o PFB Luxury",
      caminho: "/produtos/pfb/luxury",
      outro: { texto: "Ou conheça a TechStone", caminho: "/produtos/techstone" },
    },
  },
  {
    slug: "casa-habitada",
    ordem: 10,
    pilar: "Projeto",
    manchete: ["A cabeceira ficou", "pronta no mesmo dia."],
    preview: "Uma cabeceira revestida em cerca de 3 horas, num quarto que estava em uso.",
    foto: { src: `${IMG}/projeto-cabeceira.jpg`, alt: "Cabeceira de cama revestida com o Painel em Carvalho Natural" },
    abertura: `Nesta residência os moradores estavam em casa. A cabeceira do quarto foi revestida com o nosso ${PFB} em Carvalho Natural, sem quebradeira.`,
    destaque: {
      titulo: "A obra",
      numeros: [
        { valor: "3&nbsp;horas", rotulo: "de aplicação, com a casa em uso" },
        { valor: "+50", rotulo: "obras entregues pela Orbital" },
      ],
      texto: "Na parede, um cômodo leva em média 2 a 3 horas*, com o profissional de confiança do cliente.",
    },
    convite: {
      titulo: "Obra com o cliente em casa?",
      texto: "Um consultor leva as amostras ao seu escritório, no horário que ficar melhor.",
      botao: "Receber as amostras",
      caminho: VISITA,
      outro: { texto: "Ou veja os projetos", caminho: "/projetos" },
    },
    nota: NOTA_TEMPO,
  },
  {
    slug: "tres-linhas",
    ordem: 11,
    pilar: "Catálogo",
    manchete: ["Três linhas,", "doze modelos."],
    preview: "Mármore fosco, mármore polido ou madeira: qual combina com cada ambiente.",
    foto: { src: `${IMG}/projeto-lavabo.jpg`, alt: "Lavabo revestido com o Painel em mármore" },
    abertura: `O nosso ${PFB} na versão Prime, em pronta-entrega, tem três linhas. Cada uma combina com um tipo de projeto.`,
    blocos: [
      { titulo: "Classic, mármore fosco", texto: "Bege Travertino, Terracota e Branco Calacatta. Luz suave, com pouco reflexo." },
      { titulo: "Brilliance, mármore polido", texto: "Sete modelos, do Bianco Statuario Venato ao Bronze Armani. Para hall, lavabo e parede de destaque." },
      { titulo: "Elegance, madeira texturizada", texto: "Imbuia e Carvalho Natural, com textura ao toque. Para quarto, sala e cabeceira." },
    ],
    convite: {
      titulo: "Qual delas vai no projeto?",
      texto: "Me responde que eu separo as amostras certas. No catálogo, cada modelo tem a textura para o render.",
      botao: "Receber as amostras",
      caminho: VISITA,
      outro: VER_CATALOGO,
    },
  },
  {
    slug: "do-parede-ao-teto",
    ordem: 12,
    pilar: "Parede e teto",
    manchete: ["Da parede ao teto,", "o mesmo mármore."],
    preview: "Parede e forro no mesmo acabamento, com fixação mecânica. Veja a Foston Home.",
    foto: { src: `${IMG}/projeto-foston.jpg`, alt: "Parede e teto revestidos com o Painel em Calacatta Michelangelo na Foston Home" },
    abertura: `Como a placa é leve, o nosso ${PFB} vai na parede e no forro. O revestimento pode subir pela parede e continuar no teto.`,
    blocos: [
      { titulo: "Foston Home", texto: "No Vieiralves, o Arq. Achilles Fernandes levou o Calacatta Michelangelo da parede ao teto." },
      { titulo: "Salão de festas", texto: "O Bronze Armani acompanha a curva da parede e do teto." },
      { titulo: "No teto, fixação mecânica", texto: "Direto no teto existente, sobre perfis ou em malha híbrida. Quem avalia cada teto é o profissional contratado pelo cliente." },
    ],
    convite: {
      titulo: "É um efeito para ver ao vivo.",
      texto: "A Foston Home abre de segunda a sexta e no sábado de manhã.",
      botao: "Ver o projeto",
      caminho: "/projetos?projeto=parede-e-teto-foston-home",
      outro: AMOSTRAS,
    },
  },
  {
    slug: "parceria",
    ordem: 13,
    pilar: "Parceria",
    manchete: ["O que o arquiteto", "parceiro recebe."],
    preview: "Condições exclusivas, cupom próprio, portal e documentação técnica.",
    abertura: `Arquitetos e designers de interiores que especificam o nosso ${PFB} podem fazer parte do programa de parceiros da Orbital.`,
    blocos: [
      { titulo: "Condições exclusivas", texto: "Com um cupom próprio que vincula as vendas a você." },
      { titulo: "Portal do parceiro", texto: "As suas vendas e especificações num lugar só." },
      { titulo: "Documentação técnica", texto: "Para o engenheiro da obra, liberada depois do cadastro aprovado." },
    ],
    convite: {
      titulo: "O cadastro leva poucos minutos.",
      texto: "A nossa equipe analisa e confirma. Se você já é parceiro, obrigado por estar com a gente.",
      botao: "Quero ser parceiro",
      caminho: "/parcerias/arquitetos#cadastro",
    },
  },
];

/**
 * Próximos e-mails da Temporada 1, ainda em pauta (escrever e revisar antes de
 * entrarem na fila). A fila do mês só usa o que está em JORNADA.
 */
export const PAUTA = [
  { ordem: 11, pilar: "Projeto", tema: "Stand SKN (Arq. Cris Sottomayor) e o escritório jurídico em Calacatta Michelangelo: obra comercial que não pode parar." },
  { ordem: 12, pilar: "Quem somos", tema: "Os dois sócios e o símbolo: azul (segurança) e verde (inovação). Reputação que gera confiança, inovação que move a marca." },
  { ordem: 13, pilar: "O material", tema: "Visualizador: a foto do ambiente do cliente com o acabamento aplicado, para apresentar a proposta." },
  { ordem: 14, pilar: "Ver de perto", tema: "A visita do consultor: o que ele leva, quanto tempo dura, como agendar." },
  { ordem: 15, pilar: "O material", tema: "TechStone: a pedra flexível para fachada e interior, chegando a Manaus. Sem preço, data nem laudo." },
  { ordem: 16, pilar: "O material", tema: "A nova composição com substrato em fibra de bambu carbonizado (PFB Luxury). Só depois que o site com Prime e Luxury estiver no ar; sem número." },
  // Ideias dos rascunhos semanais antigos (nunca enviados; dono, 07/12/2026), com os fatos conferidos de novo antes de escrever.
  { ordem: 17, pilar: "Especificação", tema: "Onde o Painel vai e onde não vai: parede e teto internos, sobre revestimento bem aderido, móveis de MDF caso a caso; fachada é a TechStone. Conferir no vault antes de escrever (área molhada, piso)." },
  { ordem: 18, pilar: "O material", tema: "Bambu renovável e sem formaldeído, para o cliente que pede material responsável. Sem comparar com outro material e sem número que a Orbital não tem." },
] as const;

export function emailPorSlug(slug: string): EmailArquiteto | undefined {
  return JORNADA.find((e) => e.slug === slug);
}
