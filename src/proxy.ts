import { NextResponse, type NextRequest } from "next/server";

/**
 * /sair?e=…&t=… (link "Sair da lista" dos e-mails aos arquitetos): o e-mail da
 * pessoa vem no endereço, em base64. Antes de a página carregar o Google
 * Analytics, o Pixel da Meta e o Vercel Analytics (layout.tsx), o link vira um
 * cookie só do servidor e o navegador vai para /sair limpo: nenhum deles recebe
 * o e-mail, nem o histórico do navegador guarda (LGPD, 07/12/2026).
 */
import { COOKIE_SAIR } from "@/lib/emails-arquitetos/cookie-sair";

export function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const e = url.searchParams.get("e");
  const t = url.searchParams.get("t");
  if (!e || !t) return NextResponse.next();
  const limpo = url.clone();
  limpo.searchParams.delete("e");
  limpo.searchParams.delete("t");
  const res = NextResponse.redirect(limpo, 303);
  // base64url não tem ponto: "e.t" separa sem ambiguidade.
  res.cookies.set(COOKIE_SAIR, `${e}.${t}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/sair",
    maxAge: 60 * 60 * 2,
  });
  return res;
}

export const config = { matcher: "/sair" };
