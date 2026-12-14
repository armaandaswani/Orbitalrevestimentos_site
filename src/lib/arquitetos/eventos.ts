/**
 * Linha do tempo de cada arquiteto, montada do que já está no Supabase (etapa 1
 * da aba Arquitetos, dono 12/12/2026). Sem IA: cada linha de origem vira um
 * evento com tipo, canal, data e um resumo curto copiado da própria origem.
 *
 * "Último contato" = conversa de verdade (conta_contato): WhatsApp (Ste ou
 * rep), pré-contato pelo site, projeto enviado pelo portal, reunião realizada
 * ou marcada na conversa, ligação/mensagem/anotação de um representante e,
 * nas próximas etapas, Direct e resposta de e-mail. E-mail aberto ou clicado
 * é sinal de interesse (interesse): aparece, mas não zera o contador.
 * Mensagem automática do follow-up (autor "Sistema") e o que é só do sistema
 * (reunião cancelada, cadastro, venda) também não zeram.
 * Puro, para testar com node --test.
 */
import { chaveEmail } from "./identidade.ts";
import type { CrmRow, ParceiroRow } from "./identidade.ts";
import { CONHECIA, VIU_PAINEL, RESULTADO, INTERESSE, INTERESSE_SIM, MOTIVOS, MOTIVO_OUTRO, canalDe, type RespostasSaida } from "../emails-arquitetos/saida.ts";

export const FONTE_CONSOLIDACAO = "consolidacao";

export interface Evento {
  arquiteto_id: string;
  origem: string;
  tipo: string;
  canal: string | null;
  ocorrido_em: string;
  resumo: string | null;
  link: string | null;
  autor: string | null;
  fonte: string;
  conta_contato: boolean;
  interesse: boolean;
}

export interface NotaRow { id: string; crm_id: string; kind: string | null; body: string | null; author: string | null; created_at: string | null }
export interface ReuniaoRow { id: string; crm_id: string | null; partner_id: string | null; title: string | null; scheduled_at: string | null; status: string | null; location: string | null }
export interface EnvioRow { fila_id: string; email: string; aberto_em: string | null; clicou_em: string | null }
export interface CupomRow { id: string; coupon_code: string | null; space: string | null; product_name: string | null; sale_status: string | null; created_at: string | null }
/** Etapa 4: o que a pessoa fez com os e-mails (tabelas arq_email_*). */
export type SaidaRow = Partial<RespostasSaida> & { email: string; escolha: string | null; criado_em: string | null; atualizado_em: string | null };
export interface DescadastroRow { email: string; origem: string | null; created_at: string | null }
export interface DevolvidoRow { email: string; motivo: string | null; ref: string | null; trocado_por: string | null; created_at: string | null }
export interface VotoRow { fila_id: string; email: string; util: boolean | null; created_at: string | null }

export interface FontesEventos {
  notas: NotaRow[];
  reunioes: ReuniaoRow[];
  envios: EnvioRow[];
  /** arq_email_fila.id → assunto */
  assuntos: Record<string, string>;
  cupons: CupomRow[];
  crm: CrmRow[];
  parceiros: ParceiroRow[];
  saidas?: SaidaRow[];
  descadastros?: DescadastroRow[];
  /** arq_email_mensais: quem pediu 1 e-mail por mês e continua assim */
  mensais?: { email: string }[];
  devolvidos?: DevolvidoRow[];
  votos?: VotoRow[];
}

/** O que a consolidação precisa saber de cada pessoa já com o id da ficha. */
export interface PessoaComId {
  id: string;
  partnerIds: string[];
  crmIds: string[];
  emails: string[];
  cupom: string | null;
  /** Ref da planilha (P123): o e-mail devolvido guarda a ref de quem era. */
  ref?: string | null;
}

const curto = (lista: readonly { value: string; curto: string }[], v: string | null | undefined) => (v ? lista.find((o) => o.value === v)?.curto ?? null : null);
const umaLinha = (s: string) => s.replace(/\s+/g, " ").trim();

