// Pré-contato pelo Instagram (dono, 14/12/2026): o link /ig marca a origem,
// pergunta se a pessoa já escolheu um modelo e a mensagem diz de onde veio,
// sem perder a abertura "Vim pelo site" que a Ste usa para ler o formulário.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ORIGEM_INSTAGRAM, TEM_MODELO, mensagemContato, pendenciasContato } from "./contato.ts";

const base = { conhece: "sim", perfil: "proprietario", acompanha: "nao", valoriza: "sofisticacao_durabilidade", prazo: "30_dias", cidade: "manaus", origem: ORIGEM_INSTAGRAM };

test("já escolheu um modelo: Sim ou Ainda não", () => {
  assert.deepEqual(TEM_MODELO.map((o) => o.value), ["sim", "nao"]);
  assert.deepEqual(TEM_MODELO.map((o) => o.label), ["Sim, já escolhi", "Ainda não"]);
});

test("mensagem do Instagram: abre com 'Vim pelo site' e diz que veio do Instagram", () => {
  const m = mensagemContato([], { ...base, temModelo: "nao" });
  assert.match(m, /^Olá! Vim pelo site da Orbital/);
  assert.match(m, /• Cheguei pelo: Instagram/);
  assert.match(m, /gostaria de ajuda para escolher o revestimento/);
});

test("mensagem do Instagram com modelo escolhido leva o modelo", () => {
  const m = mensagemContato([{ code: "ORB-003", name: "Bege Travertino", linha: "Classic" }], { ...base, temModelo: "sim" });
  assert.match(m, /\*Bege Travertino \(ORB-003\) · Linha Classic\*/);
  assert.match(m, /• Cheguei pelo: Instagram/);
});

test("fora do Instagram nada muda", () => {
  const m = mensagemContato([], { ...base, origem: undefined });
  assert.doesNotMatch(m, /Instagram/);
});

test("a pergunta do modelo não vira pendência no servidor", () => {
  assert.deepEqual(pendenciasContato({ ...base }), []);
});

test("/ig abre o pré-contato com a origem do Instagram", () => {
  const src = readFileSync(new URL("../app/ig/page.tsx", import.meta.url), "utf8");
  assert.match(src, /redirect\("\/produtos\?contato=1&utm_source=instagram"\)/);
});
