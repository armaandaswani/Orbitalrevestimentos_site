/**
 * CSV da aba Arquitetos para a planilha do dono, lida com =IMPORTDATA(...)
 * (só leitura; o portal manda). Só com o token de arquitetosPlanilhaToken(),
 * que o admin copia em Rede de Vendas → Arquitetos.
 */
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyArquitetosPlanilhaToken } from "@/lib/admin-auth";
import { repsAtivos } from "@/lib/arquitetos/acesso";
import { lerFichasAtivas, MigracaoPendente } from "@/lib/arquitetos/servidor.ts";
import { linhasPlanilha, paraCsv, type LinhaPlanilha } from "@/lib/arquitetos/planilha.ts";

export const dynamic = "force-dynamic";

const CABECALHO = { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  if (!verifyArquitetosPlanilhaToken(req.nextUrl.searchParams.get("t"))) return new Response("Link inválido\n", { status: 404 });
  const db = supabaseAdmin();
  const reps = new Map((await repsAtivos(db)).map((r) => [r.id, r.name]));
  try {
    const lista = await lerFichasAtivas<LinhaPlanilha>(db);
    return new Response(paraCsv(linhasPlanilha(lista, reps, new Date())), { headers: CABECALHO });
  } catch (err) {
    if (err instanceof MigracaoPendente) return new Response(paraCsv(linhasPlanilha([], reps, new Date())), { headers: CABECALHO });
    return new Response(`erro: ${err instanceof Error ? err.message : String(err)}\n`, { status: 500 });
  }
}
