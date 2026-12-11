// Emendas no render do Visualizador por tamanho de placa (dono, 05/12/2026): o PFB Prime (1,20 × 2,90)
// e o PFB Luxury (1,20 × 2,80) quase nunca têm emenda horizontal; a TechStone 2,40 × 1,20 raramente;
// a TechStone 1,20 × 0,60 tem várias. O render desenha as emendas que a parede pede e não apaga o teto.
import test from "node:test";
import assert from "node:assert/strict";
import {
  FOLGA_ALTURA_ESTIMADA_M,
  composeOpenAIMultiPrompt,
  composeOpenAIPrompt,
  seamPlan,
} from "./render-prompt.ts";
import { larguraVisivelDaArea, medidasDaArea } from "./visualizador-estimativa.ts";
import { seamLines } from "./render-prompt.ts";

const PRIME = { panelWidthM: 1.2, panelHeightM: 2.9 };
const LUXURY = { panelWidthM: 1.2, panelHeightM: 2.8 };
const TS_GRANDE = { panelWidthM: 1.2, panelHeightM: 2.4 };
const TS_PEQUENA = { panelWidthM: 0.6, panelHeightM: 1.2 };

const plano = (placa, w, h, estimated = true) => seamPlan({ ...placa, wallWidthM: w, wallHeightM: h, estimated });

test("Prime e Luxury: paredes comuns sem emenda horizontal", () => {
  for (const placa of [PRIME, LUXURY]) {
    for (const h of [2.6, 2.7, 2.85]) assert.deepEqual(plano(placa, 4, h).horizontalSeamsM, [], `${placa.panelHeightM} em ${h}`);
  }
  assert.deepEqual(plano(PRIME, 4, 3.2).horizontalSeamsM, [2.9]);
  assert.deepEqual(plano(LUXURY, 4, 3.2).horizontalSeamsM, [2.8]);
});

test("emendas verticais a cada placa, sem placa a mais por arredondamento", () => {
  assert.equal(plano(PRIME, 4, 2.7).verticalSeams, 3); // 4 placas de 1,20
  assert.equal(plano(PRIME, 3.6, 2.7).verticalSeams, 2); // 3,6 / 1,2 = 3 placas exatas
  assert.equal(plano(TS_PEQUENA, 4, 2.7).verticalSeams, 6); // 7 placas de 0,60
});

test("TechStone 2,40 × 1,20: sem emenda até a folga; acima dela, uma emenda a 2,40 m", () => {
  assert.deepEqual(plano(TS_GRANDE, 4, 2.4).horizontalSeamsM, []);
  assert.deepEqual(plano(TS_GRANDE, 4, 2.4 + FOLGA_ALTURA_ESTIMADA_M).horizontalSeamsM, []);
  assert.deepEqual(plano(TS_GRANDE, 4, 2.7).horizontalSeamsM, [2.4]);
  assert.deepEqual(plano(TS_GRANDE, 4, 3.2).horizontalSeamsM, [2.4]);
});

test("TechStone 1,20 × 0,60: emendas horizontais a cada 1,20 m", () => {
  assert.deepEqual(plano(TS_PEQUENA, 4, 2.6).horizontalSeamsM, [1.2, 2.4]);
  assert.deepEqual(plano(TS_PEQUENA, 4, 2.7).horizontalSeamsM, [1.2, 2.4]);
  assert.deepEqual(plano(TS_PEQUENA, 4, 2.45).horizontalSeamsM, [1.2]); // 5 cm acima de 2,40 cabe na folga
  assert.deepEqual(plano(TS_PEQUENA, 4, 3.2).horizontalSeamsM, [1.2, 2.4]);
  assert.equal(plano(TS_PEQUENA, 4, 2.7).sheets, 16); // 7 × 2 inteiras + faixa de 0,30 m: 4 tiras por placa → 2 placas
});

test("a folga vale só para medida estimada pela IA; a do cliente é exata", () => {
  assert.deepEqual(plano(PRIME, 4, 2.95, true).horizontalSeamsM, []);
  assert.deepEqual(plano(PRIME, 4, 2.95, false).horizontalSeamsM, [2.9]);
});

const area = (placa, extra = {}) => ({
  description: "toda a parede da academia, do rodapé ao teto",
  imageNumber: 2,
  finish: "matte",
  referenceIsTexture: true,
  wallWidthM: null,
  wallHeightM: null,
  ...placa,
  ...extra,
});
const multi = (placa, extra) => composeOpenAIMultiPrompt({ areas: [area(placa, extra)] });

