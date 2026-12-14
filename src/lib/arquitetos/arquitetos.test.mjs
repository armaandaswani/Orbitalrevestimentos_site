// Aba Arquitetos do portal dos representantes (dono, 12/12/2026): quem é quem,
// linha do tempo, "último contato", plano idempotente da consolidação e a
// ordem de quem precisa de atenção. Dados inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { agruparPessoas, chaveEmail, chaveTelefone, chaveInstagram, ehDoRelacionamento } from "./identidade.ts";
import { classificarNota, eventosDerivados, resumoDosEventos } from "./eventos.ts";
import { planejar } from "./planejar.ts";
import { situacao, ordenar, passaFiltro, diasAteAniversario } from "./atencao.ts";
import { linhasPlanilha } from "./planilha.ts";

const AGORA = new Date("2026-12-12T15:00:00Z");
const diasAtras = (n, h = 0) => new Date(AGORA.getTime() - n * 86_400_000 - h * 3_600_000).toISOString();
const diasDepois = (n) => new Date(AGORA.getTime() + n * 86_400_000).toISOString();

const ani = (id, o = {}) => ({ id, ref: null, nome: `Pessoa ${id}`, profissao: "Arquiteta", escritorio: null, instagram: null, whatsapp: null, email: null, dia: 1, mes: 6, ano: null, ativo: true, ...o });
const par = (id, o = {}) => ({ id, name: `Parceiro ${id}`, email: null, phone: null, profession: "Arquiteto(a)", instagram: null, coupon_code: null, birthday: null, created_at: diasAtras(100), ...o });
const crm = (id, o = {}) => ({ id, sales_rep_id: "rep-flavia", partner_id: null, prospect_name: null, prospect_phone: null, prospect_email: null, prospect_profession: null, first_contact_at: null, updated_at: diasAtras(5), created_at: diasAtras(5), ...o });
const fontesVazias = () => ({ aniversarios: [], parceiros: [], crm: [], contatosEmail: [] });

// ── Chaves ──────────────────────────────────────────────────────────────────
test("chaves: e-mail normalizado, telefone pelos últimos 8, @ sem arroba", () => {
  assert.equal(chaveEmail("Ana.Souza+obra@Gmail.com"), "anasouza@gmail.com");
  assert.equal(chaveEmail("sem-arroba"), null);
  assert.equal(chaveTelefone("+55 (92) 99123-4567"), chaveTelefone("9291234567"));
  assert.equal(chaveTelefone("1234"), null);
  assert.equal(chaveInstagram("https://www.instagram.com/Ana.Arq/?hl=pt"), "ana.arq");
  assert.equal(chaveInstagram("@ana.arq"), "ana.arq");
  assert.equal(chaveInstagram(""), null);
});

test("só quem é do relacionamento com arquitetos entra pelo parceiro e pelo CRM", () => {
  assert.equal(ehDoRelacionamento("Arquiteto(a)"), true);
  assert.equal(ehDoRelacionamento("Designer de interiores"), true);
  assert.equal(ehDoRelacionamento("Engenheiro civil"), true);
  assert.equal(ehDoRelacionamento(null), true);
  assert.equal(ehDoRelacionamento("Lojista / revendedor"), false);
  assert.equal(ehDoRelacionamento("Marceneiro"), false);
  assert.equal(ehDoRelacionamento("Corretor de imóveis"), false);
  assert.equal(ehDoRelacionamento("Aplicador / instalador"), false);
});

// ── Quem é quem ─────────────────────────────────────────────────────────────
test("planilha, parceiro, prospecto e contato de e-mail viram uma pessoa só", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { ref: "P001", nome: "Ana Souza", escritorio: "Estúdio Norte", email: "ana.souza@gmail.com", whatsapp: "(92) 99111-2222", instagram: "@Ana.Arq", dia: 14, mes: 12 }));
  f.parceiros.push(par("p1", { name: "ANA SOUZA", email: "AnaSouza@gmail.com", coupon_code: "ana10" }));
  f.crm.push(crm("c1", { prospect_name: "Ana", prospect_phone: "5592991112222" }));
  f.crm.push(crm("c2", { partner_id: "p1", sales_rep_id: "rep-anderson" }));
  f.contatosEmail.push({ email: "outro@estudionorte.com", nome: "Ana", ref: "P001", instagram: null });
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 1);
  const p = ps[0];
  assert.equal(p.chave, "ani:a1");
  assert.deepEqual(p.membros, ["ani:a1", "par:p1", "crm:c1", "crm:c2", "mail:outro@estudionorte.com"]);
  assert.deepEqual(p.crmIds, ["c1", "c2"]);
  assert.equal(p.dados.nome, "Ana Souza", "nome da planilha manda");
  assert.equal(p.dados.instagram, "ana.arq");
  assert.equal(p.dados.cupom, "ANA10");
  assert.equal(p.dados.aniversario_dia, 14);
  assert.deepEqual(p.dados.emails, ["anasouza@gmail.com", "outro@estudionorte.com"]);
});

