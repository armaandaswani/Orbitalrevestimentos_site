import test from "node:test";
import assert from "node:assert/strict";
import { datasDoMes, diaDeEnvio, feriados, pascoa, hojeEmManaus, emRecesso } from "./calendario.ts";
import { JORNADA, NOTA_TEMPO } from "./jornada.ts";
import { renderEmail, renderTexto, saudacao, personaliza, linkComUtm } from "./render.ts";
import { juntaDestinatarios } from "./destinatarios.ts";
import { linkSair, linksUtil, confere, deB64url, assina } from "./links.ts";

test("Páscoa e feriados móveis", () => {
  assert.equal(pascoa(2027).toISOString().slice(0, 10), "2027-03-28");
  const f = feriados(2027);
  assert.ok(f.has("2027-02-09"), "terça de Carnaval");
  assert.ok(f.has("2027-05-27"), "Corpus Christi");
  assert.ok(feriados(2026).has("2026-12-08"), "Conceição, padroeira de Manaus");
});

test("só terça e quinta, sem feriado e fora do recesso", () => {
  assert.equal(diaDeEnvio("2026-12-10"), true); // quinta
  assert.equal(diaDeEnvio("2026-12-08"), false); // terça, feriado em Manaus
  assert.equal(diaDeEnvio("2026-12-09"), false); // quarta
  assert.equal(diaDeEnvio("2026-12-22"), false); // recesso
  assert.ok(emRecesso("2027-01-05") && !emRecesso("2027-01-06"));
});

test("datas de dezembro/2026 e janeiro/2027: feriado vai para o dia útil anterior", () => {
  // Terça 8/12 é feriado (Conceição): o envio passa para segunda 7/12 (dono, 06/12/2026).
  assert.deepEqual(datasDoMes("2026-12"), ["2026-12-07", "2026-12-10", "2026-12-15", "2026-12-17"]);
  assert.deepEqual(datasDoMes("2027-01"), ["2027-01-07", "2027-01-12", "2027-01-14", "2027-01-19", "2027-01-21", "2027-01-26", "2027-01-28"]);
  // Carnaval 2027: segunda, terça e quarta são feriado; a terça 9/2 não tem dia útil vizinho e fica sem envio.
  assert.ok(!datasDoMes("2027-02").some((d) => d >= "2027-02-08" && d <= "2027-02-10"));
  // Corpus Christi (quinta 27/5/2027) vira quarta 26/5.
  assert.ok(datasDoMes("2027-05").includes("2027-05-26") && !datasDoMes("2027-05").includes("2027-05-27"));
  // A troca respeita o início do mês de envio (dia 6).
  assert.ok(!datasDoMes("2026-12", "2026-12-08").includes("2026-12-07"));
});

test("feriado e recesso não mandam nada, nem continuação", async () => {
  const { diaSemEnvio } = await import("./calendario.ts");
  assert.ok(diaSemEnvio("2026-12-08") && diaSemEnvio("2026-12-25") && diaSemEnvio("2026-12-21"));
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
    if (e.destaque) assert.ok(e.destaque.numeros.length >= 1 && e.destaque.numeros.length <= 3);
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
  for (const x of JORNADA) {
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

test("links assinados: sair e útil", () => {
  const s = "segredo";
  const u = new URL(linkSair(s, "Ana@X.com"));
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
