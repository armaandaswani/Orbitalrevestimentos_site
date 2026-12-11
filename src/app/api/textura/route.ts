import { readFile } from "node:fs/promises";
import path from "node:path";
import { origemPermitida, protegerTextura } from "@/lib/textura-protegida";

export const runtime = "nodejs";

/** Original acima disso não é textura de catálogo. */
const BYTES_MAXIMOS = 30 * 1024 * 1024;

/**
 * GET /api/textura?src=<textura original>&v=<versão>
 *
 * A cópia que o botão "Baixar textura" entrega (dono, 11/12/2026): até 1080 px
 * no lado maior, com a assinatura da Orbital no canto (lib/textura-protegida).
 * O original nunca passa pelo navegador por este caminho.
 *
 * Mesmo endereço = mesma imagem: a CDN da Vercel guarda a resposta por um ano,
 * e cada textura é processada uma vez só (o `v` troca quando o selo mudar).
 * Os arquivos lidos do disco entram no pacote da função por
 * outputFileTracingIncludes (next.config.ts).
 */
export async function GET(req: Request) {
  const src = new URL(req.url).searchParams.get("src");
  const origem = origemPermitida(src, process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!origem) return new Response("Textura não encontrada.", { status: 404 });

  let original: Buffer;
  try {
    if (origem.tipo === "local") {
      // Uma pasta literal por produto: com um caminho montado a partir de "public",
      // o rastreador da Vercel punha a pasta public inteira (172 MB) na função.
      original = await readFile(
        origem.pasta === "techstone"
          ? path.join(process.cwd(), "public/images/techstone/download", origem.arquivo)
          : path.join(process.cwd(), "public/images/pfb-carbon/download", origem.arquivo),
      );
    } else {
      const r = await fetch(origem.url, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return new Response("Textura não encontrada.", { status: 404 });
      if (Number(r.headers.get("content-length") || 0) > BYTES_MAXIMOS) return new Response("Textura grande demais.", { status: 413 });
      original = Buffer.from(await r.arrayBuffer());
      if (original.length > BYTES_MAXIMOS) return new Response("Textura grande demais.", { status: 413 });
    }
  } catch {
    return new Response("Textura não encontrada.", { status: 404 });
  }

  try {
    const assinatura = await readFile(path.join(process.cwd(), "public/images/brand/orbital-assinatura.svg"));
    const { jpg } = await protegerTextura(original, assinatura);
    return new Response(new Uint8Array(jpg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(jpg.length),
        "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return new Response("Não foi possível preparar a textura.", { status: 422 });
  }
}