test("e-mail do escritório em duas fichas da planilha não junta ninguém", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { email: "contato@escritorio.com", whatsapp: "92 99000-0001" }));
  f.aniversarios.push(ani("a2", { email: "contato@escritorio.com", whatsapp: "92 99000-0002" }));
  f.parceiros.push(par("p1", { email: "contato@escritorio.com", phone: "92990000002" })); // casa pelo telefone
  f.parceiros.push(par("p2", { email: "contato@escritorio.com" }));                      // ambíguo: ficha própria
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 3);
  assert.deepEqual(ps.find((p) => p.chave === "ani:a2").partnerIds, ["p1"]);
  assert.deepEqual(ps.find((p) => p.chave === "ani:a1").partnerIds, []);
  assert.ok(ps.find((p) => p.chave === "par:p2"));
});

test("lojista fica fora; CRM de parceiro de fora também; a ordem de entrada não muda nada", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { email: "bia@x.com" }));
  f.parceiros.push(par("p1", { profession: "Lojista / revendedor", email: "loja@y.com" }));
  f.parceiros.push(par("p2", { profession: "Lojista / revendedor", email: "bia@x.com" })); // é a Bia: entra
  f.crm.push(crm("c1", { partner_id: "p1" }));
  f.crm.push(crm("c2", { prospect_name: "Marcenaria Z", prospect_profession: "Marceneiro", prospect_phone: "92988887777" }));
  f.crm.push(crm("c3", { prospect_name: "Caio Arq", prospect_phone: "92977776666" }));
  const ps = agruparPessoas(f);
  assert.deepEqual(ps.map((p) => p.chave).sort(), ["ani:a1", "crm:c3"]);
  assert.deepEqual(ps.find((p) => p.chave === "ani:a1").partnerIds, ["p2"]);
  const invertido = { aniversarios: [...f.aniversarios].reverse(), parceiros: [...f.parceiros].reverse(), crm: [...f.crm].reverse(), contatosEmail: [] };
  assert.deepEqual(agruparPessoas(invertido), ps);
});

// ── Linha do tempo ──────────────────────────────────────────────────────────
test("notas do CRM: o que é conversa e o que não é", () => {
  const ste = classificarNota({ kind: "system", author: "Ste (IA)", body: "Arquiteto(a) atendido(a) pela Ste no WhatsApp.\nQuer amostras para um apê.\nConversa: https://painel.exemplo/c/1\nWhatsApp: https://wa.me/5592999990000" });
  assert.equal(ste.tipo, "whatsapp");
  assert.equal(ste.conta_contato, true);
  assert.equal(ste.link, "https://painel.exemplo/c/1");
  assert.equal(ste.resumo, "Arquiteto(a) atendido(a) pela Ste no WhatsApp. · Quer amostras para um apê.");
  assert.equal(classificarNota({ kind: "system", author: "Site", body: "Arquiteto pelo pré-contato." }).conta_contato, true);
  assert.equal(classificarNota({ kind: "system", author: "Ste (IA)", body: "Reunião cancelada." }).tipo, "reuniao_cancelada");
  assert.equal(classificarNota({ kind: "system", author: "Google Agenda", body: "Reunião cancelada." }).conta_contato, false);
  assert.equal(classificarNota({ kind: "system", author: null, body: "Reunião cancelada." }).conta_contato, false);
  assert.equal(classificarNota({ kind: "message", author: "Sistema", body: "Follow-up automatico" }).conta_contato, false);
  assert.equal(classificarNota({ kind: "note", author: null, body: "Liguei, vai mandar a planta" }).tipo, "anotacao");
  assert.equal(classificarNota({ kind: "note", author: null, body: "x" }).conta_contato, true);
  assert.equal(classificarNota({ kind: "call", author: null, body: "x" }).tipo, "ligacao");
});

const pessoaX = { id: "arq-1", partnerIds: ["p1"], crmIds: ["c1"], emails: ["ana@x.com"], cupom: "ANA10" };
const fontesEv = (o = {}) => ({ notas: [], reunioes: [], envios: [], assuntos: {}, cupons: [], crm: [], parceiros: [], ...o });

test("reuniões: futura não é contato, cancelada some, realizada conta, passada sem confirmação não conta", () => {
  const ev = eventosDerivados([pessoaX], fontesEv({ reunioes: [
    { id: "r1", crm_id: "c1", partner_id: null, title: "Apresentação", scheduled_at: diasDepois(3), status: "scheduled", location: "Showroom" },
    { id: "r2", crm_id: "c1", partner_id: null, title: "Cancelada", scheduled_at: diasAtras(2), status: "cancelled", location: null },
    { id: "r3", crm_id: null, partner_id: "p1", title: "Visita", scheduled_at: diasAtras(10), status: "completed", location: null },
    { id: "r4", crm_id: "c1", partner_id: null, title: "Café", scheduled_at: diasAtras(4), status: "scheduled", location: null },
  ] }), AGORA);
  const por = Object.fromEntries(ev.map((e) => [e.origem, e]));
  assert.equal(por["reuniao:r1"].tipo, "reuniao_marcada");
  assert.equal(por["reuniao:r1"].conta_contato, false);
  assert.equal(por["reuniao:r2"], undefined);
  assert.equal(por["reuniao:r3"].conta_contato, true);
  assert.equal(por["reuniao:r4"].tipo, "reuniao_pendente");
  assert.equal(por["reuniao:r4"].conta_contato, false);
  const r = resumoDosEventos(ev, AGORA);
  assert.equal(r.ultimo_contato_em, new Date(diasAtras(10)).toISOString());
  assert.equal(r.proxima_reuniao_em, new Date(diasDepois(3)).toISOString());
});

