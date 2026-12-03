// Dono, 02/12/2026: "PFB Carbon" virou "PFB Luxury" em tudo que o cliente lê, e as
// páginas moraram para /produtos/... e /catalogo/... . Este teste varre o código do
// site (fora do painel administrativo) atrás do nome velho e de endereços velhos.
// NOME_RAIZES=src/lib roda só numa parte (usado enquanto a troca está no meio).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "../..");
const raizes = (process.env.NOME_RAIZES ?? "src/app,src/components,src/lib").split(",");
const fora = [/src\/app\/admin\//, /src\/app\/api\/admin\//, /\.test\.mjs$/];
// Onde os endereços velhos podem aparecer de propósito.
const enderecoPermitido = [/src\/lib\/rotas-produtos\.ts$/, /src\/lib\/chat-paginas\.ts$/];

function arquivos(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...arquivos(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}
const lista = raizes.flatMap((r) => arquivos(path.join(RAIZ, r))).filter((f) => !fora.some((re) => re.test(f)));

test("nenhum texto do site diz 'PFB Carbon'", () => {
  const achados = lista.filter((f) => fs.readFileSync(f, "utf8").includes("PFB Carbon")).map((f) => path.relative(RAIZ, f));
  assert.deepEqual(achados, []);
});

// Dono, 02/12/2026: "Core carbon não, não faz sentido, moramos no Brasil, aqui se usa português.
// Tem a tecnologia Bambu Carbon."
test("a tecnologia do Luxury é 'Bambu Carbon', nunca 'Core Carbon'", () => {
  const achados = lista.filter((f) => /core carbon/i.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(RAIZ, f));
  assert.deepEqual(achados, []);
});

test("nenhum link aponta para os endereços velhos", () => {
  const velho = /["'`](\/pfb-carbon|\/techstone|\/produtos\/pfb\/catalogo)(["'`/?#])/;
  const achados = lista
    .filter((f) => !enderecoPermitido.some((re) => re.test(f)))
    .filter((f) => velho.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(RAIZ, f));
  assert.deepEqual(achados, []);
});
