// Etapa 4 da aba Arquitetos (dono, 14/12/2026): o que só a planilha mestre sabe
// (Status/Prioridade, Próxima ação, Observações, Fonte) chega à ficha do representante.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validarLinhas, planoPlanilha, daFicha, MINIMO_PARA_APAGAR } from "./planilha-mestre.ts";

const linha = (ref, o = {}) => ({ ref, email: "", status: "", proxima_acao: "", observacoes: "", fonte: "", pontuou: "", ...o });

test("valida: ref P123 em maiúsculas, e-mail em minúsculas, texto aparado, vazio vira null, ref repetida fica a última", () => {
  const r = validarLinhas({ linhas: [
    linha("p325", { email: " Achilles@Hotmail.com ", status: "Prioridade 1 ", proxima_acao: "Visita com amostras", fonte: "Ambas", pontuou: "Sim" }),
    linha("", { status: "sem ref" }),
    linha("X12"),
    linha("P010", { observacoes: "a" }),
    linha("P010", { observacoes: "=b" }),
  ] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.linhas, [
    { ref: "P325", email: "achilles@hotmail.com", status: "Prioridade 1", proxima_acao: "Visita com amostras", observacoes: null, fonte: "Ambas", pontuou: "Sim" },
    { ref: "P010", email: null, status: null, proxima_acao: null, observacoes: "=b", fonte: null, pontuou: null },
  ]);
  assert.equal(r.ignoradas, 2);
  assert.equal(validarLinhas({}).ok, false);
  assert.equal(validarLinhas({ linhas: "x" }).ok, false);
  const longa = validarLinhas({ linhas: [linha("P001", { observacoes: "x".repeat(5000) })] });
  assert.equal(longa.linhas[0].observacoes.length, 2000);
});

test("plano: grava só o que mudou e apaga ref que saiu da planilha", () => {
  const banco = [
    { ref: "P001", email: null, status: "Prioridade 1", proxima_acao: null, observacoes: null, fonte: null, pontuou: null },
    { ref: "P002", email: null, status: null, proxima_acao: null, observacoes: "x", fonte: null, pontuou: null },
    { ref: "P003", email: null, status: null, proxima_acao: null, observacoes: null, fonte: null, pontuou: null },
  ];
  const novas = Array.from({ length: MINIMO_PARA_APAGAR }, (_, i) => linha(`P${String(i + 100).padStart(3, "0")}`)).map((l) => validarLinhas({ linhas: [l] }).linhas[0]);
  novas.push(banco[0], { ...banco[1], observacoes: "y" });
  const p = planoPlanilha(novas, banco);
  assert.deepEqual(p.gravar.map((l) => l.ref).filter((r) => r < "P100"), ["P002"]);
  assert.equal(p.gravar.length, MINIMO_PARA_APAGAR + 1);
  assert.deepEqual(p.apagar, ["P003"]);
  // Rodar de novo com o banco já igual: nada.
  const depois = planoPlanilha(novas, novas);
  assert.deepEqual([depois.gravar.length, depois.apagar.length], [0, 0]);
});

test("plano: leitura curta da planilha (aba vazia, erro) nunca apaga", () => {
  const banco = [linha("P001"), linha("P002")].map((l) => validarLinhas({ linhas: [l] }).linhas[0]);
  const p = planoPlanilha([banco[0]], banco);
  assert.deepEqual(p.apagar, []);
});

test("ficha: casa pela ref e pelo e-mail; junta observações; prioridade vem do status", () => {
  const linhas = [
    { ref: "P325", email: "achilles@hotmail.com", status: "Prioridade 1", proxima_acao: "TOP 30: visita com amostras até 14/12", observacoes: null, fonte: "Ambas", pontuou: "Sim" },
    { ref: "P600", email: "estudio@achilles.com", status: null, proxima_acao: null, observacoes: "2º e-mail de P325", fonte: "ClubOne", pontuou: null },
    { ref: "P700", email: "outra@x.com", status: null, proxima_acao: null, observacoes: "não é dele", fonte: null, pontuou: null },
  ];
  const d = daFicha(linhas, { ref: "p325", emails: ["achilles@hotmail.com", "ESTUDIO@achilles.com"] });
  assert.deepEqual(d, {
    refs: ["P325", "P600"],
    prioridade: "Prioridade 1",
    proximas_acoes: ["TOP 30: visita com amostras até 14/12"],
    observacoes: ["2º e-mail de P325"],
    fontes: ["Ambas", "ClubOne"],
    pontuou_metropolitano: true,
  });
  assert.deepEqual(daFicha(linhas, { ref: null, emails: [] }), { refs: [], prioridade: null, proximas_acoes: [], observacoes: [], fontes: [], pontuou_metropolitano: false });
  // Status que não é prioridade ("Fora (concorrente)") aparece como está.
  assert.equal(daFicha([{ ...linhas[2], status: "Fora (concorrente)" }], { ref: "P700", emails: [] }).prioridade, "Fora (concorrente)");
});

test("lista: índice acha o status pela ref ou pelo e-mail; filtro Prioridade 1", async () => {
  const { indicePorFicha } = await import("./planilha-mestre.ts");
  const { passaFiltro } = await import("./atencao.ts");
  const st = indicePorFicha([
    { ref: "P325", email: "a@x.com", status: "Prioridade 1", proxima_acao: null, observacoes: null, fonte: null, pontuou: null },
    { ref: "P600", email: "b@y.com", status: "Prioridade 1 (confirmar)", proxima_acao: null, observacoes: null, fonte: null, pontuou: null },
    { ref: "P454", email: "c@z.com", status: "Fora (concorrente)", proxima_acao: null, observacoes: null, fonte: null, pontuou: null },
  ], [{ id: "1", ref: "P325", email: "a@x.com" }, { id: "2", ref: null, emails: ["b@y.com"] }, { id: "3", ref: "P454" }]);
  assert.equal(st({ ref: "p325" }), "Prioridade 1");
  assert.equal(st({ ref: null, email: null, emails: ["B@y.com"] }), "Prioridade 1 (confirmar)");
  assert.equal(st({ ref: "P999" }), null);
  const filtro = { situacao: "prioridade", dias: 30, escritorio: "", responsavel: "todos", busca: "", meuId: null };
  const s = { nivel: "em_dia", diasSemContato: 3 };
  const agora = new Date("2026-12-14T15:00:00Z");
  assert.equal(passaFiltro({ id: "1", nome: "A", prioridade: "Prioridade 1", situacao: s }, filtro, agora), true);
  assert.equal(passaFiltro({ id: "2", nome: "B", prioridade: "Fora (concorrente)", situacao: s }, filtro, agora), false);
  assert.equal(passaFiltro({ id: "3", nome: "C", situacao: s }, filtro, agora), false);
});

test("e-mail de escritório dividido não leva a prioridade nem a nota de um para o outro", async () => {
  const { outrasFichas, indicePorFicha } = await import("./planilha-mestre.ts");
  // P141 e P247 usam o mesmo e-mail do estúdio; cada um tem a sua ficha.
  const linhas = [
    { ref: "P141", email: "studio@x.com", status: "Prioridade 1", proxima_acao: "Visitar o Leonardo", observacoes: "nota do Leonardo", fonte: null, pontuou: null },
    { ref: "P247", email: "studio@x.com", status: null, proxima_acao: null, observacoes: "nota da Bia", fonte: null, pontuou: null },
    { ref: "P650", email: "studio@x.com", status: null, proxima_acao: null, observacoes: "linha solta do estúdio", fonte: null, pontuou: null },
  ];
  const fichas = [
    { id: "leo", ref: "P141", emails: ["leo@x.com", "studio@x.com"] },
    { id: "bia", ref: "P247", emails: ["studio@x.com"] },
  ];
  const bia = daFicha(linhas, { ref: "P247", emails: ["studio@x.com"] }, outrasFichas(fichas, "bia"));
  assert.deepEqual([bia.refs, bia.prioridade, bia.observacoes], [["P247"], null, ["nota da Bia"]]);
  const leo = daFicha(linhas, { ref: "P141", emails: ["leo@x.com", "studio@x.com"] }, outrasFichas(fichas, "leo"));
  assert.deepEqual(leo.refs, ["P141"], "linha solta com e-mail de duas fichas não entra em nenhuma");
  const st = indicePorFicha(linhas, fichas);
  assert.equal(st({ ref: "P247", emails: ["studio@x.com"] }), null);
  assert.equal(st({ ref: "P141" }), "Prioridade 1");
});
