/**
 * Botão "Testar a página Sair" do admin (dono, 08/12/2026): abre a página /sair
 * de verdade com um endereço de teste, que não é de ninguém e não recebe e-mail.
 * Só com a sessão do admin. As respostas do teste caem nas mesmas tabelas;
 * apagar depois em arq_email_saidas e arq_email_descadastros.
 */
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { linkSair } from "@/lib/emails-arquitetos/links.ts";

export const dynamic = "force-dynamic";

const EMAIL_TESTE_SAIR = "teste-sair@orbitalrevestimentos.com.br";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const segredo = process.env.CRON_SECRET;
  if (!segredo) return NextResponse.json({ error: "CRON_SECRET não configurado" }, { status: 500 });
  return NextResponse.redirect(linkSair(segredo, EMAIL_TESTE_SAIR), { headers: { "Cache-Control": "no-store" } });
}
