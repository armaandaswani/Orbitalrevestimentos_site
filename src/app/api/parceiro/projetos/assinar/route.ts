import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { partnerIdFromRequest } from "@/lib/admin-auth";
import { BUCKET_PROJETOS, caminhoArquivo, validarPedidoAssinatura } from "@/lib/projeto-parceiro";

/**
 * POST /api/parceiro/projetos/assinar — URLs assinadas para o arquiteto subir
 * os arquivos do projeto direto ao bucket privado projetos-parceiros (o arquivo
 * não passa pelo Next, sem o limite de 4 MB).
 *
 * O parceiro vem SÓ do cookie da sessão do portal. Cada arquivo ganha o caminho
 * <partner_id>/<uuid>/<nome saneado>; a rota de gravação confere esse prefixo.
 *
 *   { arquivos: [{ name, size, mime }] } → 200 { uploads: [{ path, token, signedUrl }] }
 *   sem sessão → 401 · pedido inválido → 400 · sem Supabase ou bucket → 503
 */
export async function POST(req: NextRequest) {
  const partnerId = partnerIdFromRequest(req);
  if (!partnerId) return NextResponse.json({ error: "Sessão expirada. Entre de novo no portal." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const v = validarPedidoAssinatura(body);
  if (!v.ok) return NextResponse.json({ error: v.erro }, { status: 400 });

  let db: SupabaseClient;
  try {
    db = supabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Envio de arquivos indisponível agora." }, { status: 503 });
  }

  const pasta = randomUUID();
  const uploads: { path: string; token: string; signedUrl: string }[] = [];
  const usados = new Set<string>();
  for (const a of v.arquivos) {
    let path = caminhoArquivo(partnerId, pasta, a.name);
    // Dois arquivos com o mesmo nome saneado: o segundo ganha um número.
    for (let k = 2; usados.has(path); k++) path = caminhoArquivo(partnerId, pasta, `${k}-${a.name}`);
    usados.add(path);
    const { data, error } = await db.storage.from(BUCKET_PROJETOS).createSignedUploadUrl(path);
    if (error || !data) {
      console.error("[parceiro/projetos/assinar]", error?.message);
      return NextResponse.json({ error: "Envio de arquivos indisponível agora." }, { status: 503 });
    }
    uploads.push({ path, token: data.token, signedUrl: data.signedUrl });
  }
  return NextResponse.json({ uploads });
}
