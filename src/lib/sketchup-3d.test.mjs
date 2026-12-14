import test from "node:test";
import assert from "node:assert/strict";

const S = await import("./sketchup-3d.ts");
const { MODELOS_CARBON } = await import("./pfb-carbon.ts");
const { MODELOS_TECHSTONE } = await import("./techstone.ts");

const formato = /^https:\/\/3dwarehouse\.sketchup\.com\/model\/[0-9a-f-]{36}\/$/;

test("Prime: as 12 cores do catálogo têm modelo, com o código em qualquer caixa", () => {
  for (const c of ["ORB-001", "ORB-002", "ORB-003", "ORB-005", "ORB-006", "ORB-007", "ORB-008", "ORB-009", "ORB-010", "ORB-012", "ORB-014", "ORB-015"]) {
    assert.match(S.sketchupPrime(c), formato, c);
  }
  assert.equal(S.sketchupPrime("orb-003"), S.sketchupPrime("ORB-003"));
});

test("cor sem modelo publicado fica sem link", () => {
  assert.equal(S.sketchupPrime("ORB-999"), null);
  assert.equal(S.sketchupPrime(""), null);
  assert.equal(S.sketchupPrime(undefined), null);
  assert.equal(S.sketchupLuxury("nao-existe"), null);
  assert.equal(S.sketchupTechStone("nao-existe"), null);
});

test("Luxury e TechStone: toda cor do site tem modelo", () => {
  for (const m of MODELOS_CARBON) assert.match(S.sketchupLuxury(m.slug), formato, m.slug);
  for (const m of MODELOS_TECHSTONE) assert.match(S.sketchupTechStone(m.slug), formato, m.slug);
});

test("Imbuia do Luxury e do TechStone são modelos diferentes", () => {
  assert.notEqual(S.sketchupLuxury("imbuia"), S.sketchupTechStone("imbuia"));
});

test("os 26 modelos são todos diferentes", () => {
  const todos = [
    ...["ORB-001", "ORB-002", "ORB-003", "ORB-005", "ORB-006", "ORB-007", "ORB-008", "ORB-009", "ORB-010", "ORB-012", "ORB-014", "ORB-015"].map(S.sketchupPrime),
    ...MODELOS_CARBON.map((m) => S.sketchupLuxury(m.slug)),
    ...MODELOS_TECHSTONE.map((m) => S.sketchupTechStone(m.slug)),
  ];
  assert.equal(todos.length, 26);
  assert.equal(new Set(todos).size, 26);
});
