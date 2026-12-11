import test from "node:test";
import assert from "node:assert/strict";
import { agendaFluxo, diaSemEnvio, feriados, pascoa, hojeEmManaus, emRecesso } from "./calendario.ts";
import { JORNADA, NOTA_TEMPO } from "./jornada.ts";
import { renderEmail, renderTexto, saudacao, personaliza, linkComUtm, assuntoDe } from "./render.ts";
import { juntaDestinatarios } from "./destinatarios.ts";
import { linkSair, linksUtil, confere, deB64url, assina } from "./links.ts";

test("Páscoa e feriados móveis", () => {
  assert.equal(pascoa(2027).toISOString().slice(0, 10), "2027-03-28");
  const f = feriados(2027);
  assert.ok(f.has("2027-02-09"), "terça de Carnaval");
  assert.ok(f.has("2027-05-27"), "Corpus Christi");
  assert.ok(feriados(2026).has("2026-12-08"), "Conceição, padroeira de Manaus");
});

test("segunda a sábado, sem feriado, 24/12 nem virada (dono, 07/12/2026)", () => {
  assert.equal(diaSemEnvio("2026-12-10"), false); // quinta
  assert.equal(diaSemEnvio("2026-12-09"), false); // quarta: agora também sai
  assert.equal(diaSemEnvio("2026-12-12"), false); // sábado
  assert.equal(diaSemEnvio("2026-12-08"), true); // terça, feriado em Manaus
  assert.equal(diaSemEnvio("2026-12-22"), false); // terça: o recesso de 20/12 a 5/1 saiu
  assert.equal(diaSemEnvio("2026-12-24"), true); // véspera de Natal
  assert.equal(diaSemEnvio("2026-12-31"), true); // virada
  assert.equal(diaSemEnvio("2027-01-02"), false); // sábado: o e-mail forte do ano
  assert.ok(emRecesso("2026-12-31") && emRecesso("2027-01-01") && !emRecesso("2026-12-30") && !emRecesso("2027-01-02"));
});

test("janeiro/2027: os 8 e-mails que faltam da jornada (ordem 5 a 12) saem de 6/1 a 27/1", () => {
  const ag = agendaFluxo({ aPartirDe: "2027-01-06", itens: 8, pessoas: 646, cota: 280 });
  assert.equal(ag[0].inicio, "2027-01-06");
  assert.equal(ag.at(-1).fim, "2027-01-27");
  // Carnaval 2027 (8 a 10/2) e Corpus Christi (27/5) não mandam nada.
  const fev = agendaFluxo({ aPartirDe: "2027-02-01", itens: 6, pessoas: 646, cota: 280 });
  assert.ok(!fev.some((j) => ["2027-02-08", "2027-02-09", "2027-02-10"].includes(j.inicio) || ["2027-02-08", "2027-02-09", "2027-02-10"].includes(j.fim)));
  // Um e-mail que veio andando do mês anterior termina antes do próximo começar.
  const comFrente = agendaFluxo({ aPartirDe: "2027-02-01", itens: 1, pessoas: 646, cota: 280, jaNaFrente: 400 });
  assert.equal(comFrente[0].inicio, "2027-02-02");
});

test("feriado e recesso não mandam nada, nem continuação", async () => {
  const { diaSemEnvio } = await import("./calendario.ts");
  assert.ok(diaSemEnvio("2026-12-08") && diaSemEnvio("2026-12-25") && diaSemEnvio("2026-12-24") && diaSemEnvio("2027-01-01"));
  assert.ok(!diaSemEnvio("2026-12-21") && !diaSemEnvio("2027-01-04"));
  assert.ok(!diaSemEnvio("2026-12-07") && !diaSemEnvio("2026-12-09"));
});

test("domingo nunca manda nada, nem continuação (dono, 07/12/2026)", async () => {
  const { diaSemEnvio } = await import("./calendario.ts");
  assert.ok(diaSemEnvio("2026-12-13") && diaSemEnvio("2027-01-10"), "domingos");
  assert.ok(!diaSemEnvio("2026-12-12"), "sábado pode");
});

test("o mês só sai com o OK do dono (silêncio não aprova)", async () => {
  const { liberado } = await import("./servidor.ts");
  const base = { mes: "2026-12", token: "t", revisao_enviada_em: "2026-12-02T14:00:00Z", lembrete_enviado_em: "2026-12-04T14:00:00Z", aprovado_por: null };
  assert.equal(liberado({ ...base, aprovado_em: null }), false);
  assert.equal(liberado({ ...base, aprovado_em: "2026-12-06T12:00:00Z", aprovado_por: "dono" }), true);
});

test("hoje em Manaus vira o dia às 4h UTC", () => {
  assert.equal(hojeEmManaus(new Date("2026-12-10T03:59:00Z")), "2026-12-09");
  assert.equal(hojeEmManaus(new Date("2026-12-10T04:00:00Z")), "2026-12-10");
});

test("a jornada cobre dezembro e janeiro, sem slug nem ordem repetidos", () => {
  assert.ok(JORNADA.length >= 10);
  assert.equal(new Set(JORNADA.map((e) => e.slug)).size, JORNADA.length);
  assert.equal(new Set(JORNADA.map((e) => e.ordem)).size, JORNADA.length);
});

// Regras da marca (vault 02 Marca). Um texto novo que fure uma delas quebra o teste.
const PROIBIDO = [
  /\bMDF\b/i, /papel de parede/i, /\bgesso\b/i, /\bPVC\b(?! com)/, /cer[aâ]mica/i, /porcelanato/i,
  /mais caro/i, /custa mais/i, /workshop/i, /\bcurso\b/i, /AM2026\d+/, /quase n[aã]o absorve/i,
  /ORB-004|Louro Frei[jó]/i, /ORB-011|Carvalho Branco/i, /\bn[oó]s instalamos\b/i, /instalador oficial/i,
  /estamos ansiosos/i, /ficamos [àa] disposi[cç][aã]o/i, /n[aã]o hesite/i, /comiss[aã]o/i, /\d+\s?%\s*de\s*(comiss|desconto)/i,
  /manual t[eé]cnico/i, /Painel Flex[ií]vel Fibra de Bambu/, /Painel Flex[ií]vel de Fibra/i, /Placa Flex[ií]vel/i,
];

