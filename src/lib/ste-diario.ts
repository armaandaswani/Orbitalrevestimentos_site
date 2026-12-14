/**
 * Relatório diário da Ste (dono, 10/12/2026): "receber no e-mail todo dia ... clicar, como um artifact".
 *
 * Toda noite a VM roda scripts/consult-sim.ts (motor orbital-agents) com clientes SIMULADOS: a Ste de hoje
 * (braço A, o motor no ar) contra a versão consultiva em teste (braço B). O JSON chega por
 * /api/atendente/relatorio-diario e fica cru no banco; este arquivo é o único leitor dele. Se o formato do
 * teste mudar, muda só aqui.
 *
 * Funções puras (sem banco, sem Next): testadas em ste-diario.test.mjs.
 *
 * Formato esperado (scripts/sim/html.ts › SimReport, mais `done`):
 *   { stamp, runs, arms: ["A","B"], verdict: string[], openQuestions: string[], cost: {…}, done: boolean,
 *     scenarios: [{ id, title, run, expected,
 *       arms: { A?: SimArm, B?: SimArm } }] }
 *   SimArm = { nota: number|null, porque, flags: string[], end, messages, storeTurns, cost,
 *              lines: [{ who: "cliente"|"loja"|"fim", texts: string[], leitura?, limits?: string[] }] }
 */
import { emailLogo } from "./email-marca.ts";

export type Status = "ok" | "parcial" | "falhou";
export type Linha = { quem: "cliente" | "loja" | "fim"; textos: string[]; leitura: string; limites: string[] };
export type Braco = {
  nota: number | null;
  porque: string;
  /** O que deu errado, já em português simples e sem contagem (ver falaSimples). */
  falhas: string[];
  fim: string;
  mensagens: number;
  turnos: number;
  linhas: Linha[];
};
export type Cenario = {
  /** id + "#" + repetição: a chave do 👍/👎 (ste_relatorio_feedback.cenario). */
  chave: string;
  id: string;
  titulo: string;
  esperado: string;
  atual: Braco | null;
  consultiva: Braco | null;
};
/**
 * O ciclo noturno (VM ~/ste-noite, desde 15/12/2026): o Claude lê as conversas reais do dia (mascaradas), critica a
 * Ste e propõe no máximo uma mudança pequena no manual; o portão testa e publica sozinho se melhorar.
 * Chega como a chave `noite` no mesmo JSON (scripts/noite/decide.mjs › relatorio, branch ste-noite do motor).
 */
export type Sinais = {
  dia: string;
  conversas: number;
  respostas: number;
  /** Rótulo em português → quantas vezes, só os que aconteceram. */
  marcas: { texto: string; n: number }[];
};
export type ClienteDoPortao = { id: string; titulo: string; viva: number | null; candidato: number | null; diferenca: number | null };
export type Portao = {
  publicar: boolean;
  motivos: string[];
  mediaViva: number | null;
  mediaCandidato: number | null;
  casosDoDono: string;
  porCliente: ClienteDoPortao[];
};
export type Noite = {
  analise: string;
  mudanca: string;
  portao: Portao | null;
  /** true = publicada no ar; "ensaio" = passou ou não, mas nesta etapa não publica; false = nada publicado. */
  publicado: boolean | "ensaio";
  podeDesfazer: boolean;
  sinaisHoje: Sinais | null;
  sinaisAntes: Sinais[];
};
export type Relatorio = { completo: boolean; carimbo: string; cenarios: Cenario[]; perguntas: string[]; noite: Noite | null };

const SITE = "https://orbitalrevestimentos.com.br";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const str = (x: unknown): string => (typeof x === "string" ? x : x == null ? "" : String(x)).trim();
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.map(str).filter(Boolean) : []);
const obj = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
function nota(x: unknown): number | null {
  const n = typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.min(10, n)) : null;
}
/** O teste fala em "braço A/B" e "juiz"; o dono lê "Ste de hoje", "consultiva" e "avaliação". */
export function semJargao(t: string): string {
  const troca = (re: RegExp, por: string) => (x: string) =>
    x.replace(re, (m) => (m[0] === m[0].toUpperCase() ? por.charAt(0).toUpperCase() + por.slice(1) : por));
  return [
    (x: string) => x.replace(/\(\s*(?:a Ste de hoje, )?braço A[^)]*\)/gi, ""),
    troca(/\bno braço A\b/gi, "na Ste de hoje"),
    troca(/\bno braço B\b/gi, "na consultiva"),
    troca(/\bo braço A\b/gi, "a Ste de hoje"),
    troca(/\bo braço B\b/gi, "a consultiva"),
    troca(/\bbraço A\b/gi, "Ste de hoje"),
    troca(/\bbraço B\b/gi, "consultiva"),
    (x: string) => x.replace(/^juiz fora do formato:.*$/i, "A avaliação automática desta conversa falhou; vale olhar a conversa."),
    (x: string) => x.replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim(),
  ].reduce((acc, f) => f(acc), t);
}