test("data do CRM perto da nota da Ste não duplica; follow-up distante entra", () => {
  const ev = eventosDerivados([pessoaX], fontesEv({
    notas: [{ id: "n1", crm_id: "c1", kind: "system", author: "Ste (IA)", body: "Atendido pela Ste.", created_at: diasAtras(40) }],
    crm: [crm("c1", { first_contact_at: diasAtras(40, -1), last_followup_at: diasAtras(20), mostruario_sent_at: diasAtras(30), meeting_happened_at: diasDepois(2) })],
  }), AGORA);
  const origens = ev.map((e) => e.origem).sort();
  assert.deepEqual(origens, ["crm:c1:last_followup_at", "crm:c1:mostruario_sent_at", "nota:n1"]);
  assert.equal(resumoDosEventos(ev, AGORA).ultimo_contato_tipo, "followup");
});

test("follow-up automático e falta na reunião não zeram o contador (nem pelo last_followup_at)", () => {
  const ev = eventosDerivados([pessoaX], fontesEv({
    notas: [
      { id: "n1", crm_id: "c1", kind: "call", author: null, body: "Liguei", created_at: diasAtras(50) },
      { id: "n2", crm_id: "c1", kind: "message", author: "Sistema", body: "Follow-up automatico enviado via SM Click: Oi!", created_at: diasAtras(5) },
      { id: "n3", crm_id: "c1", kind: "meeting", author: null, body: "Cliente não compareceu à reunião de 01/12, 10:00.", created_at: diasAtras(9) },
    ],
    // O cron grava auto_followup_sent_at e last_followup_at no mesmo instante; a falta grava last_followup_at junto da nota.
    crm: [crm("c1", { auto_followup_sent_at: diasAtras(5), last_followup_at: diasAtras(5) })],
  }), AGORA);
  assert.equal(ev.find((e) => e.origem === "crm:c1:last_followup_at"), undefined);
  assert.equal(ev.find((e) => e.origem === "nota:n3").tipo, "reuniao_falhou");
  const r = resumoDosEventos(ev, AGORA);
  assert.equal(r.ultimo_contato_tipo, "ligacao");
  assert.equal(r.ultimo_contato_em, new Date(diasAtras(50)).toISOString());
  // Só a falta (sem cron): last_followup_at do mesmo minuto também não conta.
  const ev2 = eventosDerivados([pessoaX], fontesEv({
    notas: [{ id: "n3", crm_id: "c1", kind: "meeting", author: null, body: "Cliente não compareceu à reunião de 01/12.", created_at: diasAtras(9) }],
    crm: [crm("c1", { last_followup_at: new Date(Date.parse(diasAtras(9)) - 2000).toISOString() })],
  }), AGORA);
  assert.equal(resumoDosEventos(ev2, AGORA).ultimo_contato_em, null);
  assert.equal(classificarNota({ kind: "meeting", author: null, body: "Reunião realizada (01/12, 10:00). Gostou do Luxury" }).conta_contato, true);
  assert.equal(classificarNota({ kind: "meeting", author: null, body: "Reunião de 01/12, 10:00 não aconteceu." }).conta_contato, false);
});

test("e-mail aberto ou clicado é sinal de interesse e não zera o contador", () => {
  const ev = eventosDerivados([pessoaX, { id: "arq-2", partnerIds: [], crmIds: [], emails: ["dupla@x.com"], cupom: null }, { id: "arq-3", partnerIds: [], crmIds: [], emails: ["dupla@x.com"], cupom: null }], fontesEv({
    notas: [{ id: "n1", crm_id: "c1", kind: "note", author: null, body: "Mandei mensagem", created_at: diasAtras(40) }],
    envios: [
      { fila_id: "f1", email: "ANA@x.com", aberto_em: diasAtras(3), clicou_em: null },
      { fila_id: "f2", email: "ana@x.com", aberto_em: diasAtras(2), clicou_em: diasAtras(1) },
      { fila_id: "f1", email: "dupla@x.com", aberto_em: diasAtras(1), clicou_em: null },
      { fila_id: "f3", email: "ana@x.com", aberto_em: null, clicou_em: null },
    ],
    assuntos: { f1: "Por que existimos", f2: "Amostras" },
  }), AGORA);
  const por = Object.fromEntries(ev.map((e) => [e.origem, e]));
  assert.equal(por["email:f1:ana@x.com"].tipo, "email_aberto");
  assert.equal(por["email:f1:ana@x.com"].resumo, "Abriu o e-mail “Por que existimos”");
  assert.equal(por["email:f2:ana@x.com"].tipo, "email_clicado");
  assert.equal(por["email:f2:ana@x.com"].interesse, true);
  assert.equal(por["email:f2:ana@x.com"].conta_contato, false);
  assert.equal(ev.filter((e) => e.origem.includes("dupla")).length, 0, "e-mail em duas fichas não decide");
  assert.equal(ev.filter((e) => e.origem.startsWith("email:f3")).length, 0);
  const r = resumoDosEventos(ev.filter((e) => e.arquiteto_id === "arq-1"), AGORA);
  assert.equal(r.ultimo_contato_em, new Date(diasAtras(40)).toISOString());
  assert.equal(r.ultimo_sinal_resumo, "Clicou no e-mail “Amostras”");
});

