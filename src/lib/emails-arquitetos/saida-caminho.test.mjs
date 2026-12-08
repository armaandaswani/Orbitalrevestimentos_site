// Página /sair dinâmica (dono, 08/12/2026): cada resposta decide a próxima pergunta.
import test from "node:test";
import assert from "node:assert/strict";
import { caminho, proximoPasso, passoAnterior, progresso, TELAS_PREVIA } from "./saida-caminho.ts";
import {
  CONHECIA, COMO_CONHECEU, VIU_PAINEL, RESULTADO, INTERESSE, RESPOSTAS_VAZIAS, COMO_DETALHE_MAX, RESULTADO_DETALHE_MAX,
  validaRespostas, podaRespostas, respondeuAlgo, querConsultor, resumoSaida, canalDe, linhaSaidaPainel, totaisSaidas,
} from "./saida.ts";

const R = (x = {}) => ({ ...RESPOSTAS_VAZIAS, ...x });

/** Todos os caminhos possíveis: cada conhecia × painel/resultado/interesse × com ou sem "e-mails demais". */
function todosOsCaminhos() {
  const casos = [];
  for (const demais of [false, true]) {
    const motivos = demais ? ["demais"] : ["assunto"];
    for (const c of ["sim", "ouviu"]) {
      for (const v of VIU_PAINEL.map((o) => o.value)) {
        const resultados = v === "especificou" ? RESULTADO.map((o) => o.value) : [null];
        for (const res of resultados) {
          casos.push(R({ conhecia: c, como_conheceu: "instagram", viu_painel: v, resultado: res, resultado_detalhe: res === "problema" ? "descolou" : null, motivos }));
        }
      }
    }
    for (const i of INTERESSE.map((o) => o.value)) casos.push(R({ conhecia: "nao", interesse: i, motivos }));
  }
  return casos;
}

test("caminho: cada ramo, na ordem", () => {
  assert.deepEqual(caminho(R()), ["conhecia", "como", "painel", "motivos", "recado"], "sem resposta: o ramo mais curto");
  assert.deepEqual(caminho(R({ conhecia: "sim", viu_painel: "especificou" })), ["conhecia", "como", "painel", "resultado", "motivos", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "ouviu", viu_painel: "nao" })), ["conhecia", "como", "painel", "painel_so", "motivos", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "sim", viu_painel: "viu_aplicado" })), ["conhecia", "como", "painel", "motivos", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "ouviu", viu_painel: "fotos" })), ["conhecia", "como", "painel", "motivos", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "nao" })), ["conhecia", "prazer", "faz_sentido", "motivos", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "nao", viu_painel: "especificou" })), ["conhecia", "prazer", "faz_sentido", "motivos", "recado"], "painel não conta para quem não conhecia");
  assert.deepEqual(caminho(R({ conhecia: "sim", viu_painel: "especificou", motivos: ["demais"] })), ["conhecia", "como", "painel", "resultado", "motivos", "mensal", "recado"]);
  assert.deepEqual(caminho(R({ conhecia: "nao", motivos: ["prefere_redes", "demais"] })), ["conhecia", "prazer", "faz_sentido", "motivos", "mensal", "recado"]);
});

test("caminho: 5 a 7 telas de pergunta, conforme as respostas", () => {
  const tamanhos = todosOsCaminhos().map((r) => caminho(r).length);
  assert.equal(Math.min(...tamanhos), 5);
  assert.equal(Math.max(...tamanhos), 7);
});

test("próximo e anterior andam no caminho feito", () => {
  const r = R({ conhecia: "ouviu", viu_painel: "nao", motivos: ["demais"] });
  const ida = [];
  for (let p = "conhecia"; p; p = proximoPasso(r, p)) ida.push(p);
  assert.deepEqual(ida, caminho(r));
  const volta = [];
  for (let p = "recado"; p; p = passoAnterior(r, p)) volta.push(p);
  assert.deepEqual(volta, [...caminho(r)].reverse());
  assert.equal(passoAnterior(r, "conhecia"), null, "da 1ª pergunta volta para a abertura");
  assert.equal(proximoPasso(r, "recado"), null);
  // Trocou "Já tinha ouvido falar" por "Não conhecia": o próximo passa a ser a apresentação.
  assert.equal(proximoPasso(podaRespostas({ ...r, conhecia: "nao" }), "conhecia"), "prazer");
});

test("barra de progresso nunca anda para trás ao avançar, em nenhum caminho", () => {
  for (const r of todosOsCaminhos()) {
    const c = caminho(r);
    let antes = 0;
    for (const p of c) {
      const { fracao, passo, total } = progresso(r, p);
      assert.ok(fracao > antes, `${c.join(">")} em ${p}: ${fracao} > ${antes}`);
      assert.ok(passo <= total);
      antes = fracao;
    }
    const ultimo = progresso(r, c.at(-1));
    assert.equal(ultimo.passo, c.length);
    assert.equal(ultimo.total, c.length, "na última tela o total é o do caminho feito");
    assert.ok(Math.abs(ultimo.fracao - 0.92) < 1e-9);
  }
  // Marcar "e-mails demais" na tela dos motivos não mexe na barra dessa tela.
  const base = R({ conhecia: "sim", viu_painel: "fotos" });
  assert.deepEqual(progresso(base, "motivos"), progresso({ ...base, motivos: ["demais"] }, "motivos"));
  assert.equal(progresso(R(), "conhecia").fracao, 0.25);
});

