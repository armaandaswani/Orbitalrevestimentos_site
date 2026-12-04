/**
 * Webhook da Resend (email.bounced, email.complained).
 *
 * - Bounce permanente: o endereço vai para arq_email_devolvidos (sai da
 *   lista). Na base de aniversários, troca sozinho pelo próximo e-mail anotado
 *   na observação cujo domínio recebe correio; sem alternativa, esvazia o
 *   e-mail e marca "CORRIGIR E-MAIL". Contato sem aniversário só sai.
 * - Reclamação de spam: descadastro, como o link "sair".
 * Assinatura conferida com RESEND_WEBHOOK_SECRET.
 */
import { NextRequest, NextResponse } from "next/server";
import { promises as dns } from "node:dns";
import { supabaseAdmin } from "@/lib/supabase";
import { getResend } from "@/lib/resend";
import { alternativas, notaDevolvido } from "@/lib/emails-arquitetos/devolvidos.ts";
import { hojeEmManaus } from "@/lib/emails-arquitetos/calendario.ts";

/** ilike sem curinga: "_" e "%" são comuns em e-mail. */
const exato = (email: string) => email.replace(/[\\%_]/g, (c) => `\\${c}`);

async function recebeCorreio(email: string): Promise<boolean> {
  try {
    return (await dns.resolveMx(email.split("@")[1])).length > 0;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const segredo = process.env.RESEND_WEBHOOK_SECRET;
  if (!segredo) return NextResponse.json({ error: "RESEND_WEBHOOK_SECRET ausente" }, { status: 500 });
  const corpo = await req.text();
  let evento;
  try {
    evento = getResend().webhooks.verify({
      payload: corpo,
      headers: {
        id: req.headers.get("svix-id") ?? "",
        timestamp: req.headers.get("svix-timestamp") ?? "",
        signature: req.headers.get("svix-signature") ?? "",
      },
      webhookSecret: segredo,
    });
  } catch {
    return NextResponse.json({ error: "assinatura inválida" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const enderecos = "to" in evento.data && Array.isArray(evento.data.to) ? evento.data.to.map((e: string) => e.toLowerCase()) : [];

  if (evento.type === "email.complained") {
    await db.from("arq_email_descadastros").upsert(enderecos.map((email: string) => ({ email, origem: "reclamacao" })), { onConflict: "email" });
    return NextResponse.json({ ok: true, descadastrados: enderecos.length });
  }
  if (evento.type !== "email.bounced") return NextResponse.json({ ok: true, ignorado: evento.type });
  const bounce = evento.data.bounce;
  if (bounce?.type && !/permanent|hard/i.test(bounce.type)) return NextResponse.json({ ok: true, ignorado: `bounce ${bounce.type}` });

  const hoje = hojeEmManaus();
  const { data: jaDevolvidos } = await db.from("arq_email_devolvidos").select("email");
  const devolvidos = new Set((jaDevolvidos ?? []).map((d: { email: string }) => d.email.toLowerCase()));
  const resultado: Record<string, string> = {};

  for (const morto of enderecos) {
    devolvidos.add(morto);
    const motivo = bounce?.subType || bounce?.message || "";
    const { data: pessoas } = await db.from("aniversarios").select("ref, email, observacoes").ilike("email", exato(morto));
    let ref: string | null = null;
    let novo: string | null = null;
    for (const p of (pessoas ?? []) as { ref: string; email: string; observacoes: string | null }[]) {
      ref = p.ref;
      novo = null;
      for (const alt of alternativas(p.observacoes, morto, devolvidos)) {
        if (await recebeCorreio(alt)) {
          novo = alt;
          break;
        }
      }
      const nota = notaDevolvido(morto, motivo, hoje, novo);
      await db
        .from("aniversarios")
        .update({ email: novo, observacoes: p.observacoes ? `${p.observacoes} · ${nota}` : nota, updated_at: new Date().toISOString() })
        .eq("ref", p.ref);
    }
    await db.from("arq_email_contatos").delete().ilike("email", exato(morto));
    await db.from("arq_email_devolvidos").upsert({ email: morto, motivo, ref, trocado_por: novo }, { onConflict: "email" });
    resultado[morto] = novo ? `trocado por ${novo}` : ref ? "corrigir" : "removido";
  }
  return NextResponse.json({ ok: true, resultado });
}