test("venda com cupom e cadastro de parceiro aparecem sem contar como conversa", () => {
  const ev = eventosDerivados([pessoaX], fontesEv({
    cupons: [
      { id: "u1", coupon_code: "ana10", space: "Cozinha", product_name: "Calacatta Oro", sale_status: "concluido", created_at: diasAtras(8) },
      { id: "u2", coupon_code: "ANA10", space: "Sala", product_name: null, sale_status: "cancelado", created_at: diasAtras(7) },
    ],
    parceiros: [par("p1", { created_at: diasAtras(90) })],
  }), AGORA);
  assert.deepEqual(ev.map((e) => [e.origem, e.conta_contato]), [["cupom:u1", false], ["parceiro:p1", false]]);
  assert.equal(ev[0].resumo, "Projeto com o cupom: Cozinha · Calacatta Oro (concluído)");
});

// ── Plano da consolidação ───────────────────────────────────────────────────
function aplicar(estado, plano) {
  for (const f of plano.fusoes) {
    for (const e of estado.eventos.values()) if (e.arquiteto_id === f.de) e.arquiteto_id = f.para;
    if (f.responsavel) Object.assign(estado.arquitetos.get(f.para), f.responsavel);
    estado.arquitetos.delete(f.de);
  }
  for (const l of plano.linhas) {
    const antes = estado.arquitetos.get(l.id) ?? { sales_rep_id: null, responsavel_manual: false, responsavel_desde: null };
    estado.arquitetos.set(l.id, { ...antes, ...structuredClone(l) });
  }
  for (const r of plano.responsaveis) {
    const a = estado.arquitetos.get(r.id);
    if (!a.sales_rep_id && !a.responsavel_manual) a.sales_rep_id = r.sales_rep_id;
  }
  for (const e of plano.gravar) estado.eventos.set(e.origem, { ...e });
  for (const o of plano.apagar) estado.eventos.delete(o);
}
function rodar(estado, fontes, eventos = fontesEv()) {
  let n = 0;
  const plano = planejar({
    pessoas: fontes, eventos, existentes: [...estado.arquitetos.values()], eventosExistentes: [...estado.eventos.values()],
    agora: AGORA, novoId: () => `novo-${estado.seq++}-${n++}`, repsAtivos: new Set(["rep-flavia", "rep-anderson"]),
  });
  aplicar(estado, plano);
  return plano;
}
const vazio = (p) => p.linhas.length + p.gravar.length + p.apagar.length + p.fusoes.length + p.responsaveis.length;
const estadoNovo = () => ({ arquitetos: new Map(), eventos: new Map(), seq: 1 });

function cenario() {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { nome: "Ana", email: "ana@x.com", whatsapp: "92991112222" }));
  f.aniversarios.push(ani("a2", { nome: "Bruno", email: "bruno@x.com" }));
  f.crm.push(crm("c1", { prospect_name: "Ana", prospect_phone: "92991112222", first_contact_at: diasAtras(45), sales_rep_id: "rep-flavia" }));
  const ev = fontesEv({
    notas: [{ id: "n1", crm_id: "c1", kind: "system", author: "Ste (IA)", body: "Atendida pela Ste.", created_at: diasAtras(45) }],
    envios: [{ fila_id: "f1", email: "bruno@x.com", aberto_em: diasAtras(2), clicou_em: null }],
    assuntos: { f1: "Amostras" },
  });
  return { f, ev };
}

test("rodar duas vezes dá o mesmo estado; a segunda não grava nada", () => {
  const { f, ev } = cenario();
  const est = estadoNovo();
  const p1 = rodar(est, f, ev);
  assert.equal(p1.contagem.novas, 2);
  assert.equal(est.arquitetos.size, 2);
  const ana = [...est.arquitetos.values()].find((a) => a.nome === "Ana");
  assert.equal(ana.sales_rep_id, "rep-flavia", "responsável vem do CRM");
  assert.equal(ana.ultimo_contato_tipo, "whatsapp");
  const antes = structuredClone([...est.arquitetos.values()]);
  const p2 = rodar(est, f, ev);
  assert.equal(vazio(p2), 0, JSON.stringify(p2.contagem));
  assert.deepEqual([...est.arquitetos.values()], antes);
});

