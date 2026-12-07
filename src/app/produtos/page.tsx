import type { Metadata } from "next";
import SeletorLinhas from "@/components/linhas/SeletorLinhas";
import { OG_PADRAO } from "@/lib/og";

export const metadata: Metadata = {
  title: "Produtos: TechStone e Painel Flexível em Fibra de Bambu (PFB)",
  description:
    "Os dois produtos da Orbital Revestimentos: o Painel Flexível em Fibra de Bambu (PFB), nas variantes PFB Prime, em pronta-entrega em Manaus, e PFB Luxury; e a TechStone, pedra flexível para fachadas e interiores.",
  alternates: { canonical: "https://orbitalrevestimentos.com.br/produtos" },
  openGraph: {
    title: "Produtos: TechStone e Painel Flexível em Fibra de Bambu (PFB)",
    description: "PFB Prime em pronta-entrega. PFB Luxury e TechStone disponíveis em fevereiro de 2027.",
    url: "https://orbitalrevestimentos.com.br/produtos",
    images: [OG_PADRAO],
  },
};

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://orbitalrevestimentos.com.br" },
    { "@type": "ListItem", position: 2, name: "Produtos", item: "https://orbitalrevestimentos.com.br/produtos" },
  ],
};

/**
 * Vitrine dos produtos (dono, 02/12/2026: TechStone e PFB). Cada produto tem
 * a própria página (o catálogo do PFB Prime mora em /catalogo/prime). Links antigos
 * com ?modelo= são redirecionados no next.config.
 *
 * Uma linha por vez num seletor (abas + painel que arrasta de lado): no
 * celular a vitrine inteira cabe numa tela, sem lista longa para descer.
 */
export default function ProdutosPage() {
  return (
    <div className="escala-contida pt-20 bg-[#F6F5F2] min-h-[100svh]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />

      <div className="ds-wrap pt-8 pb-16 sm:pt-16 sm:pb-24 lg:pt-10 lg:pb-10">
        <h1 className="font-serif text-t1 text-[#0B1F45] max-w-[20ch] lg:max-w-none">Materiais pensados para o clima de Manaus.</h1>
        <p className="mt-3 mb-8 sm:mb-12 lg:mb-6 text-lead text-[#43474e] max-w-[52ch]">
          Três linhas, cada uma com o seu papel no projeto: das paredes internas à fachada.
        </p>
        <SeletorLinhas titulo="h2" />
      </div>
    </div>
  );
}
