import { NextRequest, NextResponse } from "next/server";
import { verifyCatalogoMetaToken } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { feedMetaCsv } from "@/lib/catalogo-meta";
import { productUrl } from "@/lib/product-link";

/**
 * GET /api/catalogo-meta?t=<token> — lista de produtos (CSV) que o Meta Commerce
 * Manager lê uma vez por dia para o catálogo do WhatsApp Business. Leva preço por
 * placa (dono, 06/12/2026), por isso só abre com o link secreto do admin e não é
 * indexada. O link sai em Admin → Produtos → Catálogo do WhatsApp.
 */
export async function GET(req: NextRequest) {
  if (!verifyCatalogoMetaToken(req.nextUrl.searchParams.get("t"))) {
    return NextResponse.json({ error: "Link inválido." }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin()
    .from("products")
    .select(
      "code, name, linha, finish, price, description, image_path, is_active, show_in_catalog, sale_unit, stock_on_hand, render_panel_width_m, render_panel_height_m, sort_order, product_images(image_path, sort_order)",
    )
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: "Catálogo indisponível." }, { status: 500 });

  return new NextResponse(feedMetaCsv(data ?? [], productUrl), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
