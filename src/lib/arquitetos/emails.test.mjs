// Etapa 4 da aba Arquitetos (dono, 14/12/2026): o que cada arquiteto fez com os
// e-mails da Orbital entra na ficha. Saiu da lista (com o que respondeu na /sair),
// pediu 1 por mês, marcou como spam, e-mail que não chega e o voto "útil?".
// Nada disso é conversa: não zera o "sem contato".
import { test } from "node:test";
import assert from "node:assert/strict";
import { eventosDerivados, resumoDosEventos } from "./eventos.ts";
import { TIPO_ROTULO } from "./planilha.ts";

const AGORA = new Date("2026-12-14T15:00:00Z");
const diasAtras = (n) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();
const pessoa = { id: "arq-1", partnerIds: [], crmIds: [], emails: ["ana@x.com", "estudio@x.com"], cupom: null, ref: "P010" };
const outra = { id: "arq-2", partnerIds: [], crmIds: [], emails: ["bia@y.com", "estudio@x.com"], cupom: null, ref: "P020" };
const fontes = (o = {}) => ({ notas: [], reunioes: [], envios: [], assuntos: { f1: "Marca amazônica fabricante de revestimentos inovadores" }, cupons: [], crm: [], parceiros: [], ...o });
const saida = (o = {}) => ({ email: "ana@x.com", conhecia: null, como_conheceu: null, como_detalhe: null, viu_painel: null, resultado: null, resultado_detalhe: null,
  interesse: null, motivos: [], motivo_outro: null, recado: null, escolha: null, criado_em: diasAtras(3), atualizado_em: diasAtras(3), ...o });
const porOrigem = (ev) => Object.fromEntries(ev.map((e) => [e.origem, e]));

test("saiu pela /sair: um evento com as respostas, sem contar como contato", () => {
  const ev = eventosDerivados([pessoa], fontes({
    descadastros: [{ email: "ANA@x.com", origem: "pagina", created_at: diasAtras(3) }],
    saidas: [saida({ escolha: "saiu", conhecia: "sim", viu_painel: "fotos", motivos: ["demais"] })],
  }), AGORA);
  const e = porOrigem(ev)["saida:ana@x.com"];
  assert.equal(e.tipo, "saiu_da_lista");
  assert.equal(e.canal, "email");
  assert.equal(e.conta_contato, false);
  assert.equal(e.interesse, false);
  assert.equal(e.resumo, "Saiu da lista dos e-mails · já conhecia · só viu por fotos · e-mails demais");
  assert.equal(ev.length, 1, "descadastro e respostas da mesma pessoa viram um evento só");
  assert.equal(resumoDosEventos(ev, AGORA).ultimo_contato_em, null);
});

test("quem disse que quer saber mais é sinal de interesse, e o recado aparece curto", () => {
  const ev = eventosDerivados([pessoa], fontes({
    descadastros: [{ email: "ana@x.com", origem: "pagina", created_at: diasAtras(3) }],
    saidas: [saida({ escolha: "saiu", conhecia: "nao", interesse: "sim", motivos: ["outro"], motivo_outro: "Mudei de cidade", recado: "Me chamem no WhatsApp".padEnd(400, ".") })],
  }), AGORA);
  const e = porOrigem(ev)["saida:ana@x.com"];
  assert.equal(e.interesse, true);
  assert.match(e.resumo, /^Saiu da lista dos e-mails · não conhecia · quer saber mais · outro motivo: Mudei de cidade · recado: “Me chamem no WhatsApp/);
  assert.ok(e.resumo.length <= 220);
  assert.equal(resumoDosEventos(ev, AGORA).ultimo_sinal_resumo.startsWith("Saiu da lista"), true);
});

test("pediu 1 por mês; quem saiu e voltou fica como 'ficou na lista'; sem escolha não aparece", () => {
  const ev = eventosDerivados([pessoa, { ...outra, emails: ["bia@y.com"] }], fontes({
    mensais: [{ email: "ana@x.com" }],
    saidas: [
      saida({ escolha: "mensal", motivos: ["demais"] }),
      saida({ email: "bia@y.com", escolha: "saiu", conhecia: "ouviu" }), // sem descadastro: voltou
      saida({ email: "nada@z.com", conhecia: "sim" }),
    ],
  }), AGORA);
  const p = porOrigem(ev);
  assert.equal(p["saida:ana@x.com"].tipo, "email_mensal");
  assert.equal(p["saida:ana@x.com"].resumo, "Pediu 1 e-mail por mês · e-mails demais");
  assert.equal(p["saida:bia@y.com"].tipo, "email_ficou");
  assert.equal(p["saida:bia@y.com"].resumo, "Abriu a página de sair e ficou na lista · já tinha ouvido falar");
  assert.equal(ev.length, 2);
  // Pediu 1 por mês e depois voltou a receber todos: também "ficou na lista".
  const ev2 = eventosDerivados([pessoa], fontes({ saidas: [saida({ escolha: "mensal" })] }), AGORA);
  assert.equal(ev2[0].tipo, "email_ficou");
});

