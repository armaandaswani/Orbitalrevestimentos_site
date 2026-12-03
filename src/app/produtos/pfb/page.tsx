import type { Metadata } from "next";
import TecnologiaPfb from "@/components/pfb-tecnologia/TecnologiaPfb";

const SITE = "https://orbitalrevestimentos.com.br";
const DESCRICAO =
  "Painel Flexível em Fibra de Bambu (PFB): placa de 5 mm para paredes e tetos internos, pensada para o clima de Manaus. Escolha entre o PFB Prime, em pronta-entrega, e o PFB Luxury, com a tecnologia Bambu Carbon.";
const IMAGEM_OG = {
  url: "/images/og/pfb-tecnologia.jpg",
  width: 1200,
  height: 630,
  alt: "Escadaria com paredes revestidas com o Painel Flexível em Fibra de Bambu",
};

export const metadata: Metadata = {
  title: "Painel Flexível em Fibra de Bambu (PFB): PFB Prime e PFB Luxury",
  description: DESCRICAO,
  keywords: ["Painel Flexível em Fibra de Bambu", "PFB Prime", "PFB Luxury", "revestimento parede Manaus", "revestimento teto Manaus"],
  alternates: { canonical: `${SITE}/produtos/pfb` },
  openGraph: {
    title: "Painel Flexível em Fibra de Bambu (PFB) | Orbital Revestimentos",
    description: DESCRICAO,
    url: `${SITE}/produtos/pfb`,
    images: [IMAGEM_OG],
  },
  twitter: {
    card: "summary_large_image",
    title: "Painel Flexível em Fibra de Bambu (PFB) | Orbital Revestimentos",
    description: DESCRICAO,
    images: [IMAGEM_OG.url],
  },
};

const breadcrumbSchema = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE },
    { "@type": "ListItem", position: 2, name: "Produtos", item: `${SITE}/produtos` },
    { "@type": "ListItem", position: 3, name: "Painel Flexível em Fibra de Bambu", item: `${SITE}/produtos/pfb` },
  ],
};

export default function PfbTecnologiaPage() {
  return (
    <main className="escala-contida pt-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <TecnologiaPfb />
    </main>
  );
}