const textoDe = (e) =>
  [
    e.preview, e.pilar, ...e.manchete, e.abertura, e.foto?.alt ?? "",
    ...(e.blocos ?? []).flatMap((b) => [b.titulo, b.texto]),
    ...(e.destaque ? [e.destaque.titulo, e.destaque.texto ?? "", ...e.destaque.numeros.flatMap((n) => [n.valor, n.rotulo])] : []),
    e.convite.titulo, e.convite.texto, e.convite.botao, e.convite.outro?.texto ?? "", e.nota ?? "",
  ].join(" \n ");

test("nenhum e-mail fere as regras da marca", () => {
  for (const e of JORNADA) {
    const tudo = textoDe(e);
    for (const re of PROIBIDO) assert.ok(!re.test(tudo), `${e.slug} fere ${re}`);
    assert.ok(!/Instalado em horas/i.test(tudo), `${e.slug}: frase vetada pelo dono`);
  }
});

test("formato do dono: PFB por extenso na abertura, manchete de 2 linhas curtas, prévia sem travessão, asterisco com nota", () => {
  for (const e of JORNADA) {
    assert.ok(e.abertura.includes("Painel Flexível em Fibra de Bambu (PFB)"), `${e.slug}: PFB por extenso na abertura`);
    assert.equal(e.manchete.length, 2);
    for (const l of e.manchete) assert.ok(l.length <= 28, `${e.slug}: linha da manchete longa (${l})`);
    assert.ok(!/[—–]/.test(e.preview + textoDe(e)), `${e.slug}: travessão`);
    assert.ok(e.preview.length >= 50 && e.preview.length <= 110, `${e.slug}: prévia com ${e.preview.length} letras`);
    assert.ok((e.blocos ?? []).length <= 4, `${e.slug}: blocos demais`);
    const comIcone = (e.blocos ?? []).filter((b) => b.icone).length;
    assert.ok(comIcone === 0 || comIcone === e.blocos.length, `${e.slug}: ícone em uns blocos e não em outros`);
    // A faixa do layout "dado" tem números de 30 px e cabe 4 em linha a 390 px (placa inteira: altura, largura, espessura e peso, dono 09/12).
    if (e.destaque) assert.ok(e.destaque.numeros.length >= 1 && e.destaque.numeros.length <= (e.estilo === "dado" ? 4 : 3), `${e.slug}: números demais no destaque`);
    if (/horas\*/.test(textoDe(e))) assert.equal(e.nota, NOTA_TEMPO, `${e.slug}: falta a nota do asterisco`);
  }
});

test("HTML: marcadores trocados, link de saída, UTM, pré-contato, assinatura e alinhamento", () => {
  const e = JORNADA[0];
  const html = personaliza(renderEmail(e), "Ana Letícia Miranzi (MIRANZI ARQUITETURA)", { sair: "https://x/sair", utilSim: "https://x/s", utilNao: "https://x/n" });
  assert.ok(html.includes("Oi, Ana!"));
  assert.ok(html.includes("https://x/sair") && html.includes("Sair da lista"));
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html), "sobrou marcador");
  assert.ok(html.includes("utm_campaign=por-que-existimos"));
  assert.ok(html.includes("Orbital Revestimentos |<br>Novas possibilidades para seus projetos"));
  assert.ok(!/text-align:\s*center|&middot;|&#8594;/.test(html), "centralizado, pontinho ou seta");
  assert.equal(linkComUtm("/?contato", "x"), "https://orbitalrevestimentos.com.br/?contato&utm_source=email&utm_medium=arquitetos&utm_campaign=x");
  // O comunicado do Metropolitano sai igualzinho ao aprovado (dono, 07/12/2026): sem saudação nem "Sair da lista".
  for (const x of JORNADA.filter((j) => !j.pronto)) {
    const t = renderTexto(x);
    assert.ok(t.includes("{{SAIR_URL}}") && t.includes("{{SAUDACAO}}") && !/<[a-z]/i.test(t), `${x.slug}: texto puro`);
  }
});

test("assunto de cada e-mail é a manchete, sem repetir entre e-mails", async () => {
  const { assuntoDe } = await import("./render.ts");
  const assuntos = JORNADA.map((e) => assuntoDe(e));
  assert.equal(new Set(assuntos).size, assuntos.length);
  for (const e of JORNADA) {
    const a = assuntoDe(e);
    assert.ok(a.length <= 60 && !a.endsWith("."), `${e.slug}: assunto curto e sem ponto`);
    assert.ok(renderEmail(e).includes(`<title>${a}</title>`), `${e.slug}: <title> = assunto`);
  }
  assert.equal(assuntoDe({ manchete: ["Lavabo pronto de", "sábado para segunda."] }), "Lavabo pronto de sábado para segunda");
});

test("saudação: pessoa, escritório, vazio", () => {
  assert.equal(saudacao("MARIA souza"), "Oi, Maria!");
  assert.equal(saudacao("Creatio Arquitetura"), "Olá!");
  assert.equal(saudacao("Studio L3"), "Olá!");
  assert.equal(saudacao(""), "Olá!");
  assert.equal(saudacao(null), "Olá!");
  assert.equal(saudacao("Ágatha Brigitt"), "Oi, Ágatha!");
});

