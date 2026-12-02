/**
 * HTML dos e-mails aos arquitetos.
 *
 * Visual da marca (src/lib/email-marca.ts): cabeçalho azul-noite com a
 * assinatura em negativo, Georgia nos títulos, Arial no texto, sem sombra.
 * Tabelas e estilos inline (Gmail, Apple Mail e Outlook).
 *
 * Puro (sem banco), para testar com `node --test`. A personalização por
 * pessoa troca só {{SAUDACAO}} e {{SAIR_URL}}, no envio.
 */
import type { EmailArquiteto } from "./jornada.ts";

export const SITE = "https://orbitalrevestimentos.com.br";
const LOGO = `${SITE}/images/brand/orbital-assinatura-negativo-email.png`;

const AZUL = "#0B1F45";
const AZUL_VIVO = "#2347A0";
const TEXTO = "#2B2F36";
const CINZA = "#74777f";
const FUNDO = "#EFEDE8";
const CREME = "#F6F5F2";

/** Linha fixa de todo e-mail: quem é a Orbital, para quem chega no meio da jornada. */
export const ANCORA =
  "A <strong>Orbital Revestimentos</strong> é uma marca amazônica, fornecedora exclusiva em Manaus do Painel Flexível em Fibra de Bambu (PFB), com estoque e pronta-entrega na cidade.";
export const ASSINATURA_FRASE = "Novas possibilidades para seus projetos.";

export const ASSINANTE = { nome: "Armaan Daswani", cargo: "Fundador da Orbital Revestimentos" };

/** Link com UTM, para medir cliques por e-mail no GA4. */
export function linkComUtm(caminho: string, slug: string): string {
  const u = new URL(caminho, SITE);
  u.searchParams.set("utm_source", "email");
  u.searchParams.set("utm_medium", "arquitetos");
  u.searchParams.set("utm_campaign", slug);
  // "/?contato" precisa continuar abrindo o pré-contato: URLSearchParams grava "contato=".
  return u.toString().replace("contato=&", "contato&").replace(/contato=$/, "contato");
}

