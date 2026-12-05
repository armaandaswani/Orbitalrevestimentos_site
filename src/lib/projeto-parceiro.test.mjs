// "Enviar projeto à Orbital" (portal do parceiro): a lib que a folha e as rotas
// dividem. Toda a revalidação do servidor mora aqui e é coberta aqui.
// Rodar: node --test src/lib/projeto-parceiro.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "./projeto-parceiro.ts";
import { digitosFone, foneValido } from "./parceiro-contato.ts";

// Dados de exemplo inventados.
const PID = "11111111-2222-4333-8444-555555555555";
const OUTRO = "99999999-2222-4333-8444-555555555555";
const UUID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const arq = (over = {}) => ({ path: `${PID}/${UUID}/planta-sala.pdf`, name: "Planta sala.pdf", size: 1_000_000, mime: "application/pdf", ...over });
const base = (over = {}) => ({ client_name: "Maria Souza", client_phone: "(92) 99123-4567", produto: "prime", ambientes: "Sala 12 m², painel da TV", arquivos: [arq()], ...over });

// ── Opções e rótulos ─────────────────────────────────────────────────────────

test("produtos: as 4 opções, na ordem da tela", () => {
  assert.deepEqual(P.PRODUTOS_PROJETO.map((p) => p.value), ["prime", "luxury", "techstone", "nao_sei"]);
  assert.deepEqual(P.PRODUTOS_PROJETO.map((p) => p.label), ["PFB Prime", "PFB Luxury", "TechStone", "Ainda não sei"]);
});

test("PFB Luxury tem a linha de apoio de fevereiro de 2027", () => {
  assert.equal(P.APOIO_PRODUTO.luxury, "Disponível em fevereiro de 2027");
  assert.equal(P.rotuloProduto("luxury"), "PFB Luxury");
  assert.equal(P.rotuloProduto("xyz"), "");
});

test("situações: 5, com rótulos em português", () => {
  assert.deepEqual(P.SITUACOES_PROJETO, ["enviado", "em_atendimento", "orcamento_enviado", "fechado", "nao_seguiu"]);
  assert.equal(P.rotuloSituacao("enviado"), "Enviado");
  assert.equal(P.rotuloSituacao("em_atendimento"), "Em atendimento");
  assert.equal(P.rotuloSituacao("orcamento_enviado"), "Orçamento enviado");
  assert.equal(P.rotuloSituacao("fechado"), "Fechado");
  assert.equal(P.rotuloSituacao("nao_seguiu"), "Não seguiu");
  assert.equal(P.situacaoValida("fechado"), true);
  assert.equal(P.situacaoValida("pago"), false);
  assert.equal(P.situacaoValida(undefined), false);
});

test("limites: 8 arquivos, 25 MB, tipos do bucket", () => {
  assert.equal(P.MAX_ARQUIVOS, 8);
  assert.equal(P.MAX_BYTES_ARQUIVO, 26214400);
  assert.deepEqual([...P.MIMES_PROJETO].sort(), ["application/pdf", "image/heic", "image/heif", "image/jpeg", "image/png", "image/webp"]);
});

// ── Arquivos ─────────────────────────────────────────────────────────────────

test("mime: usa o do navegador e, vazio, deduz pela extensão (HEIC no Chrome vem sem tipo)", () => {
  assert.equal(P.mimeDoArquivo("planta.pdf", "application/pdf"), "application/pdf");
  assert.equal(P.mimeDoArquivo("IMG_0001.HEIC", ""), "image/heic");
  assert.equal(P.mimeDoArquivo("foto.heif", ""), "image/heif");
  assert.equal(P.mimeDoArquivo("foto.JPG", ""), "image/jpeg");
  assert.equal(P.mimeDoArquivo("foto.jpeg", "image/jpg"), "image/jpeg");
  assert.equal(P.mimeDoArquivo("render.webp", ""), "image/webp");
  assert.equal(P.mimeDoArquivo("planta.dwg", ""), "");
  assert.equal(P.mimeDoArquivo("virus.exe", "application/x-msdownload"), "");
  assert.equal(P.mimeDoArquivo("disfarce.pdf", "text/html"), "");
});

test("nome saneado: sem acento, sem barra, sem ponto-ponto, curto", () => {
  assert.equal(P.nomeSaneado("Planta Sala Ção.pdf"), "planta-sala-cao.pdf");
  assert.equal(P.nomeSaneado("../../etc/passwd"), "etc-passwd");
  assert.equal(P.nomeSaneado("a/b\\c.png"), "a-b-c.png");
  assert.equal(P.nomeSaneado("....pdf"), "pdf");
  assert.equal(P.nomeSaneado(""), "arquivo");
  assert.ok(P.nomeSaneado("x".repeat(400) + ".pdf").length <= 100);
  assert.match(P.nomeSaneado("x".repeat(400) + ".pdf"), /\.pdf$/);
  assert.match(P.nomeSaneado("Ünïcødé ☃ foto.JPG"), /^[a-z0-9._-]+$/);
});

