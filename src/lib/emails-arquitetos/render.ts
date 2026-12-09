/**
 * HTML dos e-mails aos arquitetos: o modelo C aprovado pelo dono em 06/12/2026
 * (docs/modelos-email/modelo-c-misto.html), agora como molde de todos.
 *
 * Regras do dono para o visual (05 e 06/12/2026):
 * - pouco texto, em blocos separados, leitura de relance;
 * - texto natural alinhado à esquerda, um eixo só (40 px no computador, 24 no
 *   celular); nada centralizado;
 * - manchete em no máximo 2 linhas (a quebra é fixa; cada linha com até 26
 *   letras para caber no celular);
 * - um destaque só por e-mail (os números grandes);
 * - assinatura "Orbital Revestimentos | Novas possibilidades para seus projetos";
 * - sem seta no botão, sem pontinho entre os links do rodapé.
 *
 * Ordem fixa: faixa azul (pilar + manchete), foto, abertura, blocos, destaque,
 * convite, assinatura, "foi útil?", convite do Instagram, rodapé. Foto, blocos
 * e destaque são opcionais. O convite do Instagram vai em todos os e-mails da
 * jornada, inclusive nos estilos e no comunicado "pronto" (dono, 08/12/2026).
 *
 * Tabelas e estilos inline (Gmail, Apple Mail e Outlook). Puro (sem banco),
 * para testar com `node --test`. Por pessoa troca só {{SAUDACAO}},
 * {{SAIR_URL}}, {{UTIL_SIM}} e {{UTIL_NAO}}, no envio.
 */
import type { EmailArquiteto } from "./jornada.ts";
import { ESTILOS, CSS_ESTILOS } from "./estilos.ts";

export const SITE = "https://orbitalrevestimentos.com.br";
const LOGO = `${SITE}/images/brand/orbital-assinatura-negativo-email.png`;
const ICONES = `${SITE}/images/email`;
export const INSTAGRAM_URL = "https://www.instagram.com/orbitalrevestimentos/";

/**
 * Assunto de cada e-mail: a própria manchete, sem o ponto final (dono, 07/12/2026:
 * o assunto e a revisão têm de dizer o que o e-mail traz). A frase da marca
 * fica na assinatura.
 */
export function assuntoDe(e: Pick<EmailArquiteto, "manchete">): string {
  return e.manchete.join(" ").replace(/\s+/g, " ").trim().replace(/\.$/, "");
}
export const ASSINATURA_FRASE = "Novas possibilidades para seus projetos";
export const ASSINANTE = { nome: "Armaan Daswani", cargo: "Fundador da Orbital Revestimentos" };
/** Quem é a Orbital, no rodapé de todo e-mail, para quem chega no meio da jornada. */
export const QUEM_SOMOS = "Marca amazônica fabricante de revestimentos inovadores.";

const AZUL = "#0B1F45";
const AZUL_VIVO = "#2347A0";
const AZUL_CLARO = "#9DB4E8";
const TEXTO = "#2B2F36";
const APOIO = "#5E6470";
const LINHA = "#E3E1DC";
const FUNDO = "#F6F5F2";
const GEORGIA = "Georgia,'Times New Roman',serif";
const ARIAL = "Arial,Helvetica,sans-serif";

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

function faixa(e: EmailArquiteto): string {
  return `<tr><td class="px" bgcolor="${AZUL}" style="background:${AZUL};padding:40px 40px 48px;">
    <img src="${LOGO}" width="120" height="38" alt="Orbital Revestimentos" style="display:block;border:0;width:120px;height:38px;margin:0 0 48px;">
    <p style="margin:0 0 12px;font-family:${ARIAL};font-size:11px;letter-spacing:0.2em;text-transform:uppercase;font-weight:700;color:${AZUL_CLARO};">${escapa(e.pilar)}</p>
    <h1 class="h1" style="margin:0;font-family:${GEORGIA};font-size:32px;line-height:1.25;font-weight:normal;color:#ffffff;">${escapa(e.manchete[0])}<br>${escapa(e.manchete[1])}</h1>
  </td></tr>`;
}

