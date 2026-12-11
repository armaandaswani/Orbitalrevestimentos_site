// Formulário do arquiteto (dono, 09/12/2026): quem toca em "Receber as
// amostras" no e-mail chega com o nome preenchido e responde só modelos e
// "Tem um projeto agora?"; o arquiteto do site pula o que é de cliente final.
import test from "node:test";
import assert from "node:assert/strict";
import { ORIGEM_EMAIL, PROJETO_ARQ, VISITA_DIAS, VISITA_DIA_TANTO, VISITA_LOCAL, VISITA_PERIODO, mensagemContato, pendenciasContato, visitaLinha, visitaRespondida, visitaTexto } from "./contato.ts";
import { personaliza } from "./emails-arquitetos/render.ts";
import { paramsAmostras, confere, deB64url } from "./emails-arquitetos/links.ts";

const doEmail = { perfil: "arquiteto", origem: ORIGEM_EMAIL };

test("projeto agora: duas respostas", () => {
  assert.deepEqual(PROJETO_ARQ.map((o) => o.label), ["Sim, estou especificando", "Para os próximos projetos"]);
});

test("do e-mail: só projeto e nome; nada de conhece, cidade, valoriza ou quando", () => {
  assert.deepEqual(pendenciasContato(doEmail), ["projeto", "nome"]);
  assert.deepEqual(pendenciasContato({ ...doEmail, projeto: "especificando", nome: "Ana" }), []);
});

test("arquiteto do site: conhece, projeto, cidade e nome", () => {
  assert.deepEqual(pendenciasContato({ perfil: "arquiteto" }), ["conhece", "projeto", "cidade", "nome"]);
  assert.deepEqual(pendenciasContato({ perfil: "arquiteto", conhece: "sim", projeto: "proximos", cidade: "manaus", nome: "Ana" }), []);
});

test("mensagem do e-mail: o pedido das amostras primeiro, com os modelos", () => {
  const msg = mensagemContato(
    [{ code: "ORB-003", name: "Bege Travertino", linha: "Classic" }],
    { ...doEmail, nome: "Ana Souza", escritorio: "Studio Ana", email: "ana@x.com", projeto: "especificando" },
  );
  assert.match(msg, /^Olá! Aqui é Ana Souza\. Recebi o e-mail da Orbital e quero receber as amostras no meu escritório\./);
  assert.match(msg, /Quero ver este modelo:\n• \*Bege Travertino \(ORB-003\) · Linha Classic\*/);
  assert.match(msg, /\*Sobre mim\*\n• Escritório: Studio Ana\n• E-mail: ana@x\.com\n• Projeto agora: Sim, estou especificando/);
});

test("mensagem do e-mail sem modelo: pede o mostruário", () => {
  const msg = mensagemContato([], { ...doEmail, nome: "Ana", projeto: "proximos" });
  assert.match(msg, /Pode trazer o mostruário\./);
});

test("arquiteto do site: sem o que valoriza e sem quando, com projeto e escritório", () => {
  const msg = mensagemContato([], { perfil: "arquiteto", conhece: "sim", projeto: "proximos", cidade: "manaus", nome: "Ana", escritorio: "Studio", valoriza: "preco", prazo: "3_meses" });
  assert.match(msg, /• Nome: Ana\n• Escritório: Studio\n• Perfil: Arquiteto\(a\)/);
  assert.match(msg, /• Projeto agora: Para os próximos projetos/);
  assert.doesNotMatch(msg, /valorizo|Quando:/);
});

// Visita (dono, 09/12/2026): uma tela com onde, dias e período, tudo opcional.
test("visita: opções de local, dias úteis e período", () => {
  assert.deepEqual(VISITA_LOCAL.map((o) => o.label), ["No meu escritório", "Em outro local"]);
  assert.deepEqual(VISITA_DIAS.map((o) => o.label), ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]);
  assert.deepEqual(VISITA_PERIODO.map((o) => o.label), ["Manhã", "Tarde", "Tanto faz"]);
});

// O servidor segue aceitando sem a visita (página antiga em cache); a tela é que exige (dono, 11/12/2026).
test("visita: o servidor não recusa envio sem a visita", () => {
  assert.deepEqual(pendenciasContato({ ...doEmail, projeto: "proximos", nome: "Ana" }), []);
});

test("visita: dias na ordem da semana, com 'ou' no fim", () => {
  assert.equal(visitaTexto({ visitaDias: ["qui", "ter"] }).dias, "terça ou quinta");
  assert.equal(visitaTexto({ visitaDias: ["sex", "seg", "qua"] }).dias, "segunda, quarta ou sexta");
  assert.equal(visitaTexto({ visitaDias: ["xyz"] }).dias, "");
  assert.equal(visitaTexto({ visitaPeriodo: "manha" }).periodo, "de manhã");
  assert.equal(visitaTexto({ visitaPeriodo: "tarde" }).periodo, "à tarde");
});