const inteiro = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0);

/** Dia de hoje em Manaus (UTC-4 o ano todo, sem horário de verão). */
export function hojeEmManaus(agora: Date = new Date()): string {
  return new Date(agora.getTime() - 4 * 3600e3).toISOString().slice(0, 10);
}

export const dataValida = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`));

/** "2026-12-10" → "10 de dezembro". */
export function dataLonga(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} de ${MESES[(m || 1) - 1]}`;
}

/** 8.1 → "8,1"; null → "sem nota". */
export const fmtNota = (n: number | null): string => (n == null ? "sem nota" : (Math.round(n * 10) / 10).toFixed(1).replace(".", ","));

/**
 * A marca do juiz ou do código em português de gente, sem número (para somar entre cenários):
 * "não: tom humano" → "Faltou tom humano"; "limites do código violados 2×" → "Passou de um limite fixo (…)".
 */
export function falaSimples(flag: string): string {
  let f = str(flag).replace(/\bmanaus\b/gi, "Manaus");
  if (!f) return "";
  if (/^limites do código violados/i.test(f)) f = "passou de um limite fixo (preço, link, agenda do Armaan ou frase proibida)";
  else if (/turno\(s\) com mais de uma pergunta|mais de uma pergunta numa mesma vez/i.test(f)) f = "fez mais de uma pergunta de uma vez";
  else if (/^não:\s*/i.test(f)) {
    const resto = f.replace(/^não:\s*/i, "");
    if (/^tom humano/i.test(resto)) f = "faltou tom humano";
    else if (/^fora de Manaus/i.test(resto)) f = "fora de Manaus, não disse que confirma a entrega com a equipe";
    else f = `não ${resto}`;
  }
  return f.charAt(0).toUpperCase() + f.slice(1);
}

function braco(x: unknown): Braco | null {
  const a = obj(x);
  if (!a || !Object.keys(a).length) return null; // braço vazio = braço que não rodou
  const linhas: Linha[] = (Array.isArray(a.lines) ? a.lines : []).flatMap((l): Linha[] => {
    const o = obj(l);
    if (!o) return [];
    const quem = o.who === "cliente" || o.who === "loja" || o.who === "fim" ? o.who : null;
    return quem ? [{ quem, textos: strs(o.texts), leitura: str(o.leitura), limites: strs(o.limits) }] : [];
  });
  return {
    nota: nota(a.nota),
    porque: semJargao(str(a.porque)),
    falhas: [...new Set(strs(a.flags).map(falaSimples).filter(Boolean))],
    fim: str(a.end),
    mensagens: inteiro(a.messages),
    turnos: inteiro(a.storeTurns),
    linhas,
  };
}

/** JSON do teste → Relatorio; null quando não há nenhum cenário legível. Nunca lança. */
export function normaliza(raw: unknown): Relatorio | null {
  const r = obj(typeof raw === "string" ? safeParse(raw) : raw);
  if (!r) return null;
  const vistos = new Set<string>();
  const cenarios: Cenario[] = (Array.isArray(r.scenarios) ? r.scenarios : []).flatMap((s, i): Cenario[] => {
    const o = obj(s);
    if (!o) return [];
    const arms = obj(o.arms) ?? {};
    const id = str(o.id) || `cenario-${i + 1}`;
    const run = inteiro(o.run) || 1;
    let chave = `${id}#${run}`.slice(0, 120);
    while (vistos.has(chave)) chave += "+";
    vistos.add(chave);
    const atual = braco(arms.A);
    const consultiva = braco(arms.B);
    if (!atual && !consultiva) return [];
    return [{ chave, id, titulo: str(o.title) || id, esperado: semJargao(str(o.expected)), atual, consultiva }];
  });
  if (!cenarios.length) return null;
  const titulos = new Map(cenarios.map((c) => [c.id, c.titulo]));
  return { completo: r.done === true, carimbo: str(r.stamp), cenarios, perguntas: strs(r.openQuestions).map(semJargao), noite: noite(r.noite, titulos) };
}