test("prompt com medidas: quantas placas e onde cai cada emenda", () => {
  const p = multi(TS_PEQUENA, { wallWidthM: 4, wallHeightM: 2.7, estimated: true });
  assert.match(p, /6 vertical seam lines?, one every 0\.6 m/);
  assert.match(p, /2 horizontal seam lines? .*at 1\.2 m and 2\.4 m from the floor/);
  const q = multi(PRIME, { wallWidthM: 4, wallHeightM: 2.7, estimated: true });
  assert.match(q, /3 vertical seam lines?, one every 1\.2 m/);
  assert.match(q, /NO horizontal seam/);
});

test("prompt sem medidas: manda estimar e dá a regra da placa", () => {
  const p = multi(TS_PEQUENA);
  assert.match(p, /estimate/i);
  assert.match(p, /vertical seam every 0\.6 m/);
  assert.match(p, /horizontal seam every 1\.2 m/);
  const q = multi(PRIME);
  assert.match(q, /vertical seam every 1\.2 m/);
  assert.match(q, /up to about 3 m/);
});

// 05/12: a emenda sumia do render. 07/12 (dono, com fotos das obras): existe, mas quase some, na cor do painel.
test("emendas presentes, mas quase invisíveis, como nas obras", () => {
  for (const p of [multi(PRIME), composeOpenAIPrompt({ finish: "matte", ...PRIME, hasMask: false, referenceIsTexture: true })]) {
    assert.match(p, /SEAMS/);
    assert.match(p, /seams are present but almost invisible/i);
    assert.match(p, /same colour as the panel, never darker/i);
    assert.match(p, /Do not add or remove seams/);
    assert.doesNotMatch(p, /clearly visible joint/i);
  }
});

test("o teto fica como na foto (a não ser que seja a área)", () => {
  for (const p of [multi(TS_GRANDE), composeOpenAIPrompt({ finish: "matte", ...TS_GRANDE, hasMask: false, referenceIsTexture: true })]) {
    assert.match(p, /ceiling .*stays exactly as in the photo/i);
    assert.match(p, /never remove, hide, raise, crop/i);
  }
});

test("teto como área: placas deitadas, emendas nas duas direções, sem 'do chão'", () => {
  const p = multi(TS_GRANDE, { surface: "teto", wallWidthM: 3, wallHeightM: 4, estimated: true });
  assert.doesNotMatch(p, /from the floor/);
  assert.match(p, /flat across the ceiling/);
});

test("medidas estimadas pela IA de análise: número, vírgula, limites", () => {
  assert.deepEqual(medidasDaArea({ larguraM: 3.6, alturaM: "2,7" }), { larguraM: 3.6, alturaM: 2.7 });
  assert.deepEqual(medidasDaArea({ larguraM: 0.1, alturaM: 2.7 }), { larguraM: null, alturaM: null });
  assert.deepEqual(medidasDaArea({ larguraM: 80, alturaM: 2.7 }), { larguraM: null, alturaM: null });
  assert.deepEqual(medidasDaArea({ larguraM: "abc" }), { larguraM: null, alturaM: null });
  assert.deepEqual(medidasDaArea(null), { larguraM: null, alturaM: null });
});

