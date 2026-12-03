/**
 * Jornada de e-mails para arquitetos e designers (Temporada 1, dez/2026).
 *
 * Como funciona: é uma transmissão, não uma régua por pessoa. Todos recebem o
 * mesmo e-mail no mesmo dia, e cada um entra na jornada num ponto diferente.
 * Por isso cada e-mail fecha o círculo sozinho: uma ideia, uma prova, um
 * convite, e o rodapé fixo diz em uma linha quem é a Orbital.
 *
 * Os pilares giram (quem somos → material → projeto → ver de perto) e o
 * convite para a visita com amostras aparece pelo menos uma vez a cada quatro
 * e-mails. Todo e-mail termina com uma linha do dono em primeira pessoa
 * chamando para responder, que é o canal natural dele.
 *
 * Regras que valem para todo texto daqui (vault 02 Marca):
 * - "Painel Flexível em Fibra de Bambu (PFB)" por extenso na 1ª vez de cada e-mail;
 * - nunca citar outro material, concorrente, "mais caro" ou onde o Painel não vai;
 * - a Orbital fornece; quem aplica é o profissional que o cliente escolhe;
 * - "2 a 3 horas*" sempre com a nota do asterisco;
 * - sem número da ART, sem oferecer o manual técnico, sem percentual de parceria;
 * - fogo: só "não propaga chamas" (não há laudo de reação ao fogo);
 * - fora do catálogo (não citar): ORB-004 Louro Freijó, ORB-011 Carvalho Branco.
 * Revisão independente em 02/12/2026: nenhuma regra ferida; correções aplicadas.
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
  /** 30 a 60 caracteres, sem travessão. */
  assunto: string;
  /** 70 a 120 caracteres; completa o assunto, não repete. */
  preview: string;
  titulo: string;
  /** Parágrafos em HTML simples (<strong>, <em>, <a>). Listas vão em `lista`. */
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
const CATALOGO = "/catalogo/prime";
const CATALOGO_LINK = `<a href="https://orbitalrevestimentos.com.br${CATALOGO}?utm_source=email&amp;utm_medium=arquitetos" style="color:#2347A0;">catálogo</a>`;

