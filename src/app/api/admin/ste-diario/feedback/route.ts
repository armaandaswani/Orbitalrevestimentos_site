import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { dataValida } from "@/lib/ste-diario.ts";
import { banco, gravarVoto } from "@/lib/ste-diario-servidor";

/**
 * 👍/👎 e comentário do dono num cenário do relatório da Ste (página /admin/ste-diario).
 * POST { data, cenario, voto: "bom"|"ruim"|null, comentario } → { ok }. Grava a cada toque; o último vale.
 */
export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Sessão encerrada." }, { status: 401 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !dataValida(b.data)) return NextResponse.json({ error: "Dia inválido." }, { status: 400 });
  const cenario = typeof b.cenario === "string" ? b.cenario.trim().slice(0, 120) : "";
  if (!cenario) return NextResponse.json({ error: "Cenário inválido." }, { status: 400 });
  const voto = b.voto === "bom" || b.voto === "ruim" ? b.voto : null;
  const comentario = typeof b.comentario === "string" ? b.comentario.trim().slice(0, 1000) : "";
  try {
    const r = await gravarVoto(banco(), b.data, { cenario, voto, comentario });
    return NextResponse.json({ ok: true, exemplo: r.exemplo });
  } catch (e) {
    console.error("ste_relatorio_feedback:", (e as Error).message);
    return NextResponse.json({ error: "Não consegui salvar. Tenta de novo?" }, { status: 500 });
  }
}