test("responsável escolhido à mão sobrevive; quem soltou não é reatribuído", () => {
  const { f, ev } = cenario();
  const est = estadoNovo();
  rodar(est, f, ev);
  const ana = [...est.arquitetos.values()].find((a) => a.nome === "Ana");
  Object.assign(ana, { sales_rep_id: "rep-anderson", responsavel_manual: true });
  rodar(est, f, ev);
  assert.equal(ana.sales_rep_id, "rep-anderson");
  Object.assign(ana, { sales_rep_id: null, responsavel_manual: true });
  const p = rodar(est, f, ev);
  assert.equal(p.responsaveis.length, 0);
  assert.equal(est.arquitetos.get(ana.id).sales_rep_id, null);
});

test("contato registrado no portal fica, conta como último contato e nunca é apagado", () => {
  const { f, ev } = cenario();
  const est = estadoNovo();
  rodar(est, f, ev);
  const bruno = [...est.arquitetos.values()].find((a) => a.nome === "Bruno");
  assert.equal(bruno.ultimo_contato_em, null);
  est.eventos.set("portal:x1", { arquiteto_id: bruno.id, origem: "portal:x1", tipo: "mensagem", canal: "whatsapp", ocorrido_em: diasAtras(1), resumo: "Mandei oi", link: null, autor: "Flávia", fonte: "portal", conta_contato: true, interesse: false });
  const p = rodar(est, f, ev);
  assert.ok(!p.apagar.includes("portal:x1"));
  assert.equal(est.arquitetos.get(bruno.id).ultimo_contato_em, new Date(diasAtras(1)).toISOString());
  assert.ok(est.eventos.has("portal:x1"));
});

test("parceiro que depois aparece na planilha: as fichas se juntam com responsável e eventos", () => {
  const f = fontesVazias();
  f.parceiros.push(par("p1", { name: "Caio", email: "caio@x.com" }));
  const est = estadoNovo();
  rodar(est, f);
  const caio = [...est.arquitetos.values()][0];
  assert.equal(caio.chave, "par:p1");
  Object.assign(caio, { sales_rep_id: "rep-anderson", responsavel_manual: true });
  est.eventos.set("portal:y", { arquiteto_id: caio.id, origem: "portal:y", tipo: "ligacao", canal: "telefone", ocorrido_em: diasAtras(3), resumo: null, link: null, autor: "Anderson", fonte: "portal", conta_contato: true, interesse: false });
  // A planilha ganha o Caio, com outro id na base: ficha da planilha passa a mandar.
  f.aniversarios.push(ani("a9", { nome: "Caio Lima", email: "CAIO@x.com" }));
  const p = rodar(est, f);
  assert.equal(est.arquitetos.size, 1, "uma ficha só");
  const ficha = [...est.arquitetos.values()][0];
  assert.equal(ficha.id, caio.id, "reaproveita a ficha que já existia");
  assert.equal(ficha.chave, "ani:a9");
  assert.equal(ficha.nome, "Caio Lima");
  assert.equal(ficha.sales_rep_id, "rep-anderson");
  assert.equal(est.eventos.get("portal:y").arquiteto_id, ficha.id);
  assert.equal(p.fusoes.length, 0);
  assert.equal(vazio(rodar(est, f)), 0);
});

test("duas fichas antigas da mesma pessoa se fundem e o responsável vai junto", () => {
  const f = fontesVazias();
  f.parceiros.push(par("p1", { name: "Duda", email: "duda@x.com" }));
  f.crm.push(crm("c5", { prospect_name: "Duda", prospect_phone: "92955554444", sales_rep_id: "rep-gone" }));
  const est = estadoNovo();
  rodar(est, f);
  assert.equal(est.arquitetos.size, 2);
  const doCrm = [...est.arquitetos.values()].find((a) => a.chave === "crm:c5");
  Object.assign(doCrm, { sales_rep_id: "rep-flavia", responsavel_manual: true });
  est.eventos.set("portal:z", { arquiteto_id: doCrm.id, origem: "portal:z", tipo: "mensagem", canal: "whatsapp", ocorrido_em: diasAtras(2), resumo: null, link: null, autor: "Flávia", fonte: "portal", conta_contato: true, interesse: false });
  // O parceiro ganha o telefone do prospecto: é a mesma pessoa.
  f.parceiros[0].phone = "+55 92 95555-4444";
  const p = rodar(est, f);
  assert.equal(p.fusoes.length, 1);
  assert.equal(est.arquitetos.size, 1);
  const ficha = [...est.arquitetos.values()][0];
  assert.equal(ficha.sales_rep_id, "rep-flavia");
  assert.equal(est.eventos.get("portal:z").arquiteto_id, ficha.id);
  assert.equal(ficha.ultimo_contato_em, new Date(diasAtras(2)).toISOString());
  assert.equal(vazio(rodar(est, f)), 0);
});

