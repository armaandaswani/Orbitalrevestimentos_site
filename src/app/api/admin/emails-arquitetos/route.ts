import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { nomeDoMes } from "@/lib/emails-arquitetos/calendario.ts";

/**
 * Card da aba Campanhas: os meses dos e-mails aos arquitetos, cada um com o
 * link da página de revisão (ver, aprovar e tirar e-mails da fila).
 */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabaseAdmin()
    .from("arq_email_meses")
    .select("mes, token, aprovado_em")
    .order("mes", { ascending: false })
    .limit(3);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const meses = (data ?? []).map((m: { mes: string; token: string; aprovado_em: string | null }) => ({
    mes: m.mes,
    nome: nomeDoMes(m.mes),
    aprovado: !!m.aprovado_em,
    link: `/api/emails-arquitetos/mes?m=${m.mes}&t=${m.token}`,
  }));
  return NextResponse.json({ meses });
}