export const JORNADA: EmailArquiteto[] = [
  {
    slug: "por-que-existimos",
    ordem: 1,
    pilar: "Quem somos",
    assunto: "Um revestimento escolhido para a umidade de Manaus",
    preview: "Quem é a Orbital, por que existimos e o que trazemos para os seus projetos.",
    titulo: "A Amazônia merece revestimentos feitos para ela",
    paragrafos: [
      "Manaus é quente e úmida o ano inteiro. Você sabe o que isso faz com um acabamento depois de alguns anos. E sabe que o material precisa ser simples de executar aqui.",
      "A Orbital nasceu dessa conta. Viemos de uma tradição de importadores e fomos atrás de um material que resolvesse esse problema do nosso mercado. Percorremos cidades e fábricas até chegar ao <strong>Painel Flexível em Fibra de Bambu (PFB)</strong>: mármores e madeiras em placas de 5 mm, para parede e teto.",
      "Antes de vender, testamos. Fizemos ensaios de umidade, água, mofo e cupim, o Painel não propaga chamas e tem ART para parede e forro de teto, com a Werk Engenharia. O estoque fica em Manaus, com pronta-entrega.",
      "Para você, isso quer dizer especificar mármore e madeira até no lavabo e no teto, com material à pronta-entrega e documentação para o engenheiro da obra. O seu cliente ganha um acabamento que ainda não se via por aqui.",
      "Eu adoraria lhe conhecer pessoalmente e mostrar o material de perto. Um consultor leva as amostras até o seu escritório, no horário que ficar melhor.",
    ],
    cta: { texto: "Receber as amostras no escritório", caminho: VISITA },
  },
  {
    slug: "cinco-milimetros",
    ordem: 2,
    pilar: "O material",
    assunto: "O que cabe em 5 milímetros de espessura",
    preview: "Peso, formato e composição do Painel Flexível em Fibra de Bambu, com os números da ficha técnica.",
    titulo: "Uma placa leve e grande, para parede e teto",
    paragrafos: [
      "A primeira coisa que se nota no <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> é o peso. Uma placa de 1,20 × 2,90 m tem cerca de 11 kg e 5 mm de espessura.",
      "Por dentro são cinco camadas. Na base, o substrato em fibra de bambu. Por cima, o adesivo de alta aderência, a película com a impressão do mármore ou da madeira e a película protetora.",
      "Na especificação, isso quer dizer:",
      "Na ficha técnica do PFB Prime, a linha em pronta-entrega, a resistência à flexão é de 72,3 MPa e a absorção de água foi de 0,2% em 48 horas, em ensaio. Cada modelo do catálogo tem a textura para baixar e usar direto no render.",
      "Se precisar de algum número para um projeto específico, é só responder este e-mail.",
    ],
    lista: [
      "3,48 m² por placa, com poucas emendas numa parede inteira.",
      "Na parede o Painel é colado; no teto, vai com fixação mecânica.",
      "Fibra de bambu renovável e sem formaldeído. O Painel é resistente a água, umidade, mofo e cupim, e não propaga chamas.",
    ],
    listaDepoisDe: 2,
    cta: { texto: "Ver o catálogo e baixar texturas", caminho: CATALOGO },
  },
  {
    slug: "consultorio-domingo",
    ordem: 3,
    pilar: "Projeto",
    assunto: "Lavabo de consultório pronto de domingo para segunda",
    preview: "Um projeto da Arq. Amanda Apolinário no Millenium, em Branco Calacatta.",
    titulo: "Lavabo de consultório no Millenium",
    imagem: {
      src: `${FOTOS}/1785381948932-projeto-1785381948345.jpg`,
      alt: "Lavabo de consultório revestido com o Painel em Branco Calacatta",
      legenda: "Projeto da Arq. Amanda Apolinário · Branco Calacatta (linha Classic)",
    },
    paragrafos: [
      "A Arq. Amanda Apolinário renovou o lavabo de um consultório médico no Millenium com o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> em Branco Calacatta.",
      "A aplicação começou num domingo à tarde. Na segunda, o lavabo foi entregue revestido e o consultório abriu normalmente.",
      "O Painel chega à obra em placas grandes e é colado direto na parede, sem quebradeira. Num lavabo, conta também que ele é resistente a água, umidade e mofo.",
      "Para clínicas, lojas e escritórios, dá para planejar a obra fora do horário de atendimento.",
      "Tem um projeto comercial com prazo apertado? Me conta respondendo este e-mail.",
    ],
    cta: { texto: "Ver o projeto na galeria", caminho: "/projetos?projeto=rascunho-ms67nwho" },
  },
  {
    slug: "onde-ver-de-perto",
    ordem: 4,
    pilar: "Ver de perto",
    assunto: "Onde ver nossos mármores e madeiras aplicados em Manaus",
    preview: "Quatro showrooms parceiros e uma visita no seu escritório, com as amostras na mão.",
    titulo: "Acabamento se escolhe de perto",
    imagem: {
      src: `${FOTOS}/1792339884966-dinamica.jpg`,
      alt: "Paredão revestido com o Painel em Terracota no showroom da Dinâmica Design",
      legenda: "Dinâmica Design · Terracota (linha Classic)",
    },
    paragrafos: [
      "Foto ajuda a escolher. De perto você confere a cor sob a luz do ambiente, a junta entre as placas e a quina.",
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
    assunto: "Como escolhemos as fábricas da Orbital",
    preview: "Curadoria, matéria-prima certificada e validação aqui em Manaus.",
    titulo: "Temos orgulho de onde o Painel é feito",
    paragrafos: [
      "O <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> é fabricado na China, e eu tenho orgulho disso.",
      "A China produz do básico ao altíssimo padrão, e nós escolhemos o altíssimo padrão. Cada fábrica e cada material passa pela nossa curadoria antes de levar a marca Orbital. As fábricas parceiras são certificadas e premiadas pela qualidade, e a matéria-prima é certificada do começo ao fim.",
      "A outra metade do trabalho acontece aqui. Validamos o Painel na região, com estudos em laboratório. Ele tem ART para parede e forro de teto, com a Werk Engenharia. Somos nós que importamos, e a logística é nossa até a porta do cliente.",
      "Trabalhamos só com materiais originais Orbital, desenvolvidos para a nossa marca.",
      "Temos vídeos da produção. Se quiser ver como o Painel é feito, responda este e-mail que eu lhe mando.",
    ],
    cta: { texto: "Agendar a visita com as amostras", caminho: VISITA },
  },
  {
    slug: "clima-de-manaus",
    ordem: 6,
    pilar: "Clima",
    assunto: "Lavabo, cozinha e a umidade de Manaus",
    preview: "Lavabo, cozinha, escadaria e box, com fotos de obras entregues.",
    titulo: "Pensado para a umidade daqui",
    imagem: {
      src: `https://orbitalrevestimentos.com.br/images/projetos/cozinha-depois.png`,
      alt: "Cozinha revestida com o Painel em Calacatta Michelangelo",
      legenda: "Cozinha · Calacatta Michelangelo (linha Brilliance)",
    },
    paragrafos: [
      "Manaus é úmida o ano todo. Foi por isso que escolhemos o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong>: ele é resistente a água, umidade, mofo e cupim. Em ensaio, o PFB Prime, a linha em pronta-entrega, teve absorção de água de 0,2% em 48 horas.",
      "Nas obras entregues, ele está em lugares como estes:",
      "A limpeza do dia a dia é com pano úmido.",
      "Tem um lavabo ou um banheiro no próximo projeto? Responda este e-mail que eu lhe mostro outros parecidos.",
    ],
    lista: [
      "<strong>Lavabos</strong>, com o Painel nas paredes e no forro, como no projeto do Arq. Achilles Fernandes em Carvalho Natural.",
      "<strong>Cozinhas</strong>, nas paredes, no roda-banca e no roda-pia, como esta em Calacatta Michelangelo.",
      "<strong>Escadarias e halls</strong>, como uma no Alphaville, onde a umidade é alta, em Imbuia.",
      "<strong>Banheiro e box</strong>: com a base impermeabilizada e a vedação contínua nas juntas, o Painel pode receber água direto.",
    ],
    listaDepoisDe: 1,
    cta: { texto: "Ver os projetos", caminho: "/projetos" },
  },
  {
    slug: "casa-habitada",
    ordem: 7,
    pilar: "Projeto",
    assunto: "Obra com os moradores dentro de casa",
    preview: "Uma cabeceira revestida em cerca de 3 horas, num quarto que estava em uso.",
    titulo: "A cabeceira ficou pronta no mesmo dia",
    imagem: {
      src: `${FOTOS}/1791217546156-projeto-1791217545823.jpg`,
      alt: "Cabeceira de cama revestida com o Painel em Carvalho Natural",
      legenda: "Residência em uso · Carvalho Natural (linha Elegance)",
    },
    paragrafos: [
      "Muita reforma acontece com o cliente morando no imóvel, e aí poeira e barulho viram o assunto da obra.",
      "Nesta residência, os moradores estavam em casa. A cabeceira do quarto foi revestida com o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> em Carvalho Natural. A aplicação levou cerca de 3 horas, sem quebradeira.",
      "Na parede, o Painel entra em placas grandes, colado sobre a base firme e plana. Um cômodo leva em média 2 a 3 horas*, com o profissional de confiança do cliente.",
      "Já entregamos mais de 50 obras, de residências e clínicas a stands e embarcações. Se tiver um cliente que vai reformar sem sair de casa, responda este e-mail e um consultor leva as amostras até o seu escritório.",
    ],
    cta: { texto: "Receber as amostras no escritório", caminho: VISITA },
    nota: NOTA_TEMPO,
  },
  {
    slug: "tres-linhas",
    ordem: 8,
    pilar: "Catálogo",
    assunto: "Mármore fosco, polido ou madeira?",
    preview: "Como escolher entre as linhas Classic, Brilliance e Elegance para cada ambiente.",
    titulo: "Três linhas, doze modelos",
    paragrafos: [
      "O <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> Prime, a versão em pronta-entrega, tem três linhas, e cada uma combina com um tipo de projeto.",
      `Tela e foto mostram bem o desenho da pedra e da madeira. Cor e brilho reais se confirmam na placa. Por isso as amostras vão até o seu escritório, e cada modelo do ${CATALOGO_LINK} tem a textura para baixar e usar no render.`,
      "Qual linha combina com o projeto que está na sua mesa agora? Me responde que eu separo as amostras certas.",
    ],
    lista: [
      "<strong>Classic, mármore fosco.</strong> Bege Travertino, Terracota e Branco Calacatta. Luz suave, com pouco reflexo. O Bege Travertino aparece em vários dos nossos projetos, do consultório ao stand.",
      "<strong>Brilliance, mármore polido.</strong> Sete modelos, do Bianco Statuario Venato ao Bronze Armani. Brilho alto para hall, lavabo e parede de destaque.",
      "<strong>Elegance, madeira texturizada.</strong> Imbuia e Carvalho Natural, com textura ao toque. Aconchego para quarto, sala e cabeceira.",
    ],
    listaDepoisDe: 0,
    cta: { texto: "Receber as amostras", caminho: VISITA },
  },
  {
    slug: "do-parede-ao-teto",
    ordem: 9,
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
      "Quando o revestimento sobe pela parede e continua no teto, o ambiente muda.",
      "Como a placa é leve, o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> vai na parede e no forro. No teto, a aplicação é sempre com fixação mecânica, direto no teto existente, sobre estrutura de perfis ou em malha híbrida. Quem avalia a técnica de cada teto é o profissional contratado pelo cliente.",
      "Na Foston Home, no Vieiralves, o Arq. Achilles Fernandes levou o Calacatta Michelangelo da parede ao teto. Num salão de festas, o Bronze Armani acompanha a curva da parede e do teto.",
      "É um efeito para ver ao vivo. A Foston Home abre de segunda a sexta e no sábado de manhã.",
      "Pensando num teto revestido? Responda este e-mail e eu lhe mostro mais aplicações.",
    ],
    cta: { texto: "Ver o projeto da Foston Home", caminho: "/projetos?projeto=parede-e-teto-foston-home" },
  },
  {
    slug: "parceria",
    ordem: 10,
    pilar: "Parceria",
    assunto: "O que o arquiteto parceiro da Orbital recebe",
    preview: "Condições exclusivas, cupom próprio, portal e documentação técnica.",
    titulo: "O projeto que o seu cliente ainda vai elogiar daqui a cinco anos",
    paragrafos: [
      "Arquitetos e designers de interiores que especificam o <strong>Painel Flexível em Fibra de Bambu (PFB)</strong> podem fazer parte do programa de parceiros da Orbital. O parceiro recebe:",
      "As texturas do catálogo e a visita com as amostras continuam abertas a todos os profissionais. A parceria soma as condições e o acompanhamento das suas especificações.",
      "O cadastro leva poucos minutos, e a nossa equipe analisa e confirma. Se você já é parceiro, obrigado por estar com a gente. Qualquer dúvida, é só responder este e-mail.",
    ],
    lista: [
      "<strong>Condições exclusivas de parceria</strong>, com um cupom próprio que vincula as vendas a você.",
      "<strong>Portal do parceiro</strong>, com as suas vendas e especificações num lugar só.",
      "<strong>Documentação técnica</strong> para o engenheiro da obra, liberada depois do cadastro aprovado.",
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
