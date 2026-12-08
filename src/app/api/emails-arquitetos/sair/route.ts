/**
 * "Sair da lista" dos e-mails já enviados. Desde 07/12/2026 o GET leva (302)
 * para a página /sair, passo a passo, com o mesmo e e t (a página confere o
 * link). O POST continua como era: confirma a saída e atende o botão
 * "Cancelar inscrição" do Gmail e da Apple (List-Unsubscribe-Post, RFC 8058).
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { confere, deB64url, normalizaEmail } from "@/lib/emails-arquitetos/links.ts";
import { pagina, escapaHtml } from "@/lib/emails-arquitetos/paginas.ts";

function emailDoLink(req: NextRequest): string | null {
  const segredo = process.env.CRON_SECRET;
  const e = deB64url(req.nextUrl.searchParams.get("e") ?? "");
  if (!segredo || !e) return null;
  const email = normalizaEmail(e);
  return confere(segredo, req.nextUrl.searchParams.get("t"), "sair", email) ? email : null;
}

export function GET(req: NextRequest) {
  // Leitores de link (antivírus, pré-visualização) só seguem o redirecionamento: ninguém sai por um GET.
  const destino = new URL("/sair", req.nextUrl.origin);
  for (const k of ["e", "t"]) {
    const v = req.nextUrl.searchParams.get(k);
    if (v) destino.searchParams.set(k, v);
  }
  return NextResponse.redirect(destino, 302);
}

export async function POST(req: NextRequest) {
  const email = emailDoLink(req);
  if (!email) return pagina("Link inválido", "<h1>Link inválido</h1>", 404);
  const umClique = req.headers.get("content-type")?.includes("form") && (await req.clone().text()).includes("List-Unsubscribe=One-Click");
  await supabaseAdmin()
    .from("arq_email_descadastros")
    .upsert({ email, origem: umClique ? "botao_do_provedor" : "link" }, { onConflict: "email", ignoreDuplicates: true });
  return pagina(
    "Pronto",
    `<h1>Pronto, você saiu da lista.</h1><p>Não vamos mais mandar estes e-mails para ${escapaHtml(email)}. Se um dia quiser voltar, é só responder qualquer e-mail nosso.</p>`,
  );
}
