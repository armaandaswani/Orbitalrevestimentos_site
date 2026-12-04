import test from "node:test";
import assert from "node:assert/strict";
import * as L from "./link-curto.ts";
import { instagramDoFormulario } from "./aniversarios.ts";

// Tokens de exemplo abaixo são inventados.

test("token do convite: 12 caracteres base62", () => {
  for (let i = 0; i < 500; i++) {
    const t = L.tokenBase62(L.TAMANHO_TOKEN_CONVITE);
    assert.equal(t.length, 12);
    assert.match(t, /^[0-9A-Za-z]{12}$/);
  }
});

test("token de senha: 16 caracteres base62", () => {
  const t = L.tokenBase62(L.TAMANHO_TOKEN_SENHA);
  assert.match(t, /^[0-9A-Za-z]{16}$/);
});

test("entropia: 12 base62 passam de 60 bits", () => {
  assert.equal(L.ALFABETO_BASE62.length, 62);
  assert.equal(new Set(L.ALFABETO_BASE62).size, 62);
  assert.ok(L.TAMANHO_TOKEN_CONVITE * Math.log2(62) >= 60);
});

test("tokens não se repetem e usam o alfabeto todo", () => {
  const vistos = new Set();
  const letras = new Set();
  for (let i = 0; i < 5000; i++) {
    const t = L.tokenBase62(12);
    assert.ok(!vistos.has(t));
    vistos.add(t);
    for (const c of t) letras.add(c);
  }
  assert.equal(letras.size, 62);
});

test("sem viés grosseiro: cada caractere perto de 1/62", () => {
  const conta = new Map();
  const n = 62 * 2000;
  const s = L.tokenBase62(n);
  for (const c of s) conta.set(c, (conta.get(c) ?? 0) + 1);
  for (const v of conta.values()) assert.ok(v > 1600 && v < 2400, `contagem fora: ${v}`);
});

test("tamanho inválido é recusado", () => {
  assert.throws(() => L.tokenBase62(0));
  assert.throws(() => L.tokenBase62(1.5));
});

test("convite aceita o token novo e o antigo, não o de senha", () => {
  assert.ok(L.formatoTokenConvite("Ab3dE9xK2qLm"));
  assert.ok(L.formatoTokenConvite("3f2a9c1e-7b4d-4e08-a6c2-5f7b3d9c1e04" + "0123456789abcdef0123456789abcdef"));
  assert.ok(!L.formatoTokenConvite("8c1e5f2a-4b7d-4e09-9a3c-1f6d2b8e7a40")); // UUID do "esqueci a senha"
  assert.ok(!L.formatoTokenConvite("Ab3dE9xK2qLm7Pz4")); // 16: token de senha
  assert.ok(!L.formatoTokenConvite("Ab3dE9xK2q")); // curto demais
  assert.ok(!L.formatoTokenConvite("Ab3dE9xK2q!m"));
  assert.ok(!L.formatoTokenConvite("0123456789abcdef0123456789abcdef0123456789abcdefg")); // não é hex
  assert.ok(!L.formatoTokenConvite(""));
  assert.ok(!L.formatoTokenConvite(null));
});

test("token de senha: novo e UUID antigo", () => {
  assert.ok(L.formatoTokenSenha("Ab3dE9xK2qLm7Pz4"));
  assert.ok(L.formatoTokenSenha("8c1e5f2a-4b7d-4e09-9a3c-1f6d2b8e7a40"));
  assert.ok(!L.formatoTokenSenha("Ab3dE9xK2qLm"));
});

test("caminhos curtos", () => {
  assert.equal(L.caminhoConvite("Ab3dE9xK2qLm"), "/convite/Ab3dE9xK2qLm");
  assert.equal(L.caminhoSenha("Ab3dE9xK2qLm7Pz4"), "/senha/Ab3dE9xK2qLm7Pz4");
  assert.equal(L.caminhoSimulacao("9f3c2a7e-4b1d-4c08-a6e2-5f7b3d9c1e04"), "/s/9f3c2a7e4b1d");
  assert.equal(L.caminhoSimulacao("nao-e-uuid"), null);
  assert.equal(L.caminhoSimulacao(undefined), null);
});

test("link do convite fica curto (≤ 60 caracteres)", () => {
  const link = `https://orbitalrevestimentos.com.br${L.caminhoConvite(L.tokenBase62(12))}`;
  assert.ok(link.length <= 60, link.length);
});

test("@ do Instagram: com ou sem @, guarda sem @", () => {
  assert.equal(instagramDoFormulario("@Fulana.Arq"), "fulana.arq");
  assert.equal(instagramDoFormulario("fulana_arq"), "fulana_arq");
  assert.equal(instagramDoFormulario("  @@fulana  "), "fulana");
  assert.equal(instagramDoFormulario("https://www.instagram.com/fulana.arq/"), "fulana.arq");
  assert.equal(instagramDoFormulario("instagram.com/fulana?igsh=abc"), "fulana");
});