test("pedido de assinatura: até 8, até 25 MB, só os tipos aceitos", () => {
  const ok = P.validarPedidoAssinatura({ arquivos: [{ name: "a.pdf", size: 10, mime: "application/pdf" }, { name: "b.heic", size: 20, mime: "" }] });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.arquivos.map((a) => a.mime), ["application/pdf", "image/heic"]);
  assert.equal(ok.arquivos[1].name, "b.heic");

  const nove = Array.from({ length: 9 }, (_, k) => ({ name: `${k}.pdf`, size: 1, mime: "application/pdf" }));
  assert.equal(P.validarPedidoAssinatura({ arquivos: nove }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: "x" }).ok, false);
  assert.equal(P.validarPedidoAssinatura(null).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "a.pdf", size: P.MAX_BYTES_ARQUIVO + 1, mime: "application/pdf" }] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "a.pdf", size: 0, mime: "application/pdf" }] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "a.pdf", size: -5, mime: "application/pdf" }] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "a.pdf", size: "10", mime: "application/pdf" }] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "a.zip", size: 10, mime: "application/zip" }] }).ok, false);
  assert.equal(P.validarPedidoAssinatura({ arquivos: [{ name: "", size: 10, mime: "application/pdf" }] }).ok, false);
});

test("caminho do arquivo: <partner_id>/<uuid>/<nome saneado>", () => {
  const c = P.caminhoArquivo(PID, UUID, "Planta Sala.pdf");
  assert.equal(c, `${PID}/${UUID}/planta-sala.pdf`);
  assert.equal(P.caminhoDoParceiro(c, PID), true);
  assert.equal(P.caminhoDoParceiro(c, OUTRO), false);
  assert.equal(P.caminhoDoParceiro(`${PID}/${UUID}/../x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(`${PID}/../${OUTRO}/${UUID}/x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(`${PID}/nao-uuid/x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(`${PID}/${UUID}/sub/x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(`${PID}x/${UUID}/x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(`/${PID}/${UUID}/x.pdf`, PID), false);
  assert.equal(P.caminhoDoParceiro(c, ""), false);
  assert.equal(P.caminhoDoParceiro(42, PID), false);
});

// ── Validação do envio (servidor) ────────────────────────────────────────────

test("envio completo passa e sai limpo", () => {
  const v = P.validarProjeto(base(), PID);
  assert.equal(v.ok, true);
  assert.equal(v.dados.client_name, "Maria Souza");
  assert.equal(v.dados.client_phone, "92991234567");
  assert.equal(v.dados.produto, "prime");
  assert.equal(v.dados.ambientes, "Sala 12 m², painel da TV");
  assert.equal(v.dados.arquivos.length, 1);
  assert.deepEqual(Object.keys(v.dados.arquivos[0]).sort(), ["mime", "name", "path", "size"]);
});

test("o corpo nunca escolhe o parceiro: partner_id do corpo é ignorado", () => {
  const v = P.validarProjeto(base({ partner_id: OUTRO }), PID);
  assert.equal(v.ok, true);
  assert.equal("partner_id" in v.dados, false);
});

test("nome do cliente obrigatório, limpo e limitado", () => {
  assert.equal(P.validarProjeto(base({ client_name: "   " }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ client_name: undefined }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ client_name: 123 }), PID).ok, false);
  const v = P.validarProjeto(base({ client_name: "  Ana\u0000  \n Lima " + "x".repeat(300) }), PID);
  assert.equal(v.ok, true);
  assert.ok(v.dados.client_name.length <= P.NOME_CLIENTE_MAX);
  assert.ok(v.dados.client_name.startsWith("Ana Lima"));
});

test("WhatsApp do cliente: 10 ou 11 dígitos com DDD, mesma regra do pré-contato", () => {
  assert.equal(P.validarProjeto(base({ client_phone: "9299123" }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ client_phone: "" }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ client_phone: "+55 (92) 99123-4567" }), PID).dados.client_phone, "92991234567");
  assert.equal(P.validarProjeto(base({ client_phone: "(92) 3123-4567" }), PID).dados.client_phone, "9231234567");
  for (const f of ["92991234567", "5592991234567", "(92) 3123-4567", "123", "", "929912345678"]) {
    assert.equal(P.foneClienteValido(f), foneValido(f), f);
    assert.equal(P.digitosFoneCliente(f), digitosFone(f), f);
  }
});

test("produto só da lista", () => {
  for (const p of ["prime", "luxury", "techstone", "nao_sei"]) assert.equal(P.validarProjeto(base({ produto: p }), PID).ok, true);
  assert.equal(P.validarProjeto(base({ produto: "carbon" }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ produto: undefined }), PID).ok, false);
});

test("ambientes: livre, vazio vira null, limitado, quebra de linha vira espaço", () => {
  assert.equal(P.validarProjeto(base({ ambientes: "" }), PID).dados.ambientes, null);
  assert.equal(P.validarProjeto(base({ ambientes: undefined }), PID).dados.ambientes, null);
  const v = P.validarProjeto(base({ ambientes: "Sala\n12 m²" + "y".repeat(2000) }), PID);
  assert.ok(v.dados.ambientes.length <= P.AMBIENTES_MAX);
  assert.ok(v.dados.ambientes.startsWith("Sala 12 m²"));
});

test("arquivos: opcionais, mas cada um no caminho do próprio parceiro e dentro dos limites", () => {
  assert.deepEqual(P.validarProjeto(base({ arquivos: undefined }), PID).dados.arquivos, []);
  assert.deepEqual(P.validarProjeto(base({ arquivos: [] }), PID).dados.arquivos, []);
  assert.equal(P.validarProjeto(base({ arquivos: "x" }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ arquivos: [arq({ path: `${OUTRO}/${UUID}/x.pdf` })] }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ arquivos: [arq({ path: `${PID}/${UUID}/../x.pdf` })] }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ arquivos: [arq({ size: P.MAX_BYTES_ARQUIVO + 1 })] }), PID).ok, false);
  assert.equal(P.validarProjeto(base({ arquivos: [arq({ mime: "text/html" })] }), PID).ok, false);
  const nove = Array.from({ length: 9 }, (_, k) => arq({ path: `${PID}/${UUID}/f${k}.pdf` }));
  assert.equal(P.validarProjeto(base({ arquivos: nove }), PID).ok, false);
  const repetido = [arq(), arq()];
  assert.equal(P.validarProjeto(base({ arquivos: repetido }), PID).ok, false);
  const v = P.validarProjeto(base({ arquivos: [arq({ name: "x".repeat(500) + ".pdf", extra: "lixo" })] }), PID);
  assert.equal(v.ok, true);
  assert.ok(v.dados.arquivos[0].name.length <= P.NOME_ARQUIVO_MAX);
  assert.equal("extra" in v.dados.arquivos[0], false);
});

test("sem sessão (partner vazio) nada passa", () => {
  assert.equal(P.validarProjeto(base(), "").ok, false);
  assert.equal(P.validarProjeto(base(), null).ok, false);
});

test("corpo inválido", () => {
  assert.equal(P.validarProjeto(null, PID).ok, false);
  assert.equal(P.validarProjeto("x", PID).ok, false);
  assert.equal(P.validarProjeto([], PID).ok, false);
});

// ── Código curto ─────────────────────────────────────────────────────────────

test("código do link: 12 base62", () => {
  assert.equal(P.formatoCodigo("aB3dE5gH7jK9"), true);
  assert.equal(P.formatoCodigo("aB3dE5gH7jK"), false);
  assert.equal(P.formatoCodigo("aB3dE5gH7jK9x"), false);
  assert.equal(P.formatoCodigo("aB3dE5gH7jK-"), false);
  assert.equal(P.formatoCodigo(undefined), false);
  assert.equal(P.caminhoProjeto("aB3dE5gH7jK9"), "/p/aB3dE5gH7jK9");
  assert.equal(P.linkProjeto("https://orbitalrevestimentos.com.br/", "aB3dE5gH7jK9"), "https://orbitalrevestimentos.com.br/p/aB3dE5gH7jK9");
  assert.equal(P.linkProjeto("http://localhost:3241", "aB3dE5gH7jK9"), "http://localhost:3241/p/aB3dE5gH7jK9");
});

test("volta do login do admin: só /p/<12 base62> (sem redirecionamento aberto)", () => {
  assert.equal(P.voltaDoLoginAdmin("/p/aB3dE5gH7jK9"), "/p/aB3dE5gH7jK9");
  assert.equal(P.voltaDoLoginAdmin("https://mal.example/p/aB3dE5gH7jK9"), null);
  assert.equal(P.voltaDoLoginAdmin("//mal.example/p/aB3dE5gH7jK9"), null);
  assert.equal(P.voltaDoLoginAdmin("/p/aB3dE5gH7jK9/../../x"), null);
  assert.equal(P.voltaDoLoginAdmin("/admin"), null);
  assert.equal(P.voltaDoLoginAdmin(null), null);
});

// ── Mensagem do WhatsApp ─────────────────────────────────────────────────────

const msgBase = (over = {}) => ({
  arquiteto: "Ana Lima", cupom: "ANA10",
  cliente: "Maria Souza", foneCliente: "92991234567", produto: "luxury", ambientes: "Sala 12 m², painel da TV",
  link: "https://orbitalrevestimentos.com.br/p/aB3dE5gH7jK9", comArquivos: true, ...over,
});

test("mensagem: arquiteto, cupom, cliente, produto, ambientes e o link curto", () => {
  const m = P.mensagemProjeto(msgBase());
  assert.match(m, /Ana Lima/);
  assert.match(m, /ANA10/);
  assert.match(m, /Maria Souza/);
  assert.match(m, /\(92\) 99123-4567/);
  assert.match(m, /PFB Luxury/);
  assert.match(m, /fevereiro de 2027/);
  assert.match(m, /Sala 12 m², painel da TV/);
  assert.match(m, /https:\/\/orbitalrevestimentos\.com\.br\/p\/aB3dE5gH7jK9/);
  assert.doesNotMatch(m, /Anexe o projeto/);
});

test("mensagem sem link (falha ou sem arquivo): pede para anexar na conversa", () => {
  const m = P.mensagemProjeto(msgBase({ link: null, comArquivos: false }));
  assert.match(m, /Anexe o projeto aqui na conversa 📎/);
  assert.doesNotMatch(m, /\/p\//);
  const semArquivo = P.mensagemProjeto(msgBase({ comArquivos: false }));
  assert.match(semArquivo, /Anexe o projeto aqui na conversa 📎/);
});

test("mensagem: ambientes vazios dizem que estão no projeto; produto 'ainda não sei'", () => {
  const m = P.mensagemProjeto(msgBase({ ambientes: "", produto: "nao_sei" }));
  assert.match(m, /no projeto/i);
  assert.match(m, /Ainda não sei/);
  assert.doesNotMatch(m, /fevereiro/);
});

test("link do WhatsApp: wa.me do número com o texto codificado", () => {
  const u = P.linkWhatsappProjeto("5592988150149", msgBase());
  assert.ok(u.startsWith("https://wa.me/5592988150149?text="));
  assert.equal(decodeURIComponent(u.split("text=")[1]), P.mensagemProjeto(msgBase()));
});

// ── Regras de texto da casa ──────────────────────────────────────────────────

test("textos da lib: sem nomes velhos, sem asterisco, sem 'opcional', sem 'mais caro'", () => {
  const proibidos = [/em chegada/i, /PFB\s+C[a]rbon/i, /Luxury\s+Line/i, /C[o]re\s+Carbon/i, /mais caro/i, /\bopcional\b/i, /\*/];
  const textos = [
    ...P.PRODUTOS_PROJETO.map((p) => p.label), ...Object.values(P.APOIO_PRODUTO),
    ...P.SITUACOES_PROJETO.map(P.rotuloSituacao),
    P.mensagemProjeto(msgBase()), P.mensagemProjeto(msgBase({ link: null, comArquivos: false, ambientes: "" })),
  ];
  for (const t of textos) for (const r of proibidos) assert.doesNotMatch(t, r, t);
});

// ── Rascunho ─────────────────────────────────────────────────────────────────

test("rascunho: guarda e lê só do mesmo parceiro, sem arquivo", () => {
  const dados = { cliente: "Maria", fone: "92991234567", produto: "prime", ambientes: "Sala", tinhaArquivos: true };
  const txt = P.rascunhoParaTexto(PID, dados, 1000);
  assert.deepEqual(P.rascunhoDeTexto(txt, PID, 2000), dados);
  assert.equal(P.rascunhoDeTexto(txt, OUTRO, 2000), null);
  assert.equal(P.rascunhoDeTexto(txt, PID, 1000 + 25 * 3600 * 1000), null);
  assert.equal(P.rascunhoDeTexto("{lixo", PID, 2000), null);
  assert.equal(P.rascunhoDeTexto(null, PID, 2000), null);
  const sujo = JSON.stringify({ p: PID, t: 1000, d: { cliente: 5, produto: "carbon", fone: "x".repeat(99) } });
  const r = P.rascunhoDeTexto(sujo, PID, 2000);
  assert.equal(r.cliente, "");
  assert.equal(r.produto, "");
  assert.ok(r.fone.length <= 11);
});
