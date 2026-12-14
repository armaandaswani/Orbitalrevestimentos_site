// Etapas 2 e 3 da aba Arquitetos no portal dos representantes (dono, 13/12/2026):
// conversas da Ste com arquitetos no WhatsApp e no Direct, um registro por dia, e
// comentários nos posts. Dados inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { arrobasDaFicha, eventoDoComentario, eventoDoDia, eventosDoLote, fichasPorInstagram, juntarDias, membroEstavel, mesmosDias, resumoSemFicha, semFichaDoLote, fichasPorTelefone, lerComentario, lerDia } from "./conversas.ts";
import { eventosDerivados, resumoDosEventos } from "./eventos.ts";
import { planejar } from "./planejar.ts";
import { situacao } from "./atencao.ts";

const AGORA = new Date("2026-12-13T15:00:00Z");
const diasAtras = (n, h = 0) => new Date(AGORA.getTime() - n * 86_400_000 - h * 3_600_000).toISOString();
const dia = (o = {}) => ({ telefone: "5592991112222", dia: "2026-12-11", ultima_em: "2026-12-11T20:52:36Z", cliente: 0, ste: 0, equipe: 0, ...o });

test("dia com a equipe ou com a Ste respondendo conta como contato", () => {
  const e = eventoDoDia("arq-1", lerDia(dia({ cliente: 3, equipe: 2, ste: 1 })));
  assert.equal(e.origem, "wa:91112222:2026-12-11");
  assert.equal(e.tipo, "whatsapp");
  assert.equal(e.conta_contato, true);
  assert.equal(e.autor, "Equipe");
  assert.equal(e.fonte, "ste");
  assert.equal(e.resumo, "Conversa no WhatsApp: 3 mensagens do(a) arquiteto(a), 2 da equipe e 1 da Ste");
  const ste = eventoDoDia("arq-1", lerDia(dia({ cliente: 1, ste: 2 })));
  assert.equal(ste.conta_contato, true);
  assert.equal(ste.autor, "Ste (IA)");
  assert.equal(ste.resumo, "Conversa no WhatsApp: 1 mensagem do(a) arquiteto(a) e 2 da Ste");
  assert.equal(eventoDoDia("arq-1", lerDia(dia({ equipe: 1 }))).conta_contato, true, "a equipe chamou e ainda não teve resposta: conta");
});

test("arquiteto escreveu e ninguém respondeu: sinal; só a Ste escreveu: automática", () => {
  const s = eventoDoDia("arq-1", lerDia(dia({ cliente: 2 })));
  assert.equal(s.tipo, "whatsapp_sem_resposta");
  assert.equal(s.conta_contato, false);
  assert.equal(s.interesse, true);
  assert.equal(s.resumo, "Mandou 2 mensagens no WhatsApp e ninguém respondeu no dia");
  const a = eventoDoDia("arq-1", lerDia(dia({ ste: 1 })));
  assert.equal(a.tipo, "mensagem_automatica");
  assert.equal(a.conta_contato, false);
  assert.equal(a.interesse, false);
});

test("o que a VM manda é validado: dia, data, contagens e link", () => {
  assert.equal(lerDia(dia({ cliente: 1, dia: "11/12/2026" })), null);
  assert.equal(lerDia(dia({ cliente: 1, ultima_em: "ontem" })), null);
  assert.equal(lerDia(dia({ cliente: 1, telefone: "123" })), null);
  assert.equal(lerDia(dia()), null, "dia sem mensagem nenhuma");
  assert.equal(lerDia(dia({ cliente: -3, ste: 1.5 })), null, "contagem negativa ou quebrada vira zero");
  assert.equal(lerDia(dia({ cliente: 1, link: "javascript:alert(1)" })).link, undefined);
  assert.equal(lerDia(dia({ cliente: 1, link: "https://hub.exemplo/orbital/?c=5" })).link, "https://hub.exemplo/orbital/?c=5");
});

test("telefone em duas fichas não decide; o que não tem ficha é contado e fica para o próximo envio", () => {
  const mapa = fichasPorTelefone([
    { id: "arq-1", whatsapp: "92991112222", telefones: [] },
    { id: "arq-2", whatsapp: null, telefones: ["(92) 3333-4444", "92988887777"] },
    { id: "arq-3", whatsapp: "92988887777", telefones: null },
  ]);
  assert.equal(mapa.get("91112222"), "arq-1");
  assert.equal(mapa.get("33334444"), "arq-2");
  assert.equal(mapa.has("88887777"), false);
  const r = eventosDoLote([dia({ cliente: 1 }), dia({ telefone: "92988887777", cliente: 1 }), dia({ telefone: "92900000000", ste: 1 }), { lixo: true }], mapa);
  assert.equal(r.eventos.length, 1);
  assert.equal(r.semFicha, 2);
  assert.equal(r.invalidos, 1);
});