test("origem que sumiu: ficha inativa, eventos derivados saem, manuais ficam", () => {
  const { f, ev } = cenario();
  const est = estadoNovo();
  rodar(est, f, ev);
  const bruno = [...est.arquitetos.values()].find((a) => a.nome === "Bruno");
  est.eventos.set("portal:b", { arquiteto_id: bruno.id, origem: "portal:b", tipo: "mensagem", canal: "whatsapp", ocorrido_em: diasAtras(1), resumo: null, link: null, autor: "Flávia", fonte: "portal", conta_contato: true, interesse: false });
  f.aniversarios = f.aniversarios.filter((a) => a.id !== "a2");
  const p = rodar(est, f, ev);
  assert.equal(p.contagem.desativadas, 1);
  assert.equal(est.arquitetos.get(bruno.id).ativo, false);
  assert.ok(est.eventos.has("portal:b"));
  assert.ok(![...est.eventos.values()].some((e) => e.origem.startsWith("email:f1")));
  assert.equal(vazio(rodar(est, f, ev)), 0);
});

test("reunião remarcada atualiza o mesmo evento", () => {
  const { f } = cenario();
  const est = estadoNovo();
  const r = { id: "r1", crm_id: "c1", partner_id: null, title: "Visita", scheduled_at: diasDepois(2), status: "scheduled", location: null };
  rodar(est, f, fontesEv({ reunioes: [r] }));
  const p = rodar(est, f, fontesEv({ reunioes: [{ ...r, scheduled_at: diasDepois(5) }] }));
  assert.deepEqual(p.gravar.map((e) => e.origem), ["reuniao:r1"]);
  assert.equal([...est.eventos.values()].filter((e) => e.origem === "reuniao:r1").length, 1);
  assert.equal([...est.arquitetos.values()].find((a) => a.nome === "Ana").proxima_reuniao_em, new Date(diasDepois(5)).toISOString());
});

// ── Quem precisa de atenção ─────────────────────────────────────────────────
const arq = (id, o = {}) => ({ id, nome: `Arq ${id}`, ...o });

test("situação: esfriando, interesse depois do contato, nunca, aniversário e reunião", () => {
  assert.equal(situacao(arq("1", { ultimo_contato_em: diasAtras(45) }), AGORA).titulo, "Sem contato há 45 dias");
  assert.equal(situacao(arq("1", { ultimo_contato_em: diasAtras(45) }), AGORA, 60).nivel, "em_dia");
  const quente = situacao(arq("2", { ultimo_contato_em: diasAtras(10), ultimo_sinal_em: diasAtras(2), ultimo_sinal_resumo: "Abriu o e-mail “Amostras”" }), AGORA);
  assert.equal(quente.nivel, "interesse");
  assert.equal(quente.sugestao, "Abriu o e-mail “Amostras” há 2 dias. Bom momento para puxar conversa 💬");
  assert.equal(situacao(arq("3", { ultimo_contato_em: diasAtras(1), ultimo_sinal_em: diasAtras(2) }), AGORA).nivel, "em_dia", "sinal antes da conversa não pede ação");
  assert.equal(situacao(arq("4"), AGORA).nivel, "nunca");
  assert.equal(situacao(arq("5", { aniversario_dia: 15, aniversario_mes: 12 }), AGORA).titulo, "Aniversário dia 15/12 🎂");
  assert.equal(situacao(arq("6", { ultimo_contato_em: diasAtras(50), proxima_reuniao_em: "2026-12-16T18:30:00Z" }), AGORA).sugestao, "Dia 16/12 às 14h30. Vale confirmar na véspera.");
});

test("aniversário no fuso de Manaus e na virada do ano", () => {
  assert.equal(diasAteAniversario(12, 12, new Date("2026-12-13T03:00:00Z")), 0, "23h em Manaus ainda é dia 12");
  assert.equal(diasAteAniversario(2, 1, AGORA), 21);
  assert.equal(diasAteAniversario(null, 1, AGORA), null);
});

test("ordem: interesse, aniversário, esfriando (mais tempo primeiro), nunca, em dia", () => {
  const lista = [
    arq("em-dia", { ultimo_contato_em: diasAtras(3) }),
    ...Array.from({ length: 450 }, (_, i) => arq(`nunca-${String(i).padStart(3, "0")}`)),
    arq("frio-31", { ultimo_contato_em: diasAtras(31) }),
    arq("frio-90", { ultimo_contato_em: diasAtras(90) }),
    arq("niver", { aniversario_dia: 14, aniversario_mes: 12 }),
    arq("quente", { ultimo_contato_em: diasAtras(60), ultimo_sinal_em: diasAtras(1) }),
    arq("nunca-abriu", { ultimo_sinal_em: diasAtras(30) }),
  ];
  const ids = ordenar(lista, AGORA).map((a) => a.id);
  assert.deepEqual(ids.slice(0, 5), ["quente", "niver", "frio-90", "frio-31", "nunca-abriu"]);
  assert.equal(ids.at(-1), "em-dia");
});