/** Respostas da /sair em palavras curtas, na ordem das telas. Recado vai por último, entre aspas. */
export function respostasDaSaida(s: SaidaRow): string[] {
  const r: string[] = [];
  const add = (x: string | null | undefined) => { if (x) r.push(x); };
  add(curto(CONHECIA, s.conhecia));
  add(canalDe(s, 60) || null);
  add(curto(VIU_PAINEL, s.viu_painel));
  add(curto(RESULTADO, s.resultado));
  add(curto(INTERESSE, s.interesse));
  for (const m of s.motivos ?? []) {
    const c = curto(MOTIVOS, m);
    add(m === MOTIVO_OUTRO && s.motivo_outro?.trim() ? `${c}: ${umaLinha(s.motivo_outro)}` : c);
  }
  if (s.recado?.trim()) r.push(`recado: “${umaLinha(s.recado)}”`);
  return r;
}

const HORA = 3_600_000;
const quando = (s: unknown): number | null => {
  if (!s) return null;
  const t = Date.parse(String(s));
  return Number.isFinite(t) ? t : null;
};
const iso = (t: number) => new Date(t).toISOString();
const corta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

type Classe = Pick<Evento, "tipo" | "canal" | "conta_contato" | "resumo" | "link" | "autor">;

/** Texto da nota sem as linhas que só têm link; o primeiro link de conversa ou projeto vira o link do evento. */
function limparCorpo(body: string): { texto: string; link: string | null } {
  let link: string | null = null;
  const linhas: string[] = [];
  for (const l of body.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(Conversa|Ver o projeto|Link):\s*(https?:\/\/\S+)\s*$/i.exec(l);
    if (m) { link ??= m[2]; continue; }
    if (/^WhatsApp:\s*https?:\/\/wa\.me\/\S+$/i.test(l)) continue;
    linhas.push(l);
  }
  return { texto: corta(linhas.join(" · "), 220), link };
}

/** Uma nota do CRM (rep_partner_notes) → tipo do evento e se é conversa de verdade. */
export function classificarNota(n: Pick<NotaRow, "kind" | "author" | "body">): Classe {
  const autor = n.author?.trim() || null;
  const { texto, link } = limparCorpo(n.body ?? "");
  const resumo = texto || null;
  const base = { resumo, link, autor };
  switch (n.kind) {
    case "system":
      if (/^Reuni[aã]o cancelada/i.test(texto)) return { ...base, tipo: "reuniao_cancelada", canal: autor === "Ste (IA)" ? "whatsapp" : "crm", conta_contato: autor === "Ste (IA)" };
      if (autor === "Ste (IA)") return { ...base, tipo: "whatsapp", canal: "whatsapp", conta_contato: true };
      if (autor === "Site") return { ...base, tipo: "pre_contato", canal: "site", conta_contato: true };
      if (autor === "Portal do parceiro") return { ...base, tipo: "projeto_enviado", canal: "portal", conta_contato: true };
      return { ...base, tipo: "sistema", canal: "crm", conta_contato: false };
    case "meeting":
      // Notas do "como foi a reunião?" do portal: falta não é conversa; reunião feita é.
      if (/n[aã]o compareceu|^Reuni[aã]o de .* n[aã]o aconteceu/i.test(texto)) return { ...base, tipo: "reuniao_falhou", canal: "crm", conta_contato: false };
      if (/^(Reuni[aã]o realizada|Resultado da reuni[aã]o)/i.test(texto)) return { ...base, tipo: "reuniao", canal: "reuniao", conta_contato: true };
      return { ...base, tipo: "reuniao_agendada", canal: autor === "Ste (IA)" ? "whatsapp" : "crm", conta_contato: true };
    case "message":
      if (autor === "Sistema") return { ...base, tipo: "mensagem_automatica", canal: "whatsapp", conta_contato: false };
      return { ...base, tipo: "mensagem", canal: "whatsapp", conta_contato: true };
    case "call":
      return { ...base, tipo: "ligacao", canal: "telefone", conta_contato: true };
    case "followup":
      return { ...base, tipo: "followup", canal: "crm", conta_contato: true };
    default:
      // "note": o que o representante escreve no CRM hoje é o registro de um contato.
      return { ...base, tipo: "anotacao", canal: "crm", conta_contato: true };
  }
}

