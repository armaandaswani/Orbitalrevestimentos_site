/**
 * /api/representante/arquitetos/sem-ficha — quem conversou com a Ste (Direct
 * ou WhatsApp), foi marcado como arquiteto e ainda não tem ficha (dono,
 * 14/12/2026). Admin e representantes ativos veem e resolvem.
 *   GET  → { pendentes: [{ chave, canal, contato, dias, mensagens, ultima_em, respondido }] }
 *   POST { chave, acao: "ligar" | "criar" | "ignorar", arquiteto_id?, nome?, escritorio? }
 *        → { ok, arquiteto_id, mensagem }
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { quemPede } from "@/lib/arquitetos/acesso";
import { MigracaoPendente } from "@/lib/arquitetos/servidor.ts";
import { listarSemFicha, resolverSemFicha, type Pedido } from "@/lib/arquitetos/sem-ficha.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ pendentes: await listarSemFicha(db) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("arquitetos (sem ficha):", err);
    return NextResponse.json({ pendentes: [] });
  }
}

export async function POST(req: NextRequest) {
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Pedido | null;
  if (!body) return NextResponse.json({ error: "Pedido incompleto." }, { status: 400 });
  try {
    const r = await resolverSemFicha(db, quem, body);
    if (!r.ok) return NextResponse.json({ error: r.erro }, { status: r.status });
    return NextResponse.json(r);
  } catch (err) {
    if (err instanceof MigracaoPendente) return NextResponse.json({ error: "A aba Arquitetos ainda está sendo preparada. Volte daqui a pouco 🛠️" }, { status: 503 });
    console.error("arquitetos (resolver sem ficha):", err);
    return NextResponse.json({ error: "Não deu certo agora. Tente de novo em instantes." }, { status: 500 });
  }
}
