/**
 * Aba Arquitetos, etapa 4 (dono, 14/12/2026): manda para o site, de hora em
 * hora, o que só a planilha mestre sabe de cada pessoa (aba Profissionais:
 * ID, Email, Status, Próxima ação, Observações, Fonte, Pontuou (Metropolitano)).
 * Nada mais sai daqui: nem telefone, nem aniversário, nem as colunas de e-mail.
 *
 * Instalar (uma vez): na planilha, Extensões → Apps Script → colar este
 * arquivo → Configurações do projeto → Propriedades do script → URL =
 *   https://www.orbitalrevestimentos.com.br/api/arquitetos/planilha-mestre?t=<token>
 * (o token é o mesmo do link da planilha em Rede de Vendas → Arquitetos) →
 * rodar instalar() e autorizar. Depois disso roda sozinho.
 */
var ABA = "Profissionais";
var COLUNAS = {
  ref: "ID",
  email: "Email",
  status: "Status",
  proxima_acao: "Próxima ação",
  observacoes: "Observações",
  fonte: "Fonte",
  pontuou: "Pontuou (Metropolitano)",
};

function enviar() {
  var url = PropertiesService.getScriptProperties().getProperty("URL");
  if (!url) throw new Error("Falta a propriedade URL do script.");
  var aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA);
  if (!aba) throw new Error("Aba " + ABA + " não encontrada.");
  var valores = aba.getDataRange().getDisplayValues();
  var cab = valores[0].map(function (c) { return String(c).trim(); });
  var idx = {};
  Object.keys(COLUNAS).forEach(function (k) {
    idx[k] = cab.indexOf(COLUNAS[k]);
    if (idx[k] < 0) throw new Error("Coluna " + COLUNAS[k] + " não encontrada na aba " + ABA + ".");
  });
  var linhas = [];
  for (var i = 1; i < valores.length; i++) {
    var l = {};
    Object.keys(idx).forEach(function (k) { l[k] = valores[i][idx[k]]; });
    if (/^P\d{3,5}$/i.test(String(l.ref).trim())) linhas.push(l);
  }
  var r = UrlFetchApp.fetch(url, {
    method: "post", contentType: "application/json",
    payload: JSON.stringify({ linhas: linhas }), muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 200) throw new Error("Site respondeu " + r.getResponseCode() + ": " + r.getContentText().slice(0, 300));
  console.log(r.getContentText());
}

/** Roda uma vez: manda agora e deixa o envio de hora em hora ligado (sem duplicar o gatilho). */
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "enviar") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("enviar").timeBased().everyHours(1).create();
  enviar();
}
