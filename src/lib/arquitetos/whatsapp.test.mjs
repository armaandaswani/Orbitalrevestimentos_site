// Etapa 2 da aba Arquitetos no portal dos representantes (dono, 13/12/2026):
// conversas de WhatsApp da Ste com arquitetos, um registro por dia. Dados inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { eventoDoDia, eventosDoLote, fichasPorTelefone, lerDia } from "./whatsapp.ts";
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
