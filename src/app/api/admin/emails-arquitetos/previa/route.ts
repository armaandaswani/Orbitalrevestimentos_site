/** Prévia de um e-mail da jornada que ainda não entrou na fila (previsão do mês na aba Campanhas). */
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { emailPorSlug } from "@/lib/emails-arquitetos/jornada.ts";
import { renderEmail, personaliza } from "@/lib/emails-arquitetos/render.ts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const e = emailPorSlug(req.nextUrl.searchParams.get("slug") ?? "");
  if (!e) return NextResponse.json({ error: "E-mail não encontrado" }, { status: 404 });
  const html = personaliza(renderEmail(e), "Ana Souza", { sair: "#", utilSim: "#", utilNao: "#" });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
