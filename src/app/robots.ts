import type { MetadataRoute } from "next";

const BASE_URL = "https://orbitalrevestimentos.com.br";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/parceiro", "/representante", "/aniversario", "/convite", "/senha", "/presenca", "/montar-orcamento", "/api/"],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