const CAMPOS_CRM: { campo: keyof CrmRow; tipo: string; canal: string; contato: boolean; resumo: string }[] = [
  { campo: "first_contact_at", tipo: "primeiro_contato", canal: "crm", contato: true, resumo: "Primeiro contato registrado no CRM" },
  { campo: "last_reply_at", tipo: "resposta", canal: "whatsapp", contato: true, resumo: "Respondeu a mensagem" },
  { campo: "last_followup_at", tipo: "followup", canal: "crm", contato: true, resumo: "Follow-up registrado no CRM" },
  { campo: "meeting_happened_at", tipo: "reuniao", canal: "crm", contato: true, resumo: "Reunião realizada" },
  { campo: "mostruario_sent_at", tipo: "mostruario_enviado", canal: "crm", contato: false, resumo: "Mostruário enviado" },
  { campo: "mostruario_received_at", tipo: "mostruario_recebido", canal: "crm", contato: false, resumo: "Recebeu o mostruário" },
  { campo: "last_specified_at", tipo: "especificou", canal: "crm", contato: false, resumo: "Especificou a Orbital num projeto" },
  { campo: "project_added_at", tipo: "projeto_adicionado", canal: "crm", contato: false, resumo: "Projeto adicionado no CRM" },
];

const STATUS_VENDA: Record<string, string> = { em_orcamento: "em orçamento", concluido: "concluído" };

/**
 * externos: contatos gravados por outra fonte (o WhatsApp da Ste, etapa 2). Entram só
 * na regra das 12 h, para a data de contato do CRM da mesma conversa não virar outro evento.
 */
