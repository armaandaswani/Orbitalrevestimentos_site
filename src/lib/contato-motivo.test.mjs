// Pergunta do motivo no pré-contato (dono, 08/12/2026): "O que te trouxe até
// aqui?" no lugar de "O que você espera do PFB?". Opcional (Pular), com toques
// e a caixa "Quer contar com suas palavras?" sempre à vista. O motivo chega na
// mensagem do WhatsApp para a Ste começar pelo ponto certo.
import test from "node:test";
import assert from "node:assert/strict";
import { ESPERA, MAX_ESPERA, detalheEspera, mensagemContato, pendenciasContato, rotulosEspera } from "./contato.ts";

test("as opções dizem o motivo, até 3", () => {
  assert.equal(MAX_ESPERA, 3);
  assert.deepEqual(ESPERA.map((o) => o.label), [
    "Minha parede tem umidade, mofo ou infiltração",
    "Quero dar uma cara nova ao ambiente",
    "Estou construindo ou reformando",
    "Preciso de uma obra rápida, sem quebra-quebra",
    "Procuro a opção mais em conta",
  ]);
});

test("o passo é opcional: sem motivo nada fica pendente", () => {
  const r = { conhece: "nao", perfil: "proprietario", valoriza: "preco", prazo: "3_meses", cidade: "manaus" };
  assert.deepEqual(pendenciasContato(r), []);
  const msg = mensagemContato([], r);
  assert.doesNotMatch(msg, /me trouxe|minhas palavras/);
});

test("a mensagem leva os toques e o que o cliente escreveu", () => {
  const msg = mensagemContato([], {
    conhece: "nao",
    espera: ["umidade_mofo", "cara_nova"],
    esperaDetalhe: "  a parede da sala   vive com mofo ",
  });
  assert.match(msg, /• O que me trouxe aqui: Minha parede tem umidade, mofo ou infiltração; Quero dar uma cara nova ao ambiente/);
  assert.match(msg, /• Nas minhas palavras: a parede da sala vive com mofo/);
  assert.doesNotMatch(msg, /O que espero|Problema que quero/);
});

test("dá para só escrever, sem tocar em opção", () => {
  assert.equal(detalheEspera({ esperaDetalhe: "vou vender o imóvel" }), "vou vender o imóvel");
  assert.match(mensagemContato([], { esperaDetalhe: "vou vender o imóvel" }), /• Nas minhas palavras: vou vender o imóvel/);
  assert.deepEqual(rotulosEspera(["valor_antigo", "cara_nova"]), ["Quero dar uma cara nova ao ambiente"]);
});
