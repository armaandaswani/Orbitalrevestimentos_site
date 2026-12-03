/** Prévia de um e-mail da fila, como o arquiteto vai ver (link da revisão do mês). */
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { lerMes } from "@/lib/emails-arquitetos/servidor.ts";
import { personaliza } from "@/lib/emails-arquitetos/render.ts";
import { pagina } from "@/lib/emails-arquitetos/paginas.ts";

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const t = req.nextUrl.searchParams.get("t");
  const db = supabaseAdmin();
  const { data: item } = id ? await db.from("arq_email_fila").select("mes, html").eq("id", id).maybeSingle() : { data: null };
  const mes = item ? await lerMes(db, item.mes) : null;
  if (!item || !mes || mes.token !== t) return pagina("Link inválido", "<h1>Link inválido</h1>", 404);
  const html = personaliza(item.html, "Ana Souza", { sair: "#", utilSim: "#", utilNao: "#" });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
