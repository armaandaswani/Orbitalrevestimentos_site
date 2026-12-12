/**
 * Quem está pedindo nas rotas da aba Arquitetos: admin (cookie do admin) ou um
 * representante ATIVO (cookie do portal). Todos os representantes veem todos
 * os arquitetos (escolha do dono); o que muda é quem pode escolher o
 * responsável de outra pessoa (só o admin). O id do representante vem sempre
 * do cookie, nunca do corpo do pedido.
 */
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminRequest, repIdFromRequest } from "@/lib/admin-auth";

export interface Quem {
  admin: boolean;
  repId: string | null;
  nome: string;
}

export interface RepResumo { id: string; name: string }

/** Representantes ativos (id e nome, nada mais). */
export async function repsAtivos(db: SupabaseClient): Promise<RepResumo[]> {
  const { data } = await db.from("sales_reps").select("id, name, status").eq("status", "active").order("name");
  return ((data ?? []) as { id: string; name: string }[]).map((r) => ({ id: r.id, name: r.name }));
}

/** As duas identidades valem juntas: o dono é admin e também representante ativo,
 *  e no portal ele age como representante (assumir, "Você", autor do contato). */
export async function quemPede(req: NextRequest, db: SupabaseClient): Promise<Quem | null> {
  const admin = isAdminRequest(req);
  let rep: { id: string; name: string } | null = null;
  const repId = repIdFromRequest(req);
  if (repId) {
    const { data } = await db.from("sales_reps").select("id, name, status").eq("id", repId).maybeSingle();
    const r = data as { id: string; name: string; status: string } | null;
    if (r && r.status === "active") rep = r;
  }
  if (!admin && !rep) return null;
  return { admin, repId: rep?.id ?? null, nome: rep?.name ?? "Admin" };
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
