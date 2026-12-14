/**
 * Consolidação da aba Arquitetos no banco: lê as fontes que já existem, monta o
 * plano (planejar.ts, puro) e grava só a diferença. Sem IA. Roda de hora em
 * hora (/api/cron/arquitetos) e quando o admin ou um representante toca em
 * "Atualizar agora" (no máximo uma vez a cada 5 minutos).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingColumn, isMissingTable } from "../db-compat.ts";
import { planejar, type FichaExistente, type Plano } from "./planejar.ts";
import { resumoDosEventos, type Evento } from "./eventos.ts";
import type { AniRow, ArrobaRow, ContatoEmailRow, CrmRow, ParceiroRow, TelefoneRow } from "./identidade.ts";
import type { CupomRow, DescadastroRow, DevolvidoRow, EnvioRow, NotaRow, ReuniaoRow, SaidaRow, VotoRow } from "./eventos.ts";

/** A migração 097 ainda não rodou neste banco. */
export class MigracaoPendente extends Error {
  constructor() { super("Rode a migração 097 (arquitetos) no Supabase."); this.name = "MigracaoPendente"; }
}

type Erro = { code?: string | null; message?: string | null } | null;
const PAGINA = 1000;

/** Lê a tabela inteira em páginas de 1000 (limite do Supabase), numa ordem estável. */
export async function lerTudo<T>(
  db: SupabaseClient, tabela: string, colunas: string, ordem: string[],
  filtro?: (q: any) => any, // eslint-disable-line @typescript-eslint/no-explicit-any
): Promise<{ data: T[]; error: Erro }> {
  const out: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    let q = db.from(tabela).select(colunas);
    if (filtro) q = filtro(q);
    for (const o of ordem) q = q.order(o, { ascending: true });
    const { data, error } = await q.range(de, de + PAGINA - 1);
    if (error) return { data: out, error };
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGINA) return { data: out, error: null };
  }
}

/** Fonte que pode não existir neste banco (migração antiga não rodada): vira lista vazia. */
async function opcional<T>(r: Promise<{ data: T[]; error: Erro }>, nome: string): Promise<T[]> {
  const { data, error } = await r;
  if (!error) return data;
  if (isMissingTable(error) || isMissingColumn(error)) return [];
  throw new Error(`${nome}: ${error.message}`);
}

/** Fonte que sustenta as fichas: se falhar, a rodada para (lida vazia, desativaria todo mundo). */
async function obrigatoria<T>(r: Promise<{ data: T[]; error: Erro }>, nome: string): Promise<T[]> {
  const { data, error } = await r;
  if (error) throw new Error(`${nome}: ${error.message}`);
  return data;
}

const COLUNAS_PARCEIRO = "id, name, email, phone, profession, instagram, coupon_code, birthday, status, created_at";
const COLUNAS_PARCEIRO_ANTIGO = "id, name, email, phone, profession, coupon_code, status, created_at";
const COLUNAS_EVENTO = "arquiteto_id, origem, tipo, canal, ocorrido_em, resumo, link, autor, fonte, conta_contato, interesse";

