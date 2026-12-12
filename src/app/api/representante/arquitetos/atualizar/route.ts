/**
 * POST /api/representante/arquitetos/atualizar — roda a consolidação agora
 * (botão "Atualizar agora" do admin e dos representantes). No máximo uma vez a
 * cada 5 minutos; fora isso, a de hora em hora (/api/cron/arquitetos) cuida.
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { quemPede } from "@/lib/arquitetos/acesso";
import { consolidar, ultimaConsolidacao, MigracaoPendente } from "@/lib/arquitetos/servidor.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const INTERVALO = 5 * 60_000;

export async function POST(req: NextRequest) {
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const ultima = await ultimaConsolidacao(db);
    if (ultima && Date.now() - Date.parse(ultima) < INTERVALO) {
      return NextResponse.json({ pulou: true, atualizado_em: ultima });
    }
    const resumo = await consolidar(db, quem.admin ? "admin" : `rep:${quem.repId}`);
    return NextResponse.json({ pulou: false, atualizado_em: new Date().toISOString(), resumo });
  } catch (err) {
    if (err instanceof MigracaoPendente) return NextResponse.json({ error: "A aba Arquitetos ainda está sendo preparada. Volte daqui a pouco 🛠️" }, { status: 503 });
    console.error("arquitetos (atualizar):", err);
    return NextResponse.json({ error: "Não deu para atualizar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
