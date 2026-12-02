import test from "node:test";
import assert from "node:assert/strict";
import * as R from "./rotas-produtos.ts";

test("âncora que não existe na página da tecnologia vai para o Prime", () => {
  assert.equal(R.ancoraDoPrime("#ficha", ["escolha", "bambu"]), "/produtos/pfb/prime#ficha");
});

test("âncora que existe na página da tecnologia fica nela", () => {
  assert.equal(R.ancoraDoPrime("#bambu", ["escolha", "bambu"]), null);
});

test("sem âncora não encaminha", () => {
  assert.equal(R.ancoraDoPrime("", []), null);
  assert.equal(R.ancoraDoPrime("#", []), null);
});

test("produto do catálogo pelo caminho", () => {
  assert.equal(R.produtoDoCaminho("/catalogo/luxury"), "luxury");
  assert.equal(R.produtoDoCaminho("/catalogo/prime/"), "prime");
  assert.equal(R.produtoDoCaminho("/catalogo"), null);
  assert.equal(R.produtoDoCaminho("/produtos/pfb"), null);
});

test("abas do catálogo na ordem Prime, Luxury, TechStone", () => {
  assert.deepEqual(R.ABAS_CATALOGO.map((a) => a.nome), ["PFB Prime", "PFB Luxury", "TechStone"]);
  assert.deepEqual(R.ABAS_CATALOGO.map((a) => a.href), ["/catalogo/prime", "/catalogo/luxury", "/catalogo/techstone"]);
});

test("endereços das páginas", () => {
  assert.equal(R.ROTAS.pfb, "/produtos/pfb");
  assert.equal(R.ROTAS.prime, "/produtos/pfb/prime");
  assert.equal(R.ROTAS.luxury, "/produtos/pfb/luxury");
  assert.equal(R.ROTAS.techstone, "/produtos/techstone");
  assert.equal(R.ROTAS.catalogo, "/catalogo");
});

test("o link de modelo (QR Code) usa o catálogo do Prime", async () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  const L = await import("./product-link.ts");
  assert.equal(L.CATALOGO_PATH, R.CATALOGOS.prime);
});

test("editar showroom atualiza a página do Prime, onde a lista mora", async () => {
  const fs = await import("node:fs");
  const fonte = fs.readFileSync(new URL("./revalidar-lugares.ts", import.meta.url), "utf8");
  assert.match(fonte, /revalidatePath\("\/produtos\/pfb\/prime"\)/);
});
