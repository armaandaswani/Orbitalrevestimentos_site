/**
 * Quem é a mesma pessoa entre as bases que já temos (aba Arquitetos do portal
 * dos representantes, dono 12/12/2026). Sem IA e sem nome: só e-mail
 * (normEmail, o mesmo do resto do site), telefone (últimos 8 dígitos, como
 * samePhone) e @ do Instagram (minúsculo, sem @).
 *
 * Ordem: cada linha ativa da planilha (aniversarios) é uma pessoa; depois os
 * parceiros, os prospectos do CRM e os contatos dos e-mails entram na pessoa
 * que já tem a mesma chave. Uma chave que aponta para duas pessoas diferentes
 * (e-mail do escritório, telefone da recepção) é ambígua e não junta nada:
 * melhor duas fichas do que misturar duas pessoas.
 * Puro, para testar com node --test.
 */
import { normEmail } from "../arquiteto-match.ts";

export interface AniRow {
  id: string;
  ref: string | null;
  nome: string | null;
  profissao: string | null;
  escritorio: string | null;
  instagram: string | null;
  whatsapp: string | null;
  email: string | null;
  dia: number | null;
  mes: number | null;
  ano: number | null;
  ativo?: boolean | null;
}
export interface ParceiroRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profession: string | null;
  instagram?: string | null;
  coupon_code: string | null;
  birthday?: string | null;
  status?: string | null;
  created_at?: string | null;
}
export interface CrmRow {
  id: string;
  sales_rep_id: string;
  partner_id: string | null;
  prospect_name: string | null;
  prospect_phone: string | null;
  prospect_email: string | null;
  prospect_profession: string | null;
  stage?: string | null;
  first_contact_at?: string | null;
  last_followup_at?: string | null;
  auto_followup_sent_at?: string | null;
  last_reply_at?: string | null;
  meeting_happened_at?: string | null;
  mostruario_sent_at?: string | null;
  mostruario_received_at?: string | null;
  last_specified_at?: string | null;
  project_added_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}
export interface ContatoEmailRow {
  email: string;
  nome: string | null;
  ref: string | null;
  instagram: string | null;
}

/**
 * Um @ do Instagram que a planilha não guarda (tabela arquiteto_instagrams,
 * migração 098, dono 13/12/2026): o @ pessoal de quem já tem ficha (a Bianca
 * escreve pelo @biancamachado.arq e a ficha tem o @iunaarquitetura) ou quem só
 * existe pelo @ (a Ste marcou como arquiteto no Direct). Liga à ficha pela ref
 * da planilha ou pela chave de um registro que já está nela ('par:<id>',
 * 'mail:<e-mail>'…); sem ligação, o @ casa sozinho ou vira ficha nova.
 * Nunca traz aniversário nem e-mail.
 */
export interface ArrobaRow {
  instagram: string;
  ref?: string | null;
  membro?: string | null;
  nome?: string | null;
  profissao?: string | null;
  escritorio?: string | null;
}

/**
 * O mesmo para um WhatsApp (tabela arquiteto_telefones, migração 100, dono
 * 14/12/2026): número que a Ste marcou como arquiteto e alguém do portal ligou
 * a uma ficha ou transformou em ficha. Só o número; nunca aniversário nem e-mail.
 */
export interface TelefoneRow {
  telefone: string;
  ref?: string | null;
  membro?: string | null;
  nome?: string | null;
  profissao?: string | null;
  escritorio?: string | null;
}

export interface FontesPessoas {
  aniversarios: AniRow[];
  parceiros: ParceiroRow[];
  crm: CrmRow[];
  contatosEmail: ContatoEmailRow[];
  telefonesExtras?: TelefoneRow[];
  arrobas?: ArrobaRow[];
}

export interface DadosPessoa {
  nome: string;
  profissao: string | null;
  escritorio: string | null;
  /** O @ principal: o da planilha quando há (é o que o Story de aniversário marca). */
  instagram: string | null;
  /** Os outros @ da mesma pessoa (pessoal, do escritório), sem o principal, em ordem alfabética. */
  instagrams: string[];
  whatsapp: string | null;
  email: string | null;
  emails: string[];
  telefones: string[];
  aniversario_dia: number | null;
  aniversario_mes: number | null;
  aniversario_ano: number | null;
  ref: string | null;
  cupom: string | null;
}

export interface Pessoa {
  chave: string;
  /** Chaves de todos os registros que formam a pessoa ('ani:…', 'par:…', 'crm:…', 'mail:…', 'ig:…'), em ordem. */
  membros: string[];
  aniversarioId: string | null;
  partnerIds: string[];
  crmIds: string[];
  dados: DadosPessoa;
}

