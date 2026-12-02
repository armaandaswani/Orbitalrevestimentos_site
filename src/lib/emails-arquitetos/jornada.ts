/**
 * Jornada de e-mails para arquitetos e designers (Temporada 1, dez/2026).
 *
 * Como funciona: é uma transmissão, não uma régua por pessoa. Todos recebem o
 * mesmo e-mail no mesmo dia, e cada um entra na jornada num ponto diferente.
 * Por isso cada e-mail fecha o círculo sozinho: uma ideia, uma prova, um
 * convite, e o rodapé fixo diz em uma linha quem é a Orbital.
 *
 * Os quatro pilares giram em ordem (por quê → material → obra → ver de perto),
 * então qualquer janela de duas semanas mostra a empresa inteira.
 *
 * Regras que valem para todo texto daqui (vault 02 Marca):
 * - "Painel Flexível em Fibra de Bambu (PFB)" por extenso na 1ª vez de cada e-mail;
 * - nunca citar outro material, concorrente, "mais caro" ou onde o Painel não vai;
 * - a Orbital fornece; quem aplica é o profissional que o cliente escolhe;
 * - "2 a 3 horas*" sempre com a nota do asterisco;
 * - sem número da ART, sem oferecer o manual técnico, sem percentual de parceria;
 * - fora do catálogo (não citar): ORB-004 Louro Freijó, ORB-011 Carvalho Branco.
 *
 * Para trocar um texto: edite aqui. O que já foi para a fila do mês guarda a
 * versão aprovada (a fila congela assunto e HTML no dia 2).
 */

export type Pilar = "Quem somos" | "O material" | "Projeto" | "Ver de perto" | "Qualidade" | "Clima" | "Parede e teto" | "Catálogo" | "Parceria";

export interface EmailArquiteto {
  /** Identificador estável: vai na fila, no UTM e no histórico. */
  slug: string;
  /** Posição na jornada. */
  ordem: number;
  pilar: Pilar;
  /** 30 a 55 caracteres, sem travessão. */
  assunto: string;
  /** 70 a 120 caracteres; completa o assunto, não repete. */
  preview: string;
  titulo: string;
  /** Parágrafos em HTML simples (<strong>, <em>). Listas vão em `lista`. */
  paragrafos: string[];
  /** Lista opcional, entra depois do parágrafo de índice `listaDepoisDe`. */
  lista?: string[];
  listaDepoisDe?: number;
  imagem?: { src: string; alt: string; legenda: string };
  cta: { texto: string; caminho: string };
  /** Nota de rodapé do próprio e-mail (ex.: o asterisco das 2 a 3 horas). */
  nota?: string;
}

const FOTOS = "https://hjyquuhlnswzftqpebdi.supabase.co/storage/v1/object/public/site-images/projetos";

export const NOTA_TEMPO = "*É uma média e varia de projeto para projeto.";

/** Abre o pré-contato do site (perfil "Sou arquiteto"), que leva à Ste com tudo anotado. */
const VISITA = "/?contato";
const CATALOGO = "/produtos/pfb/catalogo";

