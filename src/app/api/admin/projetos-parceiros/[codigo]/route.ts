import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { isAdminRequest } from "@/lib/admin-auth";
import { isMissingTable } from "@/lib/db-compat";
import { formatoCodigo, situacaoValida } from "@/lib/projeto-parceiro";

/**
 * PATCH /api/admin/projetos-parceiros/<codigo> { status } — o admin muda a
 * situação do projeto que o arquiteto mandou (a página /p/<codigo> chama).
 *   → 200 { codigo, status } | 400 | 401 | 404 | 503 (sem banco ou sem a tabela)
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { codigo } = await params;
  if (!formatoCodigo(codigo)) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { status?: unknown } | null;
  if (!situacaoValida(body?.status)) return NextResponse.json({ error: "Situação inválida." }, { status: 400 });

  let db: SupabaseClient;
  try {
    db = supabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });
  }
  const { data, error } = await db
    .from("partner_project_requests")
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("codigo", codigo)
    .select("codigo, status")
    .maybeSingle();
  if (error) {
    if (isMissingTable(error)) return NextResponse.json({ error: "A tabela de projetos ainda não foi criada." }, { status: 503 });
    console.error("[admin/projetos-parceiros PATCH]", error.message);
    return NextResponse.json({ error: "Não deu para salvar." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
  return NextResponse.json(data);
}
