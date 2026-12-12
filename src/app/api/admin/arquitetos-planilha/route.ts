import { NextRequest, NextResponse } from "next/server";
import { arquitetosPlanilhaToken, isAdminRequest } from "@/lib/admin-auth";

/** GET /api/admin/arquitetos-planilha — link secreto do CSV dos arquitetos (só o admin). */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const base = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  return NextResponse.json({ url: `${base.replace(/\/$/, "")}/api/arquitetos/planilha?t=${arquitetosPlanilhaToken()}` });
}
