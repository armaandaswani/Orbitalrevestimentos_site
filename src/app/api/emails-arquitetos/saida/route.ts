/**
 * API da página /sair (o passo a passo do "Sair da lista").
 * POST JSON { e, t, acao: "sair" | "mensal" | "voltar", respostas }.
 * Cada pedido confere de novo o link assinado (e + t) e as respostas contra as
 * opções da página (src/lib/emails-arquitetos/saida.ts).
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { ACOES, validaRespostas, type AcaoSaida } from "@/lib/emails-arquitetos/saida.ts";
import { emailDoLinkSair, gravaSaida } from "@/lib/emails-arquitetos/saida-servidor.ts";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!corpo || typeof corpo !== "object") return NextResponse.json({ erro: "pedido inválido" }, { status: 400 });

  const email = emailDoLinkSair(typeof corpo.e === "string" ? corpo.e : null, typeof corpo.t === "string" ? corpo.t : null);
  if (!email) return NextResponse.json({ erro: "link inválido" }, { status: 401 });

  const acao = corpo.acao;
  if (typeof acao !== "string" || !(ACOES as readonly string[]).includes(acao)) {
    return NextResponse.json({ erro: "ação inválida" }, { status: 400 });
  }
  const v = validaRespostas(corpo.respostas);
  if (!v.ok) return NextResponse.json({ erro: v.erro }, { status: 400 });

  const r = await gravaSaida(supabaseAdmin(), acao as AcaoSaida, email, v.respostas);
  if (!r.ok) {
    if (r.status >= 500) console.error("[emails-arquitetos/saida]", acao, r.erro);
    return NextResponse.json({ erro: r.erro }, { status: r.status });
  }
  return NextResponse.json({ ok: true });
}
