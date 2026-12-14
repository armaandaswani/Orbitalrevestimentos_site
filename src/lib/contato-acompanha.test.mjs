// Pré-contato (dono, 08/12/2026): o proprietário diz se tem arquiteto ou
// profissional acompanhando, no lugar de "O que te trouxe até aqui?". É o que
// decide o caminho da Ste; o motivo ela pergunta na conversa.
import test from "node:test";
import assert from "node:assert/strict";
import { ACOMPANHA, CAMPOS_NOVOS, mensagemContato, pendenciasContato } from "./contato.ts";

const base = { conhece: "nao", valoriza: "preco", prazo: "3_meses", cidade: "manaus" };

test("duas respostas, na ordem da tela (sem 'Ainda não, estou procurando' desde 14/12)", () => {
  assert.deepEqual(ACOMPANHA.map((o) => o.label), [
    "Sim, tenho",
    "Não, vou cuidar da obra por conta própria",
  ]);
});

test("aba aberta antes da troca: 'procurando' ainda vai na mensagem com o rótulo", () => {
  const msg = mensagemContato([], { ...base, perfil: "proprietario", acompanha: "procurando" });
  assert.match(msg, /• Arquiteto ou profissional: Ainda não, estou procurando/);
});

test("proprietário precisa responder; arquiteto não vê a pergunta", () => {
  assert.deepEqual(pendenciasContato({ ...base, perfil: "proprietario" }), ["acompanha"]);
  assert.deepEqual(pendenciasContato({ ...base, perfil: "proprietario", acompanha: "nao" }), []);
  assert.ok(!pendenciasContato({ ...base, perfil: "arquiteto" }).includes("acompanha"));
  // Aba aberta antes da troca: o servidor aceita sem a resposta.
  assert.ok(CAMPOS_NOVOS.includes("acompanha"));
});

test("a mensagem leva a resposta logo depois do perfil", () => {
  const msg = mensagemContato([], { ...base, perfil: "proprietario", acompanha: "nao" });
  assert.match(msg, /• Perfil: Proprietário\(a\)\n• Arquiteto ou profissional: Não, vou cuidar da obra por conta própria/);
  assert.doesNotMatch(msg, /me trouxe|minhas palavras/);
});

test("arquiteto que já tinha respondido como proprietário não leva a linha", () => {
  const msg = mensagemContato([], { ...base, perfil: "arquiteto", acompanha: "sim" });
  assert.doesNotMatch(msg, /Arquiteto ou profissional/);
});
