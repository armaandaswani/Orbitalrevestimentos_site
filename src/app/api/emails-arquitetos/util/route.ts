/** "Este e-mail foi útil para você?": grava o voto (o último vale) e agradece. */
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { confere, deB64url, normalizaEmail } from "@/lib/emails-arquitetos/links.ts";
import { pagina } from "@/lib/emails-arquitetos/paginas.ts";

export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  const p = req.nextUrl.searchParams;
  const filaId = p.get("f") ?? "";
  const e = deB64url(p.get("e") ?? "");
  const email = e ? normalizaEmail(e) : "";
  if (!segredo || !filaId || !email || !confere(segredo, p.get("t"), "util", filaId, email)) {
    return pagina("Obrigado", "<h1>Obrigado!</h1>");
  }
  const util = p.get("v") === "1";
  await supabaseAdmin().from("arq_email_votos").upsert({ fila_id: filaId, email, util, created_at: new Date().toISOString() }, { onConflict: "fila_id,email" });
  return pagina(
    "Obrigado",
    util
      ? `<h1>Obrigado! 😊</h1><p>Que bom que foi útil. Se quiser ver as amostras de perto, a gente leva até o seu escritório.</p><p><a class="botao" href="https://orbitalrevestimentos.com.br/?contato&utm_source=email&utm_medium=arquitetos&utm_campaign=util">Agendar a visita</a></p>`
      : `<h1>Obrigado pela sinceridade.</h1><p>Isso nos ajuda a escrever e-mails melhores. Se quiser contar o que gostaria de receber, é só responder o e-mail.</p>`,
  );
}
