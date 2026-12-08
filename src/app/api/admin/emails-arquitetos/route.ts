import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { contaEnvios } from "@/lib/emails-arquitetos/servidor.ts";
import { JORNADA } from "@/lib/emails-arquitetos/jornada.ts";
import { assuntoDe } from "@/lib/emails-arquitetos/render.ts";
import { montaPainel, type FilaPainel, type MesMontado } from "@/lib/emails-arquitetos/painel.ts";

export const dynamic = "force-dynamic";

/**
 * Aba Campanhas: os e-mails aos arquitetos por mês (data em que começam a
 * sair), com quantos já receberam, e a previsão do mês seguinte. Aprovar e
 * tirar da fila continuam na página de cada mês.
 */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const [{ data: meses, error: e1 }, { data: fila, error: e2 }] = await Promise.all([
    db.from("arq_email_meses").select("mes, token, aprovado_em").order("mes"),
    db.from("arq_email_fila").select("id, mes, slug, envio_em, assunto, preview, status").order("envio_em"),
  ]);
  if (e1 || e2) return NextResponse.json({ error: (e1 ?? e2)!.message }, { status: 500 });
  const linhas = (fila ?? []) as FilaPainel[];
  await Promise.all(
    linhas
      .filter((i) => ["enviando", "enviado", "falhou"].includes(i.status))
      .map(async (i) => Object.assign(i, await contaEnvios(db, i.id))),
  );
  return NextResponse.json({ meses: montaPainel(linhas, (meses ?? []) as MesMontado[], JORNADA, assuntoDe) });
}