test("saída pelo provedor (spam ou descadastro, que chegam iguais) e pelo botão; e-mail de duas fichas fica de fora", () => {
  const ev = eventosDerivados([pessoa, outra], fontes({
    descadastros: [
      { email: "bia@y.com", origem: "reclamacao", created_at: diasAtras(2) },
      { email: "ana@x.com", origem: "botao_do_provedor", created_at: diasAtras(1) },
      { email: "estudio@x.com", origem: "pagina", created_at: diasAtras(1) },
    ],
  }), AGORA);
  const p = porOrigem(ev);
  assert.equal(p["saida:bia@y.com"].tipo, "saiu_da_lista");
  assert.equal(p["saida:bia@y.com"].resumo, "Saiu da lista dos e-mails pelo provedor de e-mail (descadastro ou denúncia de spam)");
  assert.equal(p["saida:bia@y.com"].arquiteto_id, "arq-2");
  assert.equal(p["saida:ana@x.com"].resumo, "Saiu da lista dos e-mails pelo botão do provedor");
  assert.equal(p["saida:estudio@x.com"], undefined);
  // Respondeu a /sair e depois o provedor gravou a saída por cima: continua "saiu", com as respostas.
  const ev2 = eventosDerivados([pessoa], fontes({
    descadastros: [{ email: "ana@x.com", origem: "reclamacao", created_at: diasAtras(1) }],
    saidas: [saida({ escolha: "saiu", motivos: ["demais"] })],
  }), AGORA);
  assert.deepEqual(ev2.map((e) => [e.tipo, e.resumo]), [["saiu_da_lista", "Saiu da lista dos e-mails · e-mails demais"]]);
});

test("e-mail que não chega: casa pelo e-mail ou pela ref, mostra a troca", () => {
  const ev = eventosDerivados([pessoa, outra], fontes({
    devolvidos: [
      { email: "velho@x.com", motivo: "caixa inexistente", ref: "p010", trocado_por: "ana@x.com", created_at: diasAtras(5) },
      { email: "bia@y.com", motivo: null, ref: null, trocado_por: null, created_at: diasAtras(4) },
      { email: "ninguem@z.com", motivo: "x", ref: "P999", trocado_por: null, created_at: diasAtras(4) },
    ],
  }), AGORA);
  const p = porOrigem(ev);
  assert.equal(p["devolvido:velho@x.com"].arquiteto_id, "arq-1");
  assert.equal(p["devolvido:velho@x.com"].tipo, "email_devolvido");
  assert.equal(p["devolvido:velho@x.com"].resumo, "O e-mail velho@x.com não chega (caixa inexistente); trocado por ana@x.com");
  assert.equal(p["devolvido:bia@y.com"].resumo, "O e-mail bia@y.com não chega");
  assert.equal(ev.length, 2);
});

test("voto útil é interesse; não útil não é", () => {
  const ev = eventosDerivados([pessoa, outra], fontes({
    votos: [
      { fila_id: "f1", email: "ana@x.com", util: true, created_at: diasAtras(2) },
      { fila_id: "f2", email: "bia@y.com", util: false, created_at: diasAtras(2) },
    ],
  }), AGORA);
  const p = porOrigem(ev);
  assert.equal(p["voto:f1:ana@x.com"].tipo, "email_util");
  assert.equal(p["voto:f1:ana@x.com"].interesse, true);
  assert.equal(p["voto:f1:ana@x.com"].resumo, "Achou útil o e-mail “Marca amazônica fabricante de revestimentos inovadores”");
  assert.equal(p["voto:f2:bia@y.com"].tipo, "email_nao_util");
  assert.equal(p["voto:f2:bia@y.com"].interesse, false);
  assert.equal(p["voto:f2:bia@y.com"].resumo, "Disse que o e-mail não foi útil");
});

test("sem as tabelas novas a consolidação segue igual, e todo tipo novo tem rótulo", () => {
  assert.deepEqual(eventosDerivados([pessoa], fontes(), AGORA), []);
  for (const t of ["saiu_da_lista", "email_mensal", "email_ficou", "email_devolvido", "email_util", "email_nao_util"]) assert.ok(TIPO_ROTULO[t], t);
});
