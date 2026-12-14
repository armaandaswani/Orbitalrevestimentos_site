/**
 * O que a consolidação da aba Arquitetos precisa gravar, calculado sem tocar no
 * banco: quem é quem (identidade.ts), a linha do tempo (eventos.ts) e a
 * diferença para o que já está gravado. Rodar duas vezes seguidas com as
 * mesmas fontes dá um plano vazio na segunda.
 *
 * Regras que protegem o trabalho dos representantes:
 * - o responsável (sales_rep_id) nunca entra no upsert das fichas; só é
 *   preenchido quando está vazio e ninguém mexeu à mão (responsavel_manual);
 * - eventos de outras fontes (registrados no portal, etapas 2–4) nunca são
 *   apagados nem reescritos; numa fusão de fichas eles mudam de ficha junto;
 * - ficha cuja origem sumiu não é apagada: fica inativa, com responsável e
 *   eventos guardados.
 * Puro, para testar com node --test.
 */
import { agruparPessoas, type FontesPessoas, type Pessoa } from "./identidade.ts";
import { eventosDerivados, resumoDosEventos, FONTE_CONSOLIDACAO, type Evento, type FontesEventos, type Resumo } from "./eventos.ts";

export const CAMPOS_FICHA = [
  "chave", "fontes", "nome", "profissao", "escritorio", "instagram", "instagrams", "whatsapp", "email", "emails", "telefones",
  "aniversario_dia", "aniversario_mes", "aniversario_ano", "ref", "aniversario_id", "partner_ids", "crm_ids", "cupom", "ativo",
  "ultimo_contato_em", "ultimo_contato_tipo", "ultimo_contato_resumo", "ultimo_sinal_em", "ultimo_sinal_resumo", "proxima_reuniao_em",
] as const;
type CampoFicha = (typeof CAMPOS_FICHA)[number];

export type LinhaFicha = { id: string; updated_at: string } & Record<CampoFicha, unknown>;

export interface FichaExistente extends Partial<Record<CampoFicha, unknown>> {
  id: string;
  chave: string;
  ativo: boolean;
  sales_rep_id: string | null;
  responsavel_manual: boolean;
  responsavel_desde?: string | null;
}

export interface Fusao {
  de: string;
  para: string;
  /** Responsável da ficha que some, quando a que fica não tem. */
  responsavel: { sales_rep_id: string; responsavel_manual: boolean; responsavel_desde: string | null } | null;
}

export interface Plano {
  fusoes: Fusao[];
  linhas: LinhaFicha[];
  responsaveis: { id: string; sales_rep_id: string }[];
  gravar: Evento[];
  apagar: string[];
  contagem: { pessoas: number; novas: number; atualizadas: number; fundidas: number; desativadas: number; eventos: number; gravados: number; apagados: number };
}

export interface EntradaPlano {
  pessoas: FontesPessoas;
  eventos: Omit<FontesEventos, "crm" | "parceiros">;
  existentes: FichaExistente[];
  eventosExistentes: Evento[];
  agora: Date;
  novoId: () => string;
  /** Só representante ativo vira responsável automático. */
  repsAtivos?: Set<string>;
}

const normal = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) return [...v].map(String).sort().join("|");
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const t = Date.parse(v);
    return Number.isFinite(t) ? String(t) : v;
  }
  return String(v);
};
const mesmoEvento = (a: Evento, b: Evento) =>
  (["arquiteto_id", "tipo", "canal", "ocorrido_em", "resumo", "link", "autor", "fonte", "conta_contato", "interesse"] as const)
    .every((k) => normal(a[k]) === normal(b[k]));