test("a data de primeiro contato do CRM no mesmo dia da conversa não vira outro registro", () => {
  const pessoa = { id: "arq-1", partnerIds: [], crmIds: ["c1"], emails: [], cupom: null };
  const fontes = { notas: [], reunioes: [], envios: [], assuntos: {}, cupons: [], parceiros: [],
    crm: [{ id: "c1", sales_rep_id: "rep", partner_id: null, first_contact_at: diasAtras(2, 1), updated_at: diasAtras(2), created_at: diasAtras(2) }] };
  const wa = eventoDoDia("arq-1", lerDia(dia({ dia: "2026-12-11", ultima_em: diasAtras(2), cliente: 2, ste: 1 })));
  assert.ok(eventosDerivados([pessoa], fontes, AGORA).some((e) => e.origem === "crm:c1:first_contact_at"));
  assert.ok(!eventosDerivados([pessoa], fontes, AGORA, [wa]).some((e) => e.origem === "crm:c1:first_contact_at"));
});

test("a consolidação nunca apaga a conversa e ela vira o último contato", () => {
  const pessoas = { aniversarios: [{ id: "a1", ref: null, nome: "Ana", profissao: "Arquiteta", escritorio: null, instagram: null, whatsapp: "92991112222", email: null, dia: 1, mes: 6, ano: null, ativo: true }], parceiros: [], crm: [], contatosEmail: [] };
  const eventos = { notas: [], reunioes: [], envios: [], assuntos: {}, cupons: [] };
  const p1 = planejar({ pessoas, eventos, existentes: [], eventosExistentes: [], agora: AGORA, novoId: () => "f1" });
  const ficha = p1.linhas[0];
  const wa = eventoDoDia(ficha.id, lerDia(dia({ ultima_em: diasAtras(2), cliente: 1, equipe: 1 })));
  const p2 = planejar({ pessoas, eventos, existentes: [{ ...ficha, sales_rep_id: null, responsavel_manual: false }], eventosExistentes: [wa], agora: AGORA, novoId: () => "x" });
  assert.ok(!p2.apagar.includes(wa.origem));
  assert.equal(p2.linhas[0].ultimo_contato_em, new Date(diasAtras(2)).toISOString());
  assert.equal(resumoDosEventos([wa], AGORA).ultimo_contato_tipo, "whatsapp");
});

test("mensagem sem resposta aparece como alerta para responder", () => {
  const s = situacao({ id: "1", nome: "Ana", ultimo_contato_em: diasAtras(20), ultimo_sinal_em: diasAtras(1), ultimo_sinal_resumo: "Mandou 2 mensagens no WhatsApp e ninguém respondeu no dia" }, AGORA);
  assert.equal(s.titulo, "Mensagem sem resposta 📩");
  assert.equal(s.tom, "alerta");
  assert.equal(s.sugestao, "Mandou 2 mensagens no WhatsApp e ninguém respondeu ontem. Responda no WhatsApp 💬");
});

// ── Etapa 3: Instagram ──────────────────────────────────────────────────────
const direct = (o = {}) => dia({ canal: "instagram", telefone: undefined, instagram: "@Ana.Arq", ...o });

test("Direct: mesmas regras do WhatsApp, chave pelo @ e alerta pedindo resposta no Direct", () => {
  const c = eventoDoDia("arq-1", lerDia(direct({ cliente: 2, equipe: 1 })));
  assert.equal(c.origem, "ig:ana.arq:2026-12-11");
  assert.equal(c.tipo, "direct");
  assert.equal(c.canal, "instagram");
  assert.equal(c.conta_contato, true);
  assert.equal(c.resumo, "Conversa no Direct: 2 mensagens do(a) arquiteto(a) e 1 da equipe");
  const s = eventoDoDia("arq-1", lerDia(direct({ cliente: 1 })));
  assert.equal(s.tipo, "direct_sem_resposta");
  assert.equal(s.interesse, true);
  assert.equal(s.resumo, "Mandou 1 mensagem no Direct e ninguém respondeu no dia");
  assert.equal(eventoDoDia("arq-1", lerDia(direct({ ste: 1 }))).tipo, "mensagem_automatica");
  assert.equal(lerDia(direct({ cliente: 1, instagram: "" })), null);
  const alerta = situacao({ id: "1", nome: "Ana", ultimo_contato_em: diasAtras(20), ultimo_sinal_em: diasAtras(1), ultimo_sinal_resumo: s.resumo }, AGORA);
  assert.equal(alerta.sugestao, "Mandou 1 mensagem no Direct e ninguém respondeu ontem. Responda no Direct 📸");
});

