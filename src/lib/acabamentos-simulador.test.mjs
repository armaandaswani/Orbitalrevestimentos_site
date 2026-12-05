import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ACABAMENTOS_EXTRAS, FAMILIAS, acabamentoExtra, familiaDoId } from "./acabamentos-simulador.ts";

const publico = (p) => fileURLToPath(new URL(`../../public${p}`, import.meta.url));

test("Luxury e TechStone entram com todos os modelos", () => {
  assert.equal(ACABAMENTOS_EXTRAS.filter((a) => a.familia === "luxury").length, 5);
  assert.equal(ACABAMENTOS_EXTRAS.filter((a) => a.familia === "techstone").length, 9);
  assert.equal(new Set(ACABAMENTOS_EXTRAS.map((a) => a.id)).size, ACABAMENTOS_EXTRAS.length);
  assert.equal(new Set(ACABAMENTOS_EXTRAS.map((a) => a.nomeCompleto)).size, ACABAMENTOS_EXTRAS.length);
});

test("miniatura e textura de referência existem no site", () => {
  for (const a of ACABAMENTOS_EXTRAS) {
    assert.ok(existsSync(publico(a.miniatura)), a.miniatura);
    assert.ok(existsSync(publico(a.referencia)), a.referencia);
    assert.match(a.referencia, /^\/images\/[\w\-./]+\.jpg$/);
  }
});

test("o id resolve só modelos conhecidos", () => {
  assert.equal(acabamentoExtra("techstone:imbuia-2400x1200")?.nomeCompleto, "TechStone Imbuia");
  assert.equal(acabamentoExtra("luxury:imbuia")?.nomeCompleto, "PFB Luxury Imbuia");
  for (const ruim of [undefined, null, 3, "", "luxury:", "luxury:../../etc", "techstone:imbuia", "8c1f-uuid", "luxury:imbuia ", "x".repeat(80)]) {
    assert.equal(acabamentoExtra(ruim), null, String(ruim));
  }
  assert.equal(familiaDoId("0b6a3c2e-1111-2222-3333-444455556666"), "prime");
  assert.equal(familiaDoId("luxury:jatoba"), "luxury");
  assert.equal(familiaDoId(null), "prime");
});

test("madeira renderiza como madeira; placas em pé", () => {
  assert.equal(acabamentoExtra("techstone:nogueira-americana-2400x1200")?.acabamento, "wood");
  assert.equal(acabamentoExtra("techstone:taj-mahal-1200x600")?.acabamento, "matte");
  for (const a of ACABAMENTOS_EXTRAS) assert.ok(a.placaAlturaM > a.placaLarguraM, a.id);
});

test("textos do seletor sem termos vetados", () => {
  const textos = [
    ...FAMILIAS.flatMap((f) => [f.nome, f.aviso ?? ""]),
    ...ACABAMENTOS_EXTRAS.flatMap((a) => [a.nome, a.nomeCompleto, a.detalhe]),
  ].join(" | ");
  assert.doesNotMatch(textos, /em chegada|PFB Carbon|Luxury Line|Core Carbon|mais caro/i);
  assert.ok(textos.includes("Disponível em fevereiro de 2027"));
  assert.ok(textos.includes("Chega em breve"));
});
