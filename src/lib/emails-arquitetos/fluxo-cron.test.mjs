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

test("o cron real segue a agenda de dezembro: começa 9, 11, 14, 16 e termina 19/12; nunca dois no dia", async () => {
  const PESSOAS = 646, COTA = 280;
  const agenda = agendaFluxo({ aPartirDe: "2026-12-09", itens: 4, pessoas: PESSOAS, cota: COTA });
  const tabelas = {
    arq_email_meses: [{ mes: "2026-12", token: "t", aprovado_em: "2026-12-07T15:00:00Z", aprovado_por: "dono" }],
    arq_email_fila: agenda.map((j, i) => ({ id: `item${i}`, mes: "2026-12", slug: `e${i}`, envio_em: i === 0 ? "2026-12-07" : j.inicio, assunto: `E${i}`, preview: "", html: "<p>{{nome}}</p>", texto: "{{nome}}", status: "na_fila", enviados: 0, falhas: 0 })),
    aniversarios: Array.from({ length: PESSOAS }, (_, i) => ({ ref: null, nome: `P${i}`, email: `p${String(i).padStart(4, "0")}@ex.com.br`, ativo: true })),
  };
  const db = bancoFalso(tabelas);
  let diaAtual = "";
  const porPessoaDia = new Map();
  const enviar = async (m) => {
    const k = `${m.to}|${diaAtual}`;
    porPessoaDia.set(k, (porPessoaDia.get(k) ?? 0) + 1);
    return { id: `id-${m.to}-${diaAtual}` };
  };
  const inicio = {}, fim = {};
  for (let d = "2026-12-09"; d <= "2026-12-21"; ) {
    diaAtual = d;
    const antes = Object.fromEntries(tabelas.arq_email_fila.map((i) => [i.id, i.enviados]));
    const r = await enviarDoDia(db, enviar, "segredo-de-teste", d, "orbital@ex.com.br", COTA, 5);
    assert.ok((r.ok ?? 0) <= COTA, `cota em ${d}`);
    for (const i of tabelas.arq_email_fila) {
      if (i.enviados > antes[i.id] && !inicio[i.id]) inicio[i.id] = d;
      if (i.status === "enviado" && !fim[i.id]) fim[i.id] = d;
    }
    const dt = new Date(`${d}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 1);
    d = dt.toISOString().slice(0, 10);
  }
  assert.deepEqual(Object.values(inicio), ["2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16"]);
  assert.deepEqual(Object.values(fim), ["2026-12-11", "2026-12-14", "2026-12-16", "2026-12-19"]);
  assert.ok([...porPessoaDia.values()].every((n) => n === 1), "ninguém recebe dois no mesmo dia");
  assert.ok(![...porPessoaDia.keys()].some((k) => k.endsWith("2026-12-13")), "nada no domingo");
  assert.equal(porPessoaDia.size, PESSOAS * 4);
});

test("o cron não começa um e-mail que o recesso cortaria", async () => {
  const tabelas = {
    arq_email_meses: [{ mes: "2026-12", token: "t", aprovado_em: "x", aprovado_por: "dono" }],
    arq_email_fila: [{ id: "a", mes: "2026-12", slug: "a", envio_em: "2026-12-18", assunto: "A", preview: "", html: "", texto: "", status: "na_fila", enviados: 0, falhas: 0 }],
    aniversarios: Array.from({ length: 646 }, (_, i) => ({ ref: null, nome: null, email: `p${i}@ex.com.br`, ativo: true })),
  };
  // 18 e 19/12 dão 560 < 646: fica para depois do recesso.
  const r = await enviarDoDia(bancoFalso(tabelas), async () => ({ id: "x" }), "s", "2026-12-18", "o@ex.com.br", 280, 5);
  assert.equal(r.motivo, "não termina antes do recesso");
  assert.equal(tabelas.arq_email_fila[0].status, "na_fila");
});
