import { NextRequest, NextResponse } from "next/server";
import { catalogoMetaToken, isAdminRequest } from "@/lib/admin-auth";

/** GET /api/admin/catalogo-meta — link secreto da lista de produtos para o catálogo do WhatsApp. */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  return NextResponse.json({ url: `${base.replace(/\/$/, "")}/api/catalogo-meta?t=${catalogoMetaToken()}` });
}