// 07/12 (dono): a TechStone 1200 × 600 saiu com placas pequenas demais. O prompt amarra o tamanho à parede.
test("placa em pé e do tamanho certo: fração da parede, colunas e fileiras", async () => {
  const { seamLines } = await import("./render-prompt.ts");
  const p = seamLines({ ...TS_PEQUENA, wallWidthM: 2.5, wallHeightM: 2.4, estimated: true });
  assert.match(p, /stands upright \(portrait\), 2 times taller than wide: 0\.6 m wide × 1\.2 m tall/);
  assert.match(p, /never small tiles/);
  assert.match(p, /24% of the surface's width and 50% of its height, so there are only 5 columns and 2 rows/);
  const sem = seamLines({ panelWidthM: 1.2, panelHeightM: 2.8 });
  assert.match(sem, /above door height/);
  assert.doesNotMatch(sem, /light switch\./);
});

// Placas estreitas no render (dono, 10/12/2026): a parede continua fora da foto e o prompt pedia as
// colunas da parede inteira; o gerador espremeu 3 placas no pedaço visível (teste pago: 3,6 m → 3 colunas
// em ~2 m à vista). As emendas e a conferência de tamanho passam a valer para o pedaço que aparece.
test("parede que continua fora da foto: emendas do pedaço visível", () => {
  const s = seamLines({ ...PRIME, wallWidthM: 3.6, wallHeightM: 2.7, visibleWidthM: 2, estimated: true });
  assert.match(s, /only about 2 m of its width is in the photo/);
  assert.match(s, /1 vertical seam line in view/);
  assert.match(s, /about 60% of the visible width/);
  assert.doesNotMatch(s, /33%/);
  assert.doesNotMatch(s, /3 across/);
});

test("parede inteira à vista: texto de antes", () => {
  const antes = seamLines({ ...PRIME, wallWidthM: 2, wallHeightM: 2.5, estimated: true });
  assert.equal(seamLines({ ...PRIME, wallWidthM: 2, wallHeightM: 2.5, visibleWidthM: 2, estimated: true }), antes);
  assert.equal(seamLines({ ...PRIME, wallWidthM: 2, wallHeightM: 2.5, visibleWidthM: 1.95, estimated: true }), antes);
});

test("pedaço visível menor que uma placa: nenhuma emenda à vista", () => {
  const s = seamLines({ ...PRIME, wallWidthM: 4, wallHeightM: 2.7, visibleWidthM: 1, estimated: true });
  assert.match(s, /no vertical seam in view/);
});

test("o multi-área repassa a largura visível", () => {
  const p = composeOpenAIMultiPrompt({ areas: [{ description: "a parede atrás do sofá", imageNumber: 2, finish: "polished", ...PRIME, wallWidthM: 3.6, wallHeightM: 2.7, visibleWidthM: 2, estimated: true, surface: "parede", referenceIsTexture: true }] });
  assert.match(p, /only about 2 m of its width is in the photo/);
});

test("largura visível da análise: entre 0,3 m e a largura inteira", () => {
  assert.equal(larguraVisivelDaArea({ larguraVisivelM: 2 }, 3.6), 2);
  assert.equal(larguraVisivelDaArea({ larguraVisivelM: "2,1" }, 3.6), 2.1);
  assert.equal(larguraVisivelDaArea({ larguraVisivelM: 5 }, 3.6), 3.6);
  assert.equal(larguraVisivelDaArea({ larguraVisivelM: 0.1 }, 3.6), null);
  assert.equal(larguraVisivelDaArea({}, 3.6), null);
  assert.equal(larguraVisivelDaArea({ larguraVisivelM: 2 }, null), null);
});

// Placas estreitas de novo (dono, 11/12/2026): o gerador ignora metro; a largura vai pela altura vista na foto
// e a textura que é a placa inteira vira "uma cópia da imagem por placa".
test("larguraPelaAltura: placa de 1,2 m numa parede de 2,6 m ≈ 46% da altura", async () => {
  const { larguraPelaAltura } = await import("./render-prompt.ts");
  const t = larguraPelaAltura({ panelWidthM: 1.2, panelHeightM: 2.9, wallHeightM: 2.6, surface: "parede" });
  assert.match(t, /46%/);
  assert.match(t, /too narrow/);
  assert.equal(larguraPelaAltura({ panelWidthM: 1.2, panelHeightM: 2.9, wallHeightM: 2.6, surface: "teto" }), null);
  // sem altura medida, conta pela altura da própria placa
  assert.match(larguraPelaAltura({ panelWidthM: 1.2, panelHeightM: 2.9, surface: "parede" }), /41%/);
});

test("texturaEhPlacaInteira: proporção da imagem igual à da placa (±12%)", async () => {
  const { texturaEhPlacaInteira } = await import("./render-prompt.ts");
  assert.equal(texturaEhPlacaInteira(807, 1949, 1.2, 2.9), true);
  assert.equal(texturaEhPlacaInteira(1024, 1024, 1.2, 2.9), false);
  assert.equal(texturaEhPlacaInteira(0, 0, 1.2, 2.9), false);
});

test("composeOpenAIMultiPrompt: textura placa inteira → uma cópia por placa + largura pela altura", async () => {
  const { composeOpenAIMultiPrompt } = await import("./render-prompt.ts");
  const base = { description: "a parede da cama", imageNumber: 2, finish: "polished", panelWidthM: 1.2, panelHeightM: 2.9, wallWidthM: 4.2, wallHeightM: 2.6, estimated: true, surface: "parede", referenceIsTexture: true };
  const p = composeOpenAIMultiPrompt({ areas: [{ ...base, textureIsWholeSheet: true }] });
  assert.match(p, /ONE WHOLE SHEET/);
  assert.match(p, /never squeeze it or slice it/);
  assert.match(p, /46%/);
  const q = composeOpenAIMultiPrompt({ areas: [base] });
  assert.doesNotMatch(q, /ONE WHOLE SHEET/);
  assert.match(q, /46%/);
});