/** O motivo do portão em português do dono: "manual novo" no lugar de "candidato", vírgula decimal, título do cliente. */
export function falaPortao(t: string, titulos: Map<string, string> = new Map()): string {
  let x = str(t)
    .replace(/\bdo candidato\b/gi, "do manual novo")
    .replace(/\bo candidato\b/gi, "o manual novo")
    .replace(/\bcom o candidato\b/gi, "com o manual novo")
    .replace(/\bcandidato\b/gi, "manual novo")
    .replace(/(\d)\.(\d)/g, "$1,$2");
  for (const [id, titulo] of titulos) x = x.split(id).join(`"${titulo}"`);
  return x;
}

/** Os sinais das conversas reais (export-dia.mjs › tot) em rótulos de gente; só os que aconteceram. */
const ROTULOS_SINAIS: [string, string][] = [
  ["parece_confusao", "pergunta que parece confusão do cliente"],
  ["pergunta_repetida", "pergunta repetida pela Ste"],
  ["preco_cedo", "preço antes de saber se a pessoa conhece o material"],
  ["pagina_sem_link", "página citada sem o link"],
  ["resposta_vazia", "resposta vazia"],
  ["mais_de_uma_pergunta", "mais de uma pergunta de uma vez"],
  ["equipe", "conversa que chamou a equipe"],
  ["sumiu", "cliente sumiu depois da resposta"],
  ["dono_ou_equipe_escreveu", "conversa em que a equipe escreveu"],
];
function sinais(x: unknown): Sinais | null {
  const o = obj(x);
  if (!o || !dataValida(o.dia)) return null;
  return {
    dia: o.dia as string,
    conversas: inteiro(o.conversas),
    respostas: inteiro(o.respostas_ste),
    marcas: ROTULOS_SINAIS.map(([k, texto]) => ({ texto, n: inteiro(o[k]) })).filter((m) => m.n > 0),
  };
}

const numOuNull = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** O veredito do portão (decide.mjs › portao/confere), que também chega quando ele recusou antes das rodadas. */
function portao(x: unknown, titulos: Map<string, string>): Portao | null {
  const o = obj(x);
  if (!o) return null;
  return {
    publicar: o.publicar === true,
    motivos: strs(o.motivos).map((m) => falaPortao(m, titulos)),
    mediaViva: numOuNull(o.media_viva),
    mediaCandidato: numOuNull(o.media_candidato),
    casosDoDono: str(o.casos_do_dono),
    porCliente: (Array.isArray(o.por_cliente) ? o.por_cliente : []).flatMap((p): ClienteDoPortao[] => {
      const q = obj(p);
      return q && str(q.id) ? [{ id: str(q.id), titulo: titulos.get(str(q.id)) ?? str(q.id), viva: numOuNull(q.viva), candidato: numOuNull(q.candidato), diferenca: numOuNull(q.diferenca) }] : [];
    }),
  };
}

function noite(x: unknown, titulos: Map<string, string>): Noite | null {
  const o = obj(x);
  if (!o) return null;
  const antes = (Array.isArray(o.sinais_7_noites) ? o.sinais_7_noites : []).map(sinais).filter((s): s is Sinais => !!s);
  const hoje = sinais(o.sinais_hoje);
  return {
    analise: str(o.analise),
    mudanca: str(o.mudanca),
    portao: portao(o.veredito, titulos),
    publicado: o.publicado === true ? true : o.publicado === "ensaio" ? "ensaio" : false,
    podeDesfazer: o.publicado === true && !!str(o.desfazer),
    sinaisHoje: hoje,
    sinaisAntes: antes.filter((s) => s.dia !== hoje?.dia),
  };
}

/** A primeira linha com conteúdo de um texto em markdown, sem marcadores, para caber numa linha do e-mail. */
export function primeiraLinha(md: string, max = 180): string {
  const l =
    md
      .split("\n")
      .filter((x) => !/^\s*#/.test(x)) // título não é a mudança
      .map((x) => x.replace(/^\s*([-*•]|\d+[.)])\s*/, "").replace(/\*\*/g, "").trim())
      .find((x) => x && !/^[^.!?]{1,40}:$/.test(x)) ?? ""; // nem rótulo solto ("Mudança:")
  return l.length > max ? `${l.slice(0, max - 1).trimEnd()}…` : l;
}

