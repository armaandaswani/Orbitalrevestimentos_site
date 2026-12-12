// Consolidação da aba Arquitetos contra um banco em memória com a mesma
// interface do supabase-js: lê as fontes em páginas, grava fichas e eventos,
// não duplica na segunda rodada e acusa a migração que falta. Dados inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { consolidar, atualizarResumo, MigracaoPendente } from "./servidor.ts";

function bancoFalso(tabelas, { semTabelas = [], semColunas = {} } = {}) {
  const log = [];
  const from = (nome) => {
    const q = { op: "select", filtros: [], ordem: [], de: 0, ate: Infinity, lim: Infinity, valor: null, conflito: null, cols: "*" };
    const linhas = () => (tabelas[nome] ??= []);
    const passa = (r) => q.filtros.every((f) => f(r));
    const exec = () => {
      log.push({ tabela: nome, op: q.op });
      if (semTabelas.includes(nome)) return { data: null, error: { code: "PGRST205", message: `Could not find the table 'public.${nome}' in the schema cache` } };
      const faltam = (semColunas[nome] ?? []).filter((c) => q.cols.split(",").map((s) => s.trim()).includes(c));
      if (q.op === "select" && faltam.length) return { data: null, error: { code: "42703", message: `column ${nome}.${faltam[0]} does not exist` } };
      if (q.op === "select") {
        let r = linhas().filter(passa);
        for (const [k, asc] of [...q.ordem].reverse()) r = [...r].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1));
        r = r.slice(q.de, Math.min(q.ate + 1, q.de + q.lim));
        if (q.cols !== "*") { const cs = q.cols.split(",").map((s) => s.trim()); r = r.map((l) => Object.fromEntries(cs.map((c) => [c, l[c] ?? null]))); }
        return { data: structuredClone(r), error: null };
      }
      if (q.op === "update") { for (const r of linhas().filter(passa)) Object.assign(r, structuredClone(q.valor)); return { data: null, error: null }; }
      if (q.op === "delete") { tabelas[nome] = linhas().filter((r) => !passa(r)); return { data: null, error: null }; }
      if (q.op === "insert") { for (const v of [].concat(q.valor)) linhas().push(structuredClone(v)); return { data: null, error: null }; }
      if (q.op === "upsert") {
        for (const v of [].concat(q.valor)) {
          const ja = linhas().find((r) => r[q.conflito] === v[q.conflito]);
          if (ja) Object.assign(ja, structuredClone(v)); else linhas().push({ ...(nome === "arquitetos" ? { sales_rep_id: null, responsavel_manual: false } : {}), ...structuredClone(v), id: v.id ?? `ev-${linhas().length}` });
        }
        return { data: null, error: null };
      }
    };
    const b = {
      select(c = "*") { q.cols = c; return b; },
      eq(k, v) { q.filtros.push((r) => r[k] === v); return b; },
      is(k, v) { q.filtros.push((r) => (r[k] ?? null) === v); return b; },
      not(k, _op, v) { q.filtros.push((r) => (r[k] ?? null) !== v); return b; },
      in(k, v) { q.filtros.push((r) => v.includes(r[k])); return b; },
      or(expr) {
        const cs = expr.split(",").map((p) => p.split(".")[0]);
        q.filtros.push((r) => cs.some((c) => r[c] != null)); return b;
      },
      order(k, o) { q.ordem.push([k, o?.ascending !== false]); return b; },
      range(de, ate) { q.de = de; q.ate = ate; return b; },
      limit(n) { q.lim = n; return b; },
      update(v) { q.op = "update"; q.valor = v; return b; },
      delete() { q.op = "delete"; return b; },
      insert(v) { q.op = "insert"; q.valor = v; return b; },
      upsert(v, o) { q.op = "upsert"; q.valor = v; q.conflito = o?.onConflict ?? "id"; return b; },
      then(ok, falha) { return Promise.resolve(exec()).then(ok, falha); },
    };
    return b;
  };
  return { from, log, tabelas };
}

const AGORA = new Date("2026-12-12T15:00:00Z");
const atras = (d) => new Date(AGORA.getTime() - d * 86_400_000).toISOString();

