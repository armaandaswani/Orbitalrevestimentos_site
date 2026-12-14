import test from "node:test";
import assert from "node:assert/strict";

const M = await import("./smclick-messages.ts");

const summary = M.visualizadorRenderMessage([{ local: "Parede", productName: "Calacatta Michelangelo", productCode: "ORB-014" }]);

test("com o nome digitado no site, a saudação usa o primeiro nome (dono, 08/11/2026)", () => {
  const c = M.visualizadorCaption(summary, "https://orbitalrevestimentos.com.br/v/a0b2050d86ec", "mariana souza");
  assert.ok(c.startsWith("Oi, Mariana, tudo bem? Aqui é a Ste, da Orbital 😊"));
  assert.ok(c.includes("Parede: *Calacatta Michelangelo* (ORB-014)\nhttps://orbitalrevestimentos.com.br/v/a0b2050d86ec"));
  assert.ok(c.endsWith("O que você achou do resultado?"));
});

test("sem nome (ou com algo que não parece nome), fica como era", () => {
  for (const n of [undefined, null, "", "  ", "x", "12345"]) assert.ok(M.visualizadorCaption(summary, "L", n).startsWith("Oi, tudo bem? Aqui é a Ste"));
});

// Arquiteto é do dono (11/12/2026): quem marca "Sou arquiteto" no Visualizador recebe a boas-vindas fixa dele,
// sem a pergunta da Ste, e o dono é avisado (dono, 14/12/2026).
test("arquiteto: boas-vindas do dono com a simulação, sem a pergunta da Ste", () => {
  const c = M.visualizadorCaptionArquiteto(summary, "https://orbitalrevestimentos.com.br/v/a0b2050d86ec", "mariana souza");
  assert.ok(c.startsWith("Oii Mariana! Que bom lhe ver por aqui ☺️"));
  assert.ok(c.includes("Aqui está a simulação que você gerou no nosso site:"), "a Ste reconhece a mensagem do site por esta frase");
  assert.ok(c.includes("Parede: *Calacatta Michelangelo* (ORB-014)\nhttps://orbitalrevestimentos.com.br/v/a0b2050d86ec"));
  assert.ok(c.includes("Vou pedir para o Armaan, nosso CEO, entrar em contato assim que conseguir. Ele insiste em fazer essas tratativas pessoalmente!"));
  assert.ok(c.endsWith("~ Ste"));
  assert.ok(!c.includes("O que você achou do resultado?"));
  assert.ok(!c.includes("Aqui é a Ste"));
});

test("arquiteto sem nome: Oii! sem nome", () => {
  assert.ok(M.visualizadorCaptionArquiteto(summary, "L", null).startsWith("Oii! Que bom lhe ver por aqui ☺️"));
});

test("aviso ao dono: nome, telefone, modelos e o link", () => {
  const a = M.avisoDonoArquitetoVisualizador("Mariana Souza", "92 99999-0000", summary, "https://orbitalrevestimentos.com.br/v/a0b2050d86ec");
  assert.ok(a.startsWith("🏛️"));
  for (const t of ["Mariana Souza", "92 99999-0000", "Calacatta Michelangelo", "https://orbitalrevestimentos.com.br/v/a0b2050d86ec", "Visualizador"]) assert.ok(a.includes(t), t);
});

test("primeiro nome como as pessoas escrevem", () => {
  assert.equal(M.greetingName("JOÃO PEDRO"), "João");
  assert.equal(M.greetingName("  ana  "), "Ana");
  assert.equal(M.greetingName("Dr. Felipe"), "Felipe");
  assert.equal(M.greetingName(null), null);
});
