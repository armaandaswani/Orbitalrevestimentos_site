import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { contaEnvios } from "@/lib/emails-arquitetos/servidor.ts";
import { JORNADA } from "@/lib/emails-arquitetos/jornada.ts";
import { assuntoDe } from "@/lib/emails-arquitetos/render.ts";
import { montaPainel, type FilaPainel, type MesMontado } from "@/lib/emails-arquitetos/painel.ts";
import { linhaSaidaPainel, totaisSaidas, type RespostasSaida, type SaidaPainel, type TotaisSaidas } from "@/lib/emails-arquitetos/saida.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

type LinhaSaida = Partial<RespostasSaida> & { email: string; escolha: string; atualizado_em: string };

const COLUNAS_SAIDA =
  "email, conhecia, como_conheceu, como_detalhe, viu_painel, resultado, resultado_detalhe, interesse, motivos, motivo_outro, recado, escolha, atualizado_em";

/** Todas as respostas, só as colunas dos totais, em páginas de 1000 (teto do Supabase por pedido). */
async function todasAsRespostas(db: SupabaseClient): Promise<Partial<RespostasSaida>[] | null> {
  const todas: Partial<RespostasSaida>[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db.from("arq_email_saidas").select("conhecia, como_conheceu, resultado, interesse").order("email").range(de, de + 999);
    if (error) return null;
    todas.push(...((data ?? []) as Partial<RespostasSaida>[]));
    if (!data || data.length < 1000) return todas;
  }
}

/**
 * "Quem saiu e por quê": as respostas mais recentes da página /sair (40), os
 * totais de todas (canal, se já conhecia, quem quer saber mais) e quantos
 * estão com 1 e-mail por mês. Sem a migração 093, volta vazio.
 */
async function saidasRecentes(db: SupabaseClient): Promise<{ saidas: SaidaPainel[]; mensais: number; totais: TotaisSaidas | null }> {
  const [{ data: saidas, error: e1 }, { data: mensais, error: e2 }, { data: fora }, todas] = await Promise.all([
    db.from("arq_email_saidas").select(COLUNAS_SAIDA).order("atualizado_em", { ascending: false }).limit(40),
    db.from("arq_email_mensais").select("email"),
    db.from("arq_email_descadastros").select("email"),
    todasAsRespostas(db),
  ]);
  if (e1 || e2) return { saidas: [], mensais: 0, totais: null };
  const linhas = (saidas ?? []) as LinhaSaida[];
  // Nome como chegou no e-mail (arq_email_envios guarda o e-mail já em minúsculas).
  const nomes = new Map<string, string>();
  if (linhas.length) {
    const { data: env } = await db.from("arq_email_envios").select("email, nome").in("email", linhas.map((l) => l.email.toLowerCase())).not("nome", "is", null);
    for (const r of (env ?? []) as { email: string; nome: string }[]) if (!nomes.has(r.email)) nomes.set(r.email, r.nome);
  }
  const conjunto = (rows: { email: string }[] | null) => new Set((rows ?? []).map((r) => r.email.toLowerCase()));
  const setMensais = conjunto(mensais);
  const setFora = conjunto(fora);
  return {
    saidas: linhas.map((l) => linhaSaidaPainel(l, nomes.get(l.email.toLowerCase()) ?? null, setFora, setMensais)),
    mensais: setMensais.size,
    totais: todas ? totaisSaidas(todas) : null,
  };
}

export const dynamic = "force-dynamic";

/**
 * Aba Campanhas: os e-mails aos arquitetos por mês (data em que começam a
 * sair), com quantos já receberam, e a previsão do mês seguinte. Aprovar e
 * tirar da fila continuam na página de cada mês.
 */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const [{ data: meses, error: e1 }, { data: fila, error: e2 }] = await Promise.all([
    db.from("arq_email_meses").select("mes, token, aprovado_em").order("mes"),
    db.from("arq_email_fila").select("id, mes, slug, envio_em, assunto, preview, status").order("envio_em"),
  ]);
  if (e1 || e2) return NextResponse.json({ error: (e1 ?? e2)!.message }, { status: 500 });
  const linhas = (fila ?? []) as FilaPainel[];
  await Promise.all(
    linhas
      .filter((i) => ["enviando", "enviado", "falhou"].includes(i.status))
      .map(async (i) => Object.assign(i, await contaEnvios(db, i.id))),
  );
  const { saidas, mensais, totais } = await saidasRecentes(db);
  return NextResponse.json({ meses: montaPainel(linhas, (meses ?? []) as MesMontado[], JORNADA, assuntoDe), saidas, mensais, totais });
}
