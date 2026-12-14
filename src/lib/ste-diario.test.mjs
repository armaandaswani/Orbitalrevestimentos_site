import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { primeiraLinha, semJargao, normaliza, resumo, assunto, veredito, emailHtml, falaSimples, fmtNota, hojeEmManaus, dataLonga, dataValida } from "./ste-diario.ts";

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
  assert.equal(assunto("ok", semA), "Ste hoje: nota 6,0", "só o B = a Ste no ar (desde 15/12)");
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

// Desde 15/12/2026 o ciclo noturno roda só o braço B (a Ste no ar) e manda a chave "noite" (decide.mjs › relatorio).
const soB = (noite) => ({
  done: true,
  arms: ["B"],
  scenarios: [
    { id: "h-pressa-preco", title: "Com pressa, só quer o preço", arms: { B: { nota: 6, flags: ["não: tom humano"] } } },
    { id: "a-fora-de-manaus", title: "Fora de Manaus", arms: { B: { nota: 8, flags: [] } } },
  ],
  ...(noite ? { noite } : {}),
});
const sinal = (dia, extra = {}) => ({ dia, conversas: 24, respostas_ste: 48, pergunta_repetida: 0, parece_confusao: 0, ...extra });
const noiteBase = {
  id: "2026-12-15",
  sinais_hoje: sinal("2026-12-15", { parece_confusao: 1, pergunta_repetida: 2 }),
  sinais_7_noites: [sinal("2026-12-14", { pergunta_repetida: 1 }), sinal("2026-12-15", { parece_confusao: 1, pergunta_repetida: 2 })],
  analise: "## O que vi\n- Conversa 4: a cliente perguntou se é vinílico ou bambu.",
  mudanca: null,
  veredito: null,
  publicado: false,
  desfazer: null,
};

test("só a Ste no ar: sem 'atual', sem 'consultiva' no assunto e sem 'Ste de hoje não teve falha'", () => {
  const r = resumo(normaliza(soB()));
  assert.equal(r.soNoAr, true);
  assert.equal(assunto("ok", r), "Ste hoje: nota 7,0");
  const v = veredito("ok", r);
  assert.equal(v.length, 2);
  assert.match(v[0].texto, /Ste no ar: 7,0, com 2 clientes simulados/);
  assert.match(v[1].texto, /O que mais falhou: faltou tom humano \(1 de 2\)/);
  const html = emailHtml("2026-12-16", "ok", r);
  assert.doesNotMatch(html, /Ste de hoje|Consultiva|consultiva/);
  assert.match(html, /Ste no ar/);
  // O relatório antigo, com A e B, continua igual.
  assert.equal(resumo(normaliza(fixture)).soNoAr, false);
});

test("noite sem mudança: o e-mail diz que leu as conversas e o manual não mudou", () => {
  const rel = normaliza(soB(noiteBase));
  assert.ok(rel.noite);
  assert.equal(rel.noite.sinaisHoje.conversas, 24);
  assert.deepEqual(rel.noite.sinaisHoje.marcas.map((m) => m.texto), ["pergunta que parece confusão do cliente", "pergunta repetida pela Ste"]);
  assert.equal(rel.noite.sinaisAntes.length, 1, "a noite de hoje não se repete nas anteriores");
  const r = resumo(rel);
  assert.equal(assunto("ok", r), "Ste hoje: nota 7,0");
  const v = veredito("ok", r);
  assert.equal(v.length, 3);
  assert.match(v[2].texto, /O Claude leu 24 conversas reais do dia e o manual não mudou/);
  assert.match(emailHtml("2026-12-16", "ok", r), /nome, telefone e @ trocados/);
});

test("noite em ensaio, publicada e recusada", () => {
  const veredito1 = { publicar: true, motivos: [], media_viva: 6.81, media_candidato: 7.33, casos_do_dono: "candidato 30/30, no ar 30/30", por_cliente: [{ id: "h-pressa-preco", viva: 6, candidato: 7, diferenca: 1 }] };
  const ensaio = resumo(normaliza(soB({ ...noiteBase, mudanca: "- Revenda: passar o contato do cliente à loja.\nmotivo: Conversa 4", veredito: veredito1, publicado: "ensaio" })));
  assert.equal(assunto("ok", ensaio), "Ste hoje: nota 7,0, mudança em ensaio");
  assert.equal(veredito("ok", ensaio)[2].texto, "Ensaio, não foi ao ar: Revenda: passar o contato do cliente à loja. O teste aprovaria, 7,3 contra 6,8 do manual no ar.");
  assert.equal(ensaio.noite.portao.porCliente[0].titulo, "Com pressa, só quer o preço");

  const pub = resumo(normaliza(soB({ ...noiteBase, mudanca: "Revenda com contato", veredito: veredito1, publicado: true, desfazer: "ssh …" })));
  assert.equal(assunto("ok", pub), "Ste hoje: nota 7,0, o manual mudou");
  assert.match(veredito("ok", pub)[2].texto, /^O manual da Ste mudou esta noite, 7,3 contra 6,8 do manual no ar: Revenda com contato\. Se não gostar, toque em Desfazer no painel da Ste\.$/);
  assert.equal(pub.noite.podeDesfazer, true);

  const recusa = { publicar: false, motivos: ["média do candidato 6.90 contra 6.80 no ar (precisa de +0.4)", "h-pressa-preco caiu 2.5 pontos"], media_viva: 6.8, media_candidato: 6.9, por_cliente: [] };
  const rec = resumo(normaliza(soB({ ...noiteBase, mudanca: "Revenda com contato", veredito: recusa, publicado: false })));
  assert.equal(assunto("ok", rec), "Ste hoje: nota 7,0, mudança recusada pelo teste");
  assert.equal(rec.noite.portao.motivos[0], "média do manual novo 6,90 contra 6,80 no ar (precisa de +0,4)");
  assert.equal(rec.noite.portao.motivos[1], "\"Com pressa, só quer o preço\" caiu 2,5 pontos");
  assert.match(veredito("ok", rec)[2].texto, /não passou no teste: média do manual novo 6,90 contra 6,80 no ar \(precisa de \+0,4\)\. O manual ficou igual\.$/);
});

test("noite com lixo não quebra", () => {
  const rel = normaliza(soB({ sinais_hoje: { dia: "ontem" }, sinais_7_noites: "x", veredito: [1], publicado: "sim" }));
  assert.ok(rel.noite);
  assert.equal(rel.noite.sinaisHoje, null);
  assert.equal(rel.noite.portao, null);
  assert.equal(rel.noite.publicado, false);
  const v = veredito("ok", resumo(rel));
  assert.match(v[2].texto, /leitura das conversas reais não rodou/);
  assert.doesNotMatch(emailHtml("2026-12-16", "ok", resumo(rel)), /NaN|undefined|null/);
});

test("primeiraLinha pula título e rótulo; braço vazio conta como não rodou", () => {
  assert.equal(primeiraLinha("## Mudança\nMudança:\n- **Revenda** passa o contato à loja.\nmotivo: Conversa 4"), "Revenda passa o contato à loja.");
  assert.equal(primeiraLinha(""), "");
  assert.ok(primeiraLinha("x".repeat(300)).length <= 180);
  const r = resumo(normaliza({ arms: ["B"], scenarios: [{ id: "x", arms: { A: {}, B: { nota: 7 } } }] }));
  assert.equal(r.soNoAr, true);
});
