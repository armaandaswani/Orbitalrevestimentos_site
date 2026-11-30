import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

// Rota send-document com channel "pdf": gera o PDF de verdade (pdfkit) com um
// banco falso. Sem rede, sem e-mail, sem WhatsApp.
const require = createRequire(import.meta.url);
const pedido = { id: "abcdef12-0000-0000-0000-000000000000", client_name: "Lucia Helena", total: 3894, created_at: "2026-11-30T12:00:00Z", show_legal_terms: true };
const item = { id: "i1", product_name: "Imbuia", plates: 6, unit_price: 649, space: "Sala" };
const db = {
  from(table) {
    const q = {
      select: () => q, eq: () => q, in: () => q,
      maybeSingle: async () => ({ data: pedido, error: null }),
      then: (ok) => Promise.resolve({ data: table === "pedido_items" ? [item] : [], error: null }).then(ok),
    };
    return q;
  },
};
const enviados = [];

function carregar(caminho, deps) {
  const code = ts.transpileModule(readFileSync(new URL(caminho, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const m = { exports: {} };
  new Function("require", "module", "exports", code)((nome) => {
    if (nome in deps) return deps[nome];
    if (nome.startsWith("@/lib/")) return carregar(`./${nome.slice(6)}.ts`, deps);
    return require(nome);
  }, m, m.exports);
  return m.exports;
}

const deps = {
  "next/server": {
    NextResponse: class extends Response { static json(b, i) { return Response.json(b, i); } },
  },
  "@/lib/admin-auth": { isAdminRequest: () => true },
  "@/lib/supabase": { supabaseAdmin: () => db },
  "@/lib/resend": { getResend: () => ({ emails: { send: async (x) => enviados.push(x) } }) },
  "@/lib/smclick": { normalizePhone: () => null, sendText: async (...x) => enviados.push(x), smclickConfigured: () => false },
  "@/lib/email-marca": { emailTopo: () => "" },
};

test("channel pdf devolve o PDF com o nome do documento, sem mandar nada", async () => {
  const { POST } = carregar("../app/api/admin/pedidos/[id]/send-document/route.ts", deps);
  const req = { json: async () => ({ channel: "pdf", tipo: "orcamento" }), nextUrl: { origin: "http://x" } };
  const r = await POST(req, { params: Promise.resolve({ id: pedido.id }) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Content-Type"), "application/pdf");
  assert.match(r.headers.get("Content-Disposition"), /filename="Orcamento_ABCDEF12-26_Cliente-Lucia-Helena\.pdf"/);
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  assert.ok(bytes.length > 2000);
  assert.equal(enviados.length, 0);
});

test("canal desconhecido continua recusado", async () => {
  const { POST } = carregar("../app/api/admin/pedidos/[id]/send-document/route.ts", deps);
  const r = await POST({ json: async () => ({ channel: "fax" }) }, { params: Promise.resolve({ id: pedido.id }) });
  assert.equal(r.status, 400);
});