test("comentário: sinal de interesse pelo tipo, spam fica fora, nunca conta como contato", () => {
  const c = lerComentario({ instagram: "ana.arq", id: "18012345678901234", em: diasAtras(1), tipo: "praise" });
  const e = eventoDoComentario("arq-1", c);
  assert.equal(e.origem, "igc:18012345678901234");
  assert.equal(e.tipo, "comentario");
  assert.equal(e.resumo, "Elogiou um post do Instagram");
  assert.equal(e.conta_contato, false);
  assert.equal(e.interesse, true);
  assert.equal(eventoDoComentario("arq-1", lerComentario({ instagram: "ana.arq", id: "1", em: diasAtras(1), tipo: "tag_friend" })).resumo, "Comentou num post do Instagram");
  assert.equal(lerComentario({ instagram: "ana.arq", id: "2", em: diasAtras(1), tipo: "spam" }), null);
  assert.equal(lerComentario({ instagram: "ana.arq", id: "x y", em: diasAtras(1), tipo: "praise" }), null);
});

test("@ em duas fichas não decide; lote mistura WhatsApp, Direct e comentário", () => {
  const fichas = [
    { id: "arq-1", whatsapp: "92991112222", telefones: [], instagram: "@ana.arq" },
    { id: "arq-2", whatsapp: null, telefones: null, instagram: "https://instagram.com/Duplo.Arq/" },
    { id: "arq-3", whatsapp: null, telefones: null, instagram: "duplo.arq" },
  ];
  const porIg = fichasPorInstagram(fichas);
  assert.equal(porIg.get("ana.arq"), "arq-1");
  assert.equal(porIg.has("duplo.arq"), false);
  const r = eventosDoLote(
    [dia({ cliente: 1, equipe: 1 }), direct({ cliente: 1, ste: 1 }), direct({ instagram: "duplo.arq", cliente: 1 })],
    fichasPorTelefone(fichas), porIg,
    [{ instagram: "ana.arq", id: "c1", em: diasAtras(3), tipo: "question" }, { instagram: "ninguem", id: "c2", em: diasAtras(3), tipo: "praise" }],
  );
  assert.deepEqual(r.eventos.map((e) => e.origem).sort(), ["ig:ana.arq:2026-12-11", "igc:c1", "wa:91112222:2026-12-11"]);
  assert.equal(r.semFicha, 2);
  assert.equal(r.invalidos, 0);
});

test("Direct pelo @ pessoal cai na ficha que guarda o 2º @; o @ só da outra ficha continua dela", () => {
  const fichas = [
    { id: "bianca", whatsapp: null, telefones: null, instagram: "iunaarquitetura", instagrams: ["biancamachado.arq"] },
    { id: "outra", whatsapp: null, telefones: null, instagram: "outra.arq", instagrams: [] },
    { id: "sem-campo", whatsapp: null, telefones: null, instagram: "antiga.arq" },
  ];
  assert.deepEqual(arrobasDaFicha(fichas[0]), ["iunaarquitetura", "biancamachado.arq"]);
  const porIg = fichasPorInstagram(fichas);
  assert.equal(porIg.get("biancamachado.arq"), "bianca");
  assert.equal(porIg.get("iunaarquitetura"), "bianca");
  assert.equal(porIg.get("antiga.arq"), "sem-campo");
  const r = eventosDoLote([direct({ instagram: "@BiancaMachado.arq", cliente: 2, ste: 1 })], new Map(), porIg,
    [{ instagram: "biancamachado.arq", id: "c9", em: diasAtras(1), tipo: "praise" }]);
  assert.deepEqual(r.eventos.map((e) => [e.origem, e.arquiteto_id]).sort(), [["ig:biancamachado.arq:2026-12-11", "bianca"], ["igc:c9", "bianca"]]);
  assert.equal(r.semFicha, 0);
});

