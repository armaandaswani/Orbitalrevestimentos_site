import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

// Rota send-document, channel "pdf", nos 5 modelos (dono, 04/12/2026): o PDF do
// servidor sai com o título certo (o Termo não pode virar Orçamento), tipo
// desconhecido dá 400 e só o Pedido de Venda leva as testemunhas.
// Banco falso; pdfkit de verdade; texto lido com pdftotext (poppler).
// PDF_SAIDA=<pasta> guarda os PDFs para conferir a olho.
const require = createRequire(import.meta.url);
const pedido = {
  id: "abcdef12-0000-0000-0000-000000000000", client_name: "Lucia Helena", client_document: "123.456.789-09",
  total: 3894, created_at: "2026-11-30T12:00:00Z", show_legal_terms: true, space: null,
};
const itens = [
  { id: "i1", product_name: "Imbuia", plates: 6, unit_price: 649, unit_label: "placa", space: "Sala", product_id: null },
  { id: "i2", product_name: "Cola PU-40", plates: 3, unit_price: 89, unit_label: "un", space: "Sala", product_id: null },
];
const db = {
  from(table) {
    const q = {
      select: () => q, eq: () => q, in: () => q,
      maybeSingle: async () => ({ data: pedido, error: null }),
      then: (ok) => Promise.resolve({ data: table === "pedido_items" ? itens : [], error: null }).then(ok),
    };
    return q;
  },
};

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

const enviados = [];
const deps = {
  "next/server": { NextResponse: class extends Response { static json(b, i) { return Response.json(b, i); } } },
  "@/lib/admin-auth": { isAdminRequest: () => true },
  "@/lib/supabase": { supabaseAdmin: () => db },
  "@/lib/resend": { getResend: () => ({ emails: { send: async (x) => enviados.push(x) } }) },
  "@/lib/smclick": { normalizePhone: () => null, sendText: async (...x) => enviados.push(x), smclickConfigured: () => false },
  "@/lib/email-marca": { emailTopo: () => "" },
};
const { POST } = carregar("../app/api/admin/pedidos/[id]/send-document/route.ts", deps);
const pedir = (corpo) => POST({ json: async () => corpo, nextUrl: { origin: "http://x" } }, { params: Promise.resolve({ id: pedido.id }) });

function texto(pdf) {
  return execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf }).toString();
}

const SAIDA = process.env.PDF_SAIDA;
if (SAIDA) mkdirSync(SAIDA, { recursive: true });

const CASOS = [
  ["orcamento", "Orcamento", /ORÇAMENTO No\. ABCDEF12-26/],
  ["pedido", "Pedido-de-Venda", /PEDIDO DE VENDA No\. ABCDEF12-26/],
  ["nota", "Nota-de-Venda", /NOTA DE VENDA No\. ABCDEF12-26/],
  ["recibo", "Recibo", /RECIBO No\. ABCDEF12-26/],
  ["termo", "Termo-de-Recebimento", /TERMO DE RECEBIMENTO DE MATERIAL/],
];

for (const [tipo, prefixo, titulo] of CASOS) {
  test(`${tipo}: PDF com o título e o nome de arquivo certos`, async () => {
    const r = await pedir({ channel: "pdf", tipo });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("Content-Type"), "application/pdf");
    assert.match(r.headers.get("Content-Disposition"), new RegExp(`filename="${prefixo}_ABCDEF12-26_Cliente-Lucia-Helena\\.pdf"`));
    const pdf = Buffer.from(await r.arrayBuffer());
    if (SAIDA) writeFileSync(`${SAIDA}/${tipo}.pdf`, pdf);
    const t = texto(pdf);
    assert.match(t, titulo);
    if (tipo === "pedido") {
      assert.match(t, /1ª TESTEMUNHA: Sanjay Gobind Daswani/);
      assert.match(t, /CPF: 508\.678\.812-91/);
      assert.match(t, /2ª TESTEMUNHA: Priscila Albuquerque/);
      assert.match(t, /CPF: 006\.979\.612-22/);
    } else {
      assert.doesNotMatch(t, /TESTEMUNHA/i);
    }
    if (tipo === "termo") {
      assert.doesNotMatch(t, /ORÇAMENTO|Valor|Total/i, "termo não leva preço nem cara de orçamento");
      for (const trecho of [/Pedido \/ Nota de Venda nº\s+ABCDEF12-26/, /Comprador\s+Lucia Helena/, /Retirada no depósito/,
        /Entrega no endereço do comprador/, /Recebido por \(nome legível\)/, /CPF/, /Imbuia/, /6 placas/, /3 un/,
        /Recebi o produto em perfeito estado/, /Manaus, ______/, /Assinatura de quem recebeu/]) assert.match(t, trecho);
    }
  });
}

test("tipo desconhecido ou ausente dá 400 (não vira Orçamento)", async () => {
  for (const tipo of ["fatura", undefined, ""]) {
    const r = await pedir({ channel: "pdf", tipo });
    assert.equal(r.status, 400, `tipo ${tipo}`);
  }
  assert.equal(enviados.length, 0);
});