const digitos = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const limpo = (s: unknown): string | null => {
  const v = String(s ?? "").trim();
  return v ? v : null;
};

/** E-mail normalizado (Gmail sem pontos e +tag), ou null se não parece e-mail. */
export function chaveEmail(e: unknown): string | null {
  const v = normEmail(e);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
}
/** Últimos 8 dígitos (com ou sem 55 e o 9), ou null com menos de 8. */
export function chaveTelefone(p: unknown): string | null {
  const d = digitos(p);
  return d.length >= 8 ? d.slice(-8) : null;
}
/** "@Fulano.Arq", "instagram.com/fulano.arq/" → "fulano.arq". */
export function chaveInstagram(s: unknown): string | null {
  let v = String(s ?? "").trim().toLowerCase();
  v = v.replace(/^https?:\/\//, "").replace(/^(www\.)?instagram\.com\//, "").replace(/^@+/, "");
  v = v.split(/[/?#\s]/)[0] ?? "";
  return /^[a-z0-9._]{2,30}$/.test(v) ? v : null;
}

/**
 * Parceiros e prospectos do CRM incluem lojista, marceneiro, construtor,
 * instalador e corretor (pré-contato do site). A aba é de arquitetos:
 * fica quem é arquiteto, designer, engenheiro ou não disse a profissão.
 * Quem é da planilha (aniversarios) entra sempre.
 */
const FORA = /(lojist|revend|\bloja\b|marcen|constru|aplicador|instalador|corretor|cliente|propriet)/;
export function ehDoRelacionamento(profissao: unknown): boolean {
  const v = String(profissao ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return !FORA.test(v);
}

type Chave = string;
interface Rascunho {
  chave: string;
  membros: string[];
  aniversarioId: string | null;
  partnerIds: string[];
  crmIds: string[];
  // Na ordem de prioridade: planilha > parceiro > CRM > contato de e-mail > @ avulso.
  nomes: (string | null)[];
  profissoes: (string | null)[];
  escritorios: (string | null)[];
  instagrams: (string | null)[];
  telefonesBrutos: (string | null)[];
  emailsBrutos: (string | null)[];
  aniversario: { dia: number | null; mes: number | null; ano: number | null } | null;
  ref: string | null;
  cupom: string | null;
}

/** "1990-03-14" → {dia:14, mes:3, ano:1990}; "--03-14" ou "2000-03-14" sem ano real fica com o ano. */
function deData(s: unknown): { dia: number; mes: number; ano: number | null } | null {
  const m = /^(\d{4})?-?(\d{2})-(\d{2})/.exec(String(s ?? "").trim());
  if (!m) return null;
  const mes = Number(m[2]), dia = Number(m[3]);
  if (!(mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31)) return null;
  return { dia, mes, ano: m[1] ? Number(m[1]) : null };
}

const porId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function agruparPessoas(f: FontesPessoas): Pessoa[] {
  const pessoas: Rascunho[] = [];
  const indice = new Map<Chave, Set<number>>(); // 'e:…' | 't:…' | 'i:…' → pessoas
  const porParceiro = new Map<string, number>();

  const indexar = (i: number, chaves: (string | null)[]) => {
    for (const c of chaves) {
      if (!c) continue;
      let s = indice.get(c);
      if (!s) indice.set(c, (s = new Set()));
      s.add(i);
    }
  };
  const chavesDe = (emails: unknown[], telefones: unknown[], igs: unknown[]) => [
    ...emails.map((e) => { const k = chaveEmail(e); return k ? `e:${k}` : null; }),
    ...telefones.map((t) => { const k = chaveTelefone(t); return k ? `t:${k}` : null; }),
    ...igs.map((g) => { const k = chaveInstagram(g); return k ? `i:${k}` : null; }),
  ];
  /** A única pessoa com a primeira chave que acha exatamente uma; null se nenhuma é única. */
  const achar = (chaves: (string | null)[]): number | null => {
    for (const c of chaves) {
      if (!c) continue;
      const s = indice.get(c);
      if (s && s.size === 1) return [...s][0];
    }
    return null;
  };
  const nova = (chave: string): number => {
    pessoas.push({
      chave, membros: [], aniversarioId: null, partnerIds: [], crmIds: [],
      nomes: [], profissoes: [], escritorios: [], instagrams: [], telefonesBrutos: [], emailsBrutos: [],
      aniversario: null, ref: null, cupom: null,
    });
    return pessoas.length - 1;
  };

  // 1. Planilha: cada linha ativa é uma pessoa.
  for (const a of [...f.aniversarios].sort(porId)) {
    if (a.ativo === false) continue;
    const i = nova(`ani:${a.id}`);
    const p = pessoas[i];
    p.membros.push(`ani:${a.id}`);
    p.aniversarioId = a.id;
    p.nomes.push(limpo(a.nome)); p.profissoes.push(limpo(a.profissao)); p.escritorios.push(limpo(a.escritorio));
    p.instagrams.push(limpo(a.instagram)); p.telefonesBrutos.push(limpo(a.whatsapp)); p.emailsBrutos.push(limpo(a.email));
    if (a.dia && a.mes) p.aniversario = { dia: a.dia, mes: a.mes, ano: a.ano ?? null };
    p.ref = limpo(a.ref);
    indexar(i, chavesDe([a.email], [a.whatsapp], [a.instagram]));
  }
  // Todas as chaves da planilha antes de casar o resto: a ordem não decide ambiguidade.

  // 2. Parceiros.
  for (const x of [...f.parceiros].sort(porId)) {
    const chaves = chavesDe([x.email], [x.phone], [x.instagram]);
    let i = achar(chaves);
    if (i === null) {
      if (!ehDoRelacionamento(x.profession)) continue;
      i = nova(`par:${x.id}`);
    }
    const p = pessoas[i];
    p.membros.push(`par:${x.id}`);
    p.partnerIds.push(x.id);
    porParceiro.set(x.id, i);
    p.nomes.push(limpo(x.name)); p.profissoes.push(limpo(x.profession)); p.escritorios.push(null);
    p.instagrams.push(limpo(x.instagram)); p.telefonesBrutos.push(limpo(x.phone)); p.emailsBrutos.push(limpo(x.email));
    if (!p.aniversario) { const d = deData(x.birthday); if (d) p.aniversario = d; }
    if (!p.cupom && limpo(x.coupon_code)) p.cupom = String(x.coupon_code).trim().toUpperCase();
    indexar(i, chaves);
  }

  // 3. CRM: linha de parceiro vai com o parceiro; prospecto casa por e-mail e telefone.
  for (const r of [...f.crm].sort(porId)) {
    let i: number | null;
    if (r.partner_id) {
      i = porParceiro.get(r.partner_id) ?? null;
      if (i === null) continue; // parceiro fora da aba (lojista…) ou apagado
    } else {
      const chaves = chavesDe([r.prospect_email], [r.prospect_phone], []);
      i = achar(chaves);
      if (i === null) {
        if (!ehDoRelacionamento(r.prospect_profession)) continue;
        if (!limpo(r.prospect_name) && !chaves.some(Boolean)) continue;
        i = nova(`crm:${r.id}`);
      }
      const p = pessoas[i];
      p.nomes.push(limpo(r.prospect_name)); p.profissoes.push(limpo(r.prospect_profession)); p.escritorios.push(null);
      p.instagrams.push(null); p.telefonesBrutos.push(limpo(r.prospect_phone)); p.emailsBrutos.push(limpo(r.prospect_email));
      indexar(i, chaves);
    }
    pessoas[i].membros.push(`crm:${r.id}`);
    pessoas[i].crmIds.push(r.id);
  }

  // 4. Contatos dos e-mails aos arquitetos: pela ref da planilha, senão pelo e-mail.
  const porRef = new Map<string, number>();
  pessoas.forEach((p, i) => { if (p.ref) porRef.set(p.ref.toUpperCase(), i); });
  const contatos = [...f.contatosEmail].sort((a, b) => (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
  for (const c of contatos) {
    const k = chaveEmail(c.email);
    if (!k) continue;
    const chaves = chavesDe([c.email], [], [c.instagram]);
    let i: number | null = c.ref?.trim() ? porRef.get(c.ref.trim().toUpperCase()) ?? null : null;
    if (i === null) i = achar(chaves);
    if (i === null) i = nova(`mail:${k}`);
    const p = pessoas[i];
    p.membros.push(`mail:${k}`);
    p.nomes.push(limpo(c.nome)); p.profissoes.push(null); p.escritorios.push(null);
    p.instagrams.push(limpo(c.instagram)); p.telefonesBrutos.push(null); p.emailsBrutos.push(limpo(c.email));
    indexar(i, chaves);
  }

  // 5. @ e WhatsApp que a planilha não guarda (migrações 098 e 100): pela ref, pelo registro
  //    indicado, pelo próprio contato; senão, ficha nova ('ig:<@>' ou 'tel:<8 dígitos>').
  const porMembro = new Map<string, number>();
  pessoas.forEach((p, i) => { for (const m of p.membros) porMembro.set(m, i); });
  type Extra = { tipo: "ig" | "tel"; k: string; bruto: string; ref?: string | null; membro?: string | null; nome?: string | null; profissao?: string | null; escritorio?: string | null };
  const extras: Extra[] = [
    ...(f.arrobas ?? []).map((x) => ({ ...x, tipo: "ig" as const, k: chaveInstagram(x.instagram) ?? "", bruto: String(x.instagram ?? "") })),
    ...(f.telefonesExtras ?? []).map((x) => ({ ...x, tipo: "tel" as const, k: chaveTelefone(x.telefone) ?? "", bruto: digitos(x.telefone) })),
  ].filter((x) => x.k);
  const membroDe = (x: Extra) => `${x.tipo}:${x.k}`;
  extras.sort((a, b) => (membroDe(a) < membroDe(b) ? -1 : membroDe(a) > membroDe(b) ? 1 : 0));
  const chaveDe = (x: Extra) => (x.tipo === "ig" ? `i:${x.k}` : `t:${x.k}`);
  const ligada = (x: Extra): number | null => {
    const r = x.ref?.trim() ? porRef.get(x.ref.trim().toUpperCase()) ?? null : null;
    return r ?? (x.membro?.trim() ? porMembro.get(x.membro.trim()) ?? null : null);
  };
  const aplicar = (x: Extra, alvo: number | null) => {
    let i = alvo;
    if (i === null) {
      const ja = indice.get(chaveDe(x));
      if (ja && ja.size > 1) return; // contato de duas fichas (sócias do mesmo escritório): não decide de quem é
      i = ja ? [...ja][0] : nova(membroDe(x));
    }
    const p = pessoas[i];
    p.membros.push(membroDe(x));
    porMembro.set(membroDe(x), i);
    p.nomes.push(limpo(x.nome)); p.profissoes.push(limpo(x.profissao)); p.escritorios.push(limpo(x.escritorio));
    p.instagrams.push(x.tipo === "ig" ? x.k : null); p.telefonesBrutos.push(x.tipo === "tel" ? x.bruto : null); p.emailsBrutos.push(null);
    if (!p.ref && limpo(x.ref)) { p.ref = String(x.ref).trim().toUpperCase(); porRef.set(p.ref, i); }
    indexar(i, [chaveDe(x)]);
  };
  // A ligação pode apontar para uma ficha que outra linha desta lista cria (ex.: um WhatsApp ligado
  // à ficha que nasceu de um @): roda até ninguém mais se ligar; o que sobra casa pelo contato.
  let fila = extras;
  for (let andou = true; andou && fila.length;) {
    andou = false;
    const resto: Extra[] = [];
    for (const x of fila) {
      if (porMembro.has(membroDe(x))) continue;
      const i = ligada(x);
      if (i === null && (x.ref?.trim() || x.membro?.trim())) { resto.push(x); continue; }
      aplicar(x, i);
      andou = true;
    }
    fila = resto;
  }
  for (const x of fila) if (!porMembro.has(membroDe(x))) aplicar(x, null);

  return pessoas.map((p) => {
    const primeiro = (l: (string | null)[]) => l.find((v) => !!v) ?? null;
    const emails = [...new Set(p.emailsBrutos.map(chaveEmail).filter((v): v is string => !!v))].sort();
    const telefones = [...new Set(p.telefonesBrutos.map(digitos).filter((v) => v.length >= 8))].sort();
    const igs = [...new Set(p.instagrams.map(chaveInstagram).filter((v): v is string => !!v))];
    const ig = igs[0] ?? null;
    const emailExibir = primeiro(p.emailsBrutos.map((e) => (chaveEmail(e) ? String(e).trim().toLowerCase() : null)));
    return {
      chave: p.chave,
      membros: p.membros,
      aniversarioId: p.aniversarioId,
      partnerIds: [...p.partnerIds].sort(),
      crmIds: [...p.crmIds].sort(),
      dados: {
        nome: primeiro(p.nomes) ?? emailExibir ?? (ig ? `@${ig}` : "Sem nome"),
        profissao: primeiro(p.profissoes),
        escritorio: primeiro(p.escritorios),
        instagram: ig,
        instagrams: igs.slice(1).sort(),
        whatsapp: primeiro(p.telefonesBrutos.map((t) => (digitos(t).length >= 8 ? String(t).trim() : null))),
        email: emailExibir,
        emails,
        telefones,
        aniversario_dia: p.aniversario?.dia ?? null,
        aniversario_mes: p.aniversario?.mes ?? null,
        aniversario_ano: p.aniversario?.ano ?? null,
        ref: p.ref,
        cupom: p.cupom,
      },
    };
  });
}
