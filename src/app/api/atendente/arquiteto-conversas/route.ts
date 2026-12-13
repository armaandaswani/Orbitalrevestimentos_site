import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { lerTudo, atualizarResumo } from "@/lib/arquitetos/servidor";
import { chaveTelefone } from "@/lib/arquitetos/identidade";
import { arrobasDaFicha, eventosDoLote, fichasPorInstagram, fichasPorTelefone } from "@/lib/arquitetos/conversas";
import type { Evento } from "@/lib/arquitetos/eventos";

/**
 * Etapas 2 e 3 da aba Arquitetos no portal dos representantes (dono, 13/12/2026):
 * a VM da Ste manda, de hora em hora, quantas mensagens houve por dia em cada
 * conversa com um arquiteto no WhatsApp e no Direct do Instagram, e os
 * comentários dele nos posts. Só contagens, horas e o tipo do comentário;
 * nenhum texto sai da VM.
 *
 * Auth: Authorization: Bearer <ATENDENTE_API_TOKEN> (o mesmo de /api/atendente/lead).
 *   GET  → { telefones: ["91234567", …], instagrams: ["fulana.arq", …] }  das fichas ativas, todos os @ de cada uma (a VM filtra por eles)
 *   POST { dias: [{ canal?: "whatsapp" | "instagram", telefone | instagram, dia: "AAAA-MM-DD", ultima_em, cliente, ste, equipe, link? }],
 *          comentarios?: [{ instagram, id, em, tipo }] }
 *        → { recebidos, gravados, sem_ficha, invalidos, fichas }
 * Idempotente: um dia é um registro só (origem wa:<tel8>:<dia> ou ig:<@>:<dia>; comentário igc:<id>).
 */

export const dynamic = "force-dynamic";
const MAX_DIAS = 5000;
const COLUNAS = "arquiteto_id, origem, tipo, canal, ocorrido_em, resumo, link, autor, fonte, conta_contato, interesse";

function authorized(req: NextRequest): boolean {
  const token = process.env.ATENDENTE_API_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !given || token.length !== given.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(given));
}

type Ficha = { id: string; whatsapp: string | null; telefones: string[] | null; instagram: string | null; instagrams: string[] | null };

async function fichas() {
  const db = supabaseAdmin();
  const r = await lerTudo<Ficha>(db, "arquitetos", "id, whatsapp, telefones, instagram, instagrams", ["id"], (q) => q.eq("ativo", true));
  if (r.error && isMissingTable(r.error)) return { db, erro: "Rode a migração 097 (arquitetos) no Supabase.", lista: [] as Ficha[] };
  if (r.error) return { db, erro: r.error.message, lista: [] as Ficha[] };
  return { db, erro: null, lista: r.data };
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { erro, lista } = await fichas();
  if (erro) return NextResponse.json({ error: erro }, { status: 500 });
  const tel = new Set<string>(), ig = new Set<string>();
  for (const f of lista) {
    for (const t of [f.whatsapp, ...(f.telefones ?? [])]) { const k = chaveTelefone(t); if (k) tel.add(k); }
    for (const h of arrobasDaFicha(f)) ig.add(h);
  }
  return NextResponse.json({ telefones: [...tel].sort(), instagrams: [...ig].sort() });
}

const igual = (a: Evento, b: Evento) =>
  (["arquiteto_id", "tipo", "canal", "resumo", "link", "autor", "fonte", "conta_contato", "interesse"] as const).every((k) => (a[k] ?? null) === (b[k] ?? null)) &&
  Date.parse(a.ocorrido_em) === Date.parse(b.ocorrido_em);

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { dias?: unknown; comentarios?: unknown } | null;
  const comentarios = Array.isArray(body?.comentarios) ? body.comentarios : [];
  if (!body || !Array.isArray(body.dias)) return NextResponse.json({ error: "Envie { dias: [...] }." }, { status: 400 });
  if (body.dias.length + comentarios.length > MAX_DIAS) return NextResponse.json({ error: `No máximo ${MAX_DIAS} itens por envio.` }, { status: 413 });

  const { db, erro, lista } = await fichas();
  if (erro) return NextResponse.json({ error: erro }, { status: 500 });
  const { eventos, invalidos, semFicha } = eventosDoLote(body.dias, fichasPorTelefone(lista), fichasPorInstagram(lista), comentarios);

  // Só grava o que mudou desde o último envio.
  const ja = new Map<string, Evento>();
  for (let i = 0; i < eventos.length; i += 100) {
    const origens = eventos.slice(i, i + 100).map((e) => e.origem);
    const { data, error } = await db.from("arquiteto_eventos").select(COLUNAS).in("origem", origens);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    for (const e of (data ?? []) as Evento[]) ja.set(e.origem, e);
  }
  const mudou = eventos.filter((e) => { const x = ja.get(e.origem); return !x || !igual(x, e); });
  for (let i = 0; i < mudou.length; i += 500) {
    const { error } = await db.from("arquiteto_eventos").upsert(mudou.slice(i, i + 500), { onConflict: "origem" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const tocadas = [...new Set(mudou.map((e) => e.arquiteto_id))];
  for (const id of tocadas) await atualizarResumo(db, id);

  return NextResponse.json({ recebidos: body.dias.length + comentarios.length, gravados: mudou.length, sem_ficha: semFicha, invalidos, fichas: tocadas.length });
}