test("poda: mudar uma resposta anterior tira as do ramo que deixou de valer", () => {
  const cheio = R({
    conhecia: "sim", como_conheceu: "indicacao", como_detalhe: "Maria", viu_painel: "especificou", resultado: "problema",
    resultado_detalhe: "descolou", interesse: "sim", motivos: ["assunto"], motivo_outro: "x",
  });
  const p = podaRespostas(cheio);
  assert.equal(p.interesse, null, "interesse só para quem não conhecia");
  assert.equal(p.motivo_outro, null);
  assert.equal(p.resultado_detalhe, "descolou");
  const virouNao = podaRespostas({ ...cheio, conhecia: "nao", interesse: "talvez" });
  assert.deepEqual(
    [virouNao.como_conheceu, virouNao.como_detalhe, virouNao.viu_painel, virouNao.resultado, virouNao.resultado_detalhe, virouNao.interesse],
    [null, null, null, null, null, "talvez"],
  );
  const virouFotos = podaRespostas({ ...cheio, viu_painel: "fotos" });
  assert.equal(virouFotos.resultado, null);
  assert.equal(virouFotos.resultado_detalhe, null);
  assert.equal(podaRespostas({ ...cheio, resultado: "otimo" }).resultado_detalhe, null);
  assert.equal(podaRespostas({ ...cheio, como_conheceu: "instagram" }).como_detalhe, null, "Instagram não tem campo");
  assert.equal(podaRespostas({ ...cheio, conhecia: null }).como_conheceu, null, "sem a 1ª resposta não há canal");
  // Ouviu falar mantém o canal (mesma pergunta, outro título).
  assert.equal(podaRespostas({ ...cheio, conhecia: "ouviu" }).como_conheceu, "indicacao");
});

test("servidor: respostas válidas de cada caminho passam iguais; fora do caminho somem", () => {
  for (const r of todosOsCaminhos()) {
    const v = validaRespostas(r);
    assert.ok(v.ok);
    assert.deepEqual(v.respostas, podaRespostas(r));
    assert.deepEqual(podaRespostas(v.respostas), v.respostas, "poda é estável");
  }
  // Inconsistentes: não falham, só caem.
  const x = validaRespostas({ conhecia: "nao", como_conheceu: "google", viu_painel: "especificou", resultado: "bom", interesse: "sim" });
  assert.ok(x.ok);
  assert.deepEqual([x.respostas.como_conheceu, x.respostas.viu_painel, x.respostas.resultado, x.respostas.interesse], [null, null, null, "sim"]);
  const y = validaRespostas({ conhecia: "sim", como_conheceu: "evento", como_detalhe: "  Casa Cor\u0007 ", viu_painel: "fotos", resultado: "problema", resultado_detalhe: "z", interesse: "sim" });
  assert.deepEqual([y.respostas.como_detalhe, y.respostas.resultado, y.respostas.resultado_detalhe, y.respostas.interesse], ["Casa Cor", null, null, null]);
  assert.equal(validaRespostas({ como_conheceu: "instagram" }).respostas.como_conheceu, null, "canal sem a 1ª resposta cai");
  // Valor fora das opções continua falhando.
  assert.equal(validaRespostas({ conhecia: "sim", como_conheceu: "tiktok" }).ok, false);
  assert.equal(validaRespostas({ conhecia: "sim", viu_painel: "especificou", resultado: "pessimo" }).ok, false);
  assert.equal(validaRespostas({ conhecia: "nao", interesse: "muito" }).ok, false);
  assert.equal(validaRespostas({ conhecia: "sim", como_conheceu: 3 }).ok, false);
  // Tetos dos campos.
  const grande = validaRespostas({
    conhecia: "sim", como_conheceu: "indicacao", como_detalhe: "a".repeat(500), viu_painel: "especificou", resultado: "problema", resultado_detalhe: "b".repeat(3000),
  });
  assert.equal(grande.respostas.como_detalhe.length, COMO_DETALHE_MAX);
  assert.equal(grande.respostas.resultado_detalhe.length, RESULTADO_DETALHE_MAX);
  assert.ok(respondeuAlgo({ como_conheceu: "google" }) && respondeuAlgo({ interesse: "talvez" }) && respondeuAlgo({ resultado: "bom" }));
});