function escapa(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function p(html: string): string {
  return `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:${TEXTO};font-family:Arial,Helvetica,sans-serif;">${html}</p>`;
}

function lista(itens: string[]): string {
  const linhas = itens
    .map(
      (i) => `<tr>
        <td valign="top" style="width:18px;padding:0 0 12px;font-size:16px;line-height:1.6;color:${AZUL_VIVO};font-family:Arial,Helvetica,sans-serif;">&#8226;</td>
        <td valign="top" style="padding:0 0 12px;font-size:16px;line-height:1.6;color:${TEXTO};font-family:Arial,Helvetica,sans-serif;">${i}</td>
      </tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 8px;">${linhas}</table>`;
}

/** Corpo do e-mail, ainda com {{SAUDACAO}} e {{SAIR_URL}} para trocar por pessoa. */
export function renderEmail(e: EmailArquiteto): string {
  const blocos: string[] = [p("{{SAUDACAO}}")];
  e.paragrafos.forEach((par, i) => {
    blocos.push(p(par));
    if (e.lista && e.listaDepoisDe === i) blocos.push(lista(e.lista));
  });
  const cta = linkComUtm(e.cta.caminho, e.slug);

  const imagem = e.imagem
    ? `<tr><td style="padding:0 36px 8px;">
        <img src="${e.imagem.src}" alt="${escapa(e.imagem.alt)}" width="508" style="display:block;width:100%;max-width:508px;height:auto;border:0;">
        <p style="margin:8px 0 0;font-size:12px;line-height:1.5;color:${CINZA};font-family:Arial,Helvetica,sans-serif;">${e.imagem.legenda}</p>
      </td></tr>`
    : "";

  const nota = e.nota
    ? `<p style="margin:0 0 0;font-size:12px;line-height:1.5;color:${CINZA};font-family:Arial,Helvetica,sans-serif;">${e.nota}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<title>${escapa(e.assunto)}</title>
</head>
<body style="margin:0;padding:0;background:${FUNDO};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${FUNDO};">${escapa(e.preview)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FUNDO};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;">
  <tr><td style="background:${AZUL};padding:26px 36px;">
    <img src="${LOGO}" width="150" height="47" alt="Orbital Revestimentos" style="display:block;border:0;width:150px;height:47px;">
  </td></tr>
  <tr><td style="padding:36px 36px 8px;">
    <p style="margin:0 0 12px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;font-weight:700;color:${AZUL_VIVO};font-family:Arial,Helvetica,sans-serif;">${escapa(e.pilar)}</p>
    <h1 style="margin:0 0 24px;font-size:26px;line-height:1.3;font-weight:normal;color:${AZUL};font-family:Georgia,'Times New Roman',serif;">${escapa(e.titulo)}</h1>
  </td></tr>
  ${imagem}
  <tr><td style="padding:16px 36px 8px;">
    ${blocos.join("\n    ")}
  </td></tr>
  <tr><td style="padding:8px 36px 28px;">
    <a href="${cta}" style="display:inline-block;background:${AZUL};color:#ffffff;text-decoration:none;padding:15px 26px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${escapa(e.cta.texto)} &#8594;</a>
  </td></tr>
  <tr><td style="padding:0 36px 32px;">
    <p style="margin:0;font-size:15px;line-height:1.5;color:${TEXTO};font-family:Arial,Helvetica,sans-serif;">Um abraço,<br><strong>${ASSINANTE.nome}</strong><br><span style="color:${CINZA};font-size:13px;">${ASSINANTE.cargo}</span></p>
    ${nota ? `<div style="margin-top:20px;">${nota}</div>` : ""}
  </td></tr>
  <tr><td style="padding:22px 36px;background:${CREME};border-top:1px solid #E6E3DC;">
    <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:${TEXTO};font-family:Arial,Helvetica,sans-serif;">${ANCORA}</p>
    <p style="margin:0;font-size:13px;line-height:1.6;color:${AZUL};font-family:Georgia,'Times New Roman',serif;font-style:italic;">${ASSINATURA_FRASE}</p>
  </td></tr>
  <tr><td style="padding:18px 36px 26px;background:${CREME};">
    <p style="margin:0;font-size:11px;line-height:1.6;color:${CINZA};font-family:Arial,Helvetica,sans-serif;">Você recebe este e-mail porque trabalha com arquitetura, interiores ou obra e está na base de contatos profissionais da Orbital Revestimentos, em Manaus. Responda este e-mail para falar com a gente. Não quer mais receber? <a href="{{SAIR_URL}}" style="color:${CINZA};text-decoration:underline;">Sair da lista</a>.</p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Texto puro (versão alternativa do e-mail; melhora a entrega). */
export function renderTexto(e: EmailArquiteto): string {
  const limpa = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
  const partes = ["{{SAUDACAO}}", ...e.paragrafos.map(limpa)];
  if (e.lista) partes.splice(e.listaDepoisDe! + 2, 0, e.lista.map((i) => `- ${limpa(i)}`).join("\n"));
  partes.push(`${e.cta.texto}: ${linkComUtm(e.cta.caminho, e.slug)}`);
  partes.push(`Um abraço,\n${ASSINANTE.nome}\n${ASSINANTE.cargo}`);
  if (e.nota) partes.push(e.nota);
  partes.push(limpa(ANCORA));
  partes.push("Não quer mais receber? {{SAIR_URL}}");
  return partes.join("\n\n");
}

const PALAVRAS_DE_EMPRESA = /\b(arquitetura|arquitetos|arq\.?|studio|estúdio|escritório|interiores|design|engenharia|ltda|me|eireli|associados)\b/i;

/**
 * "Oi, Ana!" quando o nome parece de pessoa; "Olá!" quando é escritório,
 * vazio ou estranho. Nomes da base vêm como "Ana Letícia Miranzi (MIRANZI…)".
 */
export function saudacao(nome: string | null | undefined): string {
  const limpo = (nome ?? "").replace(/\(.*?\)/g, "").trim();
  if (!limpo) return "Olá!";
  const primeiro = limpo.split(/\s+/)[0];
  if (PALAVRAS_DE_EMPRESA.test(limpo.split(/\s+/).slice(0, 2).join(" "))) return "Olá!";
  if (!/^[A-Za-zÀ-ÿ'-]{2,}$/.test(primeiro)) return "Olá!";
  const bonito = primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
  return `Oi, ${bonito}!`;
}

/** Troca os marcadores por pessoa. */
export function personaliza(modelo: string, nome: string | null | undefined, sairUrl: string): string {
  return modelo.replaceAll("{{SAUDACAO}}", escapa(saudacao(nome))).replaceAll("{{SAIR_URL}}", sairUrl);
}
