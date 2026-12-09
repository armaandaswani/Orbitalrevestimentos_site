// Pergunta do motivo no pré-contato (dono, 08/12/2026): "O que te trouxe até
// aqui?" no lugar de "O que você espera do PFB?". O motivo chega na mensagem do
// WhatsApp para a Ste começar pelo ponto certo.
import test from "node:test";
import assert from "node:assert/strict";
import { ESPERA, ESPERA_COM_DETALHE, MAX_ESPERA, detalheEspera, mensagemContato, rotulosEspera } from "./contato.ts";

test("as opções dizem o motivo, até 3, e a última abre a caixa", () => {
  assert.equal(MAX_ESPERA, 3);
  assert.deepEqual(ESPERA.map((o) => o.label), [
    "Minha parede tem umidade, mofo ou infiltração",
    "Quero dar uma cara nova ao ambiente",
    "Estou construindo ou reformando",
    "Preciso de uma obra rápida, sem quebra-quebra",
    "Procuro a opção mais em conta",
    "Outro motivo",
  ]);
  assert.equal(ESPERA_COM_DETALHE, "outro_motivo");
  assert.equal(ESPERA.at(-1).value, ESPERA_COM_DETALHE);
});

test("a mensagem leva o motivo e, com Outro motivo, o que o cliente escreveu", () => {
  const msg = mensagemContato([], {
    conhece: "nao",
    espera: ["umidade_mofo", "outro_motivo"],
    esperaDetalhe: "  vou vender   o imóvel ",
  });
  assert.match(msg, /• O que me trouxe aqui: Minha parede tem umidade, mofo ou infiltração; Outro motivo/);
  assert.match(msg, /• Meu motivo: vou vender o imóvel/);
  assert.doesNotMatch(msg, /O que espero|Problema que quero/);
});

test("o texto livre só vale com Outro motivo marcado", () => {
  assert.equal(detalheEspera({ espera: ["cara_nova"], esperaDetalhe: "algo" }), "");
  assert.deepEqual(rotulosEspera(["valor_antigo", "cara_nova"]), ["Quero dar uma cara nova ao ambiente"]);
});