function foto(e: EmailArquiteto): string {
  if (!e.foto) return "";
  return `<tr><td style="padding:0;">
    <img src="${e.foto.src}" width="600" alt="${escapa(e.foto.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;">
  </td></tr>`;
}

function abertura(e: EmailArquiteto): string {
  return `<tr><td class="px" style="padding:48px 40px 0;">
    <p style="margin:0;max-width:470px;font-family:${ARIAL};font-size:17px;line-height:1.65;color:${TEXTO};">{{SAUDACAO}} ${e.abertura}</p>
  </td></tr>`;
}

function blocos(e: EmailArquiteto): string {
  if (!e.blocos?.length) return `<tr><td style="padding:0 0 48px;font-size:0;line-height:0;">&nbsp;</td></tr>`;
  const ultimo = e.blocos.length - 1;
  const linhas = e.blocos
    .map((b, i) => {
      const borda = `border-top:1px solid ${LINHA};${i === ultimo ? `border-bottom:1px solid ${LINHA};` : ""}`;
      const icone = b.icone
        ? `<td width="60" valign="top" style="padding:24px 0;${borda}"><img src="${ICONES}/pfb-icone-${b.icone}-email.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:8px;"></td>`
        : "";
      return `<tr>
        ${icone}
        <td valign="top" style="padding:24px 0;${borda}">
          <p style="margin:0 0 4px;font-family:${GEORGIA};font-size:19px;line-height:1.3;color:${AZUL};">${escapa(b.titulo)}</p>
          <p style="margin:0;font-family:${ARIAL};font-size:15px;line-height:1.55;color:${APOIO};">${b.texto}</p>
        </td>
      </tr>`;
    })
    .join("");
  return `<tr><td class="px" style="padding:40px 40px 48px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas}</table>
  </td></tr>`;
}

function destaque(e: EmailArquiteto): string {
  const d = e.destaque;
  if (!d) return "";
  const n = d.numeros.length;
  const largura = `${Math.floor(100 / n)}%`;
  const colunas = d.numeros
    .map((x, i) => {
      const pad = i === 0 ? "padding:0 8px 0 0;" : `padding:0 ${i === n - 1 ? 0 : 8}px 0 16px;border-left:1px solid ${LINHA};`;
      return `<td width="${largura}" valign="top" style="${pad}">
          <p class="num" style="margin:0;font-family:${GEORGIA};font-size:36px;line-height:1;color:${AZUL};white-space:nowrap;">${x.valor}</p>
          <p style="margin:8px 0 0;font-family:${ARIAL};font-size:13px;line-height:1.4;color:${APOIO};">${escapa(x.rotulo)}</p>
        </td>`;
    })
    .join("");
  const texto = d.texto
    ? `<p style="margin:24px 0 0;font-family:${ARIAL};font-size:15px;line-height:1.55;color:${TEXTO};">${d.texto}</p>`
    : "";
  const fecho = d.imagem
    ? `<tr><td style="padding:0 16px 40px;border-bottom:1px solid ${LINHA};">
    <img src="${d.imagem.src}" width="568" alt="${escapa(d.imagem.alt)}" style="display:block;width:100%;max-width:568px;height:auto;border:0;">
  </td></tr>`
    : `<tr><td style="padding:0 0 24px;border-bottom:1px solid ${LINHA};font-size:0;line-height:0;">&nbsp;</td></tr>`;
  return `<tr><td class="px" style="padding:0 40px 24px;">
    <p style="margin:0 0 24px;font-family:${GEORGIA};font-size:22px;line-height:1.3;color:${AZUL};">${escapa(d.titulo)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${colunas}</tr></table>
    ${texto}
  </td></tr>
  ${fecho}`;
}

