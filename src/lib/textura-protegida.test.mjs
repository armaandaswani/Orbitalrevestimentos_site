import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { LADO_MAXIMO, origemPermitida, protegerTextura } from "./textura-protegida.ts";
import { rotaDaTextura } from "../components/textura/salvarTextura.ts";

const ASSINATURA = fs.readFileSync(path.join(import.meta.dirname, "../../public/images/brand/orbital-assinatura.svg"));
const PROD = "https://hjyquuhlnswzftqpebdi.supabase.co/storage/v1/object/public/site-images/products/1785369908980-travertino.png";

test("a rota só aceita o storage do Supabase e as pastas de download", () => {
  assert.deepEqual(origemPermitida(PROD), { tipo: "remota", url: PROD });
  assert.deepEqual(origemPermitida("/images/techstone/download/techstone-imbuia-2400x1200.jpg"), {
    tipo: "local", pasta: "techstone", arquivo: "techstone-imbuia-2400x1200.jpg",
  });
  assert.deepEqual(origemPermitida("/images/pfb-carbon/download/pfb-carbon-jatoba.jpg")?.tipo, "local");
  // Banco de outro ambiente: vale o da variável.
  assert.equal(origemPermitida("http://127.0.0.1:54330/storage/v1/object/public/x/a.png", "http://127.0.0.1:54330")?.tipo, "remota");

  for (const ruim of [
    null, "", "https://evil.example/storage/v1/object/public/a.png",
    "https://hjyquuhlnswzftqpebdi.supabase.co/rest/v1/products",
    "https://hjyquuhlnswzftqpebdi.supabase.co/storage/v1/object/sign/a.png",
    "https://user:pw@hjyquuhlnswzftqpebdi.supabase.co/storage/v1/object/public/a.png",
    "http://127.0.0.1:54330/storage/v1/object/public/a.png",
    "/images/techstone/download/../../../.env", "/images/logo.png", "//evil.example/a.jpg",
    "/images/techstone/cenas/a.jpg", "file:///etc/passwd",
  ]) assert.equal(origemPermitida(ruim), null, String(ruim));
});

test("o botão sempre aponta para a rota, com o original escapado", () => {
  assert.equal(rotaDaTextura("/images/pfb-carbon/download/pfb-carbon-jatoba.jpg"),
    "/api/textura?src=%2Fimages%2Fpfb-carbon%2Fdownload%2Fpfb-carbon-jatoba.jpg&v=1");
  assert.ok(rotaDaTextura(PROD).startsWith("/api/textura?src=https%3A%2F%2Fhjyquuhlnswzftqpebdi"));
});

async function textura(largura, altura, cor) {
  return sharp({ create: { width: largura, height: altura, channels: 3, background: cor } }).png().toBuffer();
}

test("a cópia sai em JPEG com no máximo 1080 px no lado maior", async () => {
  for (const [l, a] of [[807, 1950], [2400, 1200], [887, 1774], [4000, 4000]]) {
    const { jpg, largura, altura } = await protegerTextura(await textura(l, a, "#7a5230"), ASSINATURA);
    const meta = await sharp(jpg).metadata();
    assert.equal(meta.format, "jpeg");
    assert.equal(Math.max(meta.width, meta.height), LADO_MAXIMO, `${l}x${a}`);
    assert.equal(meta.width, largura);
    assert.equal(meta.height, altura);
    assert.ok(Math.abs(meta.width / meta.height - l / a) < 0.01, "mantém a proporção");
  }
});

test("textura pequena não é aumentada", async () => {
  const { largura, altura } = await protegerTextura(await textura(600, 300, "#cccccc"), ASSINATURA);
  assert.deepEqual([largura, altura], [600, 300]);
});

test("a marca fica no canto inferior direito e o resto da textura não muda", async () => {
  const { jpg, largura, altura } = await protegerTextura(await textura(807, 1950, "#7a5230"), ASSINATURA);
  const { data, info } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
  const longe = (p) => Math.abs(p[0] - 0x7a) + Math.abs(p[1] - 0x52) + Math.abs(p[2] - 0x30);
  // Canto superior esquerdo e meio: a cor original.
  assert.ok(longe(px(10, 10)) < 20);
  assert.ok(longe(px(largura >> 1, altura >> 1)) < 20);
  // Perto do canto inferior direito: o selo claro.
  const selo = px(largura - 30, altura - 30);
  assert.ok(selo[0] > 200 && selo[1] > 200 && selo[2] > 200, `selo: ${selo}`);
  // O selo é pequeno: o canto inferior esquerdo continua textura.
  assert.ok(longe(px(10, altura - 10)) < 20);
});

test("o que não é imagem dá erro em vez de passar adiante", async () => {
  await assert.rejects(protegerTextura(Buffer.from("<html>não é imagem</html>"), ASSINATURA));
});