function safeParse(s: string): unknown {
  try { return JSON.parse(s); } catch { return null; }
}

export type Falha = { texto: string; n: number; titulos: string[] };
export type Resumo = {
  total: number;
  /**
   * Só o braço B rodou (desde 15/12 o teste mede só a Ste que está no ar: a consultiva atende toda conversa nova
   * desde 10/12). Então "consultiva" = "Ste no ar" e não há comparação.
   */
  soNoAr: boolean;
  noite: Noite | null;
  mediaAtual: number | null;
  mediaConsultiva: number | null;
  /** Conversas em que a consultiva teve nota maior / menor que a Ste de hoje (as duas com nota). */
  melhor: number;
  pior: number;
  falhasAtual: Falha[];
  falhasConsultiva: Falha[];
};

const media = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function somaFalhas(cs: Cenario[], lado: "atual" | "consultiva"): Falha[] {
  const m = new Map<string, string[]>();
  for (const c of cs) for (const f of c[lado]?.falhas ?? []) m.set(f, [...(m.get(f) ?? []), c.titulo]);
  return [...m.entries()].map(([texto, titulos]) => ({ texto, n: titulos.length, titulos })).sort((a, b) => b.n - a.n);
}

export function resumo(rel: Relatorio): Resumo {
  const cs = rel.cenarios;
  const duas = cs.filter((c) => c.atual?.nota != null && c.consultiva?.nota != null);
  return {
    total: cs.length,
    soNoAr: cs.every((c) => !c.atual),
    noite: rel.noite,
    mediaAtual: media(cs.map((c) => c.atual?.nota ?? null)),
    mediaConsultiva: media(cs.map((c) => c.consultiva?.nota ?? null)),
    melhor: duas.filter((c) => c.consultiva!.nota! > c.atual!.nota!).length,
    pior: duas.filter((c) => c.consultiva!.nota! < c.atual!.nota!).length,
    falhasAtual: somaFalhas(cs, "atual"),
    falhasConsultiva: somaFalhas(cs, "consultiva"),
  };
}

/** Assunto do e-mail: o veredito já na caixa de entrada. */
export function assunto(status: Status, r: Resumo | null): string {
  if (status === "falhou" || !r) return "Ste hoje: o teste da noite não rodou";
  const fim = status === "parcial" ? " (pela metade)" : "";
  if (r.mediaAtual == null && r.mediaConsultiva == null) return `Ste hoje: o teste rodou, mas ficou sem notas${fim}`;
  if (r.soNoAr) return `Ste hoje: nota ${fmtNota(r.mediaConsultiva)}${fraseManual(r.noite)}${fim}`;
  return `Ste hoje: consultiva ${fmtNota(r.mediaConsultiva)} × atual ${fmtNota(r.mediaAtual)}${fim}`;
}

/** O que aconteceu com o manual esta noite, em poucas palavras, para o assunto. */
function fraseManual(n: Noite | null): string {
  if (!n) return "";
  if (n.publicado === true) return ", o manual mudou";
  if (n.publicado === "ensaio") return n.mudanca ? ", mudança em ensaio" : "";
  return n.mudanca && n.portao ? ", mudança recusada pelo teste" : "";
}