export async function lerFontes(db: SupabaseClient) {
  const existentes = await lerTudo<FichaExistente>(db, "arquitetos", "*", ["id"]);
  if (existentes.error && isMissingTable(existentes.error)) throw new MigracaoPendente();
  if (existentes.error) throw new Error(`arquitetos: ${existentes.error.message}`);
  const eventosExistentes = await lerTudo<Evento>(db, "arquiteto_eventos", COLUNAS_EVENTO, ["origem"]);
  if (eventosExistentes.error && isMissingTable(eventosExistentes.error)) throw new MigracaoPendente();
  if (eventosExistentes.error) throw new Error(`arquiteto_eventos: ${eventosExistentes.error.message}`);

  let parceiros = await lerTudo<ParceiroRow>(db, "partners", COLUNAS_PARCEIRO, ["id"]);
  if (parceiros.error && isMissingColumn(parceiros.error)) parceiros = await lerTudo<ParceiroRow>(db, "partners", COLUNAS_PARCEIRO_ANTIGO, ["id"]);

  const [aniversarios, crm, contatosEmail, arrobas, telefonesExtras, notas, reunioes, envios, filas, cupons, reps] = await Promise.all([
    obrigatoria(lerTudo<AniRow>(db, "aniversarios", "id, ref, nome, profissao, escritorio, instagram, whatsapp, email, dia, mes, ano, ativo", ["id"]), "aniversarios"),
    // "*": as colunas do CRM vieram em várias migrações (019, 021, 022, 083).
    obrigatoria(lerTudo<CrmRow>(db, "rep_partner_crm", "*", ["id"]), "rep_partner_crm"),
    opcional(lerTudo<ContatoEmailRow>(db, "arq_email_contatos", "email, nome, ref, instagram", ["email"]), "arq_email_contatos"),
    // Migração 098: @ que a planilha não guarda (pessoal de quem já tem ficha, ou quem só existe pelo @).
    opcional(lerTudo<ArrobaRow>(db, "arquiteto_instagrams", "instagram, ref, membro, nome, profissao, escritorio", ["instagram"],
      (q) => q.eq("ativo", true)), "arquiteto_instagrams"),
    // Migração 100: WhatsApp ligado a uma ficha (ou que virou ficha) pelo aviso "sem ficha" da aba.
    opcional(lerTudo<TelefoneRow>(db, "arquiteto_telefones", "telefone, ref, membro, nome, profissao, escritorio", ["telefone"],
      (q) => q.eq("ativo", true)), "arquiteto_telefones"),
    obrigatoria(lerTudo<NotaRow>(db, "rep_partner_notes", "id, crm_id, kind, body, author, created_at", ["id"]), "rep_partner_notes"),
    obrigatoria(lerTudo<ReuniaoRow>(db, "rep_meetings", "id, crm_id, partner_id, title, scheduled_at, status, location", ["id"]), "rep_meetings"),
    opcional(lerTudo<EnvioRow>(db, "arq_email_envios", "fila_id, email, aberto_em, clicou_em", ["fila_id", "email"],
      (q) => q.or("aberto_em.not.is.null,clicou_em.not.is.null")), "arq_email_envios"),
    opcional(lerTudo<{ id: string; assunto: string }>(db, "arq_email_fila", "id, assunto", ["id"]), "arq_email_fila"),
    opcional(lerTudo<CupomRow>(db, "coupon_uses", "id, coupon_code, space, product_name, sale_status, created_at", ["id"],
      (q) => q.not("coupon_code", "is", null)), "coupon_uses"),
    obrigatoria(lerTudo<{ id: string; status: string | null }>(db, "sales_reps", "id, status", ["id"]), "sales_reps"),
  ]);
  // Etapa 4 (dono, 14/12/2026): o que a pessoa fez com os e-mails.
  const [saidas, descadastros, mensais, devolvidos, votos] = await Promise.all([
    opcional(lerTudo<SaidaRow>(db, "arq_email_saidas", "email, conhecia, como_conheceu, como_detalhe, viu_painel, resultado, resultado_detalhe, interesse, motivos, motivo_outro, recado, escolha, criado_em, atualizado_em", ["email"]), "arq_email_saidas"),
    opcional(lerTudo<DescadastroRow>(db, "arq_email_descadastros", "email, origem, created_at", ["email"]), "arq_email_descadastros"),
    opcional(lerTudo<{ email: string }>(db, "arq_email_mensais", "email", ["email"]), "arq_email_mensais"),
    opcional(lerTudo<DevolvidoRow>(db, "arq_email_devolvidos", "email, motivo, ref, trocado_por, created_at", ["email"]), "arq_email_devolvidos"),
    opcional(lerTudo<VotoRow>(db, "arq_email_votos", "fila_id, email, util, created_at", ["fila_id", "email"]), "arq_email_votos"),
  ]);
  return {
    pessoas: { aniversarios, parceiros: await obrigatoria(Promise.resolve(parceiros), "partners"), crm, contatosEmail, arrobas, telefonesExtras },
    eventos: { notas, reunioes, envios, cupons, assuntos: Object.fromEntries(filas.map((f) => [f.id, f.assunto])), saidas, descadastros, mensais, devolvidos, votos },
    existentes: existentes.data,
    eventosExistentes: eventosExistentes.data,
    repsAtivos: new Set(reps.filter((r) => r.status === "active").map((r) => r.id)),
  };
}

const pedacos = <T>(l: T[], n: number): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
function checa(r: { error: Erro }, oque: string) {
  if (r.error) throw new Error(`${oque}: ${r.error.message}`);
}

