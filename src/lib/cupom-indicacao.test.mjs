// Cupom de indicação do parceiro (dono, 07/12/2026): guardado do link e levado ao consultor.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizarCupom, guardarCupomDaUrl, lerCupom, CHAVE_CUPOM } from "./cupom-indicacao.ts";
import { mensagemContato } from "./contato.ts";

const loja = new Map();
globalThis.localStorage = {
  getItem: (k) => (loja.has(k) ? loja.get(k) : null),
  setItem: (k, v) => loja.set(k, String(v)),
  removeItem: (k) => loja.delete(k),
};

test("normaliza o código e recusa lixo", () => {
  assert.equal(normalizarCupom(" arq-maria10 "), "ARQ-MARIA10");
  assert.equal(normalizarCupom("x"), null);
  assert.equal(normalizarCupom("<script>"), null);
  assert.equal(normalizarCupom("A".repeat(31)), null);
  assert.equal(normalizarCupom(undefined), null);
});

test("guarda do endereço e vale por 30 dias", () => {
  loja.clear();
  const agora = 1_000_000;
  assert.equal(guardarCupomDaUrl("?cupom=parc01&utm_source=ig", agora), "PARC01");
  assert.equal(lerCupom(agora + 29 * 86_400_000), "PARC01");
  assert.equal(lerCupom(agora + 31 * 86_400_000), null);
  assert.equal(loja.has(CHAVE_CUPOM), false);
  assert.equal(guardarCupomDaUrl("?x=1", agora), null);
});

test("a mensagem do WhatsApp leva o cupom; sem cupom, nenhuma linha", () => {
  const r = { nome: "Ana", perfil: "proprietario", cidade: "manaus" };
  assert.match(mensagemContato([], { ...r, cupom: "PARC01" }), /Indicação de parceiro: cupom PARC01/);
  assert.doesNotMatch(mensagemContato([], r), /Indicação/);
});