/** A linha do veredito sobre o manual (e-mail e topo da página). */
function linhaDaNoite(n: Noite): LinhaVeredito {
  const ponto = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);
  const m = primeiraLinha(n.mudanca);
  const motivo = n.portao?.motivos[0] ?? "";
  const placar = n.portao && n.portao.mediaViva != null && n.portao.mediaCandidato != null
    ? `, ${fmtNota(n.portao.mediaCandidato)} contra ${fmtNota(n.portao.mediaViva)} do manual no ar`
    : "";
  if (n.publicado === true) return { icone: "🛠️", texto: `O manual da Ste mudou esta noite${placar}: ${ponto(m || "veja na página")} Se não gostar, toque em Desfazer no painel da Ste.` };
  if (n.publicado === "ensaio" && m) {
    return n.portao?.publicar
      ? { icone: "🧪", texto: `Ensaio, não foi ao ar: ${ponto(m)} O teste aprovaria${placar}.` }
      : { icone: "🧪", texto: `Ensaio, não foi ao ar: ${ponto(m)} O teste recusaria${motivo ? `: ${ponto(motivo)}` : "."}` };
  }
  if (m && !n.portao) return { icone: "📝", texto: `Mudança proposta, mas o teste não rodou esta noite; o manual ficou igual: ${ponto(m)}` };
  if (m) return { icone: "🛑", texto: `A mudança proposta não passou no teste${motivo ? `: ${ponto(motivo)}` : "."} O manual ficou igual.` };
  const lidas = n.sinaisHoje ? ` ${n.sinaisHoje.conversas} ${n.sinaisHoje.conversas === 1 ? "conversa real" : "conversas reais"} do dia` : " as conversas reais do dia";
  return n.analise
    ? { icone: "📝", texto: `O Claude leu${lidas} e o manual não mudou esta noite.` }
    : { icone: "📝", texto: "A leitura das conversas reais não rodou esta noite; o manual não mudou." };
}

export type LinhaVeredito = { icone: string; texto: string };

/** As 3 linhas do veredito (e-mail e topo da página), sem HTML. */
export function veredito(status: Status, r: Resumo | null, motivo = ""): LinhaVeredito[] {
  if (status === "falhou" || !r) {
    return [
      { icone: "⚠️", texto: `O teste desta noite não rodou${motivo ? `: ${motivo}` : ""}.` },
      { icone: "🤖", texto: "A Ste segue atendendo normalmente: o teste usa só clientes simulados." },
      { icone: "🔁", texto: "Ele roda de novo na próxima noite, sozinho." },
    ];
  }
  const out: LinhaVeredito[] = [];
  if (r.soNoAr) {
    const conv = `${r.total} ${r.total === 1 ? "cliente simulado" : "clientes simulados"}`;
    out.push({ icone: "🏁", texto: `Nota média da Ste no ar: ${fmtNota(r.mediaConsultiva)}, com ${conv}.` });
    const [b1, b2] = r.falhasConsultiva;
    out.push(
      b1
        ? { icone: "⚠️", texto: `O que mais falhou: ${b1.texto.charAt(0).toLowerCase()}${b1.texto.slice(1)} (${b1.n} de ${r.total}).` }
        : { icone: "✅", texto: "Nenhuma falha marcada nos clientes simulados." },
    );
    if (r.noite) out.push(linhaDaNoite(r.noite));
    else if (b2) out.push({ icone: "⚠️", texto: `Também falhou: ${b2.texto.charAt(0).toLowerCase()}${b2.texto.slice(1)} (${b2.n} de ${r.total}).` });
    if (status === "parcial") out.unshift({ icone: "⏳", texto: `Relatório pela metade${motivo ? `: ${motivo}` : ""}. O que rodou está aqui.` });
    return out;
  }
  const comparadas = r.melhor + r.pior;
  out.push({
    icone: "🏁",
    texto:
      r.mediaAtual != null && r.mediaConsultiva != null
        ? `A consultiva foi melhor em ${r.melhor} e pior em ${r.pior} de ${r.total} ${r.total === 1 ? "conversa" : "conversas"}${comparadas < r.total ? " (as outras empataram ou ficaram sem nota)" : ""}.`
        : `Consultiva ${fmtNota(r.mediaConsultiva)} × Ste de hoje ${fmtNota(r.mediaAtual)}, em ${r.total} ${r.total === 1 ? "conversa" : "conversas"}.`,
  });
  const [f1, f2] = r.falhasAtual;
  out.push(
    f1
      ? { icone: "⚠️", texto: `O que mais falhou na Ste de hoje: ${f1.texto.charAt(0).toLowerCase()}${f1.texto.slice(1)} (${f1.n} de ${r.total}).` }
      : { icone: "✅", texto: "A Ste de hoje não teve nenhuma falha marcada." },
  );
  const c1 = r.falhasConsultiva[0];
  if (c1) out.push({ icone: "🔎", texto: `Onde a consultiva ainda tropeçou: ${c1.texto.charAt(0).toLowerCase()}${c1.texto.slice(1)} (${c1.n} de ${r.total}).` });
  else if (f2) out.push({ icone: "⚠️", texto: `Também falhou na Ste de hoje: ${f2.texto.charAt(0).toLowerCase()}${f2.texto.slice(1)} (${f2.n} de ${r.total}).` });
  else out.push({ icone: "✅", texto: "A consultiva não teve nenhum tropeço marcado." });
  if (status === "parcial") out.unshift({ icone: "⏳", texto: `Relatório pela metade${motivo ? `: ${motivo}` : ""}. O que rodou está aqui.` });
  return out;
}

