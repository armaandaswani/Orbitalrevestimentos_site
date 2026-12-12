/**
 * POST /api/representante/arquitetos/[id]/contato — o representante registra
 * uma conversa que o sistema não vê (mensagem do celular dele, ligação,
 * encontro) ou só uma anotação. Mensagem, ligação e encontro zeram o "sem
 * contato há N dias"; anotação não. Autor = quem está logado (cookie).
 * Body: { tipo: "mensagem" | "ligacao" | "encontro" | "anotacao", resumo?: string, quando?: ISO }
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { quemPede, UUID } from "@/lib/arquitetos/acesso";
import { atualizarResumo } from "@/lib/arquitetos/servidor.ts";

export const dynamic = "force-dynamic";

const TIPOS: Record<string, { canal: string | null; contato: boolean }> = {
  mensagem: { canal: "whatsapp", contato: true },
  ligacao: { canal: "telefone", contato: true },
  encontro: { canal: "presencial", contato: true },
  anotacao: { canal: null, contato: false },
};
const DIA = 86_400_000;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const def = body && typeof body.tipo === "string" ? TIPOS[body.tipo] : undefined;
  if (!body || !def) return NextResponse.json({ error: "Escolha o que aconteceu." }, { status: 400 });
  const resumo = typeof body.resumo === "string" ? body.resumo.trim().slice(0, 500) : "";
  if (body.tipo === "anotacao" && !resumo) return NextResponse.json({ error: "Escreva a anotação." }, { status: 400 });
  const agora = Date.now();
  let quando = agora;
  if (typeof body.quando === "string" && body.quando) {
    const t = Date.parse(body.quando);
    if (!Number.isFinite(t) || t > agora + 5 * 60_000 || t < agora - 365 * DIA) {
      return NextResponse.json({ error: "Data fora do esperado." }, { status: 400 });
    }
    quando = t;
  }

  const { data: a, error } = await db.from("arquitetos").select("id").eq("id", id).maybeSingle();
  if (error && isMissingTable(error)) return NextResponse.json({ error: "A aba Arquitetos ainda está sendo preparada. Volte daqui a pouco 🛠️" }, { status: 503 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!a) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });

  const evento = {
    arquiteto_id: id, origem: `portal:${crypto.randomUUID()}`, fonte: "portal", tipo: body.tipo as string, canal: def.canal,
    ocorrido_em: new Date(quando).toISOString(), resumo: resumo || null, link: null, autor: quem.nome,
    conta_contato: def.contato, interesse: false,
  };
  const { data, error: e2 } = await db.from("arquiteto_eventos").insert(evento).select("id, tipo, canal, ocorrido_em, resumo, link, autor, fonte, conta_contato, interesse").single();
  if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
  await atualizarResumo(db, id);
  const { data: depois } = await db.from("arquitetos").select("ultimo_contato_em, ultimo_contato_tipo, ultimo_contato_resumo").eq("id", id).maybeSingle();
  return NextResponse.json({ evento: data, resumo: depois }, { status: 201 });
}