export async function aplicarPlano(db: SupabaseClient, plano: Plano): Promise<void> {
  // 1. Fusões: eventos e responsável vão para a ficha que fica; a outra sai.
  for (const f of plano.fusoes) {
    checa(await db.from("arquiteto_eventos").update({ arquiteto_id: f.para }).eq("arquiteto_id", f.de), "mover eventos");
    if (f.responsavel) {
      checa(await db.from("arquitetos").update(f.responsavel).eq("id", f.para).is("sales_rep_id", null), "responsável da fusão");
    }
    checa(await db.from("arquitetos").delete().eq("id", f.de), "apagar ficha fundida");
  }
  // 2. Fichas (o responsável nunca vai neste upsert).
  for (const p of pedacos(plano.linhas, 200)) checa(await db.from("arquitetos").upsert(p, { onConflict: "id" }), "gravar fichas");
  // 3. Responsável automático, só onde ainda está vazio e ninguém mexeu à mão.
  const porRep = new Map<string, string[]>();
  for (const r of plano.responsaveis) porRep.set(r.sales_rep_id, [...(porRep.get(r.sales_rep_id) ?? []), r.id]);
  const agora = new Date().toISOString();
  for (const [rep, ids] of porRep) {
    for (const p of pedacos(ids, 100)) {
      checa(await db.from("arquitetos").update({ sales_rep_id: rep, responsavel_desde: agora }).in("id", p).is("sales_rep_id", null).eq("responsavel_manual", false), "responsável");
    }
  }
  // 4. Linha do tempo: grava o que mudou e apaga só o derivado que perdeu a origem.
  for (const p of pedacos(plano.gravar, 500)) checa(await db.from("arquiteto_eventos").upsert(p, { onConflict: "origem" }), "gravar eventos");
  for (const p of pedacos(plano.apagar, 100)) checa(await db.from("arquiteto_eventos").delete().in("origem", p).eq("fonte", "consolidacao"), "apagar eventos");
}

export async function consolidar(db: SupabaseClient, origem: string, agora = new Date()) {
  const inicio = Date.now();
  const f = await lerFontes(db);
  const plano = planejar({ ...f, agora, novoId: () => crypto.randomUUID() });
  // Trava: se mais da metade das fichas ativas fosse sair de uma vez, alguma fonte veio
  // errada (lida vazia, filtro novo). Não grava nada e avisa no log.
  const ativas = f.existentes.filter((x) => x.ativo !== false).length;
  if (ativas >= 20 && plano.contagem.desativadas > ativas / 2) {
    throw new Error(`Consolidação parada: sairiam ${plano.contagem.desativadas} de ${ativas} fichas ativas. Confira as fontes.`);
  }
  await aplicarPlano(db, plano);
  const resumo = { ...plano.contagem, ms: Date.now() - inicio };
  await db.from("arquitetos_consolidacoes").insert({ origem, resumo });
  return resumo;
}

export async function ultimaConsolidacao(db: SupabaseClient): Promise<string | null> {
  const { data } = await db.from("arquitetos_consolidacoes").select("rodou_em").order("rodou_em", { ascending: false }).limit(1);
  return ((data ?? [])[0] as { rodou_em?: string } | undefined)?.rodou_em ?? null;
}

/** Depois de gravar um evento fora da consolidação (portal, etapas 2–4): refaz o resumo da ficha. */
export async function atualizarResumo(db: SupabaseClient, arquitetoId: string, agora = new Date()): Promise<void> {
  const { data, error } = await db.from("arquiteto_eventos").select("tipo, ocorrido_em, resumo, conta_contato, interesse, origem").eq("arquiteto_id", arquitetoId);
  if (error) throw new Error(error.message);
  const r = resumoDosEventos((data ?? []) as Evento[], agora);
  checa(await db.from("arquitetos").update({ ...r, updated_at: agora.toISOString() }).eq("id", arquitetoId), "resumo");
}

export const COLUNAS_LISTA = "id, nome, profissao, escritorio, instagram, instagrams, whatsapp, email, emails, ref, aniversario_dia, aniversario_mes, cupom, sales_rep_id, ultimo_contato_em, ultimo_contato_tipo, ultimo_contato_resumo, ultimo_sinal_em, ultimo_sinal_resumo, proxima_reuniao_em, partner_ids, crm_ids";

/** Fichas ativas para a lista e a planilha. Lança MigracaoPendente sem a 097. */
export async function lerFichasAtivas<T>(db: SupabaseClient): Promise<T[]> {
  const r = await lerTudo<T>(db, "arquitetos", COLUNAS_LISTA, ["id"], (q) => q.eq("ativo", true));
  if (r.error && (isMissingTable(r.error) || isMissingColumn(r.error))) throw new MigracaoPendente();
  if (r.error) throw new Error(`arquitetos: ${r.error.message}`);
  return r.data;
}
