import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as C from "./pfb-carbon.ts";

/** Cada texto das exportações com o caminho até ele (`TEXTOS.clima.frases.0`). */
function textos(valor, caminho, saida = []) {
  if (typeof valor === "string") saida.push([caminho, valor]);
  else if (Array.isArray(valor)) valor.forEach((v, i) => textos(v, `${caminho}.${i}`, saida));
  else if (valor && typeof valor === "object") for (const [k, v] of Object.entries(valor)) textos(v, `${caminho}.${k}`, saida);
  return saida;
}

test("os cinco modelos da pasta do dono, na ordem da página", () => {
  assert.deepEqual(C.MODELOS_CARBON.map((m) => m.nome), ["Louro Freijó", "Carvalho Natural", "Imbuia", "Jatobá", "Pau Ferro"]);
  assert.equal(new Set(C.MODELOS_CARBON.map((m) => m.slug)).size, 5);
});

test("camadas com os termos do dono (15/11/2026), de cima para baixo", () => {
  assert.deepEqual([...C.CAMADAS_CARBON], [
    "Filme PET",
    "Adesivo de alta aderência",
    "SPC",
    "Substrato em fibra de bambu carbonizado",
    "SPC",
  ]);
});

test("medida e espessura como o dono passou; densidade fora do site (dono, 04/12/2026)", () => {
  assert.equal(C.MEDIDA, "2,80 × 1,20 m");
  assert.equal(C.ESPESSURA, "5 mm");
  assert.ok(!("DENSIDADE_BASE" in C) && !("DENSIDADE_PLACA" in C));
  assert.ok(!/kg\/m³|densidade/i.test(JSON.stringify(C.TEXTOS.numeros)), "densidade nos números do Luxury");
});

test("textura e download de cada modelo existem em public/", () => {
  for (const m of C.MODELOS_CARBON) {
    assert.ok(fs.existsSync(`public${C.textura(m)}`), C.textura(m));
    assert.ok(fs.existsSync(`public${C.texturaDownload(m)}`), C.texturaDownload(m));
  }
});

test("a lista de espera recebe os mesmos cinco nomes", () => {
  assert.deepEqual(C.CATALOGO_ESPERA_CARBON.map((m) => m.nome), C.MODELOS_CARBON.map((m) => m.nome));
});

test("nenhum texto público traz termo vetado", () => {
  // Sem laudo do Carbon: nada de temperatura, percentual ou resistência em
  // número. "cola" virou "adesivo de alta aderência". O resto são regras da marca.
  const vetados = [
    /\bcola\b/i, /curva/i, /banheiro/i, /área úmida|áreas úmidas/i, /fachada/i, /techstone/i,
    /°\s?C/, /%/, /\bMPa\b/, /R\$/, /mais caro|custa mais/i, /instalamos|medimos|projetamos/i, /[—–]/,
  ];
  const todos = textos(C.TEXTOS, "TEXTOS");
  assert.ok(todos.length > 20);
  // Dono, 05/12/2026: a resposta de instalação dita por ele cita a cola PU-40 e a cola de
  // contato. Só ela pode dizer "cola"; o resto continua vetado.
  const instalacao = `TEXTOS.perguntas.${C.TEXTOS.perguntas.findIndex((p) => p.q === "Como é instalado?")}.a`;
  for (const [caminho, texto] of todos) {
    for (const v of vetados) if (!(caminho === instalacao && String(v) === String(/\bcola\b/i))) assert.ok(!v.test(texto), `${caminho}: "${texto}" bate em ${v}`);
  }
});

test("disponível em fevereiro de 2027 (dono, 02/12/2026), sem 'em breve' nem 'em chegada'", () => {
  assert.equal(C.TEXTOS.abertura.convite, "Disponível em fevereiro de 2027.");
  assert.match(C.TEXTOS.perguntas[0].a, /fevereiro de 2027/);
  for (const [caminho, texto] of textos(C.TEXTOS, "TEXTOS")) {
    assert.ok(!/em breve|em chegada|a caminho/i.test(texto), `${caminho}: "${texto}"`);
  }
});

test("o nome por extenso aparece antes da sigla sozinha na abertura", () => {
  assert.ok(C.TEXTOS.abertura.frases[0].includes("Painel Flexível em Fibra de Bambu"));
});

test("pedidos do dono de 05/12/2026: corte, clima, Bambu Carbon e perguntas", () => {
  assert.equal(C.TEXTOS.miolo.titulo, "O núcleo Bambu Carbon.");
  assert.equal(C.TEXTOS.miolo.evolucao, "A evolução do PFB, feita para o calor e a umidade da Amazônia.");
  assert.equal(C.TEXTOS.miolo.legenda, "Foto real da placa em corte.");
  assert.match(C.TEXTOS.clima.frases[2], /^Por isso a Orbital altera a composição dos materiais/);
  assert.equal(C.TEXTOS.clima.fecho, "Conheça o PFB Luxury, com a nova tecnologia Bambu Carbon.");
  assert.equal(C.TEXTOS.bambuCarbon.titulo, "E fica ainda melhor com a tecnologia Bambu Carbon.");
  assert.deepEqual(C.TEXTOS.bambuCarbon.itens.map((i) => i.nome), [
    "Mais estável em ciclos térmicos", "Maior capacidade térmica", "Mais resistente a deformações", "Maior durabilidade",
  ]);
  const p = Object.fromEntries(C.TEXTOS.perguntas.map((x) => [x.q, x]));
  assert.equal(p["Como é instalado?"].a, "É feito para instalar de forma rápida e prática. Na parede, a placa é colada direto com cola PU-40 de alta aderência, sem quebradeira. No teto, a fixação é com cola de contato e parafusos.");
  assert.equal(p["Qual o valor?"].a, "Os valores são passados por um consultor.");
  assert.equal(p["Qual o valor?"].consultor, "Falar com um consultor");
  // "cola" só na resposta de instalação.
  const comCola = textos(C.TEXTOS, "TEXTOS").filter(([, t]) => /\bcola\b/i.test(t));
  assert.equal(comCola.length, 1);
});

test("nenhum texto diz Luxury Line, Core Carbon ou 'muda a composição'", () => {
  for (const [caminho, texto] of textos(C.TEXTOS, "TEXTOS")) {
    assert.ok(!/luxury line|core carbon|muda a composição/i.test(texto), `${caminho}: "${texto}"`);
  }
});

test("fila de madeiras: o ponto de cada madeira a deixa no centro, e o código do QR volta ao modelo", () => {
  C.MODELOS_CARBON.forEach((m, k) => {
    assert.equal(C.madeiraNoCentro(C.pontoDaMadeira(k)), k);
    assert.equal(C.modeloDoCodigo(C.codigoLuxury(m)), m);
    assert.equal(C.linkModelo(m), `/catalogo/luxury#${m.slug}`);
  });
  assert.equal(C.madeiraNoCentro(0), 0);
  assert.equal(C.madeiraNoCentro(1), 2, "no fim a fila volta para a do meio");
  assert.equal(C.modeloDoCodigo("orb-003"), undefined);
});