export function eventosDerivados(
  pessoas: PessoaComId[], f: FontesEventos, agora: Date,
  externos: Pick<Evento, "arquiteto_id" | "ocorrido_em" | "conta_contato">[] = [],
): Evento[] {
  const fim = agora.getTime();
  const porCrm = new Map<string, string>();
  const porParceiro = new Map<string, string>();
  const porCupom = new Map<string, string>();
  const contagemEmail = new Map<string, string[]>();
  for (const p of pessoas) {
    for (const c of p.crmIds) porCrm.set(c, p.id);
    for (const x of p.partnerIds) porParceiro.set(x, p.id);
    if (p.cupom) porCupom.set(p.cupom.toUpperCase(), p.id);
    for (const e of p.emails) contagemEmail.set(e, [...(contagemEmail.get(e) ?? []), p.id]);
  }
  // E-mail que está em duas fichas não decide de quem foi a abertura.
  const porEmail = new Map([...contagemEmail].filter(([, ids]) => ids.length === 1).map(([e, ids]) => [e, ids[0]]));

  const saida = new Map<string, Evento>();
  const por = (e: Evento) => {
    const ja = saida.get(e.origem);
    if (!ja || e.ocorrido_em > ja.ocorrido_em) saida.set(e.origem, e);
  };
  const ev = (arquiteto_id: string, origem: string, t: number, c: Classe, interesse = false): Evento => ({
    arquiteto_id, origem, ocorrido_em: iso(t), fonte: FONTE_CONSOLIDACAO, interesse,
    tipo: c.tipo, canal: c.canal, resumo: c.resumo, link: c.link, autor: c.autor, conta_contato: c.conta_contato,
  });

  // 1. Notas do CRM.
  for (const n of f.notas) {
    const arq = porCrm.get(n.crm_id);
    const t = quando(n.created_at);
    if (!arq || t === null || t > fim) continue;
    por(ev(arq, `nota:${n.id}`, t, classificarNota(n)));
  }

  // 2. Reuniões da agenda dos representantes.
  for (const r of f.reunioes) {
    if (r.status === "cancelled") continue;
    const arq = (r.crm_id && porCrm.get(r.crm_id)) || (r.partner_id && porParceiro.get(r.partner_id)) || null;
    const t = quando(r.scheduled_at);
    if (!arq || t === null) continue;
    const resumo = corta([r.title?.trim(), r.location?.trim()].filter(Boolean).join(" · "), 220) || null;
    const feita = r.status === "completed" && t <= fim;
    const tipo = feita ? "reuniao" : t > fim ? "reuniao_marcada" : "reuniao_pendente";
    por(ev(arq, `reuniao:${r.id}`, t, { tipo, canal: "reuniao", conta_contato: feita, resumo, link: null, autor: null }));
  }

  // 3. Datas do CRM. As de contato só entram se não houver outro contato a menos de 12 h
  //    (a nota da Ste e o first_contact_at da mesma conversa viram um evento só).
  const contatos = new Map<string, number[]>();
  for (const e of externos) if (e.conta_contato) contatos.set(e.arquiteto_id, [...(contatos.get(e.arquiteto_id) ?? []), Date.parse(e.ocorrido_em)]);
  // Marcas que não são conversa: o follow-up automático e a falta na reunião também gravam
  // last_followup_at no CRM, no mesmo minuto. Essa data não vira contato.
  const naoConversa = new Map<string, number[]>();
  for (const e of saida.values()) {
    const t = Date.parse(e.ocorrido_em);
    if (e.conta_contato) contatos.set(e.arquiteto_id, [...(contatos.get(e.arquiteto_id) ?? []), t]);
    else if (e.tipo === "mensagem_automatica" || e.tipo === "reuniao_falhou") naoConversa.set(e.arquiteto_id, [...(naoConversa.get(e.arquiteto_id) ?? []), t]);
  }
  for (const r of f.crm) {
    const arq = porCrm.get(r.id);
    const t = quando(r.auto_followup_sent_at);
    if (arq && t !== null) naoConversa.set(arq, [...(naoConversa.get(arq) ?? []), t]);
  }
  const datas: { arq: string; crm: string; t: number; def: (typeof CAMPOS_CRM)[number] }[] = [];
  for (const r of f.crm) {
    const arq = porCrm.get(r.id);
    if (!arq) continue;
    for (const def of CAMPOS_CRM) {
      const t = quando(r[def.campo]);
      if (t !== null && t <= fim) datas.push({ arq, crm: r.id, t, def });
    }
  }
  datas.sort((a, b) => a.t - b.t || (a.crm < b.crm ? -1 : a.crm > b.crm ? 1 : 0) || CAMPOS_CRM.indexOf(a.def) - CAMPOS_CRM.indexOf(b.def));
  for (const d of datas) {
    if (d.def.contato) {
      if (d.def.campo === "last_followup_at" && (naoConversa.get(d.arq) ?? []).some((x) => Math.abs(x - d.t) < 10 * 60_000)) continue;
      const ja = contatos.get(d.arq) ?? [];
      if (ja.some((x) => Math.abs(x - d.t) < 12 * HORA)) continue;
      contatos.set(d.arq, [...ja, d.t]);
    }
    por(ev(d.arq, `crm:${d.crm}:${String(d.def.campo)}`, d.t, { tipo: d.def.tipo, canal: d.def.canal, conta_contato: d.def.contato, resumo: d.def.resumo, link: null, autor: null }));
  }

  // 4. E-mails aos arquitetos: abriu ou clicou (sinal de interesse).
  for (const e of f.envios) {
    const k = chaveEmail(e.email);
    const arq = k ? porEmail.get(k) : undefined;
    const ab = quando(e.aberto_em), cl = quando(e.clicou_em);
    if (!arq || !k || (ab === null && cl === null)) continue;
    const t = Math.max(ab ?? 0, cl ?? 0);
    if (t > fim) continue;
    const assunto = f.assuntos[e.fila_id];
    const oque = assunto ? ` “${corta(assunto, 90)}”` : "";
    por(ev(arq, `email:${e.fila_id}:${k}`, t, {
      tipo: cl !== null ? "email_clicado" : "email_aberto", canal: "email", conta_contato: false,
      resumo: cl !== null ? `Clicou no e-mail${oque}` : `Abriu o e-mail${oque}`, link: null, autor: null,
    }, true));
  }

  // 4b. Etapa 4 (dono, 14/12/2026): o que a pessoa fez com os e-mails. Nada disso é conversa.
  const daFicha = (email: string | null | undefined) => {
    const k = chaveEmail(email);
    return k ? { k, arq: porEmail.get(k) } : { k: null, arq: undefined };
  };
  const porRef = new Map(pessoas.filter((p) => p.ref).map((p) => [String(p.ref).trim().toUpperCase(), p.id]));
  const email4 = (arq: string, origem: string, t: number, tipo: string, resumo: string, interesse = false) =>
    por(ev(arq, origem, t, { tipo, canal: "email", conta_contato: false, resumo: corta(resumo, 220), link: null, autor: null }, interesse));

  const fora = new Map<string, DescadastroRow>();
  for (const d of f.descadastros ?? []) { const k = chaveEmail(d.email); if (k) fora.set(k, d); }
  const mensais = new Set((f.mensais ?? []).map((m) => chaveEmail(m.email)).filter(Boolean));
  const respondeu = new Set<string>();
  for (const s of f.saidas ?? []) {
    const { k, arq } = daFicha(s.email);
    const t = quando(s.atualizado_em) ?? quando(s.criado_em);
    if (!k || !arq || t === null || t > fim || !s.escolha) continue;
    const d = fora.get(k);
    const saiu = s.escolha === "saiu" && !!d;
    const mensal = s.escolha === "mensal" && mensais.has(k);
    const [tipo, abre] = saiu ? ["saiu_da_lista", "Saiu da lista dos e-mails"]
      : mensal ? ["email_mensal", "Pediu 1 e-mail por mês"]
      : ["email_ficou", "Abriu a página de sair e ficou na lista"];
    respondeu.add(k);
    email4(arq, `saida:${k}`, t, tipo, [abre, ...respostasDaSaida(s)].join(" · "), s.interesse === INTERESSE_SIM);
  }
  for (const [k, d] of fora) {
    const arq = porEmail.get(k);
    const t = quando(d.created_at);
    if (!arq || t === null || t > fim) continue;
    if (respondeu.has(k)) continue;
    // "reclamacao" = o Brevo avisou spam OU descadastro pelo provedor; os dois chegam iguais aqui.
    const como = d.origem === "reclamacao" ? " pelo provedor de e-mail (descadastro ou denúncia de spam)"
      : d.origem === "botao_do_provedor" ? " pelo botão do provedor" : "";
    email4(arq, `saida:${k}`, t, "saiu_da_lista", `Saiu da lista dos e-mails${como}`);
  }
  for (const d of f.devolvidos ?? []) {
    const { k, arq } = daFicha(d.email);
    const dono = arq ?? (d.ref?.trim() ? porRef.get(d.ref.trim().toUpperCase()) : undefined);
    const t = quando(d.created_at);
    if (!k || !dono || t === null || t > fim) continue;
    const novo = chaveEmail(d.trocado_por);
    email4(dono, `devolvido:${k}`, t, "email_devolvido",
      `O e-mail ${k} não chega${d.motivo?.trim() ? ` (${umaLinha(d.motivo)})` : ""}${novo ? `; trocado por ${novo}` : ""}`);
  }
  for (const v of f.votos ?? []) {
    const { k, arq } = daFicha(v.email);
    const t = quando(v.created_at);
    if (!k || !arq || t === null || t > fim || v.util === null) continue;
    const assunto = f.assuntos[v.fila_id];
    if (v.util) email4(arq, `voto:${v.fila_id}:${k}`, t, "email_util", `Achou útil o e-mail${assunto ? ` “${corta(assunto, 90)}”` : ""}`, true);
    else email4(arq, `voto:${v.fila_id}:${k}`, t, "email_nao_util", "Disse que o e-mail não foi útil");
  }

  // 5. Projetos com o cupom do parceiro.
  for (const c of f.cupons) {
    if (c.sale_status === "cancelado") continue;
    const arq = c.coupon_code ? porCupom.get(c.coupon_code.trim().toUpperCase()) : undefined;
    const t = quando(c.created_at);
    if (!arq || t === null || t > fim) continue;
    const oque = [c.space?.trim(), c.product_name?.trim()].filter(Boolean).join(" · ");
    const status = c.sale_status ? STATUS_VENDA[c.sale_status] : null;
    por(ev(arq, `cupom:${c.id}`, t, {
      tipo: "venda", canal: "cupom", conta_contato: false, link: null, autor: null,
      resumo: corta(`Projeto com o cupom${oque ? `: ${oque}` : ""}${status ? ` (${status})` : ""}`, 220),
    }));
  }

  // 6. Cadastro como parceiro.
  for (const x of f.parceiros) {
    const arq = porParceiro.get(x.id);
    const t = quando(x.created_at);
    if (!arq || t === null || t > fim) continue;
    por(ev(arq, `parceiro:${x.id}`, t, { tipo: "virou_parceiro", canal: "portal", conta_contato: false, resumo: "Virou parceiro(a) da Orbital", link: null, autor: null }));
  }

  return [...saida.values()].sort((a, b) => (a.origem < b.origem ? -1 : a.origem > b.origem ? 1 : 0));
}