export const escapa = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Link do botão: a página do dia. Com o token assinado do dia (admin-auth › steDiarioToken) abre sem login. */
export const linkDoDia = (data: string, token = ""): string => `${SITE}/admin/ste-diario?d=${data}${token ? `&t=${encodeURIComponent(token)}` : ""}`;

/** E-mail das 7h: o veredito em 3 linhas e um botão. Todo texto vindo do teste é escapado. */
export function emailHtml(data: string, status: Status, r: Resumo | null, motivo = "", token = ""): string {
  const rodou = status !== "falhou" && !!r;
  const linhas = veredito(status, r, motivo)
    .map(
      (l) => `<tr>
          <td valign="top" style="width:30px;padding:10px 0;font-size:18px;line-height:22px">${l.icone}</td>
          <td style="padding:10px 0;font-size:15px;line-height:22px;color:#1b1f27">${escapa(l.texto)}</td>
        </tr>`,
    )
    .join("");
  const soNoAr = !!r?.soNoAr;
  const placar =
    status !== "falhou" && r && soNoAr && r.mediaConsultiva != null
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:18px 0 6px;background:#EEF2FA">
          <tr>
            <td style="padding:14px 16px;font-size:13px;color:#43474e">Ste no ar<br><span style="font-family:Georgia,serif;font-size:30px;line-height:36px;color:#0B1F45">${fmtNota(r.mediaConsultiva)}</span></td>
          </tr>
        </table>`
      : status !== "falhou" && r && (r.mediaAtual != null || r.mediaConsultiva != null)
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:18px 0 6px;background:#EEF2FA">
          <tr>
            <td style="padding:14px 16px;font-size:13px;color:#43474e">Consultiva<br><span style="font-family:Georgia,serif;font-size:30px;line-height:36px;color:#0B1F45">${fmtNota(r.mediaConsultiva)}</span></td>
            <td style="padding:14px 16px;font-size:13px;color:#43474e">Ste de hoje<br><span style="font-family:Georgia,serif;font-size:30px;line-height:36px;color:#0B1F45">${fmtNota(r.mediaAtual)}</span></td>
          </tr>
        </table>`
      : "";
  return `
  <div style="background:#F6F5F2;padding:24px 0;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;background:#ffffff">
      <div style="background:#0B1F45;padding:20px 24px">${emailLogo(140)}</div>
      <div style="padding:28px 24px 8px">
        <p style="margin:0;font-family:Georgia,serif;font-size:24px;line-height:30px;color:#0B1F45">Teste da Ste, ${dataLonga(data)}</p>
        ${rodou ? `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:#43474e">${soNoAr ? (r?.noite ? "A Ste no ar atendeu clientes simulados esta noite, e o Claude leu as conversas reais do dia." : "A Ste no ar atendeu clientes simulados esta noite.") : "A Ste de hoje e a versão consultiva atenderam os mesmos clientes simulados esta noite."}</p>` : ""}
        ${placar}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:6px">${linhas}</table>
      </div>
      <div style="padding:16px 24px 30px">
        <a href="${linkDoDia(data, token)}" style="display:inline-block;background:#0B1F45;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 26px">${rodou ? "Ver as conversas e avaliar" : "Ver os dias anteriores"}</a>
        ${rodou ? `<p style="margin:12px 0 0;font-size:13px;line-height:19px;color:#74777f">✍️ Dá para comentar o dia todo ou cada cliente, e marcar 👍 ou 👎: a gente lê no dia seguinte e ajusta a Ste.</p>` : ""}
      </div>
      <div style="padding:16px 24px;border-top:1px solid #e6e8ec;font-size:12px;line-height:18px;color:#74777f">
        ${r?.noite ? "Notas com clientes simulados; a leitura do dia usa as conversas reais com nome, telefone e @ trocados." : "Clientes simulados, nenhum dado de cliente real."} Orbital Revestimentos, envio automático diário às 7h.
      </div>
    </div>
  </div>`;
}