export const JORNADA: EmailArquiteto[] = [
  {
    slug: "por-que-existimos",
    ordem: 1,
    pilar: "Quem somos",
    assunto: "A Amazônia merece revestimentos feitos para ela",
    preview: "Por que a Orbital existe, quem somos e o que trazemos para os seus projetos em Manaus.",
    titulo: "Começamos por uma pergunta: o que aguenta o clima daqui?",
    paragrafos: [
      "Manaus é quente e úmida o ano inteiro. Quem projeta aqui sabe o que isso faz com um acabamento depois de alguns anos, e sabe também que a mão de obra local tem a sua realidade.",
      "A Orbital nasceu dessa conta. Viemos de uma tradição de importadores e saímos atrás de materiais que resolvessem um problema real do nosso mercado. Percorremos cidades, fábricas e fornecedores até chegar ao <strong>Painel Flexível em Fibra de Bambu (PFB)</strong>: mármores e madeiras fotorrealistas em placas de 5 mm, para parede e teto.",
      "Antes de vender, testamos. Fizemos ensaios de umidade, água, mofo, cupim e fogo, e o Painel tem ART para parede e forro de teto, com a Werk Engenharia. O estoque fica em Manaus, com pronta-entrega.",
      "No seu projeto, isso vira liberdade. O material abre caminho para a ideia, o engenheiro executa com segurança e o seu cliente tem um acabamento que ainda não chegava à região.",
      "Nos próximos e-mails vou mostrar o Painel por dentro, obras que já entregamos e onde ver tudo de perto. Se preferir ver antes, um consultor leva as amostras até o seu escritório.",
    ],
    cta: { texto: "Receber as amostras no escritório", caminho: VISITA },
  },
  {
    slug: "cinco-milimetros",
    ordem: 2,
    pilar: "O material",
    assunto: "O que cabe em 5 milímetros",
    preview: "As camadas do Painel Flexível em Fibra de Bambu e o que cada uma muda na sua especificação.",
    titulo: "Uma placa leve, grande e pronta para parede e teto",
    paragrafos: [
      "A primeira coisa que se nota no <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> é o peso. Uma placa de 1,20 × 2,90 m tem cerca de 11 kg e 5 mm de espessura.",
      "Por dentro são cinco camadas. Na base, o substrato em fibra de bambu. Sobre ele, uma camada de PVC, o adesivo de alta aderência, a película com a impressão do mármore ou da madeira e, por cima, a película protetora.",
      "Na especificação, isso muda três coisas:",
      "Na ficha técnica: resistência à flexão de 72,3 MPa e absorção de água de 0,2% em 48 horas, em ensaio. Cada modelo do catálogo tem a textura em alta resolução para baixar e usar direto no render.",
    ],
    lista: [
      "<strong>Formato grande.</strong> São 3,48 m² por placa, com poucas emendas numa parede inteira.",
      "<strong>Leveza.</strong> O Painel vai na parede e também no teto e no forro, com fixação mecânica.",
      "<strong>Composição.</strong> Fibra de bambu renovável, sem formaldeído, resistente a água, umidade, mofo e cupim. Não propaga chamas.",
    ],
    listaDepoisDe: 2,
    cta: { texto: "Ver o catálogo e baixar texturas", caminho: CATALOGO },
  },
  {
    slug: "consultorio-domingo",
    ordem: 3,
    pilar: "Projeto",
    assunto: "O consultório revestido entre domingo e segunda",
    preview: "Um projeto da Arq. Amanda Apolinário no Millenium, em Branco Calacatta.",
    titulo: "Lavabo de consultório no Millenium",
    imagem: {
      src: `${FOTOS}/1785381948932-projeto-1785381948345.jpg`,
      alt: "Lavabo de consultório revestido com o Painel em Branco Calacatta",
      legenda: "Projeto da Arq. Amanda Apolinário · Branco Calacatta (linha Classic)",
    },
    paragrafos: [
      "Consultório não pode fechar no meio da semana. A Arq. Amanda Apolinário tinha um lavabo para renovar num consultório médico do Millenium, e a janela era o fim de semana.",
      "A aplicação do <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> começou num domingo à tarde. Na segunda, o lavabo estava inteiro revestido.",
      "A placa é grande e colada direto na base firme e plana, sem quebradeira. Um cômodo leva em média 2 a 3 horas* de aplicação, com o profissional que o cliente escolher. E por ser um lavabo, conta o resto: o Painel é resistente a água, umidade e mofo.",
      "Para clínicas, lojas e escritórios, dá para planejar a obra fora do horário de atendimento.",
    ],
    cta: { texto: "Ver o projeto na galeria", caminho: "/projetos?projeto=rascunho-ms67nwho" },
    nota: NOTA_TEMPO,
  },
  {
    slug: "onde-ver-de-perto",
    ordem: 4,
    pilar: "Ver de perto",
    assunto: "Onde ver o Painel aplicado em Manaus",
    preview: "Quatro showrooms parceiros e uma visita no seu escritório, com as amostras na mão.",
    titulo: "Acabamento se escolhe de perto",
    imagem: {
      src: `${FOTOS}/1792339884966-dinamica.jpg`,
      alt: "Paredão revestido com o Painel em Terracota no showroom da Dinâmica Design",
      legenda: "Dinâmica Design · Terracota (linha Classic)",
    },
    paragrafos: [
      "Foto ajuda a escolher. A decisão final vem de perto: a cor sob a luz do ambiente, a junta entre as placas, a quina.",
      "O <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> está aplicado nos showrooms de quatro empresas parceiras em Manaus:",
      "Se a agenda estiver apertada, vamos até você. Um consultor da Orbital leva as amostras ao seu escritório e apresenta a marca e as soluções, no horário que ficar melhor.",
    ],
    lista: [
      "<strong>Dinâmica Design</strong>, na Chapada: paredão em Terracota, onde dá para ver a emenda e a quina.",
      "<strong>Foston Home</strong>, no Vieiralves: Calacatta Michelangelo na parede e no teto.",
      "<strong>Ornare</strong>, em Adrianópolis: Bege Travertino e Bronze Armani, com hora marcada.",
      "<strong>Sierra Móveis</strong>, em Nossa Senhora das Graças: Imbuia.",
    ],
    listaDepoisDe: 1,
    cta: { texto: "Agendar a visita com as amostras", caminho: VISITA },
  },
  {
    slug: "padrao-orbital",
    ordem: 5,
    pilar: "Qualidade",
    assunto: "Fabricado na China, com padrão Orbital",
    preview: "Como escolhemos fábricas e matéria-prima, e por que validamos tudo aqui em Manaus.",
    titulo: "Temos orgulho de onde o Painel é feito",
    paragrafos: [
      "Uma pergunta que ouvimos com frequência: é da China? É, sim, e falamos disso com orgulho.",
      "A China produz do básico ao altíssimo padrão, e nós escolhemos o altíssimo padrão. Cada fábrica e cada material passa pela nossa curadoria antes de levar a marca Orbital. As fábricas parceiras são certificadas e premiadas pela qualidade, e a matéria-prima é certificada do começo ao fim.",
      "A outra metade do trabalho acontece aqui. Validamos o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> na região, com estudos em laboratório, e ele tem ART para parede e forro de teto, com a Werk Engenharia. Somos nós que importamos, e a logística é nossa até a porta do cliente.",
      "Trabalhamos só com materiais originais Orbital, desenvolvidos para a nossa marca. Temos vídeos da produção; se quiser ver como o Painel é feito, o consultor mostra na visita.",
    ],
    cta: { texto: "Agendar a visita com as amostras", caminho: VISITA },
  },
  {
    slug: "clima-de-manaus",
    ordem: 6,
    pilar: "Clima",
    assunto: "Lavabo, cozinha e a umidade de Manaus",
    preview: "O Painel Flexível em Fibra de Bambu em áreas úmidas, com projetos que já estão de pé.",
    titulo: "Pensado para a umidade daqui",
    imagem: {
      src: `${FOTOS}/1785380505876-projeto-1785380505218.jpg`,
      alt: "Escadaria residencial revestida com o Painel em Imbuia",
      legenda: "Escadaria no Alphaville · Imbuia (linha Elegance)",
    },
    paragrafos: [
      "Em Manaus a umidade não dá trégua. Foi por isso que escolhemos o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong>: ele é resistente a água, umidade, mofo e cupim. Em ensaio, a absorção de água foi de 0,2% em 48 horas.",
      "Na obra, isso aparece em lugares como estes:",
      "A limpeza do dia a dia é com pano úmido.",
    ],
    lista: [
      "<strong>Lavabos</strong>, com o Painel nas paredes e no forro, como no projeto do Arq. Achilles Fernandes em Carvalho Natural.",
      "<strong>Cozinhas</strong>, nas paredes, no roda-banca e no roda-pia, como nesta em Calacatta Michelangelo.",
      "<strong>Escadarias e halls</strong>, como esta no Alphaville, região conhecida pela umidade acima do normal.",
      "<strong>Banheiro e box</strong>: com a base impermeabilizada e a vedação contínua nas juntas, o Painel pode receber água direto.",
    ],
    listaDepoisDe: 1,
    cta: { texto: "Ver os projetos", caminho: "/projetos" },
  },
  {
    slug: "do-parede-ao-teto",
    ordem: 7,
    pilar: "Parede e teto",
    assunto: "Quando o teto entra no projeto",
    preview: "Parede e forro no mesmo acabamento, com fixação mecânica. Veja o exemplo da Foston Home.",
    titulo: "O mesmo mármore da parede, seguindo pelo teto",
    imagem: {
      src: `${FOTOS}/1792339768312-foston.webp`,
      alt: "Parede e teto revestidos com o Painel em Calacatta Michelangelo na Foston Home",
      legenda: "Foston Home, projeto do Arq. Achilles Fernandes · Calacatta Michelangelo (linha Brilliance)",
    },
    paragrafos: [
      "Um detalhe muda a leitura de um ambiente: o revestimento que sobe pela parede e continua no teto.",
      "Como a placa é leve, o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> vai na parede e no forro. No teto, a aplicação é sempre com fixação mecânica: direto no teto existente, sobre estrutura de perfis ou em malha híbrida. Quem avalia a técnica de cada teto é o profissional contratado pelo cliente.",
      "Na Foston Home, no Vieiralves, o Arq. Achilles Fernandes levou o Calacatta Michelangelo da parede ao teto. Num salão de festas residencial, o Bronze Armani acompanha a curva da parede e do teto.",
      "É um efeito para ver ao vivo. A Foston Home abre de segunda a sábado.",
    ],
    cta: { texto: "Ver o projeto da Foston Home", caminho: "/projetos?projeto=parede-e-teto-foston-home" },
  },
  {
    slug: "tres-linhas",
    ordem: 8,
    pilar: "Catálogo",
    assunto: "Mármore fosco, polido ou madeira?",
    preview: "Como escolher entre as linhas Classic, Brilliance e Elegance para cada ambiente.",
    titulo: "Três linhas, doze modelos",
    paragrafos: [
      "O <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> tem três linhas, e cada uma conversa com um tipo de projeto.",
      "Tela e foto mostram bem o desenho da pedra e da madeira. Cor e brilho reais se confirmam na placa. Por isso cada modelo tem a textura para baixar e usar no render, e as amostras vão até o seu escritório.",
    ],
    lista: [
      "<strong>Classic, mármore fosco.</strong> Bege Travertino, Terracota e Branco Calacatta. Luz suave, sem reflexo. O Bege Travertino é o modelo que mais aparece nos nossos projetos, do consultório ao stand.",
      "<strong>Brilliance, mármore polido.</strong> Sete modelos, do Bianco Statuario Venato ao Bronze Armani. Brilho alto para hall, lavabo e parede de destaque.",
      "<strong>Elegance, madeira texturizada.</strong> Imbuia e Carvalho Natural, com textura ao toque. Aconchego para quarto, sala e cabeceira.",
    ],
    listaDepoisDe: 0,
    cta: { texto: "Ver os doze modelos", caminho: CATALOGO },
  },
  {
    slug: "casa-habitada",
    ordem: 9,
    pilar: "Projeto",
    assunto: "Obra com a família dentro de casa",
    preview: "Uma cabeceira revestida em cerca de 3 horas, num quarto que estava em uso.",
    titulo: "A cabeceira ficou pronta no mesmo dia",
    imagem: {
      src: `${FOTOS}/1791217546156-projeto-1791217545823.jpg`,
      alt: "Cabeceira de cama revestida com o Painel em Carvalho Natural",
      legenda: "Residência em uso · Carvalho Natural (linha Elegance)",
    },
    paragrafos: [
      "Boa parte das reformas em Manaus acontece com o cliente morando no imóvel. Aí poeira e barulho viram o assunto principal da obra.",
      "Nesta residência, a família estava em casa. A cabeceira do quarto foi revestida com o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> em Carvalho Natural, e a aplicação levou cerca de 3 horas, sem quebradeira.",
      "É assim que o Painel costuma entrar na obra: placa grande, colada direto na base firme e plana, em média 2 a 3 horas* por cômodo, com o profissional de confiança do cliente.",
      "Já entregamos mais de 50 obras em residências, clínicas, escritórios, lojas, stands e embarcações. O pedido costuma ser o mesmo: um acabamento bonito, que dure e que não pare a vida de quem usa o espaço.",
    ],
    cta: { texto: "Ver mais projetos", caminho: "/projetos" },
    nota: NOTA_TEMPO,
  },
  {
    slug: "parceria",
    ordem: 10,
    pilar: "Parceria",
    assunto: "Para quem especifica com a Orbital",
    preview: "O que o arquiteto parceiro recebe: texturas, documentação, amostras e condições exclusivas.",
    titulo: "O projeto que o seu cliente ainda vai elogiar daqui a cinco anos",
    paragrafos: [
      "Arquitetos e designers de interiores que especificam o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> podem fazer parte do programa de parceiros da Orbital. O parceiro recebe:",
      "O cadastro leva poucos minutos, e a nossa equipe aprova. Se você já é parceiro, obrigado por estar com a gente. Este e-mail serve para lembrar o que está à sua disposição.",
    ],
    lista: [
      "<strong>Condições exclusivas de parceria</strong>, com um cupom próprio que vincula as vendas a você.",
      "<strong>Portal do parceiro</strong>, com as suas vendas e especificações num lugar só.",
      "<strong>Texturas de cada modelo</strong> para os renders e <strong>documentação técnica</strong> para o engenheiro da obra.",
      "<strong>Amostras e a visita</strong> de um consultor no seu escritório.",
    ],
    listaDepoisDe: 0,
    cta: { texto: "Quero ser parceiro Orbital", caminho: "/parcerias/arquitetos#cadastro" },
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
] as const;

export function emailPorSlug(slug: string): EmailArquiteto | undefined {
  return JORNADA.find((e) => e.slug === slug);
}
