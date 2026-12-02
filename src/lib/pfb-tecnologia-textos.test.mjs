// Página da tecnologia PFB (dono, 02/12/2026): a parte comum só diz o que vale para o
// PFB Prime e o PFB Luxury; fatos da ficha do Prime não sobem para ela nem para o Luxury.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "./pfb-tecnologia-textos.ts";

const SO_DO_PRIME = /0,2|cupim|mofo|chama|formalde|úmid|umidade|curva|72,3|550 kg/i;

test("a parte comum não traz fato só do Prime", () => {
  assert.doesNotMatch(JSON.stringify(T.TEXTOS_TECNOLOGIA.comum), SO_DO_PRIME);
  assert.doesNotMatch(JSON.stringify(T.TEXTOS_TECNOLOGIA.abertura), SO_DO_PRIME);
  assert.doesNotMatch(JSON.stringify(T.TEXTOS_TECNOLOGIA.fechamento), SO_DO_PRIME);
});

test("o cartão do Luxury não traz fato só do Prime", () => {
  assert.doesNotMatch(JSON.stringify(T.TEXTOS_TECNOLOGIA.luxury), SO_DO_PRIME);
});

test("a parte comum diz as quatro coisas aprovadas pelo dono", () => {
  const c = JSON.stringify(T.TEXTOS_TECNOLOGIA.comum);
  for (const trecho of ["5 mm", "substrato em fibra de bambu", "paredes e tetos", "ambientes internos", "adesivo de alta aderência", "clima de Manaus"]) {
    assert.ok(c.includes(trecho), `falta "${trecho}"`);
  }
});

test("nomes e medidas das variantes", () => {
  assert.equal(T.TEXTOS_TECNOLOGIA.prime.nome, "PFB Prime");
  assert.equal(T.TEXTOS_TECNOLOGIA.luxury.nome, "PFB Luxury");
  assert.match(T.TEXTOS_TECNOLOGIA.prime.medida, /1,20 × 2,90 m/);
  assert.match(T.TEXTOS_TECNOLOGIA.luxury.medida, /1,20 × 2,80 m/);
  assert.match(JSON.stringify(T.TEXTOS_TECNOLOGIA.luxury), /substrato em fibra de bambu carbonizado/);
});

test("nunca 'cola', nunca 'PFB Carbon', nunca 'mais caro'", () => {
  const tudo = JSON.stringify(T.TEXTOS_TECNOLOGIA);
  assert.doesNotMatch(tudo, /\bcola\b|PFB Carbon|mais caro/i);
});
