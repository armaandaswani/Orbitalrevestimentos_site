/**
 * Etapa 4 da aba Arquitetos (dono, 14/12/2026): a planilha mestre
 * "Aniversários Profissionais – Arquitetos" manda, de hora em hora, o que só
 * ela sabe de cada pessoa (Status/Prioridade, Próxima ação, Observações, Fonte,
 * Pontuou no Metropolitano). Quem manda é um script dentro da própria planilha
 * (scripts/apps-script/planilha-mestre.gs). Sem IA e sem texto de conversa.
 *
 * Auth: ?t=<token da planilha da aba Arquitetos> (o mesmo do CSV em
 * /api/arquitetos/planilha, que o admin copia em Rede de Vendas → Arquitetos).
 *   POST { linhas: [{ ref, email, status, proxima_acao, observacoes, fonte, pontuou }] }
 *     → { recebidas, ignoradas, gravadas, apagadas }
 * Idempotente: só grava o que mudou; ref que saiu da planilha sai daqui (nunca
 * numa leitura curta, ver MINIMO_PARA_APAGAR).
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { verifyArquitetosPlanilhaToken } from "@/lib/admin-auth";
import { lerTudo } from "@/lib/arquitetos/servidor.ts";
import { planoPlanilha, validarLinhas, type LinhaMestre } from "@/lib/arquitetos/planilha-mestre.ts";

export const dynamic = "force-dynamic";
const COLUNAS = "ref, email, status, proxima_acao, observacoes, fonte, pontuou";

export async function POST(req: NextRequest) {
  if (!verifyArquitetosPlanilhaToken(req.nextUrl.searchParams.get("t"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const v = validarLinhas(await req.json().catch(() => null));
  if (!v.ok) return NextResponse.json({ error: v.erro }, { status: 400 });

  const db = supabaseAdmin();
  const banco = await lerTudo<LinhaMestre>(db, "arquiteto_planilha", COLUNAS, ["ref"]);
  if (banco.error && isMissingTable(banco.error)) return NextResponse.json({ error: "Rode a migração 099 (arquiteto_planilha) no Supabase." }, { status: 503 });
  if (banco.error) return NextResponse.json({ error: banco.error.message }, { status: 500 });

  const { gravar, apagar } = planoPlanilha(v.linhas, banco.data);
  const agora = new Date().toISOString();
  for (let i = 0; i < gravar.length; i += 500) {
    const { error } = await db.from("arquiteto_planilha").upsert(gravar.slice(i, i + 500).map((l) => ({ ...l, atualizado_em: agora })), { onConflict: "ref" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (apagar.length) {
    const { error } = await db.from("arquiteto_planilha").delete().in("ref", apagar);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ recebidas: v.linhas.length, ignoradas: v.ignoradas, gravadas: gravar.length, apagadas: apagar.length });
}
