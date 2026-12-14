import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { conhecidos, gravarDias, lerFichasChaves, registrarSemFicha, varrerQuemGanhouFicha } from "@/lib/arquitetos/sem-ficha";

/**
 * Etapas 2 e 3 da aba Arquitetos no portal dos representantes (dono, 13/12/2026):
 * a VM da Ste manda, de hora em hora, quantas mensagens houve por dia em cada
 * conversa com um arquiteto no WhatsApp e no Direct do Instagram, e os
 * comentários dele nos posts. Só contagens, horas e o tipo do comentário;
 * nenhum texto sai da VM.
 * Desde 14/12/2026: o dia de quem não está em ficha nenhuma fica guardado em
 * arquiteto_sem_ficha (migração 100) e aparece no topo da aba para alguém
 * ligar a uma ficha, criar a ficha ou marcar "Não é arquiteto".
 *
 * Auth: Authorization: Bearer <ATENDENTE_API_TOKEN> (o mesmo de /api/atendente/lead).
 *   GET  → { telefones: ["91234567", …], instagrams: ["fulana.arq", …] }  das fichas ativas, todos os @ de cada uma (a VM filtra por eles)
 *   POST { dias: [{ canal?: "whatsapp" | "instagram", telefone | instagram, dia: "AAAA-MM-DD", ultima_em, cliente, ste, equipe, link? }],
 *          comentarios?: [{ instagram, id, em, tipo }] }
 *        → { recebidos, gravados, sem_ficha, invalidos, fichas, aguardando, ganharam_ficha }
 * Idempotente: um dia é um registro só (origem wa:<tel8>:<dia> ou ig:<@>:<dia>; comentário igc:<id>).
 */

export const dynamic = "force-dynamic";
const MAX_DIAS = 5000;

function authorized(req: NextRequest): boolean {
  const token = process.env.ATENDENTE_API_TOKEN;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !given || token.length !== given.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(given));
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { erro, lista } = await lerFichasChaves(supabaseAdmin());
  if (erro) return NextResponse.json({ error: erro }, { status: 500 });
  const { telefones, instagrams } = conhecidos(lista);
  return NextResponse.json({ telefones: [...telefones].sort(), instagrams: [...instagrams].sort() });
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { dias?: unknown; comentarios?: unknown } | null;
  const comentarios = Array.isArray(body?.comentarios) ? body.comentarios : [];
  if (!body || !Array.isArray(body.dias)) return NextResponse.json({ error: "Envie { dias: [...] }." }, { status: 400 });
  if (body.dias.length + comentarios.length > MAX_DIAS) return NextResponse.json({ error: `No máximo ${MAX_DIAS} itens por envio.` }, { status: 413 });

  const db = supabaseAdmin();
  const { erro, lista } = await lerFichasChaves(db);
  if (erro) return NextResponse.json({ error: erro }, { status: 500 });
  try {
    const r = await gravarDias(db, lista, body.dias, comentarios);
    const ganharam = await varrerQuemGanhouFicha(db, lista);
    const aguardando = await registrarSemFicha(db, body.dias, lista);
    return NextResponse.json({ recebidos: body.dias.length + comentarios.length, gravados: r.gravados, sem_ficha: r.semFicha, invalidos: r.invalidos, fichas: r.fichas, aguardando, ganharam_ficha: ganharam });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "erro" }, { status: 500 });
  }
}
