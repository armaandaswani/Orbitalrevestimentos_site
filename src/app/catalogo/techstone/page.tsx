import type { Metadata } from "next";
import { Suspense } from "react";
import CatalogoTechStone, { CatalogoDaUrl } from "@/components/techstone/CatalogoTechStone";

export const metadata: Metadata = {
  title: "Catálogo TechStone: pedra flexível de 3,5 mm",
  description:
    "Os modelos da TechStone, pedra flexível de 3,5 mm, em 1200 × 600 e 2400 × 1200 mm. Baixe as texturas e entre na lista de espera.",
  // Os endereços com ?tamanho= apontam para este.
  alternates: { canonical: "https://orbitalrevestimentos.com.br/catalogo/techstone" },
  openGraph: {
    title: "Catálogo TechStone: pedra flexível de 3,5 mm",
    description: "Pedra e madeira em placas de 3,5 mm. Baixe as texturas e entre na lista de espera.",
    url: "https://orbitalrevestimentos.com.br/catalogo/techstone",
    images: [{ url: "/images/og/techstone.jpg", width: 1200, height: 630, alt: "Parede curva em pedra flexível TechStone com luz embutida" }],
  },
};

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://orbitalrevestimentos.com.br" },
    { "@type": "ListItem", position: 2, name: "Produtos", item: "https://orbitalrevestimentos.com.br/produtos" },
    { "@type": "ListItem", position: 3, name: "TechStone", item: "https://orbitalrevestimentos.com.br/produtos/techstone" },
    { "@type": "ListItem", position: 4, name: "Catálogo", item: "https://orbitalrevestimentos.com.br/catalogo/techstone" },
  ],
};

export default function CatalogoTechStonePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      {/* Página estática: o HTML sai com todos os modelos e o filtro da URL entra no navegador. */}
      <Suspense fallback={<CatalogoTechStone inicial="todos" />}>
        <CatalogoDaUrl />
      </Suspense>
    </>
  );
}
