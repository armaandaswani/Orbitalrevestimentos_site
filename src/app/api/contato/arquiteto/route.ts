import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { confere, deB64url, normalizaEmail } from "@/lib/emails-arquitetos/links.ts";

/**
 * GET /api/contato/arquiteto?a=…&k=… — quem tocou em "Receber as amostras" no
 * e-mail aos arquitetos (dono, 09/12/2026). Confere a assinatura do link e
 * devolve o nome da base, para o pré-contato abrir com o nome preenchido.
 * Link sem assinatura válida: 404, e o formulário pede o nome.
 */
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  const bruto = deB64url(req.nextUrl.searchParams.get("a") ?? "");
  if (!segredo || !bruto) return NextResponse.json({}, { status: 404 });
  const email = normalizaEmail(bruto);
  if (!confere(segredo, req.nextUrl.searchParams.get("k"), "amostras", email)) return NextResponse.json({}, { status: 404 });
  const { data } = await supabaseAdmin().from("arq_email_contatos").select("nome").eq("email", email).maybeSingle();
  const nome = typeof data?.nome === "string" ? data.nome.trim().slice(0, 80) : "";
  return NextResponse.json({ email, nome }, { headers: { "Cache-Control": "no-store" } });
}
