import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingColumn } from "@/lib/db-compat";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  const consulta = (campos: string) =>
    db.from("visualizador_renders").select(campos).order("created_at", { ascending: false }).limit(200);
  // perfil vem da migração 096; antes dela, a lista sai sem ele.
  let { data, error } = await consulta("id, name, phone, perfil, images, created_at");
  if (error && isMissingColumn(error)) ({ data, error } = await consulta("id, name, phone, images, created_at"));

  if (error) {
    // Table may not exist yet (migration not run)
    if (error.code === "42P01" || error.message?.includes("does not exist")) {
      return NextResponse.json([]);
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data ?? []);
}
