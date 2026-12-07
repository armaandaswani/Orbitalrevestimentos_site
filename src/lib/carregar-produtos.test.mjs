import test from "node:test";
import assert from "node:assert/strict";
import { carregarProdutos } from "./carregar-produtos.ts";

// Auditoria 04/12 (A7): com o banco oscilando, /api/products devolve {error} e as
// páginas quebravam inteiras ("filtered.map is not a function", "products is not iterable").
const resposta = (status, corpo) => async () => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

test("lista boa volta como veio", async () => {
  assert.deepEqual(await carregarProdutos("/api/products", resposta(200, [{ code: "ORB-001" }])), [{ code: "ORB-001" }]);
});

test("erro do servidor vira exceção, não objeto no lugar da lista", async () => {
  await assert.rejects(carregarProdutos("/api/products", resposta(500, { error: "banco fora" })));
});

test("200 sem lista também vira exceção", async () => {
  await assert.rejects(carregarProdutos("/api/products", resposta(200, { error: "x" })));
});

test("falha de rede vira exceção", async () => {
  await assert.rejects(carregarProdutos("/api/products", async () => { throw new TypeError("Failed to fetch"); }));
});
