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

test("1 e-mail por mês (página /sair): só o primeiro do mês chega; os outros terminam sem esperar por ela", async () => {
  const mesJan = { mes: "2027-01", token: "t", aprovado_em: "2026-12-20T14:00:00Z", aprovado_por: "dono" };
  const itemJan = { ...item("d", "2027-01-04"), mes: "2027-01" };
  const tabelas = {
    arq_email_meses: [...mesAprovado, mesJan],
    arq_email_fila: [item("a", "2026-12-07"), item("b", "2026-12-09"), item("c", "2026-12-10"), itemJan],
    aniversarios: pessoas(10),
    arq_email_mensais: [{ email: "P0003@ex.com.br" }],
  };
  const db = bancoFalso(tabelas);
  const recebeu = [];
  const enviar = async (m) => { recebeu.push(m.to); return { id: "x" }; };
  for (const d of ["2026-12-07", "2026-12-09", "2026-12-10", "2026-12-11", "2027-01-04"]) {
    await enviarDoDia(db, enviar, "s", d, "o@ex.com.br", 295, 5, () => new Date(`${d}T14:00:00Z`));
  }
  assert.equal(recebeu.filter((e) => e === "p0003@ex.com.br").length, 2, "um em dezembro (o 'a') e um em janeiro");
  const fila = Object.fromEntries(tabelas.arq_email_fila.map((i) => [i.id, i]));
  assert.deepEqual(["a", "b", "c", "d"].map((k) => [k, fila[k].status, fila[k].enviados]), [["a", "enviado", 10], ["b", "enviado", 9], ["c", "enviado", 9], ["d", "enviado", 10]]);
  const linhas = (id) => tabelas.arq_email_envios.filter((r) => r.fila_id === id && r.email === "p0003@ex.com.br");
  assert.equal(linhas("b").length + linhas("c").length, 0, "não é destinatária de b nem de c");
  assert.equal(linhas("d")[0].status, "enviado");
});

test("1 por mês escolhido com um e-mail já saindo: a reserva dela sai e o e-mail termina", async () => {
  const tabelas = { arq_email_meses: mesAprovado, arq_email_fila: [item("a", "2026-12-07"), item("b", "2026-12-09")], aniversarios: pessoas(10) };
  const db = bancoFalso(tabelas);
  const enviar = async () => ({ id: "x" });
  await enviarDoDia(db, enviar, "s", "2026-12-07", "o@ex.com.br", 10, 5, () => new Date("2026-12-07T14:00:00Z"));
  const r1 = await enviarDoDia(db, enviar, "s", "2026-12-09", "o@ex.com.br", 4, 5, () => new Date("2026-12-09T14:00:00Z"));
  assert.equal(r1.ok, 4);
  // p0008 escolhe "só 1 por mês" com o 'b' no meio do caminho (já recebeu o 'a' em dezembro).
  tabelas.arq_email_mensais = [{ email: "p0008@ex.com.br" }];
  const r2 = await enviarDoDia(db, enviar, "s", "2026-12-10", "o@ex.com.br", 4, 5, () => new Date("2026-12-10T14:00:00Z"));
  assert.equal(r2.ok, 4, "a cota do dia não é gasta com quem foi pulado");
  const r3 = await enviarDoDia(db, enviar, "s", "2026-12-11", "o@ex.com.br", 4, 5, () => new Date("2026-12-11T14:00:00Z"));
  assert.equal(r3.ok, 1);
  const b = tabelas.arq_email_fila.find((i) => i.id === "b");
  assert.equal(b.status, "enviado");
  assert.equal(b.enviados, 9);
  assert.ok(!tabelas.arq_email_envios.some((r) => r.fila_id === "b" && r.email === "p0008@ex.com.br"));
});

