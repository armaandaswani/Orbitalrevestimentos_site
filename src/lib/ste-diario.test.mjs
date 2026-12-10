import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { semJargao, normaliza, resumo, assunto, veredito, emailHtml, falaSimples, fmtNota, hojeEmManaus, dataLonga, dataValida } from "./ste-diario.ts";

const fixture = JSON.parse(fs.readFileSync(new URL("../../scripts/fixtures/ste-diario/consult-sim-latest.json", import.meta.url), "utf8"));

test("normaliza o JSON do consult-sim", () => {
  const rel = normaliza(fixture);
  assert.ok(rel);
  assert.equal(rel.completo, true);
  assert.equal(rel.cenarios.length, 4);
  assert.equal(rel.cenarios[0].chave, "a-fora-de-manaus#1");
  assert.equal(rel.cenarios[3].consultiva.nota, null, "nota null do juiz fica null");
  assert.equal(rel.cenarios[0].atual.linhas[0].quem, "cliente");
});

test("normaliza nunca lança e recusa o que não tem cenário", () => {
  assert.equal(normaliza(null), null);
  assert.equal(normaliza("não é json"), null);
  assert.equal(normaliza({ scenarios: [] }), null);
  assert.equal(normaliza({ scenarios: [{ id: "x", arms: {} }] }), null);
  const so = normaliza(JSON.stringify({ scenarios: [{ id: "x", arms: { B: { nota: "7,5", flags: ["agressivo ou vendedor demais"] } } }] }));
  assert.equal(so.cenarios[0].atual, null);
  assert.equal(so.cenarios[0].consultiva.nota, 7.5);
  assert.equal(so.completo, false);
});

test("falaSimples tira o 'não:' e os números", () => {
  assert.equal(falaSimples("não: tom humano"), "Faltou tom humano");
  assert.equal(falaSimples("não: adaptou à pessoa"), "Não adaptou à pessoa");
  assert.equal(falaSimples("não: fora de manaus: 'confirmo a entrega com a equipe'"), "Fora de Manaus, não disse que confirma a entrega com a equipe");
  assert.equal(falaSimples("limites do código violados 2×"), falaSimples("limites do código violados 1×"));
  assert.equal(falaSimples("3 turno(s) com mais de uma pergunta"), falaSimples("mais de uma pergunta numa mesma vez"));
  assert.equal(falaSimples("reperguntou o que o formulário ou a conversa já respondeu"), "Reperguntou o que o formulário ou a conversa já respondeu");
});

test("resumo: médias ignoram nota que faltou; o que mais falhou vem primeiro", () => {
  const r = resumo(normaliza(fixture));
  assert.equal(fmtNota(r.mediaAtual), "4,3");
  assert.equal(fmtNota(r.mediaConsultiva), "8,0");
  assert.equal(r.melhor, 3);
  assert.equal(r.pior, 0);
  assert.equal(r.falhasAtual[0].texto, "Reperguntou o que o formulário ou a conversa já respondeu");
  assert.equal(r.falhasAtual[0].n, 3);
});

test("assunto leva o veredito e nunca NaN", () => {
  const r = resumo(normaliza(fixture));
  assert.equal(assunto("ok", r), "Ste hoje: consultiva 8,0 × atual 4,3");
  assert.equal(assunto("parcial", r), "Ste hoje: consultiva 8,0 × atual 4,3 (pela metade)");
  assert.equal(assunto("falhou", null), "Ste hoje: o teste da noite não rodou");
  const semA = resumo(normaliza({ scenarios: [{ id: "x", arms: { B: { nota: 6 } } }] }));
  assert.equal(assunto("ok", semA), "Ste hoje: consultiva 6,0 × atual sem nota");
  assert.doesNotMatch(assunto("ok", semA), /NaN|undefined|null/);
});

test("veredito tem 3 linhas (4 quando pela metade)", () => {
  const r = resumo(normaliza(fixture));
  assert.equal(veredito("ok", r).length, 3);
  assert.equal(veredito("parcial", r, "o teste passou do tempo máximo").length, 4);
  assert.equal(veredito("falhou", null, "pouca memória").length, 3);
  assert.match(veredito("falhou", null, "pouca memória")[0].texto, /não rodou: pouca memória/);
});

test("e-mail escapa o texto do teste e leva o botão do dia", () => {
  const rel = normaliza({ scenarios: [{ id: "x", title: "t", arms: { A: { nota: 3, flags: ["<script>alert(1)</script>"] }, B: { nota: 9 } } }] });
  const html = emailHtml("2026-12-10", "ok", resumo(rel));
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /admin\/ste-diario\?d=2026-12-10/);
  assert.match(html, /Teste da Ste, 10 de dezembro/);
  for (const m of html.matchAll(/font-size:(\d+)px/g)) assert.ok(Number(m[1]) <= 36, `fonte ${m[1]} px passa de 36`);
});

test("datas de Manaus", () => {
  assert.equal(hojeEmManaus(new Date("2026-12-10T03:59:00Z")), "2026-12-09");
  assert.equal(hojeEmManaus(new Date("2026-12-10T06:00:00Z")), "2026-12-10");
  assert.equal(dataLonga("2026-03-01"), "1 de março");
  assert.ok(dataValida("2026-12-10"));
  assert.ok(!dataValida("2026-13-45"));
  assert.ok(!dataValida("10/12/2026"));
});

test("sem 'braço' nem 'juiz' no que o dono lê", () => {
  const q = "Revenda: na hora ou depois do valor? A regra de 16/11 e 24/11 (a Ste de hoje, braço A, segue) manda o proprietário à Império. No braço B a revenda só vem depois do valor. O braço B segue a de 10/12.";
  const s = semJargao(q);
  assert.doesNotMatch(s, /braço/i);
  assert.match(s, /\. Na consultiva a revenda/);
  assert.match(s, /\. A consultiva segue/);
  assert.match(semJargao("juiz fora do formato: xyz"), /avaliação automática/);
  const rel = normaliza(fixture);
  assert.doesNotMatch(JSON.stringify(rel.cenarios.map((c) => [c.atual?.porque, c.consultiva?.porque])), /juiz/);
});

test("botão do e-mail leva o link assinado do dia", () => {
  const rel = normaliza(fixture);
  const html = emailHtml("2026-12-10", "ok", resumo(rel), "", "abc_-123");
  assert.match(html, /admin\/ste-diario\?d=2026-12-10&t=abc_-123/);
});