test("filtros: sem contato há N, nunca, abriu e-mail, responsável, escritório e busca", () => {
  const meu = "rep-flavia";
  const lista = ordenar([
    arq("1", { nome: "Ana Souza", escritorio: "Estúdio Norte", instagram: "ana.arq", email: "ana@x.com", ultimo_contato_em: diasAtras(45), sales_rep_id: meu }),
    arq("2", { nome: "Bruno Côrtes", ultimo_sinal_em: diasAtras(3) }),
    arq("3", { nome: "Caio", ultimo_contato_em: diasAtras(5), sales_rep_id: "rep-anderson" }),
  ], AGORA);
  const f = (o) => lista.filter((a) => passaFiltro(a, { situacao: "todos", dias: 30, escritorio: "", responsavel: "todos", busca: "", meuId: meu, ...o }, AGORA)).map((a) => a.id).sort();
  assert.deepEqual(f({ situacao: "sem_contato" }), ["1"]);
  assert.deepEqual(f({ situacao: "sem_contato", dias: 60 }), []);
  assert.deepEqual(f({ situacao: "nunca" }), ["2"]);
  assert.deepEqual(f({ situacao: "sinal" }), ["2"]);
  assert.deepEqual(f({ situacao: "atencao" }), ["1", "2"]);
  assert.deepEqual(f({ responsavel: "meus" }), ["1"]);
  assert.deepEqual(f({ responsavel: "sem" }), ["2"]);
  assert.deepEqual(f({ responsavel: "rep-anderson" }), ["3"]);
  assert.deepEqual(f({ escritorio: "estudio norte" }), ["1"]);
  assert.deepEqual(f({ busca: "@ana.arq" }), ["1"]);
  assert.deepEqual(f({ busca: "cortes" }), ["2"]);
  assert.deepEqual(f({ busca: "ANA@X" }), ["1"]);
});

// ── Planilha ────────────────────────────────────────────────────────────────
test("planilha: cabeçalho, situação e nada de fórmula vinda dos dados", () => {
  const t = linhasPlanilha([
    { ...arq("1", { nome: "=HYPERLINK(\"x\")", escritorio: "Estúdio", ultimo_contato_em: diasAtras(45), ultimo_contato_tipo: "whatsapp", sales_rep_id: "r1" }), ref: "P001", profissao: "Arquiteta", whatsapp: "92 99111-2222", cupom: null },
  ], new Map([["r1", "Flávia Paula"]]), AGORA, 30);
  assert.equal(t[0][0], "Ref");
  assert.equal(t[1][1], "'=HYPERLINK(\"x\")");
  assert.ok(t[1].includes("Flávia Paula"));
  assert.ok(t[1].includes("45"));
  assert.ok(t[1].includes("Sem contato há 45 dias"));
});

// ── @ que a planilha não guarda (migração 098, dono 13/12/2026) ──────────────
test("@ pessoal entra na ficha da planilha pela ref; o principal continua o da planilha", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { ref: "P023", nome: "Bianca", instagram: "@iunaarquitetura" }));
  f.arrobas = [{ instagram: "@BiancaMachado.arq", ref: "p023" }];
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 1);
  assert.equal(ps[0].dados.instagram, "iunaarquitetura", "o Story de aniversário marca o da planilha");
  assert.deepEqual(ps[0].dados.instagrams, ["biancamachado.arq"]);
  assert.deepEqual(ps[0].membros, ["ani:a1", "ig:biancamachado.arq"]);
  assert.equal(ps[0].dados.nome, "Bianca");
});

test("@ ligado pelo registro da ficha (parceiro sem @) junta; sem ligação vira ficha sem aniversário nem e-mail", () => {
  const f = fontesVazias();
  f.parceiros.push(par("p1", { name: "Jessica Yumi" }));
  f.arrobas = [
    { instagram: "zumearquitetura", ref: "P498", membro: "par:p1", nome: "Jessica Yumi (Zumê)", escritorio: "Zumê Arquitetura" },
    { instagram: "espacoemme.arq", ref: "P705", nome: "Mariah Teixeira", profissao: "Arquiteto(a)", escritorio: "Espaço Emme" },
    { instagram: "so.o.arroba" },
    { instagram: "@" },
  ];
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 3);
  const jessica = ps.find((p) => p.chave === "par:p1");
  assert.equal(jessica.dados.nome, "Jessica Yumi", "o nome do parceiro vem antes");
  assert.equal(jessica.dados.instagram, "zumearquitetura");
  assert.equal(jessica.dados.escritorio, "Zumê Arquitetura");
  assert.equal(jessica.dados.ref, "P498");
  const mariah = ps.find((p) => p.chave === "ig:espacoemme.arq");
  assert.equal(mariah.dados.nome, "Mariah Teixeira");
  assert.equal(mariah.dados.ref, "P705");
  assert.equal(mariah.dados.aniversario_dia, null);
  assert.equal(mariah.dados.email, null);
  assert.deepEqual(mariah.dados.emails, []);
  assert.equal(ps.find((p) => p.chave === "ig:so.o.arroba").dados.nome, "@so.o.arroba");
});

