/**
 * Conversas da Ste com quem ainda não tem ficha na aba Arquitetos (dono,
 * 14/12/2026): guarda os dias (só contagens e horas) em arquiteto_sem_ficha,
 * lista no topo da aba e resolve com um toque, no admin e no portal dos
 * representantes:
 *   ligar     → o @ ou o número entra na ficha escolhida (arquiteto_instagrams /
 *               arquiteto_telefones, pelo registro estável da ficha);
 *   criar     → ficha nova só com nome (e escritório), sem aniversário nem e-mail;
 *   ignorar   → sai da lista e não volta (o @ do dono já nasce assim).
 * Ligar e criar rodam a consolidação na hora e põem na linha do tempo os dias
 * guardados, mesmo os que já saíram da janela de 3 dias da VM.
 * Também guarda a gravação dos dias da VM, que a rota /api/atendente/arquiteto-conversas usa.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable } from "../db-compat.ts";
import { lerTudo, atualizarResumo, consolidar } from "./servidor.ts";
import { chaveTelefone } from "./identidade.ts";
import {
  arrobasDaFicha, eventosDoLote, fichasPorInstagram, fichasPorTelefone, juntarDias, membroEstavel, mesmosDias, resumoSemFicha, semFichaDoLote,
  type DiaVm, type SemFicha,
} from "./conversas.ts";
import type { Evento } from "./eventos.ts";

export type FichaChave = { id: string; whatsapp: string | null; telefones: string[] | null; instagram: string | null; instagrams: string[] | null };

export async function lerFichasChaves(db: SupabaseClient): Promise<{ erro: string | null; lista: FichaChave[] }> {
  const r = await lerTudo<FichaChave>(db, "arquitetos", "id, whatsapp, telefones, instagram, instagrams", ["id"], (q) => q.eq("ativo", true));
  if (r.error && isMissingTable(r.error)) return { erro: "Rode a migração 097 (arquitetos) no Supabase.", lista: [] };
  if (r.error) return { erro: r.error.message ?? "erro", lista: [] };
  return { erro: null, lista: r.data };
}

/** Todas as chaves das fichas ativas (também as que estão em duas fichas). */
export function conhecidos(lista: FichaChave[]) {
  const telefones = new Set<string>(), instagrams = new Set<string>();
  for (const f of lista) {
    for (const t of [f.whatsapp, ...(f.telefones ?? [])]) { const k = chaveTelefone(t); if (k) telefones.add(k); }
    for (const h of arrobasDaFicha(f)) instagrams.add(h);
  }
  return { telefones, instagrams };
}

const COLUNAS = "arquiteto_id, origem, tipo, canal, ocorrido_em, resumo, link, autor, fonte, conta_contato, interesse";
const igual = (a: Evento, b: Evento) =>
  (["arquiteto_id", "tipo", "canal", "resumo", "link", "autor", "fonte", "conta_contato", "interesse"] as const).every((k) => (a[k] ?? null) === (b[k] ?? null)) &&
  Date.parse(a.ocorrido_em) === Date.parse(b.ocorrido_em);

/** Grava os dias e comentários da VM nas fichas (só o que mudou) e refaz o resumo das fichas tocadas. */
export async function gravarDias(db: SupabaseClient, lista: FichaChave[], dias: unknown[], comentarios: unknown[] = []) {
  const { eventos, invalidos, semFicha } = eventosDoLote(dias, fichasPorTelefone(lista), fichasPorInstagram(lista), comentarios);
  const ja = new Map<string, Evento>();
  for (let i = 0; i < eventos.length; i += 100) {
    const origens = eventos.slice(i, i + 100).map((e) => e.origem);
    const { data, error } = await db.from("arquiteto_eventos").select(COLUNAS).in("origem", origens);
    if (error) throw new Error(error.message);
    for (const e of (data ?? []) as Evento[]) ja.set(e.origem, e);
  }
  const mudou = eventos.filter((e) => { const x = ja.get(e.origem); return !x || !igual(x, e); });
  for (let i = 0; i < mudou.length; i += 500) {
    const { error } = await db.from("arquiteto_eventos").upsert(mudou.slice(i, i + 500), { onConflict: "origem" });
    if (error) throw new Error(error.message);
  }
  const tocadas = [...new Set(mudou.map((e) => e.arquiteto_id))];
  for (const id of tocadas) await atualizarResumo(db, id);
  return { gravados: mudou.length, semFicha, invalidos, fichas: tocadas.length };
}

type LinhaSemFicha = { chave: string; canal: "instagram" | "whatsapp"; contato: string; dias: DiaVm[] | null; resolvido: string | null };

