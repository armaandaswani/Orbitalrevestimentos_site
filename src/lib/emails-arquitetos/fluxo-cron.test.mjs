// Roda o enviarDoDia de verdade, dia a dia, contra um banco em memória, para
// conferir que o cron segue a agenda do fluxo contínuo (dono, 07/12/2026).
import test from "node:test";
import assert from "node:assert/strict";
import { enviarDoDia } from "./servidor.ts";
import { agendaFluxo } from "./calendario.ts";

function bancoFalso(tabelas) {
  let relogio = 0;
  return {
    from(nome) {
      const t = (tabelas[nome] ??= []);
      const q = { op: "select", filtros: [], ordem: [], lim: Infinity, conta: false, cabeca: false, valor: null, unico: false };
      const passa = (r) => q.filtros.every((f) => f(r));
      const b = {
        select(_c, o) { if (q.op === "select") { q.conta = !!o?.count; q.cabeca = !!o?.head; } return b; },
        eq(k, v) { q.filtros.push((r) => r[k] === v); return b; },
        neq(k, v) { q.filtros.push((r) => r[k] !== v); return b; },
        in(k, v) { q.filtros.push((r) => v.includes(r[k])); return b; },
        lte(k, v) { q.filtros.push((r) => r[k] <= v); return b; },
        gte(k, v) { q.filtros.push((r) => r[k] != null && r[k] >= v); return b; },
        lt(k, v) { q.filtros.push((r) => r[k] != null && r[k] < v); return b; },
        not(k, _op, _v) { q.filtros.push((r) => r[k] != null); return b; },
        order(k) { q.ordem.push(k); return b; },
        limit(n) { q.lim = n; return b; },
        maybeSingle() { q.unico = true; return b; },
        update(v) { q.op = "update"; q.valor = v; return b; },
        delete() { q.op = "delete"; return b; },
        insert(v) { q.op = "insert"; q.valor = v; return b; },
        upsert(v) { q.op = "upsert"; q.valor = v; return b; },
        then(ok, erro) {
          try {
            let out = { error: null, data: null };
            if (q.op === "select") {
              let rows = t.filter(passa);
              rows.sort((a, c) => { for (const k of q.ordem) { const x = String(a[k] ?? ""), y = String(c[k] ?? ""); if (x !== y) return x < y ? -1 : 1; } return 0; });
              rows = rows.slice(0, q.lim);
              out = q.unico ? { data: rows[0] ?? null, error: null } : { data: q.cabeca ? null : rows.map((r) => ({ ...r })), count: q.conta ? rows.length : null, error: null };
            } else if (q.op === "update") {
              for (const r of t.filter(passa)) Object.assign(r, q.valor);
            } else if (q.op === "delete") {
              tabelas[nome] = t.filter((r) => !passa(r));
            } else {
              const agora = new Date(Date.UTC(2026, 0, 1) + ++relogio * 1000).toISOString();
              for (const v of [].concat(q.valor)) {
                if (q.op === "upsert" && t.some((r) => r.fila_id === v.fila_id && r.email === v.email)) continue;
                t.push({ status: "reservado", created_at: agora, ...v });
              }
            }
            return Promise.resolve(out).then(ok, erro);
          } catch (e) { return Promise.reject(e).then(ok, erro); }
        },
      };
      return b;
    },
  };
}