export function planejar(e: EntradaPlano): Plano {
  const agoraIso = e.agora.toISOString();
  const pessoas = agruparPessoas(e.pessoas);
  const porChave = new Map(e.existentes.map((r) => [r.chave, r]));
  const usadas = new Set<string>();
  const fusoes: Fusao[] = [];
  const estadoResp = new Map(e.existentes.map((r) => [r.id, { sales_rep_id: r.sales_rep_id, manual: r.responsavel_manual }]));

  // 1. Uma ficha por pessoa: reaproveita a que já tem a chave dela; junta as outras.
  const comId: { id: string; pessoa: Pessoa; antes: FichaExistente | null }[] = [];
  for (const p of pessoas) {
    const achadas = p.membros.map((m) => porChave.get(m)).filter((r): r is FichaExistente => !!r);
    const ordem = [...achadas].sort((a, b) =>
      Number(b.chave === p.chave) - Number(a.chave === p.chave) ||
      Number(!!b.sales_rep_id) - Number(!!a.sales_rep_id) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const fica = ordem[0] ?? null;
    for (const r of achadas) usadas.add(r.id);
    if (fica) {
      for (const sai of ordem.slice(1)) {
        const alvo = estadoResp.get(fica.id)!;
        let responsavel: Fusao["responsavel"] = null;
        if (!alvo.sales_rep_id && sai.sales_rep_id) {
          responsavel = { sales_rep_id: sai.sales_rep_id, responsavel_manual: sai.responsavel_manual, responsavel_desde: sai.responsavel_desde ?? null };
          estadoResp.set(fica.id, { sales_rep_id: sai.sales_rep_id, manual: sai.responsavel_manual });
        }
        fusoes.push({ de: sai.id, para: fica.id, responsavel });
      }
    }
    comId.push({ id: fica?.id ?? e.novoId(), pessoa: p, antes: fica });
  }
  const destino = new Map(fusoes.map((f) => [f.de, f.para]));

  // 2. Linha do tempo derivada das fontes.
  const remapeado = e.eventosExistentes.map((x) => (destino.has(x.arquiteto_id) ? { ...x, arquiteto_id: destino.get(x.arquiteto_id)! } : x));
  const derivados = eventosDerivados(
    comId.map(({ id, pessoa }) => ({ id, partnerIds: pessoa.partnerIds, crmIds: pessoa.crmIds, emails: pessoa.dados.emails, cupom: pessoa.dados.cupom, ref: pessoa.dados.ref })),
    { ...e.eventos, crm: e.pessoas.crm, parceiros: e.pessoas.parceiros },
    e.agora,
    remapeado.filter((x) => x.fonte !== FONTE_CONSOLIDACAO),
  );
  const novosPorOrigem = new Map(derivados.map((x) => [x.origem, x]));
  const gravar: Evento[] = [];
  const apagar: string[] = [];
  const doBancoPorOrigem = new Map(remapeado.map((x) => [x.origem, x]));
  for (const x of derivados) {
    const ja = doBancoPorOrigem.get(x.origem);
    // Uma origem gravada por outra fonte não é reescrita pela consolidação.
    if (ja && ja.fonte !== FONTE_CONSOLIDACAO) continue;
    if (!ja || !mesmoEvento(ja, x)) gravar.push(x);
  }
  for (const x of remapeado) if (x.fonte === FONTE_CONSOLIDACAO && !novosPorOrigem.has(x.origem)) apagar.push(x.origem);
  const finais = new Map<string, Evento[]>();
  const junta = (x: Evento) => finais.set(x.arquiteto_id, [...(finais.get(x.arquiteto_id) ?? []), x]);
  for (const x of derivados) {
    const ja = doBancoPorOrigem.get(x.origem);
    if (!ja || ja.fonte === FONTE_CONSOLIDACAO) junta(x);
  }
  for (const x of remapeado) if (x.fonte !== FONTE_CONSOLIDACAO) junta(x);
  const resumoDe = (id: string): Resumo => resumoDosEventos(finais.get(id) ?? [], e.agora);

  // 3. Fichas: novas, mudadas e as que ficaram sem origem (inativas).
  const linhas: LinhaFicha[] = [];
  let novas = 0, atualizadas = 0, desativadas = 0;
  const mudou = (antes: FichaExistente | null, linha: LinhaFicha) =>
    !antes || CAMPOS_FICHA.some((k) => normal(antes[k]) !== normal(linha[k]));
  for (const { id, pessoa, antes } of comId) {
    const d = pessoa.dados;
    const linha: LinhaFicha = {
      id, updated_at: agoraIso, chave: pessoa.chave, fontes: pessoa.membros,
      nome: d.nome, profissao: d.profissao, escritorio: d.escritorio, instagram: d.instagram, instagrams: d.instagrams, whatsapp: d.whatsapp,
      email: d.email, emails: d.emails, telefones: d.telefones,
      aniversario_dia: d.aniversario_dia, aniversario_mes: d.aniversario_mes, aniversario_ano: d.aniversario_ano,
      ref: d.ref, aniversario_id: pessoa.aniversarioId, partner_ids: pessoa.partnerIds, crm_ids: pessoa.crmIds, cupom: d.cupom,
      ativo: true, ...resumoDe(id),
    };
    if (mudou(antes, linha)) { linhas.push(linha); if (antes) atualizadas++; else novas++; }
  }
  for (const r of e.existentes) {
    if (usadas.has(r.id)) continue;
    const linha = { ...Object.fromEntries(CAMPOS_FICHA.map((k) => [k, r[k] ?? null])), id: r.id, updated_at: agoraIso, chave: r.chave, ativo: false, ...resumoDe(r.id) } as LinhaFicha;
    for (const k of ["fontes", "instagrams", "emails", "telefones", "partner_ids", "crm_ids"] as const) linha[k] = (r[k] as unknown[] | null) ?? [];
    if (mudou(r, linha)) { linhas.push(linha); if (r.ativo) desativadas++; }
  }

  // 4. Responsável automático: o representante do CRM mais recente da pessoa.
  const crmPorId = new Map(e.pessoas.crm.map((c) => [c.id, c]));
  const responsaveis: Plano["responsaveis"] = [];
  for (const { id, pessoa } of comId) {
    const r = estadoResp.get(id);
    if (r && (r.sales_rep_id || r.manual)) continue;
    const linhasCrm = pessoa.crmIds.map((c) => crmPorId.get(c)).filter((c) => !!c && (!e.repsAtivos || e.repsAtivos.has(c.sales_rep_id)));
    linhasCrm.sort((a, b) => String(b!.updated_at ?? b!.created_at ?? "").localeCompare(String(a!.updated_at ?? a!.created_at ?? "")) || (a!.id < b!.id ? -1 : 1));
    const rep = linhasCrm[0]?.sales_rep_id;
    if (rep) responsaveis.push({ id, sales_rep_id: rep });
  }

  return {
    fusoes, linhas, responsaveis, gravar, apagar,
    contagem: { pessoas: pessoas.length, novas, atualizadas, fundidas: fusoes.length, desativadas, eventos: derivados.length, gravados: gravar.length, apagados: apagar.length },
  };
}