test("destinatários: um por e-mail, sem bloqueados nem inválidos", () => {
  const r = juntaDestinatarios(
    [[{ email: "A@x.com ", nome: "Ana" }, { email: "sem-arroba", nome: "X" }], [{ email: "a@x.com", nome: "Outra" }, { email: "b@x.com", nome: null }, { email: "c@x.com", nome: "C" }]],
    new Set(["c@x.com"]),
  );
  assert.deepEqual(r, [{ email: "a@x.com", nome: "Ana" }, { email: "b@x.com", nome: null }]);
});

test("destinatários: concorrentes e empresas de fora nunca recebem (dono, 07/12)", () => {
  const r = juntaDestinatarios(
    [[
      { email: "compras@grupohaza.com.br", nome: "Haza" },
      { email: "loja@mercattodecor.com.br", nome: "Loja" },
      { email: "contato@gmail.com", nome: "MD Revestimentos" },
      { email: "vendas@cocil.com.br", nome: null },
      { email: "x@gmail.com", nome: "Comac Materiais" },
      { email: "rwamarketing2026@gmail.com", nome: "RWA Revestimentos" },
      { email: "ana@arq.com", nome: "Ana Cecília Camacho" },
    ]],
    new Set(),
  );
  assert.deepEqual(r.map((c) => c.email), ["rwamarketing2026@gmail.com", "ana@arq.com"]);
});

test("links assinados: sair e útil", () => {
  const s = "segredo";
  const u = new URL(linkSair(s, "Ana@X.com"));
  // Página passo a passo (07/12/2026); a rota antiga da API só redireciona para cá.
  assert.equal(u.origin + u.pathname, "https://orbitalrevestimentos.com.br/sair");
  assert.deepEqual([...u.searchParams.keys()], ["e", "t"]);
  assert.equal(deB64url(u.searchParams.get("e")), "ana@x.com");
  assert.ok(confere(s, u.searchParams.get("t"), "sair", "ana@x.com"));
  assert.ok(!confere(s, u.searchParams.get("t"), "sair", "outra@x.com"));
  assert.ok(!confere("outro", u.searchParams.get("t"), "sair", "ana@x.com"));
  const { utilSim, utilNao } = linksUtil(s, "f1", "ana@x.com");
  assert.ok(utilSim.endsWith("&v=1") && utilNao.endsWith("&v=0"));
  assert.ok(utilSim.includes(`t=${assina(s, "util", "f1", "ana@x.com")}`));
});

test("cota do dia: Brevo 295 (teto 300), Resend 60 (teto 100)", async () => {
  const { cotaDoDia } = await import("./cota.ts");
  assert.equal(cotaDoDia(undefined), 295);
  assert.equal(cotaDoDia("abc", "brevo"), 295);
  assert.equal(cotaDoDia("0"), 295);
  assert.equal(cotaDoDia("500"), 300);
  assert.equal(cotaDoDia(undefined, "resend"), 60);
  assert.equal(cotaDoDia("40", "resend"), 40);
  assert.equal(cotaDoDia("500", "resend"), 100);
});

test("Brevo: corpo do envio com nome, resposta, texto e List-Unsubscribe", async () => {
  const { corpoBrevo, separaRemetente } = await import("./brevo.ts");
  assert.deepEqual(separaRemetente("Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>"), { name: "Orbital Revestimentos", email: "noreply@orbitalrevestimentos.com.br" });
  assert.deepEqual(separaRemetente("a@b.com"), { email: "a@b.com" });
  const c = corpoBrevo({ from: "O <n@o.com>", to: "ana@x.com", nome: "Ana", replyTo: "r@o.com", subject: "S", html: "<p>h</p>", text: "t", headers: { "List-Unsubscribe": "<https://s>" } });
  assert.deepEqual(c.to, [{ email: "ana@x.com", name: "Ana" }]);
  assert.deepEqual(c.replyTo, { email: "r@o.com" });
  assert.equal(c.htmlContent, "<p>h</p>");
  assert.equal(c.textContent, "t");
  assert.equal(c.headers["List-Unsubscribe"], "<https://s>");
  const semNome = corpoBrevo({ from: "a@b.com", to: "c@d.com", replyTo: "e@f.com", subject: "", html: "", text: "" });
  assert.deepEqual(semNome.to, [{ email: "c@d.com" }]);
  // Sem cabeçalho nosso, vai o List-Unsubscribe vazio: o Brevo não põe o dele e some a faixa de lista.
  assert.equal(semNome.headers["List-Unsubscribe"], "");
});