function proximo(d) {
  const dt = new Date(`${d}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

const pessoas = (n) => Array.from({ length: n }, (_, i) => ({ ref: null, nome: `P${i}`, email: `p${String(i).padStart(4, "0")}@ex.com.br`, ativo: true }));
const mesAprovado = [{ mes: "2026-12", token: "t", aprovado_em: "2026-12-07T14:11:00Z", aprovado_por: "dono" }];
const item = (id, envio_em) => ({ id, mes: "2026-12", slug: id, envio_em, assunto: id, preview: "", html: "<p>{{nome}}</p>", texto: "{{nome}}", status: "na_fila", enviados: 0, falhas: 0 });

test("dezembro novo (dono, 07/12): disparo em 7/12, 8 e-mails até 30/12; nada em domingo, 8, 24, 25 e 31/12", async () => {
  const PESSOAS = 646, COTA = 295;
  const agenda = agendaFluxo({ aPartirDe: "2026-12-07", itens: 8, pessoas: PESSOAS, cota: COTA });
  assert.deepEqual(agenda.map((j) => j.inicio), ["2026-12-07", "2026-12-10", "2026-12-12", "2026-12-15", "2026-12-17", "2026-12-19", "2026-12-23", "2026-12-28"]);
  assert.equal(agenda.at(-1).fim, "2026-12-30");
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: agenda.map((j, i) => item(`e${i}`, j.inicio)), aniversarios: pessoas(PESSOAS) };
  const db = bancoFalso(tabelas);
  let diaAtual = "";
  const porPessoaDia = new Map();
  const enviar = async (m) => {
    const k = `${m.to}|${diaAtual}`;
    porPessoaDia.set(k, (porPessoaDia.get(k) ?? 0) + 1);
    return { id: `id-${m.to}-${diaAtual}` };
  };
  const inicio = {}, fim = {};
  for (let d = "2026-12-07"; d <= "2027-01-01"; d = proximo(d)) {
    diaAtual = d;
    const antes = Object.fromEntries(tabelas.arq_email_fila.map((i) => [i.id, i.enviados]));
    const r = await enviarDoDia(db, enviar, "segredo-de-teste", d, "orbital@ex.com.br", COTA, 5, () => new Date(`${d}T14:00:00Z`));
    assert.ok((r.ok ?? 0) <= COTA, `cota em ${d}`);
    for (const i of tabelas.arq_email_fila) {
      if (i.enviados > antes[i.id] && !inicio[i.id]) inicio[i.id] = d;
      if (i.status === "enviado" && !fim[i.id]) fim[i.id] = d;
    }
  }
  assert.deepEqual(Object.values(inicio), agenda.map((j) => j.inicio));
  assert.deepEqual(Object.values(fim), agenda.map((j) => j.fim));
  assert.ok([...porPessoaDia.values()].every((n) => n === 1), "ninguém recebe dois no mesmo dia");
  for (const dia of ["2026-12-08", "2026-12-13", "2026-12-20", "2026-12-24", "2026-12-25", "2026-12-27", "2026-12-31", "2027-01-01"]) {
    assert.ok(![...porPessoaDia.keys()].some((k) => k.endsWith(dia)), `nada em ${dia}`);
  }
  assert.equal(porPessoaDia.size, PESSOAS * 8);
});

test("sem o disparo de hoje: começa 9/12 e cabem 7 e-mails até 29/12", () => {
  const ag = agendaFluxo({ aPartirDe: "2026-12-09", itens: 8, pessoas: 646, cota: 295 });
  assert.deepEqual(ag.slice(0, 7).map((j) => j.inicio), ["2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21", "2026-12-26"]);
  assert.equal(ag[6].fim, "2026-12-29");
  assert.equal(ag[7].inicio, "2027-01-02", "o 8º não atravessa a virada");
});

test("o cron não começa um e-mail que a virada do ano cortaria; sai em 2/1", async () => {
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: [item("a", "2026-12-29")], aniversarios: pessoas(646) };
  const db = bancoFalso(tabelas);
  // 29 e 30/12 dão 590 < 646: espera a virada.
  const r = await enviarDoDia(db, async () => ({ id: "x" }), "s", "2026-12-29", "o@ex.com.br", 295, 5, () => new Date("2026-12-29T14:00:00Z"));
  assert.equal(r.motivo, "não termina antes do recesso");
  assert.equal(tabelas.arq_email_fila[0].status, "na_fila");
  const r2 = await enviarDoDia(db, async () => ({ id: "x" }), "s", "2027-01-02", "o@ex.com.br", 295, 5, () => new Date("2027-01-02T14:00:00Z"));
  assert.equal(r2.ok, 295);
});

test("2º disparo no mesmo dia não manda mais nada (trava, 07/12)", async () => {
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: [item("a", "2026-12-07"), item("b", "2026-12-07")], aniversarios: pessoas(646) };
  const db = bancoFalso(tabelas);
  const vezes = new Map();
  const enviar = async (m) => { vezes.set(m.to, (vezes.get(m.to) ?? 0) + 1); return { id: "x" }; };
  const relogio = () => new Date("2026-12-07T15:00:00Z");
  const r1 = await enviarDoDia(db, enviar, "s", "2026-12-07", "o@ex.com.br", 295, 5, relogio);
  assert.equal(r1.ok, 295);
  const r2 = await enviarDoDia(db, enviar, "s", "2026-12-07", "o@ex.com.br", 295, 5, () => new Date("2026-12-07T21:00:00Z"));
  assert.equal(r2.motivo, "cota de hoje já usada");
  assert.equal(vezes.size, 295);
  assert.ok([...vezes.values()].every((n) => n === 1));
  // No dia seguinte de envio continua normalmente.
  const r3 = await enviarDoDia(db, enviar, "s", "2026-12-09", "o@ex.com.br", 295, 5, () => new Date("2026-12-09T14:00:00Z"));
  assert.equal(r3.ok, 295);
});

test("1º disparo parado no meio: o 2º do mesmo dia completa só até a cota e não começa outro e-mail", async () => {
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: [item("a", "2026-12-07"), item("b", "2026-12-07")], aniversarios: pessoas(100) };
  const db = bancoFalso(tabelas);
  const vezes = new Map();
  let limite = 40;
  const enviar = async (m) => {
    if (limite-- <= 0) return { limite: true };
    vezes.set(m.to, (vezes.get(m.to) ?? 0) + 1);
    return { id: "x" };
  };
  const relogio = () => new Date("2026-12-07T15:00:00Z");
  const r1 = await enviarDoDia(db, enviar, "s", "2026-12-07", "o@ex.com.br", 60, 1, relogio);
  assert.equal(r1.ok, 40);
  limite = Infinity;
  const r2 = await enviarDoDia(db, enviar, "s", "2026-12-07", "o@ex.com.br", 60, 1, relogio);
  assert.equal(r2.ok, 20, "só o que faltava da cota de 60");
  assert.equal(vezes.size, 60);
  assert.ok([...vezes.values()].every((n) => n === 1));
  assert.equal(tabelas.arq_email_fila.find((i) => i.id === "b").status, "na_fila", "nada novo começa no 2º disparo");
});

test("aviso: um e-mail de dezembro que escorregou para depois da virada sai em 2/1 antes do e-mail forte", async () => {
  // Comportamento do itemDaVez (o mais antigo primeiro). Se dezembro atrasar um dia, o 8º fica para 2/1
  // e passa na frente do e-mail forte; ao montar o forte, conferir e reordenar se for o caso.
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: [item("oitavo", "2026-12-28"), item("forte", "2027-01-02")], aniversarios: pessoas(646) };
  const db = bancoFalso(tabelas);
  const r = await enviarDoDia(db, async () => ({ id: "x" }), "s", "2027-01-02", "o@ex.com.br", 295, 5, () => new Date("2027-01-02T14:00:00Z"));
  assert.equal(r.assunto, "oitavo");
});