test("mensagem: no escritório, com dias e período", () => {
  const msg = mensagemContato([], { ...doEmail, nome: "Ana", projeto: "proximos", visitaLocal: "escritorio", visitaDias: ["ter", "qui"], visitaPeriodo: "manha" });
  assert.match(msg, /quero receber as amostras no meu escritório\./);
  assert.match(msg, /\*Para a visita\*\n• Melhor dia: terça ou quinta\n• Melhor período: de manhã/);
  assert.doesNotMatch(msg, /Local:/);
});

test("mensagem: em outro local, com o lugar que a pessoa escreveu", () => {
  const msg = mensagemContato([], { ...doEmail, nome: "Ana", projeto: "proximos", visitaLocal: "outro", visitaLocalDetalhe: "  na obra,   no Adrianópolis " });
  assert.match(msg, /^Olá! Aqui é Ana\. Recebi o e-mail da Orbital e quero ver as amostras\./);
  assert.match(msg, /\*Para a visita\*\n• Local: na obra, no Adrianópolis/);
  assert.doesNotMatch(msg, /no meu escritório|Melhor dia|Melhor período/);
});

test("mensagem: outro local sem dizer onde fica a combinar", () => {
  const msg = mensagemContato([], { ...doEmail, nome: "Ana", projeto: "proximos", visitaLocal: "outro" });
  assert.match(msg, /• Local: fora do escritório, a combinar/);
});

test("mensagem: sem preferência, nada de bloco da visita", () => {
  const msg = mensagemContato([], { ...doEmail, nome: "Ana", projeto: "proximos", visitaLocal: "escritorio" });
  assert.doesNotMatch(msg, /Para a visita/);
});

test("visita: uma linha para o banco", () => {
  assert.equal(visitaLinha({ visitaLocal: "escritorio", visitaDias: ["ter"], visitaPeriodo: "tarde" }), "Visita: no escritório; terça; à tarde");
  assert.equal(visitaLinha({ visitaLocal: "outro", visitaLocalDetalhe: "na obra" }), "Visita: na obra");
  assert.equal(visitaLinha({}), "");
});

test("e-mail: o botão do pré-contato leva a assinatura de quem recebeu", () => {
  const segredo = "s3gredo";
  const html = '<a href="https://orbitalrevestimentos.com.br/?contato&utm_source=email&utm_medium=arquitetos&utm_campaign=x">Receber</a>';
  const links = { sair: "#", utilSim: "#", utilNao: "#", amostras: paramsAmostras(segredo, "Ana@X.com") };
  const saida = personaliza(html, "Ana", links);
  const u = new URL(saida.match(/href="([^"]+)"/)[1]);
  assert.ok(u.searchParams.has("contato"));
  assert.equal(u.searchParams.get("utm_campaign"), "x");
  const email = deB64url(u.searchParams.get("a"));
  assert.equal(email, "ana@x.com");
  assert.ok(confere(segredo, u.searchParams.get("k"), "amostras", email));
  // Prévia sem pessoa: o link continua igual.
  assert.equal(personaliza(html, "Ana", { sair: "#", utilSim: "#", utilNao: "#" }), html);
});

test("visita: sábado entra no fim da lista", () => {
  assert.equal(visitaTexto({ visitaDias: ["sab", "sex"] }).dias, "sexta ou sábado");
});

test("visita: dia e período obrigatórios na tela, Tanto faz vale", () => {
  assert.equal(visitaRespondida({ visitaLocal: "escritorio" }), false);
  assert.equal(visitaRespondida({ visitaDias: ["ter"] }), false);
  assert.equal(visitaRespondida({ visitaPeriodo: "manha" }), false);
  assert.equal(visitaRespondida({ visitaDias: [VISITA_DIA_TANTO], visitaPeriodo: "tanto" }), true);
  assert.equal(visitaRespondida({ visitaDias: ["ter", "qui"], visitaPeriodo: "tarde" }), true);
});

test("visita: Tanto faz na mensagem e no banco", () => {
  const r = { ...doEmail, nome: "Ana", projeto: "proximos", visitaLocal: "escritorio", visitaDias: [VISITA_DIA_TANTO], visitaPeriodo: "tanto" };
  const m = mensagemContato([], r);
  assert.match(m, /\*Para a visita\*\n• Melhor dia: tanto faz\n• Melhor período: tanto faz/);
  assert.equal(visitaLinha(r), "Visita: no escritório; qualquer dia; qualquer período");
});