export interface Resumo {
  ultimo_contato_em: string | null;
  ultimo_contato_tipo: string | null;
  ultimo_contato_resumo: string | null;
  ultimo_sinal_em: string | null;
  ultimo_sinal_resumo: string | null;
  proxima_reuniao_em: string | null;
}

type EventoResumivel = Pick<Evento, "tipo" | "ocorrido_em" | "resumo" | "conta_contato" | "interesse" | "origem">;

/** Último contato de verdade, último sinal de interesse e próxima reunião. Nada no futuro conta como contato. */
export function resumoDosEventos(eventos: EventoResumivel[], agora: Date): Resumo {
  const fim = agora.getTime();
  let contato: { t: number; e: EventoResumivel } | null = null;
  let sinal: { t: number; e: EventoResumivel } | null = null;
  let reuniao: number | null = null;
  const depois = (t: number, e: EventoResumivel, atual: { t: number; e: EventoResumivel } | null) =>
    !atual || t > atual.t || (t === atual.t && e.origem > atual.e.origem);
  for (const e of eventos) {
    const t = quando(e.ocorrido_em);
    if (t === null) continue;
    if (t <= fim) {
      if (e.conta_contato && depois(t, e, contato)) contato = { t, e };
      if (e.interesse && depois(t, e, sinal)) sinal = { t, e };
    } else if (e.tipo === "reuniao_marcada" && (reuniao === null || t < reuniao)) reuniao = t;
  }
  return {
    ultimo_contato_em: contato ? iso(contato.t) : null,
    ultimo_contato_tipo: contato?.e.tipo ?? null,
    ultimo_contato_resumo: contato?.e.resumo ? corta(contato.e.resumo, 140) : null,
    ultimo_sinal_em: sinal ? iso(sinal.t) : null,
    ultimo_sinal_resumo: sinal?.e.resumo ? corta(sinal.e.resumo, 140) : null,
    proxima_reuniao_em: reuniao !== null ? iso(reuniao) : null,
  };
}