test("@ das duas sócias do escritório não vira ficha nem junta a ninguém", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { ref: "P187", instagram: "quest.arc" }), ani("a2", { ref: "P192", instagram: "quest.arc" }));
  f.arrobas = [{ instagram: "quest.arc" }];
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 2);
  assert.ok(ps.every((p) => !p.membros.some((m) => m.startsWith("ig:"))));
});

test("ficha só pelo @: fica ativa, a segunda rodada não grava nada e, quando a pessoa entra na planilha, a ficha é a mesma", () => {
  const f = fontesVazias();
  f.arrobas = [{ instagram: "eng.pabloarchangelo", ref: "P706", nome: "Pablo Archangelo", profissao: "Engenheiro(a) Civil" }];
  const est = estadoNovo();
  assert.equal(rodar(est, f).contagem.novas, 1);
  const [pablo] = [...est.arquitetos.values()];
  assert.equal(pablo.chave, "ig:eng.pabloarchangelo");
  assert.equal(pablo.ativo, true);
  assert.deepEqual(pablo.instagrams, []);
  assert.equal(vazio(rodar(est, f)), 0);
  // Depois ele entra na planilha com aniversário e o mesmo @: a ficha (e o que estiver nela) continua.
  f.aniversarios.push(ani("a9", { ref: "P706", nome: "Pablo Archangelo", instagram: "eng.pabloarchangelo", dia: 3, mes: 4 }));
  const p = rodar(est, f);
  assert.equal(p.contagem.novas, 0);
  assert.equal(est.arquitetos.size, 1);
  const depois = est.arquitetos.get(pablo.id);
  assert.equal(depois.chave, "ani:a9");
  assert.equal(depois.aniversario_dia, 3);
  assert.equal(vazio(rodar(est, f)), 0);
});

test("o 2º @ aparece na busca e na planilha do dono", () => {
  const a = { id: "x", nome: "Bianca", instagram: "iunaarquitetura", instagrams: ["biancamachado.arq"], ultimo_contato_em: diasAtras(2) };
  const filtro = { situacao: "todos", dias: 30, escritorio: "", responsavel: "todos", busca: "@biancamachado", meuId: null };
  assert.equal(passaFiltro({ ...a, situacao: situacao(a, AGORA) }, filtro, AGORA), true);
  const [, linha] = linhasPlanilha([a], new Map(), AGORA);
  assert.equal(linha[4], "'@iunaarquitetura / @biancamachado.arq");
});

test("WhatsApp ligado à ficha de parceiro; número só vira ficha com nome; ligação em cadeia com a ficha de um @", () => {
  const f = fontesVazias();
  f.parceiros.push(par("p1", { name: "Caio", phone: null }));
  f.telefonesExtras = [
    { telefone: "5592988887777", membro: "par:p1" },
    { telefone: "5592977776666", nome: "Lia Souza", escritorio: "Lia Arquitetura" },
  ];
  // O @ aponta para a ficha que nasce do número da Lia (ordem: 'ig:' vem antes de 'tel:').
  f.arrobas = [{ instagram: "lia.arq", membro: "tel:77776666" }];
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 2);
  const caio = ps.find((p) => p.chave === "par:p1");
  assert.deepEqual(caio.dados.telefones, ["5592988887777"]);
  assert.equal(caio.dados.whatsapp, "5592988887777");
  const lia = ps.find((p) => p.chave === "tel:77776666");
  assert.equal(lia.dados.nome, "Lia Souza");
  assert.equal(lia.dados.escritorio, "Lia Arquitetura");
  assert.equal(lia.dados.instagram, "lia.arq");
  assert.equal(lia.dados.aniversario_dia, null);
  assert.deepEqual(lia.dados.emails, []);
  assert.deepEqual(lia.membros, ["tel:77776666", "ig:lia.arq"]);
  // Duas rodadas: a segunda não grava nada.
  const est = estadoNovo();
  rodar(est, f);
  assert.equal(vazio(rodar(est, f)), 0);
});

test("número que já está numa ficha casa sozinho; número de duas fichas não decide", () => {
  const f = fontesVazias();
  f.aniversarios.push(ani("a1", { whatsapp: "92 99111-2222" }), ani("a2", { whatsapp: "92 99333-4444" }), ani("a3", { whatsapp: "92 99333-4444" }));
  f.telefonesExtras = [{ telefone: "5592991112222" }, { telefone: "5592993334444" }];
  const ps = agruparPessoas(f);
  assert.equal(ps.length, 3);
  assert.ok(ps.find((p) => p.chave === "ani:a1").membros.includes("tel:91112222"));
  assert.ok(!ps.some((p) => p.membros.includes("tel:93334444")));
});
