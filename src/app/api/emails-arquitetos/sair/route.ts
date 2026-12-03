/**
 * "Sair da lista". GET mostra a confirmação (leitores de link não tiram
 * ninguém da lista); POST confirma. O POST também atende o botão "Cancelar
 * inscrição" do Gmail e da Apple (List-Unsubscribe-Post, RFC 8058).
 */
import { NextRequest } from "next/server";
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

export async function GET(req: NextRequest) {
  const email = emailDoLink(req);
  if (!email) return pagina("Link inválido", "<h1>Link inválido</h1><p>Responda o e-mail com “sair” que a gente tira você da lista.</p>", 404);
  return pagina(
    "Sair da lista",
    `<h1>Quer mesmo sair da lista?</h1>
     <p>Você deixa de receber os e-mails da Orbital para arquitetos e profissionais em <strong>${escapaHtml(email)}</strong>.</p>
     <form method="post"><button>Sim, quero sair</button></form>`,
  );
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
