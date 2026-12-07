/**
 * CSV de acompanhamento dos e-mails aos arquitetos, lido pela planilha do dono
 * com =IMPORTDATA(...) (dono, 07/12/2026). Só com o token EMAILS_ARQ_PLANILHA_TOKEN.
 */
import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { JORNADA } from "@/lib/emails-arquitetos/jornada.ts";
import { assuntoDe } from "@/lib/emails-arquitetos/render.ts";
import { destinatarios } from "@/lib/emails-arquitetos/servidor.ts";
import { montaPlanilha, paraCsv, type EnvioPlanilha, type ItemPlanilha } from "@/lib/emails-arquitetos/planilha.ts";

export const dynamic = "force-dynamic";

function tokenOk(t: string | null): boolean {
  const certo = process.env.EMAILS_ARQ_PLANILHA_TOKEN;
  if (!certo || !t) return false;
  const a = Buffer.from(t);
  const b = Buffer.from(certo);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!tokenOk(req.nextUrl.searchParams.get("t"))) return new Response("Link inválido\n", { status: 404 });
  const db = supabaseAdmin();

  const { data: itens, error: eI } = await db.from("arq_email_fila").select("id, slug, assunto, status, enviados").order("envio_em");
  if (eI) return new Response(`erro: ${eI.message}\n`, { status: 500 });

  // O Supabase devolve no máximo 1000 linhas por pedido: lê em páginas.
  const envios: EnvioPlanilha[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db
      .from("arq_email_envios")
      .select("fila_id, email, nome, status, enviado_em, aberto_em, clicou_em")
      .order("fila_id")
      .order("email")
      .range(de, de + 999);
    if (error) return new Response(`erro: ${error.message}\n`, { status: 500 });
    envios.push(...((data ?? []) as EnvioPlanilha[]));
    if (!data || data.length < 1000) break;
  }

  const [sairam, devolvidos, lista] = await Promise.all([
    db.from("arq_email_descadastros").select("email"),
    db.from("arq_email_devolvidos").select("email"),
    destinatarios(db),
  ]);
  const conjunto = (r: { data: { email: string }[] | null }) => new Set((r.data ?? []).map((x) => x.email.toLowerCase()));

  const tabela = montaPlanilha(
    JORNADA.map((j) => ({ slug: j.slug, ordem: j.ordem, assunto: assuntoDe(j) })),
    (itens ?? []) as ItemPlanilha[],
    envios,
    conjunto(sairam),
    conjunto(devolvidos),
    lista.length,
  );
  return new Response(paraCsv(tabela), { headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" } });
}
