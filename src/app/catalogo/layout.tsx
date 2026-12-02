import BarraCatalogo from "@/components/catalogo/BarraCatalogo";

/**
 * Catálogo único (dono, 02/12/2026): a barra PFB Prime | PFB Luxury | TechStone
 * fica no layout, então trocar de produto não recarrega a página. Cada página
 * guarda seus metadados; o recuo de cima ganha a altura da barra (3,5 rem).
 */
export default function CatalogoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BarraCatalogo />
      <div className="pt-14">{children}</div>
    </>
  );
}