/** Guarda os dias de quem não tem ficha. Quem foi marcado "Não é arquiteto" fica de fora. Devolve quantos contatos mudaram. */
export async function registrarSemFicha(db: SupabaseClient, dias: unknown[], lista: FichaChave[]): Promise<number> {
  const itens: SemFicha[] = semFichaDoLote(dias, conhecidos(lista));
  let mudaram = 0;
  for (let i = 0; i < itens.length; i += 100) {
    const parte = itens.slice(i, i + 100);
    const { data, error } = await db.from("arquiteto_sem_ficha").select("chave, dias, resolvido").in("chave", parte.map((x) => x.chave));
    if (error) { if (isMissingTable(error)) return 0; throw new Error(error.message); }
    const ja = new Map(((data ?? []) as Pick<LinhaSemFicha, "chave" | "dias" | "resolvido">[]).map((r) => [r.chave, r]));
    const agora = new Date().toISOString();
    const linhas = parte.flatMap((x) => {
      const antes = ja.get(x.chave);
      if (antes?.resolvido === "ignorado") return [];
      const juntos = juntarDias(antes?.dias ?? [], x.dias);
      if (antes && mesmosDias(juntos, antes.dias)) return [];
      const r = resumoSemFicha(juntos);
      return [{ chave: x.chave, canal: x.canal, contato: x.contato, dias: juntos, primeiro_em: juntos[0]?.ultima_em ?? null, ultimo_em: r.ultima_em, updated_at: agora }];
    });
    if (!linhas.length) continue;
    const { error: e2 } = await db.from("arquiteto_sem_ficha").upsert(linhas, { onConflict: "chave" });
    if (e2) throw new Error(e2.message);
    mudaram += linhas.length;
  }
  return mudaram;
}

export interface Pendente { chave: string; canal: "instagram" | "whatsapp"; contato: string; dias: number; mensagens: number; ultima_em: string | null; respondido: boolean }

/** Quem está esperando: conversou com a Ste, não tem ficha e ninguém resolveu ainda. */
export async function listarSemFicha(db: SupabaseClient): Promise<Pendente[]> {
  const { data, error } = await db.from("arquiteto_sem_ficha").select("chave, canal, contato, dias, resolvido")
    .is("resolvido", null).order("ultimo_em", { ascending: false, nullsFirst: false }).limit(50);
  if (error) { if (isMissingTable(error)) return []; throw new Error(error.message); }
  return ((data ?? []) as LinhaSemFicha[]).map((r) => ({ chave: r.chave, canal: r.canal, contato: r.contato, ...resumoSemFicha(r.dias ?? []) }));
}

/**
 * Quem estava esperando e ganhou ficha por outro caminho (entrou na planilha,
 * virou parceiro): os dias guardados vão para a ficha e o contato sai do aviso.
 * Roda a cada envio da VM. Devolve quantos saíram.
 */
export async function varrerQuemGanhouFicha(db: SupabaseClient, lista: FichaChave[]): Promise<number> {
  const { data, error } = await db.from("arquiteto_sem_ficha").select("chave, canal, contato, dias, resolvido").is("resolvido", null).limit(500);
  if (error) { if (isMissingTable(error)) return 0; throw new Error(error.message); }
  const porIg = fichasPorInstagram(lista), porTel = fichasPorTelefone(lista);
  let saiu = 0;
  for (const r of (data ?? []) as LinhaSemFicha[]) {
    const id = (r.canal === "instagram" ? porIg : porTel).get(r.chave.slice(3));
    if (!id) continue;
    await gravarDias(db, lista, r.dias ?? []);
    const agora = new Date().toISOString();
    const { error: e } = await db.from("arquiteto_sem_ficha")
      .update({ resolvido: "ligado", arquiteto_id: id, resolvido_em: agora, resolvido_por: "sistema (ganhou ficha por outro caminho)", updated_at: agora })
      .eq("chave", r.chave).is("resolvido", null);
    if (e) throw new Error(e.message);
    saiu++;
  }
  return saiu;
}