test("Brevo: sucesso devolve o messageId; limite e cota param sem virar falha", async () => {
  const { enviadorBrevo, ehLimiteBrevo } = await import("./brevo.ts");
  const resposta = (status, corpo) => async () => new Response(JSON.stringify(corpo), { status });
  const msg = { from: "O <n@o.com>", to: "a@b.com", replyTo: "r@o.com", subject: "S", html: "h", text: "t" };
  assert.deepEqual(await enviadorBrevo("k", resposta(201, { messageId: "<id1@relay>" }))(msg), { id: "<id1@relay>" });
  assert.equal((await enviadorBrevo("k", resposta(429, { code: "too_many_requests", message: "slow down" }))(msg)).limite, true);
  assert.equal((await enviadorBrevo("k", resposta(400, { code: "not_enough_credits", message: "Insufficient credits" }))(msg)).limite, true);
  // Erro do destinatário: só ele falha, a rodada segue.
  const ruim = await enviadorBrevo("k", resposta(400, { code: "invalid_parameter", message: "email is not valid in to" }))(msg);
  assert.ok(!ruim.limite && !ruim.parar && /invalid_parameter/.test(ruim.erro));
  // Erro da conta, do serviço ou da rede: para a rodada, ninguém vira falha.
  for (const [s, corpo] of [[401, { code: "unauthorized", message: "Key not found" }], [400, { code: "invalid_parameter", message: "sender is not valid" }], [500, {}], [403, { code: "permission_denied", message: "limit of the IP" }]]) {
    const r = await enviadorBrevo("k", resposta(s, corpo))(msg);
    assert.ok(r.parar && !r.limite && !r.id, `status ${s}`);
  }
  const caiu = await enviadorBrevo("k", async () => { throw new Error("ECONNRESET"); })(msg);
  assert.ok(caiu.parar && /rede/.test(caiu.erro));
  assert.ok(ehLimiteBrevo(402));
  assert.ok(!ehLimiteBrevo(401, "unauthorized"));
  assert.ok(!ehLimiteBrevo(400, "invalid_parameter"));
  let enviado;
  await enviadorBrevo("chave", async (url, init) => { enviado = { url, init }; return new Response(JSON.stringify({ messageId: "x" }), { status: 201 }); })(msg);
  assert.equal(enviado.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(enviado.init.headers["api-key"], "chave");
});

test("Instagram ativo: parado depois de 4 meses, privado nunca parado, apagado fora", async () => {
  const { statusInstagram, igBarra } = await import("../aniversarios.ts");
  const hoje = new Date("2026-12-04T15:00:00Z");
  assert.equal(statusInstagram({ existe: true, ultimoPost: "2026-08-05" }, hoje), "ativo");
  assert.equal(statusInstagram({ existe: true, ultimoPost: "2026-08-04" }, hoje), "ativo");
  assert.equal(statusInstagram({ existe: true, ultimoPost: "2026-08-03" }, hoje), "parado");
  assert.equal(statusInstagram({ existe: true, ultimoPost: "2025-01-01", storyNoAr: true }, hoje), "ativo");
  assert.equal(statusInstagram({ existe: true, privado: true }, hoje), "privado");
  assert.equal(statusInstagram({ existe: true, privado: true, ultimoPost: "2026-01-01" }, hoje), "parado");
  assert.equal(statusInstagram({ existe: true }, hoje), null); // leitura falhou: não grava
  assert.equal(statusInstagram({ existe: true, semPosts: true }, hoje), "parado");
  assert.equal(statusInstagram({ existe: false, ultimoPost: "2026-12-01" }, hoje), "inexistente");
  assert.ok(igBarra("parado") && igBarra("inexistente"));
  assert.ok(!igBarra("privado") && !igBarra("ativo") && !igBarra(null) && !igBarra(undefined));
});

test("Brevo webhook: eventos, ações e token", async () => {
  const { acaoDoEvento, eventosDoCorpo, tokenConfere } = await import("./brevo.ts");
  assert.equal(acaoDoEvento({ event: "hard_bounce", email: "a@b.com" }), "devolvido");
  assert.equal(acaoDoEvento({ event: "invalid_email", email: "a@b.com" }), "devolvido");
  assert.equal(acaoDoEvento({ event: "spam", email: "a@b.com" }), "descadastro");
  assert.equal(acaoDoEvento({ event: "unsubscribed", email: "a@b.com" }), "descadastro");
  assert.equal(acaoDoEvento({ event: "soft_bounce", email: "a@b.com" }), "ignorar");
  assert.equal(acaoDoEvento({ event: "delivered", email: "a@b.com" }), "ignorar");
  assert.equal(eventosDoCorpo({ event: "spam", email: "a@b.com" }).length, 1);
  assert.equal(eventosDoCorpo([{ event: "spam", email: "a@b.com" }, { event: "x" }, null]).length, 1);
  assert.ok(tokenConfere("Bearer abc", "abc"));
  assert.ok(!tokenConfere("Bearer abd", "abc"));
  assert.ok(!tokenConfere(null, "abc"));
  assert.ok(!tokenConfere("Bearer ", ""));
});

test("item da vez: termina o que começou, depois o mais antigo que chegou, sem atrasado demais", async () => {
  const { itemDaVez } = await import("./cota.ts");
  const a = { id: "a", envio_em: "2026-12-10", status: "enviando" };
  const b = { id: "b", envio_em: "2026-12-15", status: "na_fila" };
  const c = { id: "c", envio_em: "2026-12-17", status: "na_fila" };
  const velho = { id: "v", envio_em: "2026-11-01", status: "na_fila" };
  assert.equal(itemDaVez([c, b, a], "2026-12-16")?.id, "a");
  assert.equal(itemDaVez([c, b], "2026-12-16")?.id, "b");
  assert.equal(itemDaVez([c], "2026-12-16"), null);
  assert.equal(itemDaVez([velho], "2026-12-16"), null);
  assert.equal(itemDaVez([b], "2026-12-29")?.id, "b");
  assert.equal(itemDaVez([b], "2026-12-30"), null);
});

test("erro de limite da Resend não vira falha do destinatário", async () => {
  const { estourouCota } = await import("./servidor.ts");
  assert.ok(estourouCota({ name: "daily_quota_exceeded", message: "You have reached your daily email sending quota." }));
  assert.ok(estourouCota({ statusCode: 429, message: "Too many requests" }));
  assert.ok(!estourouCota({ name: "validation_error", message: "Invalid `to` field." }));
});

test("devolvido: alternativas da observação, sem o morto nem os já devolvidos", async () => {
  const { alternativas, notaDevolvido, MARCA_CORRIGIR } = await import("./devolvidos.ts");
  const obs = "E-mail do Google; alternativo Arq.X@gmail.com (04/12/2026) · E-mail do ClubOne perfil 5 (04/12/2026); antes: velho@dominio.com.br.";
  assert.deepEqual(alternativas(obs, "novo@gmail.com"), ["arq.x@gmail.com", "velho@dominio.com.br"]);
  assert.deepEqual(alternativas(obs, "arq.x@gmail.com", ["velho@dominio.com.br"]), []);
  assert.deepEqual(alternativas(null, "a@b.com"), []);
  assert.match(notaDevolvido("a@b.com", "", "2026-12-15", "c@d.com"), /15\/12\/2026; trocado sozinho por c@d\.com/);
  assert.ok(notaDevolvido("a@b.com", "Suppressed", "2026-12-15", null).includes(MARCA_CORRIGIR));
});

test("fluxo contínuo de dezembro/2026: 646 pessoas, 280 por dia, começando em 9/12", async () => {
  const { agendaFluxo } = await import("./calendario.ts");
  const ag = agendaFluxo({ aPartirDe: "2026-12-09", itens: 5, pessoas: 646, cota: 280 });
  assert.deepEqual(ag.slice(0, 4), [
    { inicio: "2026-12-09", fim: "2026-12-11" },
    { inicio: "2026-12-11", fim: "2026-12-14" }, // domingo 13 sem envio
    { inicio: "2026-12-14", fim: "2026-12-16" },
    { inicio: "2026-12-16", fim: "2026-12-19" },
  ]);
  // Sem o recesso de 20/12 a 5/1 (dono, 07/12/2026), o 5º sai em 19/12, antes da virada.
  assert.deepEqual(ag[4], { inicio: "2026-12-19", fim: "2026-12-22" });
});

test("simulação dia a dia do fluxo: sem domingo/feriado/recesso, cota, ordem e um por pessoa por dia", async () => {
  const { agendaFluxo, diaSemEnvio } = await import("./calendario.ts");
  for (const [aPartirDe, pessoas, cota, itens] of [["2026-12-09", 646, 280, 12], ["2026-12-07", 606, 280, 12], ["2027-02-01", 700, 280, 10], ["2027-03-01", 250, 280, 6]]) {
    const ag = agendaFluxo({ aPartirDe, itens, pessoas, cota });
    assert.equal(ag.length, itens);
    // Simula como o cron envia: termina o que está andando, a sobra começa o próximo cuja data chegou.
    const recebeu = Array.from({ length: pessoas }, () => []); // por pessoa: [item, dia]
    const feito = Array(itens).fill(0);
    let k = 0;
    for (let d = aPartirDe, i = 0; k < itens && i < 800; i++) {
      if (!diaSemEnvio(d)) {
        // Como o cron: termina o que está andando; a sobra começa UM próximo, só para quem não recebeu hoje.
        let resta = cota;
        let receberamHoje = 0;
        let comecou = false;
        while (resta > 0 && k < itens && ag[k].inicio <= d) {
          const novo = feito[k] === 0;
          if (novo && comecou) break;
          const n = Math.min(resta, pessoas - feito[k], novo ? pessoas - receberamHoje : Infinity);
          if (n <= 0) break;
          for (let p = feito[k]; p < feito[k] + n; p++) recebeu[p].push([k, d]);
          if (novo) {
            comecou = true;
            assert.equal(ag[k].inicio, d, `início do item ${k}`);
          } else receberamHoje = n;
          feito[k] += n;
          resta -= n;
          if (feito[k] === pessoas) {
            assert.equal(ag[k].fim, d, `fim do item ${k}`);
            k++;
          } else break;
        }
        assert.ok(cota - resta <= cota);
      } else {
        assert.ok(!ag.some((j) => j.inicio === d || j.fim === d), `nada começa ou termina em ${d}`);
      }
      const dt = new Date(`${d}T00:00:00Z`);
      dt.setUTCDate(dt.getUTCDate() + 1);
      d = dt.toISOString().slice(0, 10);
    }
    assert.equal(k, itens, "todos os itens terminam");
    for (const r of recebeu) {
      assert.deepEqual(r.map(([it]) => it), [...Array(itens).keys()], "cada pessoa recebe na ordem, uma vez cada");
      const dias = r.map(([, dd]) => dd);
      assert.equal(new Set(dias).size, dias.length, "nunca dois no mesmo dia");
      assert.ok(dias.every((dd) => !diaSemEnvio(dd)), "nunca domingo, feriado ou recesso");
    }
    // Nenhum e-mail é cortado pelo recesso.
    for (const j of ag) {
      for (let dd = j.inicio; dd <= j.fim; ) {
        const [, m, dia] = dd.split("-").map(Number);
        assert.ok(!((m === 12 && dia === 31) || (m === 1 && dia === 1)), `item ${j.inicio}→${j.fim} atravessa a virada`);
        const dt = new Date(`${dd}T00:00:00Z`);
        dt.setUTCDate(dt.getUTCDate() + 1);
        dd = dt.toISOString().slice(0, 10);
      }
    }
  }
});

test("planilha: data de quem recebeu, X de quem não recebeu, vazio de quem ainda não chegou a vez", async () => {
  const { montaPlanilha, paraCsv, diaManaus } = await import("./planilha.ts");
  assert.equal(diaManaus("2026-12-08T02:00:00Z"), "07/12/2026"); // 22h de 7/12 em Manaus
  const jornada = [{ slug: "a", ordem: 1, assunto: "Marca amazônica" }, { slug: "b", ordem: 2, assunto: "Um painel" }];
  const itens = [{ id: "i1", slug: "a", assunto: "Marca amazônica", status: "enviando", enviados: 2 }, { id: "i2", slug: "b", assunto: "Um painel", status: "retirado", enviados: 0 }];
  const envios = [
    { fila_id: "i1", email: "Ana@x.com", nome: "Ana", status: "enviado", enviado_em: "2026-12-07T14:05:00Z" },
    { fila_id: "i1", email: "bia@x.com", nome: "Bia", status: "enviado", enviado_em: "2026-12-09T14:05:00Z" },
    { fila_id: "i1", email: "caio@x.com", nome: "Caio, arq.", status: "falhou", enviado_em: null },
    { fila_id: "i1", email: "duda@x.com", nome: "Duda", status: "reservado", enviado_em: null },
    { fila_id: "i1", email: "edu@x.com", nome: "Edu", status: "reservado", enviado_em: null },
  ];
  const t = montaPlanilha(jornada, itens, envios, new Set(["edu@x.com"]), new Set(), 5);
  assert.equal(t[0][2], "E-mail 1 · Marca amazônica · 1º envio 07/12 · 2 de 5 receberam · 0 abriram · 0 clicaram");
  assert.equal(t[0][3], "E-mail 2 · Um painel · ainda não saiu");
  assert.deepEqual(t.slice(1).map((l) => [l[0], l[2], l[3]]), [
    ["ana@x.com", "07/12/2026", ""],
    ["bia@x.com", "09/12/2026", ""],
    ["caio@x.com", "X", ""],
    ["duda@x.com", "", ""],
    ["edu@x.com", "X (saiu da lista)", ""],
  ]);
  assert.match(paraCsv(t), /"Caio, arq\."/);
});

test("estilos variados: dois e-mails seguidos nunca têm o mesmo layout (dono, 07/12/2026)", () => {
  const ordem = [...JORNADA].sort((a, b) => a.ordem - b.ordem);
  const estilo = (e) => (e.pronto ? "pronto" : e.estilo ?? "padrao");
  for (let i = 1; i < ordem.length; i++) {
    if (!ordem[i].estilo && !ordem[i - 1].estilo && !ordem[i].pronto && !ordem[i - 1].pronto && ordem[i].ordem > 8) continue; // 9 a 12 ainda no padrão
    assert.notEqual(estilo(ordem[i]), estilo(ordem[i - 1]), `${ordem[i - 1].slug} → ${ordem[i].slug}`);
  }
  for (const e of ordem.filter((x) => x.estilo)) {
    const html = renderEmail(e);
    assert.ok(html.includes("{{SAIR_URL}}") && html.includes("{{UTIL_SIM}}") && html.includes(`<title>${assuntoDe(e)}</title>`), e.slug);
    assert.ok(html.includes("Novas possibilidades para seus projetos"), `${e.slug}: assinatura`);
  }
});

test("planilha: quem abriu e quem clicou na mesma célula; saiu da lista depois de receber (dono, 07/12/2026)", async () => {
  const { montaPlanilha } = await import("./planilha.ts");
  const jornada = [{ slug: "a", ordem: 1, assunto: "Marca amazônica" }];
  const itens = [{ id: "i1", slug: "a", assunto: "Marca amazônica", status: "enviando", enviados: 4 }];
  const base = { fila_id: "i1", status: "enviado", enviado_em: "2026-12-07T19:00:00Z", aberto_em: null, clicou_em: null };
  const envios = [
    { ...base, email: "ana@x.com", nome: "Ana", aberto_em: "2026-12-07T19:30:00Z" },
    { ...base, email: "bia@x.com", nome: "Bia", aberto_em: "2026-12-07T19:30:00Z", clicou_em: "2026-12-07T19:31:00Z" },
    { ...base, email: "caio@x.com", nome: "Caio", clicou_em: "2026-12-07T20:00:00Z" },
    { ...base, email: "duda@x.com", nome: "Duda" },
    { ...base, email: "edu@x.com", nome: "Edu", aberto_em: "2026-12-07T19:40:00Z" },
  ];
  const t = montaPlanilha(jornada, itens, envios, new Set(["edu@x.com"]), new Set(), 5);
  assert.equal(t[0][2], "E-mail 1 · Marca amazônica · 1º envio 07/12 · 5 de 5 receberam · 4 abriram · 2 clicaram");
  assert.deepEqual(t.slice(1).map((l) => l[2]), [
    "07/12/2026 · abriu",
    "07/12/2026 · abriu e clicou",
    "07/12/2026 · abriu e clicou", // clique sem abertura registrada: a imagem estava bloqueada
    "07/12/2026",
    "07/12/2026 · abriu · saiu da lista",
  ]);
  const um = montaPlanilha(jornada, itens, envios.slice(0, 1), new Set(), new Set(), 5);
  assert.equal(um[0][2], "E-mail 1 · Marca amazônica · 1º envio 07/12 · 1 de 1 receberam · 1 abriu · 0 clicaram");
});

test("eventos do Brevo: primeira abertura e primeiro clique por mensagem; carregado por proxy não conta", async () => {
  const { marcasDosEventos } = await import("./aberturas.ts");
  const m = marcasDosEventos([
    { messageId: "<a>", event: "opened", date: "2026-12-07T16:15:20.733-04:00" },
    { messageId: "<a>", event: "opened", date: "2026-12-07T16:09:01.000-04:00" },
    { messageId: "<a>", event: "clicks", date: "2026-12-07T16:20:00.000-04:00", link: "https://x" },
    { messageId: "<b>", event: "loadedByProxy", date: "2026-12-07T16:03:00.000-04:00" },
    { messageId: "<c>", event: "clicks", date: "2026-12-07T17:00:00.000-04:00" },
    { event: "opened", date: "2026-12-07T17:00:00.000-04:00" },
  ]);
  assert.deepEqual(Object.fromEntries(m), {
    "<a>": { aberto_em: "2026-12-07T20:09:01.000Z", clicou_em: "2026-12-07T20:20:00.000Z" },
    "<c>": { aberto_em: null, clicou_em: "2026-12-07T21:00:00.000Z" },
  });
});

test("painel do admin: um bloco por mês pela data de saída; o forte de 2/1 vai para janeiro, com a previsão (dono, 07/12/2026)", async () => {
  const { montaPainel } = await import("./painel.ts");
  const fila = [
    { id: "a", mes: "2026-12", slug: "por-que-existimos", envio_em: "2026-12-07", assunto: "A", preview: "", status: "enviando", enviados: 295, total: 646 },
    { id: "b", mes: "2026-12", slug: "cinco-milimetros", envio_em: "2026-12-10", assunto: "B", preview: "", status: "retirado" },
  ];
  const meses = [{ mes: "2026-12", token: "tk", aprovado_em: "2026-12-07T12:00:00Z" }];
  let p = montaPainel(fila, meses, JORNADA, assuntoDe);
  assert.deepEqual(p.map((m) => [m.mes, m.situacao]), [["2026-12", "aprovado"], ["2027-01", "previsao"]]);
  assert.deepEqual(p[0].linhas.map((l) => l.situacao), ["enviando", "esperando_ok"]);
  assert.equal(p[0].linhas[1].acao, "/api/emails-arquitetos/mes?m=2026-12&t=tk");
  const jan = p[1];
  assert.ok(!jan.linhas.some((l) => l.chave === "por-que-existimos" || l.chave === "cinco-milimetros"), "já usados não voltam na previsão");
  assert.equal(jan.linhas[0].chave, "consultorio-domingo", "previsão na ordem da jornada");
  assert.match(jan.aviso, /O e-mail de dezembro que ainda espera o seu OK no dia 2 passa para este mês/);
  // Depois do OK: o forte é linha de dezembro com saída em 2/1 e aparece em janeiro.
  fila.push({ id: "f", mes: "2026-12", slug: "novidades-2027", envio_em: "2027-01-02", assunto: "Três novidades para 2027", preview: "", status: "na_fila" });
  p = montaPainel(fila, meses, JORNADA, assuntoDe);
  assert.equal(p[1].mes, "2027-01");
  assert.equal(p[1].linhas[0].chave, "f");
  assert.equal(p[1].linhas[0].ver, "/api/emails-arquitetos/ver?id=f&t=tk");
  assert.ok(!p[1].linhas.some((l) => l.chave === "novidades-2027"), "o forte não aparece duas vezes");
  assert.ok(p[1].linhas.slice(1).every((l) => l.situacao === "previsao" && l.ver.startsWith("/api/admin/emails-arquitetos/previa?slug=")));
});

test("sair passo a passo: respostas só entre as opções, até 2 motivos, texto aparado e com teto", async () => {
  const { validaRespostas, respondeuAlgo, MOTIVO_OUTRO_MAX, RECADO_MAX } = await import("./saida.ts");
  const ok = validaRespostas({ conhecia: "sim", viu_painel: "viu_aplicado", motivos: ["outro", "demais"], motivo_outro: "  mudei de área \u0007 ", recado: "  obrigado!  " });
  assert.ok(ok.ok);
  assert.deepEqual(ok.respostas, {
    conhecia: "sim", como_conheceu: null, como_detalhe: null, viu_painel: "viu_aplicado", resultado: null, resultado_detalhe: null,
    interesse: null, motivos: ["demais", "outro"], motivo_outro: "mudei de área", recado: "obrigado!",
  });
  // "Sair agora" logo na abertura: nada respondido, ainda válido.
  const vazio = validaRespostas(undefined);
  assert.ok(vazio.ok && !respondeuAlgo(vazio.respostas));
  assert.equal(validaRespostas({ conhecia: "talvez" }).ok, false);
  assert.equal(validaRespostas({ viu_painel: "sim" }).ok, false);
  assert.equal(validaRespostas({ motivos: ["demais", "assunto", "outro"] }).ok, false, "no máximo 2");
  assert.equal(validaRespostas({ motivos: ["spam"] }).ok, false);
  assert.equal(validaRespostas({ motivos: "demais" }).ok, false);
  // Quem não conhecia não respondeu a pergunta do painel; o texto do "Outro" só fica com "Outro motivo".
  const nao = validaRespostas({ conhecia: "nao", viu_painel: "fotos", motivos: ["demais"], motivo_outro: "x" });
  assert.equal(nao.respostas.viu_painel, null);
  assert.equal(nao.respostas.motivo_outro, null);
  const grande = validaRespostas({ motivos: ["outro"], motivo_outro: "a".repeat(900), recado: "b".repeat(5000) });
  assert.equal(grande.respostas.motivo_outro.length, MOTIVO_OUTRO_MAX);
  assert.equal(grande.respostas.recado.length, RECADO_MAX);
  assert.equal(validaRespostas({ recado: "   " }).respostas.recado, null);
});

test("sair passo a passo: resumo em palavras simples e linha do admin", async () => {
  const { resumoSaida, linhaSaidaPainel } = await import("./saida.ts");
  assert.equal(resumoSaida({ conhecia: "sim", viu_painel: "viu_aplicado", motivos: ["demais"] }), "já conhecia · viu aplicado · e-mails demais");
  assert.equal(resumoSaida({ conhecia: "nao", motivos: ["outro"], motivo_outro: "mudei\nde área", recado: "oi" }), "não conhecia · outro: mudei de área · deixou recado");
  assert.equal(resumoSaida({ motivos: [] }), "");
  assert.equal(resumoSaida(undefined), "");
  const base = { email: "Ana@x.com", conhecia: "sim", viu_painel: "fotos", motivos: ["demais", "outro"], motivo_outro: "muitos", recado: null, atualizado_em: "2026-12-08T14:00:00Z" };
  const saiu = linhaSaidaPainel({ ...base, escolha: "saiu" }, "Ana Souza", new Set(["ana@x.com"]), new Set());
  assert.equal(saiu.situacao, "Saiu da lista");
  assert.deepEqual(saiu.respostas, ["Orbital: já conhecia", "Painel: só viu por fotos", "Motivo: e-mails demais, outro: “muitos”"]);
  assert.equal(linhaSaidaPainel({ ...base, escolha: "saiu" }, null, new Set(), new Set()).situacao, "Voltou para a lista");
  assert.equal(linhaSaidaPainel({ ...base, escolha: "mensal" }, null, new Set(), new Set(["ana@x.com"])).situacao, "Ficou com 1 e-mail por mês");
});

test("primeiro nome da página de saída: pessoa sim, escritório não", async () => {
  const { primeiroNome } = await import("./render.ts");
  assert.equal(primeiroNome("ANA Letícia Miranzi (MIRANZI ARQUITETURA)"), "Ana");
  assert.equal(primeiroNome("Creatio Arquitetura"), null);
  assert.equal(primeiroNome("  "), null);
  assert.equal(primeiroNome(null), null);
});

test("1 e-mail por mês: janela do mês de Manaus e quem já recebeu fica de fora", async () => {
  const { janelaDoMes, mensaisParaPular } = await import("./mensais.ts");
  assert.deepEqual(janelaDoMes("2026-12-07"), { de: "2026-12-01T04:00:00.000Z", ate: "2027-01-01T04:00:00.000Z" });
  assert.deepEqual(janelaDoMes("2027-01-31"), { de: "2027-01-01T04:00:00.000Z", ate: "2027-02-01T04:00:00.000Z" });
  assert.deepEqual([...mensaisParaPular(["Ana@x.com", "bia@x.com"], ["ana@x.com", "caio@x.com"])], ["ana@x.com"]);
  assert.equal(mensaisParaPular([], ["ana@x.com"]).size, 0);
});

test("planilha: resumo de quem saiu pela página e o '1 por mês' (07/12/2026)", async () => {
  const { montaPlanilha } = await import("./planilha.ts");
  const jornada = [{ slug: "a", ordem: 1, assunto: "A" }, { slug: "b", ordem: 2, assunto: "B" }];
  const itens = [{ id: "i1", slug: "a", assunto: "A", status: "enviado", enviados: 3 }, { id: "i2", slug: "b", assunto: "B", status: "enviado", enviados: 1 }];
  const env = (fila_id, email, enviado_em) => ({ fila_id, email, nome: email, status: enviado_em ? "enviado" : "reservado", enviado_em });
  const envios = [
    env("i1", "ana@x.com", "2026-12-07T14:00:00Z"),
    env("i1", "bia@x.com", "2026-12-07T14:00:00Z"),
    env("i1", "caio@x.com", "2026-12-07T14:00:00Z"),
    env("i2", "caio@x.com", "2026-12-09T14:00:00Z"),
  ];
  const respostas = new Map([["ana@x.com", { conhecia: "sim", viu_painel: "viu_aplicado", motivos: ["demais"] }]]);
  const t = montaPlanilha(jornada, itens, envios, new Set(["ana@x.com"]), new Set(), 3, { respostas, mensais: new Set(["bia@x.com"]) });
  assert.deepEqual(t.slice(1).map((l) => [l[0], l[2], l[3]]), [
    ["ana@x.com", "07/12/2026 · saiu da lista · já conhecia · viu aplicado · e-mails demais", "X (saiu da lista · já conhecia · viu aplicado · e-mails demais)"],
    ["bia@x.com", "07/12/2026 · só 1 por mês", "pulado · só 1 por mês"],
    ["caio@x.com", "07/12/2026", "09/12/2026"],
  ]);
});

test("convite do Instagram em todos os 13 e-mails da jornada, antes do rodapé, no HTML e no texto (dono, 08/12/2026)", () => {
  const url = "https://www.instagram.com/orbitalrevestimentos/";
  assert.equal(JORNADA.length, 13);
  for (const e of JORNADA) {
    const html = renderEmail(e);
    assert.ok(html.includes(url), `${e.slug}: sem o link do Instagram`);
    assert.equal(html.split("Siga a Orbital no Instagram").length - 1, 1, `${e.slug}: convite do Instagram ausente ou repetido`);
    assert.ok(html.includes(">Seguir no Instagram</a>"), `${e.slug}: sem o botão Seguir no Instagram`);
    assert.match(html, /<img src="https:\/\/orbitalrevestimentos\.com\.br\/images\/email\/instagram\.png" width="40" height="40" alt="Instagram"/, `${e.slug}: ícone do Instagram`);
    // Antes do rodapé: no modelo, antes do CNPJ; no comunicado pronto, antes do marcador dele.
    const rodape = e.pronto ? html.indexOf("<!-- Rodapé -->") : html.indexOf("CNPJ 58.013.651/0001-04");
    assert.ok(rodape > 0 && html.indexOf("Siga a Orbital no Instagram") < rodape, `${e.slug}: convite depois do rodapé`);
    if (!e.pronto) assert.ok(html.indexOf("Este e-mail foi útil para você?") < html.indexOf("Siga a Orbital no Instagram"), `${e.slug}: convite antes do "foi útil?"`);
    assert.ok(renderTexto(e).includes(`Instagram: ${url}`), `${e.slug}: texto puro sem o Instagram`);
  }
});

test("o comunicado pronto só ganha o convite do Instagram; o resto fica igual ao aprovado", async () => {
  const { comunicadoMetropolitanoHtml, COMUNICADO_METROPOLITANO_TEXTO } = await import("../comunicado-metropolitano-email.ts");
  const e = JORNADA.find((j) => j.pronto);
  const html = renderEmail(e);
  const inicio = html.indexOf('<tr><td class="px" align="left"');
  const fim = html.indexOf("<!-- Rodapé -->");
  assert.ok(inicio > 0 && fim > inicio);
  assert.equal(html.slice(0, inicio) + html.slice(fim), comunicadoMetropolitanoHtml());
  assert.ok(renderTexto(e).startsWith(COMUNICADO_METROPOLITANO_TEXTO));
});

test("grade de fotos: se um bloco do e-mail tem foto, todos têm (dono, 11/12/2026: 'Banheiro e box' saiu sem foto)", () => {
  for (const e of JORNADA) {
    const itens = e.galeria ?? [];
    const comFoto = itens.filter((g) => g.foto?.src).length;
    assert.ok(comFoto === 0 || comFoto === itens.length, `${e.slug}: galeria com foto em ${comFoto} de ${itens.length} blocos`);
    // E o HTML confirma: numa grade com fotos, nenhum bloco cai no cartão sem imagem.
    if (comFoto) {
      const html = renderEmail(e);
      for (const g of itens) assert.ok(html.includes(`src="${g.foto.src}"`), `${e.slug}: "${g.titulo}" sem foto no HTML`);
    }
  }
});
