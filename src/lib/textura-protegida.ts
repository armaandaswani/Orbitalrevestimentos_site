/**
 * Textura que o arquiteto baixa (dono, 11/12/2026): "não dá para imprimir nem
 * copiar". O botão "Baixar textura" (galeria ou JPG) passa a receber uma cópia
 * feita aqui no servidor, nunca o arquivo original:
 *   - no máximo 1080 px no lado maior (a placa de 1,20 × 2,90 m sai com 447 × 1080);
 *   - a assinatura da Orbital num selo branco pequeno no canto inferior direito;
 *   - JPEG sem metadados.
 * A textura do render do Visualizador (render_texture_path) não muda: este
 * módulo só lê o original e devolve outra imagem.
 *
 * Sem imports com "@/" para rodar no node --test.
 */
import sharp from "sharp";

/** Lado maior da cópia baixada. 1080 serve para maquete 3D; para impressão de foto não basta. */
export const LADO_MAXIMO = 1080;

/** Teto de pixels do original: acima disso não é textura, é abuso. */
const PIXELS_MAXIMOS = 60_000_000;

/** Supabase de produção: os produtos do banco (e os do banco falso dos testes) apontam para ele. */
const SUPABASE_PRODUCAO = "https://hjyquuhlnswzftqpebdi.supabase.co";
const PREFIXO_STORAGE = "/storage/v1/object/public/";

/** Texturas estáticas do TechStone e do PFB Luxury (public/images/.../download). */
const LOCAL = /^\/images\/(techstone|pfb-carbon)\/download\/([a-z0-9][a-z0-9._-]*\.(?:jpe?g|png|webp))$/i;

export type Origem =
  | { tipo: "remota"; url: string }
  | { tipo: "local"; pasta: "techstone" | "pfb-carbon"; arquivo: string };

/**
 * De onde a rota pode ler. Só o storage público do Supabase (produção ou o da
 * variável de ambiente) e as pastas de download do TechStone e do Luxury: a
 * rota não busca endereço qualquer (nada de virar proxy aberto).
 */
export function origemPermitida(src: string | null | undefined, supabaseEnv?: string): Origem | null {
  if (!src || src.length > 600) return null;
  if (src.startsWith("/")) {
    if (src.includes("..") || src.includes("//")) return null;
    const m = LOCAL.exec(src);
    return m ? { tipo: "local", pasta: m[1].toLowerCase() as "techstone" | "pfb-carbon", arquivo: m[2] } : null;
  }
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const bases = [SUPABASE_PRODUCAO, supabaseEnv].filter((b): b is string => !!b).map((b) => b.replace(/\/+$/, ""));
  for (const base of bases) {
    let origem: URL;
    try {
      origem = new URL(base);
    } catch {
      continue;
    }
    if (url.origin !== origem.origin) continue;
    if (!url.pathname.startsWith(PREFIXO_STORAGE) || url.pathname.includes("..")) continue;
    return { tipo: "remota", url: url.toString() };
  }
  return null;
}

/**
 * Largura da assinatura: ~32% do lado menor, entre 150 e 200 px. Abaixo de 150 o
 * "REVESTIMENTOS" some; acima de 200 a marca pesa na textura.
 */
export function larguraDaMarca(largura: number, altura: number): number {
  return Math.max(150, Math.min(200, Math.round(Math.min(largura, altura) * 0.32)));
}

/**
 * Original → cópia de download: reduzida, com a assinatura da Orbital num
 * selo branco no canto inferior direito, em JPEG.
 */
export async function protegerTextura(original: Buffer, assinaturaSvg: Buffer): Promise<{ jpg: Buffer; largura: number; altura: number }> {
  const reduzida = await sharp(original, { limitInputPixels: PIXELS_MAXIMOS })
    .rotate()
    .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = reduzida.info;

  const marcaL = Math.min(larguraDaMarca(w, h), w - 24);
  const marca = await sharp(assinaturaSvg, { density: 600 }).resize({ width: marcaL }).png().toBuffer({ resolveWithObject: true });
  const marcaA = marca.info.height;

  // Selo: fundo branco a 88% com cantos arredondados, para a marca ler em
  // mármore claro e em madeira escura.
  const folga = Math.max(6, Math.round(marcaL * 0.07));
  const seloL = marcaL + folga * 2;
  const seloA = marcaA + folga * 2;
  const raio = Math.round(folga * 1.2);
  const selo = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${seloL}" height="${seloA}"><rect width="${seloL}" height="${seloA}" rx="${raio}" ry="${raio}" fill="#ffffff" fill-opacity="0.88"/></svg>`,
  );
  const margem = Math.max(8, Math.round(Math.min(w, h) * 0.035));
  const esquerda = Math.max(0, w - seloL - margem);
  const topo = Math.max(0, h - seloA - margem);

  const jpg = await sharp(reduzida.data)
    .composite([
      { input: selo, left: esquerda, top: topo },
      { input: marca.data, left: esquerda + folga, top: topo + folga },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return { jpg, largura: w, altura: h };
}
