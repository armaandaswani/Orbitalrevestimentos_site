import type { Metadata } from "next";

// O simulador antigo, com preço, escondido do público (dono, 07/12/2026): só
// abre por link de orçamento do admin, do portal do parceiro ou de /orcamento.
export const metadata: Metadata = {
  title: "Montar orçamento",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function ContatoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