test("@ do Instagram vazio não é erro (campo não obrigatório)", () => {
  assert.equal(instagramDoFormulario(""), null);
  assert.equal(instagramDoFormulario("   "), null);
  assert.equal(instagramDoFormulario("@"), null);
  assert.equal(instagramDoFormulario("-"), null);
  assert.equal(instagramDoFormulario(undefined), null);
  assert.equal(instagramDoFormulario("não tenho"), null);
  assert.equal(instagramDoFormulario("Nao tem"), null);
  assert.equal(instagramDoFormulario("sem instagram"), null);
});

test("@ do Instagram inválido pede para conferir", () => {
  assert.equal(instagramDoFormulario("Fulana Arquitetura"), undefined);
  assert.equal(instagramDoFormulario("@a"), undefined);
  assert.equal(instagramDoFormulario("fulana#arq"), undefined);
});

// Link do documento (dono, 04/12/2026). Ids de exemplo inventados.
const ID = "9f3c2a7e-4b1d-4c08-a6e2-5f7b3d9c1e04";

test("documento: id em base62 de 22 caracteres e volta igual", () => {
  const curto = L.uuidParaBase62(ID);
  assert.match(curto, /^[0-9A-Za-z]{22}$/);
  assert.equal(L.base62ParaUuid(curto), ID);
  assert.equal(L.uuidParaBase62(ID.replace(/-/g, "")), curto);
  for (const u of ["00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff"]) {
    assert.equal(L.base62ParaUuid(L.uuidParaBase62(u)), u);
  }
  for (let i = 0; i < 300; i++) {
    const u = crypto.randomUUID();
    assert.equal(L.base62ParaUuid(L.uuidParaBase62(u)), u);
  }
  assert.equal(L.uuidParaBase62("nao-e-uuid"), null);
  assert.equal(L.base62ParaUuid("zzzzzzzzzzzzzzzzzzzzzz"), null, "acima de 128 bits");
  assert.equal(L.base62ParaUuid("curto"), null);
});

test("documento: caminho curto por tipo e opções", () => {
  const c = L.uuidParaBase62(ID);
  assert.equal(L.caminhoDocumento(ID), `/o/${c}`);
  assert.equal(L.caminhoDocumento(ID, { tipo: "orcamento" }), `/o/${c}`);
  assert.equal(L.caminhoDocumento(ID, { tipo: "termo" }), `/o/${c}/termo`);
  assert.equal(L.caminhoDocumento(ID, { tipo: "pedido", imagens: true }), `/o/${c}/pedido/fotos`);
  assert.equal(L.caminhoDocumento(ID, { tipo: "orcamento", imagens: true, descricoes: true }), `/o/${c}/orcamento/fotos-textos`);
  assert.equal(L.caminhoDocumento(ID, { tipo: "fatura" }), `/o/${c}`);
  assert.equal(L.caminhoDocumento("x"), null);
  const antigo = `/o/${ID.replace(/-/g, "")}?tipo=pedido`;
  assert.ok(L.caminhoDocumento(ID, { tipo: "pedido" }).length < antigo.length - 10, "mais curto que o antigo");
});

test("documento: a rota lê o formato novo e o antigo", () => {
  const c = L.uuidParaBase62(ID);
  const vazio = new URLSearchParams();
  const pagina = `/admin/pedidos/${ID}/documento?`;
  assert.equal(L.destinoDocumento(c, [], vazio), `${pagina}tipo=orcamento`);
  assert.equal(L.destinoDocumento(c, ["termo"], vazio), `${pagina}tipo=termo`);
  assert.equal(L.destinoDocumento(c, ["pedido", "fotos-textos"], vazio), `${pagina}tipo=pedido&imagens=1&descricoes=1`);
  // Antigo: /o/<32 hex>?tipo=…&imagens=1
  assert.equal(L.destinoDocumento(ID.replace(/-/g, ""), [], new URLSearchParams("tipo=recibo&imagens=1")), `${pagina}tipo=recibo&imagens=1`);
  assert.equal(L.destinoDocumento(ID.replace(/-/g, "").toUpperCase(), [], vazio), `${pagina}tipo=orcamento`);
  // Lixo não vira documento.
  assert.equal(L.destinoDocumento("abc", [], vazio), null);
  assert.equal(L.destinoDocumento(c, ["fatura"], vazio), null);
  assert.equal(L.destinoDocumento(c, ["pedido", "foto"], vazio), null);
  assert.equal(L.destinoDocumento(c, ["pedido", "fotos", "x"], vazio), null);
});