function convite(e: EmailArquiteto): string {
  const c = e.convite;
  const outro = c.outro
    ? `<p style="margin:20px 0 0;font-family:${ARIAL};font-size:14px;"><a href="${linkComUtm(c.outro.caminho, e.slug)}" style="color:${AZUL_VIVO};text-decoration:underline;">${escapa(c.outro.texto)}</a></p>`
    : "";
  // Sem destaque, os blocos já fecham com 48 px e uma linha: o convite não soma outro respiro.
  const topo = e.blocos?.length && !e.destaque ? 0 : 48;
  return `<tr><td class="px" style="padding:${topo}px 40px 48px;">
    <p class="h2" style="margin:0 0 8px;font-family:${GEORGIA};font-size:26px;line-height:1.3;color:${AZUL};">${escapa(c.titulo)}</p>
    <p style="margin:0 0 28px;max-width:420px;font-family:${ARIAL};font-size:15px;line-height:1.55;color:${APOIO};">${c.texto}</p>
    <a href="${linkComUtm(c.caminho, e.slug)}" style="display:inline-block;background:${AZUL};color:#ffffff;text-decoration:none;padding:16px 30px;border-radius:999px;font-family:${ARIAL};font-size:14px;font-weight:700;">${escapa(c.botao)}</a>
    ${outro}
  </td></tr>`;
}

function assinatura(e: EmailArquiteto): string {
  const nota = e.nota
    ? `<p style="margin:24px 0 0;font-family:${ARIAL};font-size:12px;line-height:1.5;color:${APOIO};">${e.nota}</p>`
    : "";
  return `<tr><td class="px" style="padding:0 40px 48px;">
    <p style="margin:0 0 2px;font-family:${ARIAL};font-size:15px;line-height:1.5;color:${TEXTO};"><strong>${ASSINANTE.nome}</strong></p>
    <p style="margin:0 0 12px;font-family:${ARIAL};font-size:13px;line-height:1.5;color:${APOIO};">${ASSINANTE.cargo}</p>
    <p style="margin:0;font-family:${GEORGIA};font-size:15px;font-style:italic;line-height:1.5;color:${AZUL};">Orbital Revestimentos |<br>${ASSINATURA_FRASE}</p>
    ${nota}
  </td></tr>`;
}

const UTIL = `<tr><td class="px" style="padding:28px 40px 32px;background:${FUNDO};">
    <p style="margin:0 0 12px;font-family:${ARIAL};font-size:14px;color:${TEXTO};">Este e-mail foi útil para você?</p>
    <a href="{{UTIL_SIM}}" style="display:inline-block;border:1px solid #CFCBC2;border-radius:999px;padding:9px 24px;font-family:${ARIAL};font-size:14px;color:${AZUL};text-decoration:none;background:#ffffff;">Útil</a>
    <a href="{{UTIL_NAO}}" style="display:inline-block;border:1px solid #CFCBC2;border-radius:999px;padding:9px 24px;margin-left:8px;font-family:${ARIAL};font-size:14px;color:${AZUL};text-decoration:none;background:#ffffff;">Pouco útil</a>
  </td></tr>`;

/**
 * Convite para seguir a Orbital no Instagram, entre o "foi útil?" e o rodapé
 * (dono, 08/12/2026: o link pequeno do rodapé ninguém via). `align="left"` no
 * td porque o comunicado "pronto" é todo centralizado.
 */
const INSTAGRAM = `<tr><td class="px" align="left" style="padding:32px 40px 36px;background:${FUNDO};border-top:1px solid ${LINHA};">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td width="56" valign="middle" style="padding:0;"><a href="${INSTAGRAM_URL}" style="text-decoration:none;"><img src="${ICONES}/instagram.png" width="40" height="40" alt="Instagram" style="display:block;border:0;width:40px;height:40px;"></a></td>
      <td valign="middle" style="padding:0;">
        <p style="margin:0 0 2px;font-family:${GEORGIA};font-size:19px;line-height:1.3;color:${AZUL};">Siga a Orbital no Instagram</p>
        <p style="margin:0;font-family:${ARIAL};font-size:14px;line-height:1.5;"><a href="${INSTAGRAM_URL}" style="color:${AZUL_VIVO};text-decoration:none;font-weight:700;">@orbitalrevestimentos</a></p>
      </td>
    </tr></table>
    <p style="margin:16px 0 20px;font-family:${ARIAL};font-size:14px;line-height:1.55;color:${APOIO};">Projetos em Manaus, lançamentos e bastidores.</p>
    <a href="${INSTAGRAM_URL}" style="display:inline-block;border:1px solid #CFCBC2;border-radius:999px;padding:9px 24px;font-family:${ARIAL};font-size:14px;color:${AZUL};text-decoration:none;background:#ffffff;">Seguir no Instagram</a>
  </td></tr>`;