test("página /sair: link assinado e gravação (sair, 1 por mês, voltar) sem mexer em reclamação", async () => {
  const { emailDoLinkSair, gravaSaida } = await import("./saida-servidor.ts");
  const { linkSair } = await import("./links.ts");
  process.env.CRON_SECRET = "segredo-de-teste";
  const u = new URL(linkSair("segredo-de-teste", "Ana@X.com"));
  assert.equal(emailDoLinkSair(u.searchParams.get("e"), u.searchParams.get("t")), "ana@x.com");
  const outro = Buffer.from("bia@x.com").toString("base64url");
  assert.equal(emailDoLinkSair(outro, u.searchParams.get("t")), null, "trocar o e-mail invalida o link");
  assert.equal(emailDoLinkSair(u.searchParams.get("e"), null), null);

  const vazio = { conhecia: null, viu_painel: null, motivos: [], motivo_outro: null, recado: null };
  const tabelas = {
    arq_email_descadastros: [{ email: "zeca@x.com", origem: "reclamacao" }],
    arq_email_mensais: [{ email: "ana@x.com" }, { email: "zeca@x.com" }],
  };
  const db = bancoFalso(tabelas);
  const fora = (e) => tabelas.arq_email_descadastros.filter((r) => r.email === e);
  const mensal = (e) => tabelas.arq_email_mensais.some((r) => r.email === e);

  // sair: entra como "pagina", sai do 1 por mês, guarda as respostas.
  assert.deepEqual(await gravaSaida(db, "sair", "ana@x.com", { ...vazio, conhecia: "sim", motivos: ["demais"] }), { ok: true });
  assert.equal(fora("ana@x.com")[0].origem, "pagina");
  assert.equal(mensal("ana@x.com"), false);
  assert.equal(tabelas.arq_email_saidas.find((r) => r.email === "ana@x.com").escolha, "saiu");
  // sair de quem saiu por reclamação: a origem fica.
  assert.deepEqual(await gravaSaida(db, "sair", "zeca@x.com", vazio), { ok: true });
  assert.deepEqual(fora("zeca@x.com").map((r) => r.origem), ["reclamacao"]);
  assert.ok(!tabelas.arq_email_saidas.some((r) => r.email === "zeca@x.com"), "sair sem responder não grava respostas vazias");
  // voltar: desfaz a saída pela página; a de reclamação não volta (409).
  assert.deepEqual(await gravaSaida(db, "voltar", "ana@x.com", vazio), { ok: true });
  assert.equal(fora("ana@x.com").length, 0);
  tabelas.arq_email_mensais.push({ email: "zeca@x.com" });
  const r = await gravaSaida(db, "voltar", "zeca@x.com", vazio);
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
  assert.equal(fora("zeca@x.com").length, 1);
  // mensal: fica na lista, com 1 por mês.
  assert.deepEqual(await gravaSaida(db, "mensal", "bia@x.com", { ...vazio, motivos: ["demais"] }), { ok: true });
  assert.equal(fora("bia@x.com").length, 0);
  assert.equal(mensal("bia@x.com"), true);
  // Página dinâmica (08/12): as respostas novas chegam inteiras à linha de arq_email_saidas.
  const novas = { como_conheceu: "indicacao", como_detalhe: "Maria", viu_painel: "especificou", resultado: "problema", resultado_detalhe: "Descolou.", interesse: null };
  assert.deepEqual(await gravaSaida(db, "sair", "caio@x.com", { ...vazio, conhecia: "sim", ...novas, motivos: ["assunto"] }), { ok: true });
  const linha = tabelas.arq_email_saidas.find((x) => x.email === "caio@x.com");
  for (const [k, v] of Object.entries(novas)) assert.equal(linha[k], v, k);
  assert.deepEqual(await gravaSaida(db, "mensal", "duda@x.com", { ...vazio, conhecia: "nao", interesse: "sim", motivos: ["demais"] }), { ok: true });
  assert.equal(tabelas.arq_email_saidas.find((x) => x.email === "duda@x.com").interesse, "sim");
});

test("página /sair: sem a migração 093 (tabelas novas com erro) a pessoa ainda sai da lista", async () => {
  const { gravaSaida } = await import("./saida-servidor.ts");
  const tabelas = { arq_email_descadastros: [] };
  const base = bancoFalso(tabelas);
  const semTabela = { then: (ok) => Promise.resolve({ data: null, error: { code: "42P01", message: "relation does not exist" } }).then(ok) };
  const db = {
    from(nome) {
      if (nome === "arq_email_saidas" || nome === "arq_email_mensais") {
        const q = { upsert: () => q, delete: () => q, eq: () => q, then: semTabela.then };
        return q;
      }
      return base.from(nome);
    },
  };
  const erro = console.error;
  console.error = () => {};
  try {
    const r = await gravaSaida(db, "sair", "ana@x.com", { conhecia: "sim", viu_painel: null, motivos: [], motivo_outro: null, recado: null });
    assert.deepEqual(r, { ok: true });
  } finally {
    console.error = erro;
  }
  assert.equal(tabelas.arq_email_descadastros[0].origem, "pagina");
});
