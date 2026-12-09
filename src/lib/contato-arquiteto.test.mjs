// Formulário do arquiteto (dono, 09/12/2026): quem toca em "Receber as
// amostras" no e-mail chega com o nome preenchido e responde só modelos e
// "Tem um projeto agora?"; o arquiteto do site pula o que é de cliente final.
import test from "node:test";
import assert from "node:assert/strict";
import { ORIGEM_EMAIL, PROJETO_ARQ, mensagemContato, pendenciasContato } from "./contato.ts";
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
