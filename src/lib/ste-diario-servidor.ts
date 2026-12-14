/**
 * Banco do relatório diário da Ste (migração 095): ler o dia, a lista de dias, o 👍/👎 do dono.
 *
 * Fora de produção, sem a tabela (migração ainda não aplicada) ou com STE_DIARIO_FIXTURE=1, tudo vem do exemplo
 * fictício em scripts/fixtures/ste-diario/ e o 👍/👎 fica só na memória do servidor de teste. Em produção, nunca.
 */
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable } from "@/lib/db-compat";
import { supabaseAdmin } from "@/lib/supabase";
import type { Status } from "@/lib/ste-diario.ts";

export type Dia = { data: string; status: Status; motivo: string; json: unknown; enviado_em: string | null };
export type Voto = { cenario: string; voto: "bom" | "ruim" | null; comentario: string };

const PRODUCAO = process.env.NODE_ENV === "production";
const PASTA_EXEMPLO = path.join(process.cwd(), "scripts/fixtures/ste-diario");
// No globalThis: em dev cada rota tem o seu pacote, e a página precisa ver o voto que a rota gravou.
const g = globalThis as typeof globalThis & { __steDiarioVotos?: Map<string, Voto> };
const votosDeTeste = (g.__steDiarioVotos ??= new Map<string, Voto>());

/** O cliente do service role, ou null quando o ambiente não tem as chaves (máquina de teste). */
export function banco(): SupabaseClient | null {
  try { return supabaseAdmin(); } catch { return null; }
}

export function exemploLigado(erro?: { code?: string | null; message?: string | null } | null): boolean {
  if (PRODUCAO) return false;
  return process.env.STE_DIARIO_FIXTURE === "1" || isMissingTable(erro);
}

function exemplo(data: string): Dia {
  // STE_DIARIO_EXEMPLO=consult-sim-noite.json mostra o formato do ciclo noturno (só a Ste no ar + a noite).
  const nome = /^[a-z-]+\.json$/.test(process.env.STE_DIARIO_EXEMPLO ?? "") ? process.env.STE_DIARIO_EXEMPLO! : "consult-sim-latest.json";
  const json = JSON.parse(fs.readFileSync(path.join(PASTA_EXEMPLO, nome), "utf8"));
  return { data, status: "ok", motivo: "", json, enviado_em: null };
}

export function htmlDeExemplo(): string {
  return fs.readFileSync(path.join(PASTA_EXEMPLO, "consult-sim-latest.html"), "utf8");
}

/** O dia, sem a coluna html (pesada; servida à parte). null quando não há relatório desse dia. */
export async function lerDia(db: SupabaseClient | null, data: string): Promise<{ dia: Dia | null; exemplo: boolean }> {
  if (!PRODUCAO && (!db || process.env.STE_DIARIO_FIXTURE === "1")) return { dia: exemplo(data), exemplo: true };
  if (!db) return { dia: null, exemplo: false };
  const { data: row, error } = await db.from("ste_relatorio_diario").select("data,status,motivo,json,enviado_em").eq("data", data).maybeSingle();
  if (error) {
    if (exemploLigado(error)) return { dia: exemplo(data), exemplo: true };
    throw new Error(error.message);
  }
  return { dia: row ? { ...(row as Dia), motivo: (row as Dia).motivo ?? "" } : null, exemplo: false };
}

/** Os últimos dias com relatório (mais novo primeiro), para o seletor de data. */
export async function listarDias(db: SupabaseClient | null, limite = 14): Promise<{ data: string; status: Status }[]> {
  if (!db) return [];
  const { data, error } = await db.from("ste_relatorio_diario").select("data,status").order("data", { ascending: false }).limit(limite);
  if (error) return [];
  return (data ?? []) as { data: string; status: Status }[];
}

export async function lerVotos(db: SupabaseClient | null, data: string, exemplo: boolean): Promise<Voto[]> {
  if (exemplo || !db) return [...votosDeTeste.entries()].filter(([k]) => k.startsWith(`${data}|`)).map(([, v]) => v);
  const { data: rows, error } = await db.from("ste_relatorio_feedback").select("cenario,voto,comentario").eq("data", data);
  if (error) return [];
  return (rows ?? []).map((r) => ({ cenario: r.cenario as string, voto: (r.voto as Voto["voto"]) ?? null, comentario: (r.comentario as string) ?? "" }));
}

/** Grava o 👍/👎 e o comentário de um cenário (um registro por dia e cenário; o último vale). */
export async function gravarVoto(db: SupabaseClient | null, data: string, v: Voto): Promise<{ exemplo: boolean }> {
  if (db && process.env.STE_DIARIO_FIXTURE !== "1") {
    const { error } = await db
      .from("ste_relatorio_feedback")
      .upsert({ data, cenario: v.cenario, voto: v.voto, comentario: v.comentario || null, atualizado_em: new Date().toISOString() }, { onConflict: "data,cenario" });
    if (!error) return { exemplo: false };
    if (!exemploLigado(error)) throw new Error(error.message);
  } else if (PRODUCAO) throw new Error("Banco não configurado.");
  votosDeTeste.set(`${data}|${v.cenario}`, v);
  return { exemplo: true };
}
