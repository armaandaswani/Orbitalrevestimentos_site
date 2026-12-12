/**
 * Cron da aba Arquitetos (vercel.json: aos 20 min de cada hora, das 11h às 23h
 * UTC = 7h às 19h em Manaus; 20 min depois do cron dos e-mails, que traz quem
 * abriu e clicou). Junta as bases que já existem em uma ficha por arquiteto e
 * a linha do tempo dele. Sem IA; rodar de novo não duplica nada.
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { consolidar, MigracaoPendente } from "@/lib/arquitetos/servidor.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return NextResponse.json({ error: "CRON_SECRET ausente" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await consolidar(supabaseAdmin(), "cron"));
  } catch (err) {
    if (err instanceof MigracaoPendente) return NextResponse.json({ pulou: "migração 097 pendente" });
    console.error("arquitetos (cron):", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