/** Onde o convite do Instagram entra no comunicado "pronto" (antes do rodapé dele). */
const MARCA_RODAPE_PRONTO = "<!-- Rodapé -->";

const RODAPE = `<tr><td class="px" style="padding:40px;background:${AZUL};">
    <img src="${LOGO}" width="110" height="35" alt="Orbital Revestimentos" style="display:block;border:0;width:110px;height:35px;margin:0 0 24px;">
    <p style="margin:0 0 16px;font-family:${ARIAL};font-size:12px;line-height:1.7;color:#C9CFDB;">${QUEM_SOMOS}<br>CNPJ 58.013.651/0001-04<br>Manaus, Amazonas</p>
    <p style="margin:0 0 16px;font-family:${ARIAL};font-size:12px;line-height:1.8;">
      <a href="${SITE}" style="color:#ffffff;text-decoration:underline;">Site</a>&nbsp;&nbsp;&nbsp;
      <a href="${INSTAGRAM_URL}" style="color:#ffffff;text-decoration:underline;">Instagram</a>&nbsp;&nbsp;&nbsp;
      <a href="${SITE}/privacidade" style="color:#ffffff;text-decoration:underline;">Privacidade</a>&nbsp;&nbsp;&nbsp;
      <a href="{{SAIR_URL}}" style="color:#ffffff;text-decoration:underline;">Sair da lista</a>
    </p>
    <p style="margin:0;max-width:420px;font-family:${ARIAL};font-size:11px;line-height:1.6;color:#9AA3B5;">Você recebe este e-mail por trabalhar com arquitetura, interiores ou obra em Manaus. Responda para falar com a gente.</p>
  </td></tr>`;