function seed() {
  return {
    arquitetos: [], arquiteto_eventos: [], arquitetos_consolidacoes: [],
    sales_reps: [{ id: "rep-f", status: "active" }, { id: "rep-x", status: "inactive" }],
    aniversarios: Array.from({ length: 1203 }, (_, i) => ({ id: `a${String(i).padStart(4, "0")}`, ref: `P${i}`, nome: `Arq ${i}`, profissao: "Arquiteta", escritorio: null, instagram: null, whatsapp: null, email: `arq${i}@x.com`, dia: 1, mes: 1, ano: null, ativo: true })),
    partners: [{ id: "p1", name: "Arq 5", email: "ARQ5@x.com", phone: "92911112222", profession: "Arquiteta", instagram: "arq5", coupon_code: "ARQ5", birthday: null, status: "active", created_at: atras(60), portal_password: "segredo" }],
    rep_partner_crm: [{ id: "c1", sales_rep_id: "rep-f", partner_id: "p1", first_contact_at: atras(40), updated_at: atras(40) },
                      { id: "c2", sales_rep_id: "rep-x", partner_id: null, prospect_name: "Novo", prospect_phone: "92933334444", updated_at: atras(2) }],
    rep_partner_notes: [{ id: "n1", crm_id: "c1", kind: "note", body: "Liguei", author: null, created_at: atras(35) }],
    rep_meetings: [{ id: "m1", crm_id: "c2", partner_id: null, title: "Visita", scheduled_at: atras(-3), status: "scheduled", location: null }],
    arq_email_fila: [{ id: "f1", assunto: "Amostras" }],
    arq_email_envios: [{ fila_id: "f1", email: "arq7@x.com", aberto_em: atras(1), clicou_em: null }, { fila_id: "f1", email: "arq8@x.com", aberto_em: null, clicou_em: null }],
    coupon_uses: [{ id: "u1", coupon_code: "ARQ5", space: "Cozinha", product_name: "Terracota", sale_status: null, created_at: atras(20) }],
    arq_email_contatos: [],
  };
}

test("consolida 1.203 fichas em páginas, sem duplicar na segunda rodada", async () => {
  const db = bancoFalso(seed());
  const r1 = await consolidar(db, "teste", AGORA);
  assert.equal(r1.novas, 1204);
  assert.equal(db.tabelas.arquitetos.length, 1204);
  const arq5 = db.tabelas.arquitetos.find((a) => a.chave === "ani:a0005");
  assert.deepEqual(arq5.partner_ids, ["p1"]);
  assert.equal(arq5.sales_rep_id, "rep-f");
  assert.equal(arq5.ultimo_contato_tipo, "anotacao");
  assert.equal(arq5.cupom, "ARQ5");
  assert.equal(arq5.portal_password, undefined);
  const novo = db.tabelas.arquitetos.find((a) => a.chave === "crm:c2");
  assert.equal(novo.sales_rep_id ?? null, null, "representante inativo não vira responsável");
  assert.ok(novo.proxima_reuniao_em);
  const arq7 = db.tabelas.arquitetos.find((a) => a.chave === "ani:a0007");
  assert.equal(arq7.ultimo_sinal_resumo, "Abriu o e-mail “Amostras”");
  assert.equal(arq7.ultimo_contato_em ?? null, null);
  const nEventos = db.tabelas.arquiteto_eventos.length;
  assert.ok(nEventos >= 5);
  const r2 = await consolidar(db, "teste", AGORA);
  assert.equal(r2.novas + r2.atualizadas + r2.gravados + r2.apagados + r2.fundidas, 0, JSON.stringify(r2));
  assert.equal(db.tabelas.arquiteto_eventos.length, nEventos);
  assert.equal(db.tabelas.arquitetos_consolidacoes.length, 2);
});

test("sem a migração 097: avisa em vez de quebrar", async () => {
  const db = bancoFalso(seed(), { semTabelas: ["arquitetos"] });
  await assert.rejects(consolidar(db, "teste", AGORA), MigracaoPendente);
});

test("banco antigo (sem partners.instagram nem tabelas de e-mail) ainda consolida", async () => {
  const db = bancoFalso(seed(), { semColunas: { partners: ["instagram"] }, semTabelas: ["arq_email_envios", "arq_email_contatos"] });
  const r = await consolidar(db, "teste", AGORA);
  assert.equal(r.novas, 1204);
});

test("contato registrado à mão refaz o resumo da ficha", async () => {
  const db = bancoFalso(seed());
  await consolidar(db, "teste", AGORA);
  const a = db.tabelas.arquitetos.find((x) => x.chave === "ani:a0009");
  db.tabelas.arquiteto_eventos.push({ id: "x", arquiteto_id: a.id, origem: "portal:1", tipo: "ligacao", canal: "telefone", ocorrido_em: atras(0), resumo: "Liguei", fonte: "portal", conta_contato: true, interesse: false });
  await atualizarResumo(db, a.id, AGORA);
  assert.equal(a.ultimo_contato_tipo, "ligacao");
  const r = await consolidar(db, "teste", AGORA);
  assert.equal(r.atualizadas + r.apagados, 0);
  assert.ok(db.tabelas.arquiteto_eventos.some((e) => e.origem === "portal:1"));
});

test("fonte principal que falha ou volta vazia não apaga a lista", async () => {
  const db = bancoFalso(seed());
  await consolidar(db, "teste", AGORA);
  const antes = JSON.stringify(db.tabelas.arquitetos);
  // CRM sumiu do cache do esquema: a rodada para, nada muda.
  const semCrm = bancoFalso({ ...db.tabelas }, { semTabelas: ["rep_partner_crm"] });
  await assert.rejects(consolidar(semCrm, "teste", AGORA), /rep_partner_crm/);
  // Planilha lida vazia: sairiam quase todas as fichas, a trava segura.
  db.tabelas.aniversarios = [];
  await assert.rejects(consolidar(db, "teste", AGORA), /Consolidação parada/);
  assert.equal(JSON.stringify(db.tabelas.arquitetos), antes);
});