test("2º @ igual ao principal de outra ficha não decide de quem é a conversa", () => {
  const porIg = fichasPorInstagram([
    { id: "a", instagram: "a.arq", instagrams: ["escritorio.arq"] },
    { id: "b", instagram: "escritorio.arq", instagrams: [] },
  ]);
  assert.equal(porIg.has("escritorio.arq"), false);
  assert.equal(porIg.get("a.arq"), "a");
});

// ── Quem conversou e ainda não tem ficha (migração 100, dono 14/12/2026) ─────
test("sem ficha: só quem não está em ficha nenhuma, por contato, com o número inteiro", () => {
  const conhecidos = { telefones: new Set(["91112222"]), instagrams: new Set(["ana.arq", "quest.arc"]) };
  const itens = semFichaDoLote([
    dia({ cliente: 1, equipe: 1 }),                                   // número da Ana: tem ficha
    direct({ instagram: "quest.arc", cliente: 1 }),                   // @ de duas fichas: não é "sem ficha"
    direct({ instagram: "@Nova.Arq", cliente: 2, dia: "2026-12-10" }),
    direct({ instagram: "nova.arq", cliente: 1, ste: 1, dia: "2026-12-11" }),
    dia({ telefone: "+55 (92) 98888-7777", cliente: 3 }),
    { lixo: true },
  ], conhecidos);
  assert.deepEqual(itens.map((x) => [x.chave, x.canal, x.contato, x.dias.length]).sort(), [
    ["ig:nova.arq", "instagram", "nova.arq", 2],
    ["wa:88887777", "whatsapp", "5592988887777", 1],
  ]);
  const wa = itens.find((x) => x.canal === "whatsapp").dias[0];
  assert.equal(wa.telefone, "5592988887777");
  assert.equal(Object.keys(wa).some((k) => /texto|mensagem|body/.test(k)), false, "só contagens e horas");
  // Os dias guardados voltam a ser lidos como os da VM quando alguém liga o contato a uma ficha.
  const r = eventosDoLote(itens.flatMap((x) => x.dias), fichasPorTelefone([{ id: "f-wa", whatsapp: "92988887777" }]), fichasPorInstagram([{ id: "f-ig", instagram: "nova.arq" }]));
  assert.equal(r.eventos.length, 3);
  assert.equal(r.semFicha, 0);
});

test("sem ficha: dias guardados juntam com os novos sem repetir o dia; resumo e registro estável", () => {
  const d = (dia, h, o = {}) => ({ canal: "instagram", instagram: "nova.arq", dia, ultima_em: `${dia}T${h}:00:00.000Z`, cliente: 1, ste: 0, equipe: 0, link: null, ...o });
  const juntos = juntarDias([d("2026-12-01", "10"), d("2026-12-03", "10")], [d("2026-12-03", "15", { equipe: 2 }), d("2026-12-02", "09")]);
  assert.deepEqual(juntos.map((x) => x.dia), ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.equal(juntos[2].equipe, 2, "o mesmo dia fica com a versão mais nova");
  assert.equal(juntarDias([d("2026-12-03", "15", { equipe: 2 })], [d("2026-12-03", "10")])[0].equipe, 2, "versão velha não volta");
  assert.deepEqual(resumoSemFicha(juntos), { dias: 3, mensagens: 3, ultima_em: "2026-12-03T15:00:00.000Z", respondido: true });
  assert.equal(resumoSemFicha([d("2026-12-01", "10")]).respondido, false);
  assert.equal(membroEstavel("ig:espacoemme.arq", ["ig:espacoemme.arq"]), "ig:espacoemme.arq");
  assert.equal(membroEstavel("mail:x@y.com", ["mail:x@y.com", "par:p1", "ig:x.arq"]), "par:p1");
  assert.equal(membroEstavel("ani:a1", ["ani:a1", "par:p1"]), "ani:a1");
});

test("sem ficha: dias iguais com as chaves em outra ordem (como o banco devolve) não regravam", () => {
  const d = { canal: "whatsapp", telefone: "5592988887777", dia: "2026-12-12", ultima_em: "2026-12-12T15:00:00.000Z", cliente: 2, ste: 1, equipe: 0, link: null };
  const doBanco = { equipe: 0, ste: 1, link: null, cliente: 2, canal: "whatsapp", dia: "2026-12-12", telefone: "5592988887777", ultima_em: "2026-12-12T15:00:00+00:00" };
  assert.equal(mesmosDias([d], [doBanco]), true);
  assert.equal(mesmosDias([d], [{ ...doBanco, cliente: 3 }]), false);
  assert.equal(mesmosDias([d], []), false);
  assert.equal(mesmosDias(null, []), true);
});
