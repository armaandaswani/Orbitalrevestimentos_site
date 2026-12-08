import type { Metadata } from "next";
import { cookies } from "next/headers";
import { COOKIE_SAIR } from "@/lib/emails-arquitetos/cookie-sair";
import { supabaseAdmin } from "@/lib/supabase";
import { emailDoLinkSair, jaSaiu, primeiroNomeDe } from "@/lib/emails-arquitetos/saida-servidor.ts";
import SairDaLista from "./SairDaLista";

/**
 * "Sair da lista" dos e-mails aos arquitetos, passo a passo (dono, 07/12/2026).
 * Link curto do rodapé de cada e-mail: /sair?e=<e-mail em base64url>&t=<assinatura>.
 * O servidor confere a assinatura, acha só o primeiro nome da pessoa e abre
 * direto no "Pronto" quem já saiu. Fora de produção, ?previa=1 abre com a Ana
 * de exemplo e nada é gravado (&tela= pula para uma tela, para os prints).
 */
export const metadata: Metadata = {
  title: "Sair da lista",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const dynamic = "force-dynamic";

type Busca = Promise<{ [k: string]: string | string[] | undefined }>;

export default async function Page({ searchParams }: { searchParams: Busca }) {
  const q = await searchParams;
  const um = (k: string) => {
    const v = q[k];
    return typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined;
  };

  if (process.env.NODE_ENV !== "production" && um("previa") === "1") {
    return <SairDaLista previa e="" t="" email="ana.souza@exemplo.com" nome="Ana" jaSaiu={false} tela={um("tela")} />;
  }

  // O proxy (src/proxy.ts) tira e/t do endereço e guarda num cookie só do servidor.
  const [ce, ct] = ((await cookies()).get(COOKIE_SAIR)?.value ?? "").split(".");
  const e = ce || um("e") || "";
  const t = ct || um("t") || "";
  const email = emailDoLinkSair(e, t);
  if (!email) return <LinkInvalido />;

  let nome: string | null = null;
  let saiu = false;
  try {
    const db = supabaseAdmin();
    [nome, saiu] = await Promise.all([primeiroNomeDe(db, email), jaSaiu(db, email)]);
  } catch (err) {
    // Sem banco a página ainda funciona: só fica sem o nome.
    console.error("[sair] leitura", err);
  }
  return <SairDaLista e={e} t={t} email={email} nome={nome} jaSaiu={saiu} />;
}

function LinkInvalido() {
  return (
    <main className="min-h-svh bg-white sm:bg-[#EFEDE8] sm:px-6 sm:pt-[max(24px,7dvh)]">
      <div className="mx-auto w-full bg-white px-5 py-10 sm:max-w-[640px] sm:px-10 sm:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.25)]">
        <h1 className="font-serif text-[27px] sm:text-[32px] leading-[1.15] tracking-[-0.01em] text-[#0B1F45]">Link inválido</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#43474e]">
          Responda qualquer e-mail nosso com “sair” que a gente tira você da lista.
        </p>
      </div>
    </main>
  );
}
