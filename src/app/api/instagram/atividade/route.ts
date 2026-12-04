/**
 * Checagem do Instagram ativo antes de qualquer aniversário (dono, 04/12/2026).
 *
 * GET  ?dias=N (1–60, padrão 35): profissionais com @ e aniversário nos próximos
 *      N dias cuja checagem falta ou tem mais de 20 dias. A tarefa do Mac abre
 *      cada perfil no Chrome da @orbitalrevestimentos e devolve o que viu.
 * POST { ref, existe, privado?, storyNoAr?, ultimoPost? (AAAA-MM-DD, sem post fixado), semPosts? }
 *      grava ig_status (regra em statusInstagram: parado = sem post há mais de 4 meses).
 *
 * Só checa perto do aniversário: gasta token por pessoa só quando importa.
 * Autorização: o token do Instagram da @orbitalrevestimentos, como /api/instagram/aniversariantes.
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { contaDoToken, tokenDoPedido } from "@/lib/instagram-agenda";
import { hojeEmManaus, proximosDias, statusInstagram } from "@/lib/aniversarios";

export const dynamic = "force-dynamic";

const VALIDADE_DIAS = 20;

export async function GET(req: NextRequest) {
  if (!(await contaDoToken(tokenDoPedido(req)))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const pedido = Number(req.nextUrl.searchParams.get("dias"));
  const dias = Number.isInteger(pedido) && pedido > 0 ? Math.min(pedido, 60) : 35;
  const hoje = hojeEmManaus();
  const datas = [{ dia: hoje.dia, mes: hoje.mes }, ...proximosDias(hoje, dias)];
  const ordem = (d: { dia: number; mes: number }) => datas.findIndex((x) => x.dia === d.dia && x.mes === d.mes);

  const { data, error } = await supabaseAdmin()
    .from("aniversarios")
    .select("ref, nome, instagram, dia, mes, ig_status, ig_ultimo_post, ig_checado_em")
    .eq("ativo", true)
    .not("instagram", "is", null)
    .in("mes", [...new Set(datas.map((d) => d.mes))]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const vence = Date.now() - VALIDADE_DIAS * 86400e3;
  type Linha = { ref: string; nome: string; instagram: string; dia: number; mes: number; ig_status: string | null; ig_ultimo_post: string | null; ig_checado_em: string | null };
  const pendentes = ((data ?? []) as Linha[])
    .filter((p) => String(p.instagram).trim() && ordem(p) >= 0)
    .filter((p) => !p.ig_checado_em || Date.parse(p.ig_checado_em) < vence)
    .sort((a, b) => ordem(a) - ordem(b))
    .map((p) => ({
      ref: p.ref,
      nome: p.nome,
      instagram: String(p.instagram).replace(/^@/, "").trim(),
      aniversario: `${String(p.dia).padStart(2, "0")}/${String(p.mes).padStart(2, "0")}`,
      status_anterior: p.ig_status,
      checado_em: p.ig_checado_em,
    }));
  return NextResponse.json({ dias, pendentes });
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(req: NextRequest) {
  if (!(await contaDoToken(tokenDoPedido(req)))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let b: { ref?: unknown; existe?: unknown; privado?: unknown; storyNoAr?: unknown; ultimoPost?: unknown; semPosts?: unknown };
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "corpo inválido" }, { status: 400 });
  }
  if (typeof b.ref !== "string" || typeof b.existe !== "boolean") return NextResponse.json({ error: "ref (texto) e existe (true/false) são obrigatórios" }, { status: 400 });
  const ultimoPost = typeof b.ultimoPost === "string" && DATA.test(b.ultimoPost) ? b.ultimoPost : null;
  if (b.ultimoPost != null && !ultimoPost) return NextResponse.json({ error: "ultimoPost em AAAA-MM-DD" }, { status: 400 });
  const status = statusInstagram({ existe: b.existe, privado: b.privado === true, storyNoAr: b.storyNoAr === true, ultimoPost, semPosts: b.semPosts === true });
  if (!status) return NextResponse.json({ error: "checagem incompleta: mande ultimoPost (AAAA-MM-DD), semPosts, privado ou storyNoAr; nada foi gravado" }, { status: 400 });

  const { data, error } = await supabaseAdmin()
    .from("aniversarios")
    .update({ ig_status: status, ig_ultimo_post: ultimoPost, ig_checado_em: new Date().toISOString() })
    .eq("ref", b.ref)
    .select("ref, nome");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: `ref ${b.ref} não encontrado` }, { status: 404 });
  return NextResponse.json({ ref: b.ref, nome: data[0].nome, status });
}