/** Corpo do e-mail, ainda com os marcadores por pessoa. */
export function renderEmail(e: EmailArquiteto): string {
  if (e.pronto) {
    // O texto do comunicado fica igual ao aprovado; só ganha o convite do Instagram antes do rodapé.
    const html = e.pronto.html();
    if (!html.includes(MARCA_RODAPE_PRONTO)) throw new Error(`${e.slug}: e-mail pronto sem o marcador do rodapé`);
    return html.replace(MARCA_RODAPE_PRONTO, () => `${INSTAGRAM}\n\n  ${MARCA_RODAPE_PRONTO}`);
  }
  const corpo = e.estilo
    ? `${ESTILOS[e.estilo]({ SITE, escapa, link: (c) => linkComUtm(c, e.slug), assinatura: "" }, e)}
  ${e.estilo === "dado" || e.estilo === "historia" ? `<tr><td style="padding:48px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>` : ""}
  ${assinatura(e)}`
    : `${faixa(e)}
  ${foto(e)}
  ${abertura(e)}
  ${blocos(e)}
  ${destaque(e)}
  ${convite(e)}
  ${assinatura(e)}`;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<title>${escapa(assuntoDe(e))}</title>
<style>
  @media only screen and (max-width: 480px) {
    .px { padding-left: 24px !important; padding-right: 24px !important; }
    .h1 { font-size: 23px !important; line-height: 1.3 !important; }
    .h2 { font-size: 21px !important; }
    .num { font-size: 26px !important; }${CSS_ESTILOS}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${FUNDO};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${FUNDO};">${escapa(e.preview)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FUNDO};">
<tr><td align="center" style="padding:0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;">
  ${corpo}
  ${UTIL}
  ${INSTAGRAM}
  ${RODAPE}
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Texto puro (versão alternativa do e-mail; melhora a entrega). */
export function renderTexto(e: EmailArquiteto): string {
  const instagram = `Instagram: ${INSTAGRAM_URL}`;
  if (e.pronto) return `${e.pronto.texto}\n\n${instagram}`;
  const limpa = (s: string) => s.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
  const partes = [`${e.manchete[0]} ${e.manchete[1]}`, `{{SAUDACAO}} ${limpa(e.abertura)}`];
  if (e.blocos?.length) partes.push(e.blocos.map((b) => `- ${b.titulo}: ${limpa(b.texto)}`).join("\n"));
  if (e.galeria?.length) partes.push(e.galeria.map((g) => `- ${g.titulo}: ${limpa(g.texto)}`).join("\n"));
  if (e.destaque) {
    const d = e.destaque;
    partes.push(`${d.titulo}: ${d.numeros.map((x) => `${limpa(x.valor)} ${x.rotulo}`).join(", ")}.${d.texto ? ` ${limpa(d.texto)}` : ""}`);
  }
  partes.push(`${e.convite.titulo} ${limpa(e.convite.texto)}`);
  partes.push(`${e.convite.botao}: ${linkComUtm(e.convite.caminho, e.slug)}`);
  if (e.convite.outro) partes.push(`${e.convite.outro.texto}: ${linkComUtm(e.convite.outro.caminho, e.slug)}`);
  partes.push(`${ASSINANTE.nome}\n${ASSINANTE.cargo}\nOrbital Revestimentos | ${ASSINATURA_FRASE}`);
  if (e.nota) partes.push(limpa(e.nota));
  partes.push(instagram);
  partes.push(`Orbital Revestimentos. ${QUEM_SOMOS}`);
  partes.push("Não quer mais receber? {{SAIR_URL}}");
  return partes.join("\n\n");
}

const PALAVRAS_DE_EMPRESA = /\b(arquitetura|arquitetos|arq\.?|studio|estúdio|escritório|interiores|design|engenharia|ltda|me|eireli|associados)\b/i;

/**
 * "Oi, Ana!" quando o nome parece de pessoa; "Olá!" quando é escritório,
 * vazio ou estranho. Nomes da base vêm como "Ana Letícia Miranzi (MIRANZI…)".
 */
export function saudacao(nome: string | null | undefined): string {
  const primeiro = primeiroNome(nome);
  return primeiro ? `Oi, ${primeiro}!` : "Olá!";
}

/** Primeiro nome quando parece de pessoa ("Ana"); null para escritório, vazio ou estranho. */
export function primeiroNome(nome: string | null | undefined): string | null {
  const limpo = (nome ?? "").replace(/\(.*?\)/g, "").trim();
  if (!limpo) return null;
  const primeiro = limpo.split(/\s+/)[0];
  if (PALAVRAS_DE_EMPRESA.test(limpo.split(/\s+/).slice(0, 2).join(" "))) return null;
  if (!/^[A-Za-zÀ-ÿ'-]{2,}$/.test(primeiro)) return null;
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

/** Links de uma pessoa: sair da lista e a pergunta "foi útil?". */
export interface LinksPessoa {
  sair: string;
  utilSim: string;
  utilNao: string;
  /** "a=…&k=…" (paramsAmostras): entra nos links do pré-contato (/?contato). */
  amostras?: string;
}

/** Troca os marcadores por pessoa. */
export function personaliza(modelo: string, nome: string | null | undefined, links: LinksPessoa): string {
  return modelo
    .replaceAll("{{SAUDACAO}}", escapa(saudacao(nome)))
    .replaceAll("{{SAIR_URL}}", links.sair)
    .replaceAll("{{UTIL_SIM}}", links.utilSim)
    .replaceAll("{{UTIL_NAO}}", links.utilNao)
    // "Receber as amostras" / "Agendar a visita": o site já sabe quem clicou.
    // Vale também para o HTML já congelado na fila (o link é o de linkComUtm).
    .replace(/\/\?contato(&(?:amp;)?)utm_source=email/g, (_m, sep: string) =>
      links.amostras ? `/?contato${sep}${links.amostras.replace(/&/g, sep)}${sep}utm_source=email` : `/?contato${sep}utm_source=email`,
    );
}