export type Pedido = { chave?: unknown; acao?: unknown; arquiteto_id?: unknown; nome?: unknown; escritorio?: unknown };
type Resultado = { ok: true; arquiteto_id: string | null; mensagem: string } | { ok: false; erro: string; status: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function resolverSemFicha(db: SupabaseClient, quem: { nome: string; admin: boolean; repId: string | null }, p: Pedido): Promise<Resultado> {
  const chave = texto(p.chave, 60);
  const acao = p.acao === "ligar" || p.acao === "criar" || p.acao === "ignorar" || p.acao === "desfazer" ? p.acao : null;
  if (!/^(ig|wa):[a-z0-9._]{2,30}$/.test(chave) || !acao) return { ok: false, erro: "Pedido incompleto.", status: 400 };
  const { data: linha, error } = await db.from("arquiteto_sem_ficha").select("chave, canal, contato, dias, resolvido").eq("chave", chave).maybeSingle();
  if (error) return { ok: false, erro: isMissingTable(error) ? "A lista ainda está sendo preparada. Volte daqui a pouco 🛠️" : error.message, status: 500 };
  const r = linha as LinhaSemFicha | null;
  if (!r) return { ok: false, erro: "Não achei esse contato.", status: 404 };
  // Desfazer o "Não é arquiteto" (o contato volta para a lista). Ligar e criar não se desfazem por aqui.
  if (acao === "desfazer") {
    if (r.resolvido !== "ignorado") return { ok: false, erro: "Só dá para desfazer o Não é arquiteto.", status: 409 };
    const { error: e } = await db.from("arquiteto_sem_ficha")
      .update({ resolvido: null, resolvido_em: null, resolvido_por: null, updated_at: new Date().toISOString() }).eq("chave", chave);
    if (e) return { ok: false, erro: e.message, status: 500 };
    return { ok: true, arquiteto_id: null, mensagem: "Voltou para a lista 👍" };
  }
  if (r.resolvido) return { ok: false, erro: "Alguém já resolveu esse contato. Atualize a lista 😉", status: 409 };
  const agora = new Date().toISOString();
  const quemFez = quem.repId ? `${quem.nome} (representante)` : quem.nome;
  const marcar = (resolvido: string, arquiteto_id: string | null) =>
    db.from("arquiteto_sem_ficha").update({ resolvido, arquiteto_id, resolvido_em: agora, resolvido_por: quemFez, updated_at: agora }).eq("chave", chave);

  if (acao === "ignorar") {
    const { error: e } = await marcar("ignorado", null);
    if (e) return { ok: false, erro: e.message, status: 500 };
    return { ok: true, arquiteto_id: null, mensagem: "Pronto, saiu da lista e não volta 👍" };
  }

  const linhaContato: Record<string, unknown> = { origem: "portal", ativo: true, ref: null, membro: null, nome: null, profissao: null, escritorio: null };
  let nomeFicha = "";
  if (acao === "ligar") {
    const id = texto(p.arquiteto_id, 40);
    if (!UUID.test(id)) return { ok: false, erro: "Escolha a ficha.", status: 400 };
    const { data: f } = await db.from("arquitetos").select("id, chave, fontes, nome, ativo").eq("id", id).maybeSingle();
    const ficha = f as { id: string; chave: string; fontes: string[] | null; nome: string; ativo: boolean } | null;
    if (!ficha || !ficha.ativo) return { ok: false, erro: "Essa ficha não está mais na lista. Atualize e tente de novo.", status: 404 };
    linhaContato.membro = membroEstavel(ficha.chave, ficha.fontes);
    linhaContato.observacao = `Ligado à ficha de ${ficha.nome} por ${quemFez} em ${agora.slice(0, 10)}`;
    nomeFicha = ficha.nome;
  } else {
    const nome = texto(p.nome, 120);
    if (nome.length < 2) return { ok: false, erro: "Escreva o nome.", status: 400 };
    linhaContato.nome = nome;
    linhaContato.escritorio = texto(p.escritorio, 120) || null;
    linhaContato.observacao = `Ficha criada por ${quemFez} em ${agora.slice(0, 10)}`;
    nomeFicha = nome;
  }
  const ig = r.canal === "instagram";
  const { error: e1 } = await db.from(ig ? "arquiteto_instagrams" : "arquiteto_telefones")
    .upsert({ ...linhaContato, [ig ? "instagram" : "telefone"]: r.contato }, { onConflict: ig ? "instagram" : "telefone" });
  if (e1) return { ok: false, erro: e1.message, status: 500 };

  // A ficha nasce (ou ganha o contato) agora, e os dias guardados entram na linha do tempo.
  await consolidar(db, `sem-ficha:${quem.repId ?? "admin"}`);
  const { erro, lista } = await lerFichasChaves(db);
  if (erro) return { ok: false, erro, status: 500 };
  await gravarDias(db, lista, r.dias ?? []);
  const k = chave.slice(3);
  const arquitetoId = (ig ? fichasPorInstagram(lista) : fichasPorTelefone(lista)).get(k) ?? null;
  if (!arquitetoId) return { ok: false, erro: "Esse contato está em mais de uma ficha e não deu para decidir de quem é. Me avise.", status: 409 };
  const { error: e2 } = await marcar(acao === "ligar" ? "ligado" : "criado", arquitetoId);
  if (e2) return { ok: false, erro: e2.message, status: 500 };
  return { ok: true, arquiteto_id: arquitetoId, mensagem: acao === "ligar" ? `Pronto! A conversa entrou na ficha de ${nomeFicha} ✨` : `Pronto! A ficha de ${nomeFicha} foi criada ✨` };
}
