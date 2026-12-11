import { test } from "node:test";
import assert from "node:assert/strict";
import { PERFIS_LEAD, perfilLead, rotuloPerfilLead } from "./visualizador-lead.ts";

test("perfil do lead do Visualizador: só proprietário ou arquiteto", () => {
  assert.deepEqual(PERFIS_LEAD.map((p) => p.label), ["Sou proprietário", "Sou arquiteto"]);
  assert.equal(perfilLead("arquiteto"), "arquiteto");
  assert.equal(perfilLead("proprietario"), "proprietario");
  assert.equal(perfilLead("instalador"), null);
  assert.equal(perfilLead(undefined), null);
  assert.equal(rotuloPerfilLead("proprietario"), "Proprietário");
  assert.equal(rotuloPerfilLead(null), "");
});
