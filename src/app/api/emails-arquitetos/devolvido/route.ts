/**
 * Webhook transacional do Brevo para os e-mails aos arquitetos (campanha no
 * Brevo desde 04/12/2026). Eventos: hard_bounce, invalid_email, spam,
 * unsubscribed; o resto é ignorado. O Brevo manda um evento ou uma lista.
 *
 * - Endereço morto (hard_bounce, invalid_email): vai para arq_email_devolvidos
 *   (sai da lista). Na base de aniversários, troca sozinho pelo próximo e-mail
 *   anotado na observação cujo domínio recebe correio; sem alternativa,
 *   esvazia o e-mail e marca "CORRIGIR E-MAIL". Contato sem aniversário só sai.
 * - Spam ou descadastro no Brevo: descadastro, como o link "sair".
 *
 * Autenticação: o webhook é criado com auth bearer (BREVO_WEBHOOK_TOKEN),
 * conforme developers.brevo.com/docs/secured-webhooks.
 */
import { NextRequest, NextResponse } from "next/server";
import { promises as dns } from "node:dns";
import { supabaseAdmin } from "@/lib/supabase";
import { alternativas, notaDevolvido } from "@/lib/emails-arquitetos/devolvidos.ts";
import { hojeEmManaus } from "@/lib/emails-arquitetos/calendario.ts";
import { acaoDoEvento, eventosDoCorpo, tokenConfere } from "@/lib/emails-arquitetos/brevo.ts";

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
  const token = process.env.BREVO_WEBHOOK_TOKEN;
  if (!token) return NextResponse.json({ error: "BREVO_WEBHOOK_TOKEN ausente" }, { status: 500 });
  if (!tokenConfere(req.headers.get("authorization"), token)) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ error: "corpo inválido" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const eventos = eventosDoCorpo(corpo);
  const resultado: Record<string, string> = {};

  const descadastrar = eventos.filter((e) => acaoDoEvento(e) === "descadastro").map((e) => e.email!.toLowerCase());
  if (descadastrar.length) {
    await db.from("arq_email_descadastros").upsert([...new Set(descadastrar)].map((email) => ({ email, origem: "reclamacao" })), { onConflict: "email" });
    for (const e of descadastrar) resultado[e] = "descadastrado";
  }

  const mortos = eventos.filter((e) => acaoDoEvento(e) === "devolvido");
  if (!mortos.length) return NextResponse.json({ ok: true, resultado, ignorados: eventos.length - descadastrar.length });

  const hoje = hojeEmManaus();
  const { data: jaDevolvidos } = await db.from("arq_email_devolvidos").select("email");
  const devolvidos = new Set((jaDevolvidos ?? []).map((d: { email: string }) => d.email.toLowerCase()));

  for (const ev of mortos) {
    const morto = ev.email!.toLowerCase();
    if (resultado[morto]) continue;
    devolvidos.add(morto);
    const motivo = ev.reason || ev.event || "";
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
