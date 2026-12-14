/**
 * GET /api/representante/arquitetos — todos os arquitetos para a aba
 * Arquitetos do portal (qualquer representante ativo ou o admin). A ordem e os
 * filtros são feitos no aparelho (src/lib/arquitetos/atencao.ts): ~500 fichas
 * numa resposta só. Sem a migração 097, responde { pronto: false }.
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { quemPede, repsAtivos } from "@/lib/arquitetos/acesso";
import { lerFichasAtivas, lerTudo, ultimaConsolidacao, MigracaoPendente, COLUNAS_LISTA } from "@/lib/arquitetos/servidor.ts";
import { indicePorFicha, type LinhaMestre } from "@/lib/arquitetos/planilha-mestre.ts";

export const dynamic = "force-dynamic";

type Linha = Record<string, unknown> & { partner_ids?: string[] | null; crm_ids?: string[] | null };
const CAMPOS_LISTA = COLUNAS_LISTA.split(",").map((c) => c.trim()).filter((c) => c !== "partner_ids" && c !== "crm_ids");

export async function GET(req: NextRequest) {
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const reps = await repsAtivos(db);
  try {
    const [linhas, atualizado_em, mestre] = await Promise.all([
      lerFichasAtivas<Linha>(db), ultimaConsolidacao(db),
      // Etapa 4: Status da planilha mestre (migração 099). Sem a tabela, a lista sai sem ele.
      lerTudo<LinhaMestre>(db, "arquiteto_planilha", "ref, email, status, proxima_acao, observacoes, fonte, pontuou", ["ref"], (q) => q.not("status", "is", null)),
    ]);
    const statusDe = indicePorFicha(mestre.error ? [] : mestre.data, linhas.map((a) => ({ id: String(a.id), ref: a.ref as string | null, email: a.email as string | null, emails: a.emails as string[] | null })));
    // Só os campos da lista, um por um (nada interno da consolidação sai daqui).
    const arquitetos = linhas.map((a) => ({
      ...Object.fromEntries(CAMPOS_LISTA.map((k) => [k, a[k] ?? null])),
      eh_parceiro: (a.partner_ids?.length ?? 0) > 0,
      no_crm: (a.crm_ids?.length ?? 0) > 0,
      prioridade: statusDe({ ref: a.ref as string | null, email: a.email as string | null, emails: a.emails as string[] | null }),
    }));
    return NextResponse.json({ pronto: true, atualizado_em, arquitetos, reps, eu: { admin: quem.admin, repId: quem.repId } }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof MigracaoPendente) {
      return NextResponse.json({ pronto: false, atualizado_em: null, arquitetos: [], reps, eu: { admin: quem.admin, repId: quem.repId } });
    }
    console.error("arquitetos (lista):", err);
    return NextResponse.json({ error: "Não deu para carregar a lista agora." }, { status: 500 });
  }
}
