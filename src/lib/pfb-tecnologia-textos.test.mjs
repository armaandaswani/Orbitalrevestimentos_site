// Página da tecnologia PFB. Dono, 02/12/2026 (2ª rodada): a tecnologia é a mesma nas duas
// variantes, então a solução (os seis selos) é apresentada no PFB, antes da escolha; a
// escolha fica no fim. Números da ficha técnica continuam só no PFB Prime.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "./pfb-tecnologia-textos.ts";

const NUMEROS_DO_PRIME = /0,2|72,3|550 kg|3,2 kg|formalde/i;

test("a página não traz número da ficha técnica do Prime", () => {
  assert.doesNotMatch(JSON.stringify(T.TEXTOS_TECNOLOGIA), NUMEROS_DO_PRIME);
});

test("a abertura apresenta o PFB, não a escolha de variante", () => {
  const a = JSON.stringify(T.TEXTOS_TECNOLOGIA.abertura);
  assert.doesNotMatch(a, /variante|Prime|Luxury|escolh|chegada|pronta-entrega/i);
});

test("a solução diz o que vale para as duas variantes", () => {
  const s = JSON.stringify(T.TEXTOS_TECNOLOGIA.solucao);
  for (const trecho of ["5 mm", "substrato em fibra de bambu", "paredes e tetos", "ambientes internos", "adesivo de alta aderência", "clima"]) {
    assert.ok(s.includes(trecho), `falta "${trecho}"`);
  }
});

test("nomes, medidas e situação das variantes", () => {
  assert.equal(T.TEXTOS_TECNOLOGIA.prime.nome, "PFB Prime");
  assert.equal(T.TEXTOS_TECNOLOGIA.luxury.nome, "PFB Luxury");
  assert.match(T.TEXTOS_TECNOLOGIA.prime.medida, /1,20 × 2,90 m/);
  assert.match(T.TEXTOS_TECNOLOGIA.luxury.medida, /1,20 × 2,80 m/);
  assert.equal(T.TEXTOS_TECNOLOGIA.luxury.situacao, "Disponível em fevereiro de 2027");
  assert.match(JSON.stringify(T.TEXTOS_TECNOLOGIA.luxury), /Bambu Carbon/);
});

test("nunca 'cola', 'PFB Carbon', 'Core Carbon', 'em chegada' ou 'mais caro'", () => {
  const tudo = JSON.stringify(T.TEXTOS_TECNOLOGIA);
  assert.doesNotMatch(tudo, /\bcola\b|PFB Carbon|core carbon|em chegada|mais caro/i);
});