test("final: consultor para quem quer saber mais ou prefere WhatsApp/Instagram", () => {
  assert.ok(querConsultor(R({ conhecia: "nao", interesse: "sim" })));
  assert.ok(querConsultor(R({ motivos: ["prefere_redes"] })));
  assert.ok(!querConsultor(R({ conhecia: "nao", interesse: "talvez", motivos: ["demais"] })));
  assert.ok(!querConsultor(null));
});

test("planilha: canal, resultado e interesse no resumo curto", () => {
  assert.equal(
    resumoSaida({ conhecia: "sim", como_conheceu: "indicacao", como_detalhe: "Maria  Souza", viu_painel: "especificou", resultado: "problema", resultado_detalhe: "segredo", motivos: ["demais"] }),
    "já conhecia · indicação de Maria Souza · já especificou · teve problema · e-mails demais",
  );
  assert.equal(resumoSaida({ conhecia: "ouviu", como_conheceu: "instagram", viu_painel: "nao", motivos: ["assunto"] }), "já tinha ouvido falar · veio pelo Instagram · não viu o painel · assunto fora do trabalho");
  assert.equal(resumoSaida({ conhecia: "nao", interesse: "sim", motivos: ["prefere_redes"], recado: "oi" }), "não conhecia · quer saber mais · prefere WhatsApp ou Instagram · deixou recado");
  assert.equal(canalDe({ como_conheceu: "indicacao" }), "veio por indicação", "sem o nome");
  assert.equal(canalDe({ como_conheceu: "evento", como_detalhe: "x".repeat(90) }), `evento: ${"x".repeat(40)}`);
  assert.equal(canalDe({}), "");
});

test("admin: respostas novas em palavras simples, destaques e totais", () => {
  const base = { email: "Bia@x.com", atualizado_em: "2026-12-08T14:00:00Z", escolha: "saiu" };
  const prob = linhaSaidaPainel({ ...base, conhecia: "sim", como_conheceu: "revenda", como_detalhe: "Loja A", viu_painel: "especificou", resultado: "problema", resultado_detalhe: "descolou", motivos: ["demais"] }, null, new Set(["bia@x.com"]), new Set());
  assert.deepEqual(prob.respostas, ["Orbital: já conhecia", "Como conheceu: loja ou revenda: Loja A", "Painel: já especificou", "Resultado: teve problema", "Motivo: e-mails demais"]);
  assert.equal(prob.problema, true);
  assert.equal(prob.problemaTexto, "descolou");
  assert.equal(prob.lead, false);
  const lead = linhaSaidaPainel({ ...base, conhecia: "nao", interesse: "sim", motivos: [] }, "Bia", new Set(), new Set());
  assert.deepEqual(lead.respostas, ["Orbital: não conhecia", "Para os projetos: quer saber mais"]);
  assert.equal(lead.lead, true);
  assert.equal(lead.problema, false);
  assert.equal(lead.problemaTexto, null);

  const linhas = [
    { conhecia: "sim", como_conheceu: "instagram" },
    { conhecia: "sim", como_conheceu: "instagram" },
    { conhecia: "ouviu", como_conheceu: "indicacao" },
    { conhecia: "ouviu", como_conheceu: "google" },
    { conhecia: "sim", como_conheceu: "indicacao", viu_painel: "especificou", resultado: "problema" },
    { conhecia: "nao", interesse: "sim" },
    { conhecia: "nao", interesse: "talvez" },
    { motivos: ["demais"] },
  ];
  const t = totaisSaidas(linhas);
  assert.deepEqual(t.canais, [{ rotulo: "Instagram", n: 2 }, { rotulo: "Indicação", n: 2 }, { rotulo: "Google", n: 1 }]);
  assert.deepEqual(t.conhecia, [{ rotulo: "já conheciam", n: 3 }, { rotulo: "tinham ouvido falar", n: 2 }, { rotulo: "não conheciam", n: 2 }]);
  assert.equal(t.querSaberMais, 1);
  assert.equal(t.problemas, 1);
  assert.deepEqual(totaisSaidas([]), { canais: [], conhecia: [], querSaberMais: 0, problemas: 0 });
  // Toda opção de canal e de conhecia tem rótulo de total.
  assert.ok([...COMO_CONHECEU, ...CONHECIA].every((o) => o.total));
});

test("prévia: cada tela abre num passo do próprio caminho", () => {
  for (const [nome, t] of Object.entries(TELAS_PREVIA)) {
    const r = podaRespostas(R(t.r));
    assert.deepEqual(r, R(t.r), `${nome}: respostas de exemplo coerentes`);
    if (t.passo) assert.ok(caminho(r).includes(t.passo), `${nome} → ${t.passo}`);
    else assert.ok(t.fim, `${nome}: passo ou fim`);
  }
  for (const nome of ["2", "como", "como-ouviu", "3a", "resultado", "painel-so", "3b", "faz-sentido", "4", "5", "6", "7", "7-consultor", "7b", "ficou"]) {
    assert.ok(TELAS_PREVIA[nome], nome);
  }
});
