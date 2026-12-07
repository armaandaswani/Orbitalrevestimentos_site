/**
 * Estilos variados dos e-mails aos arquitetos (dono, 07/12/2026: "se a gente
 * só fica repetindo o mesmo formato, fica monótono"). Cada e-mail da jornada
 * escolhe um estilo; dois seguidos nunca repetem (teste em
 * emails-arquitetos.test.mjs). O modelo padrão continua em ./render.ts.
 *
 *  - dado: os números da placa são a manchete visual, em letra grande no azul;
 *  - historia: manchete no branco, foto inteira e a obra contada como agenda;
 *  - galeria: fotos em pares com legenda; quem não tem foto vira cartão;
 *  - passos: números grandes 01, 02, 03… para um passo a passo, sem foto;
 *  - carta: só texto, como uma carta do fundador, com link em vez de botão.
 *
 * Mesmas regras do visual do dono: texto alinhado à esquerda, pouco texto,
 * assinatura "Orbital Revestimentos | Novas possibilidades…", "foi útil?" e
 * rodapé iguais em todos. Tabelas e estilos inline.
 */
import type { EmailArquiteto } from "./jornada.ts";

export interface Pecas {
  SITE: string;
  escapa: (s: string) => string;
  link: (caminho: string) => string;
  assinatura: string;
}

const AZUL = "#0B1F45";
const AZUL_VIVO = "#2347A0";
const AZUL_CLARO = "#9DB4E8";
const VERDE = "#36A35C";
const TEXTO = "#2B2F36";
const APOIO = "#5E6470";
const LINHA = "#E3E1DC";
const FUNDO = "#F6F5F2";
const AZUL_PALIDO = "#E9EFF9";
const GEORGIA = "Georgia,'Times New Roman',serif";
const ARIAL = "Arial,Helvetica,sans-serif";

const rotulo = (t: string, cor = AZUL_VIVO) =>
  `<p style="margin:0 0 14px;font-family:${ARIAL};font-size:11px;letter-spacing:0.24em;text-transform:uppercase;font-weight:700;color:${cor};">${t}</p>`;

function logoEscuro(p: Pecas, margem = "0 0 40px"): string {
  return `<img src="${p.SITE}/images/brand/orbital-assinatura-email.png" width="120" height="38" alt="Orbital Revestimentos" style="display:block;border:0;width:120px;height:38px;margin:${margem};">`;
}

function botao(p: Pecas, e: EmailArquiteto, fundo = AZUL, cor = "#ffffff"): string {
  return `<a href="${p.link(e.convite.caminho)}" style="display:inline-block;background:${fundo};color:${cor};text-decoration:none;padding:16px 30px;border-radius:999px;font-family:${ARIAL};font-size:14px;font-weight:700;">${p.escapa(e.convite.botao)}</a>`;
}

function outro(p: Pecas, e: EmailArquiteto, cor = AZUL_VIVO): string {
  const o = e.convite.outro;
  return o ? `<p style="margin:20px 0 0;font-family:${ARIAL};font-size:14px;"><a href="${p.link(o.caminho)}" style="color:${cor};text-decoration:underline;">${p.escapa(o.texto)}</a></p>` : "";
}

function abertura(e: EmailArquiteto, topo = 40): string {
  return `<tr><td class="px" style="padding:${topo}px 40px 0;">
    <p style="margin:0;max-width:480px;font-family:${ARIAL};font-size:17px;line-height:1.65;color:${TEXTO};">{{SAUDACAO}} ${e.abertura}</p>
  </td></tr>`;
}

function convite(p: Pecas, e: EmailArquiteto, fundo = "#ffffff"): string {
  return `<tr><td class="px" style="padding:48px 40px;background:${fundo};">
    <p class="h2" style="margin:0 0 8px;font-family:${GEORGIA};font-size:26px;line-height:1.3;color:${AZUL};">${p.escapa(e.convite.titulo)}</p>
    <p style="margin:0 0 28px;max-width:420px;font-family:${ARIAL};font-size:15px;line-height:1.55;color:${APOIO};">${e.convite.texto}</p>
    ${botao(p, e)}
    ${outro(p, e)}
  </td></tr>`;
}

/** 2: os números grandes no azul fazem a manchete visual. */
function dado(p: Pecas, e: EmailArquiteto): string {
  const d = e.destaque!;
  const numeros = d.numeros
    .map(
      (x, i) => `<tr><td style="padding:${i ? 22 : 0}px 0 22px;${i < d.numeros.length - 1 ? "border-bottom:1px solid #24396A;" : ""}">
        <p class="hero" style="margin:0;font-family:${GEORGIA};font-size:64px;line-height:1;color:#ffffff;white-space:nowrap;">${x.valor}</p>
        <p style="margin:8px 0 0;font-family:${ARIAL};font-size:14px;color:${AZUL_CLARO};">${p.escapa(x.rotulo)}</p>
      </td></tr>`,
    )
    .join("");
  const itens = (e.blocos ?? [])
    .map(
      (b) => `<p style="margin:0 0 20px;font-family:${ARIAL};font-size:15px;line-height:1.6;color:${APOIO};"><strong style="font-family:${GEORGIA};font-size:18px;font-weight:normal;color:${AZUL};">${p.escapa(b.titulo)}.</strong> ${b.texto}</p>`,
    )
    .join("");
  return `<tr><td class="px" style="padding:36px 40px 0;">${logoEscuro(p, "0")}</td></tr>
  <tr><td class="px" style="padding:36px 40px 40px;">
    ${rotulo(p.escapa(e.pilar))}
    <h1 class="h1" style="margin:0;font-family:${GEORGIA};font-size:32px;line-height:1.25;font-weight:normal;color:${AZUL};">${p.escapa(e.manchete[0])}<br>${p.escapa(e.manchete[1])}</h1>
  </td></tr>
  <tr><td class="px" bgcolor="${AZUL}" style="background:${AZUL};padding:44px 40px 26px;">
    ${rotulo(p.escapa(d.titulo), AZUL_CLARO)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${numeros}</table>
    ${d.texto ? `<p style="margin:4px 0 0;padding-top:18px;border-top:1px solid #24396A;font-family:${ARIAL};font-size:15px;line-height:1.55;color:#ffffff;">${d.texto}</p>` : ""}
  </td></tr>
  ${e.foto ? `<tr><td style="padding:0;"><img src="${e.foto.src}" width="600" alt="${p.escapa(e.foto.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : ""}
  ${abertura(e, 44)}
  <tr><td class="px" style="padding:28px 40px 8px;border-bottom:1px solid ${LINHA};">${itens}</td></tr>
  ${convite(p, e, FUNDO)}`;
}

/** 3: a obra contada como agenda, com a foto inteira logo depois da manchete. */
function historia(p: Pecas, e: EmailArquiteto): string {
  const dias = (e.blocos ?? [])
    .map(
      (b) => `<tr>
        <td class="col" width="140" valign="top" style="padding:0 16px 28px 0;">
          <p style="margin:0;font-family:${GEORGIA};font-size:18px;font-style:italic;line-height:1.35;color:${AZUL_VIVO};">${p.escapa(b.titulo)}</p>
        </td>
        <td class="col" valign="top" style="padding:0 0 28px 18px;border-left:3px solid ${VERDE};">
          <p style="margin:0;font-family:${ARIAL};font-size:16px;line-height:1.55;color:${TEXTO};">${b.texto}</p>
        </td>
      </tr>`,
    )
    .join("");
  return `<tr><td class="px" style="padding:36px 40px 0;">${logoEscuro(p)}
    ${rotulo(p.escapa(e.pilar))}
    <h1 class="h1" style="margin:0 0 36px;font-family:${GEORGIA};font-size:36px;line-height:1.2;font-weight:normal;color:${AZUL};">${p.escapa(e.manchete[0])}<br>${p.escapa(e.manchete[1])}</h1>
  </td></tr>
  ${e.foto ? `<tr><td style="padding:0;"><img src="${e.foto.src}" width="600" alt="${p.escapa(e.foto.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : ""}
  ${abertura(e, 44)}
  <tr><td class="px" style="padding:40px 40px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dias}</table>
  </td></tr>
  <tr><td class="px" style="padding:0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="${AZUL}" style="background:${AZUL};padding:40px 36px;border-radius:4px;">
    <p class="h2" style="margin:0 0 8px;font-family:${GEORGIA};font-size:26px;line-height:1.3;color:#ffffff;">${p.escapa(e.convite.titulo)}</p>
    <p style="margin:0 0 28px;max-width:420px;font-family:${ARIAL};font-size:15px;line-height:1.55;color:#C9CFDB;">${e.convite.texto}</p>
    ${botao(p, e, "#ffffff", AZUL)}
    ${outro(p, e, "#ffffff")}
  </td></tr></table></td></tr>`;
}

/** 4 e 8: fotos em pares com legenda; item sem foto vira cartão de texto. */
function galeria(p: Pecas, e: EmailArquiteto): string {
  const itens = e.galeria ?? [];
  const celula = (g: (typeof itens)[number], lado: "e" | "d") => {
    const pad = lado === "e" ? "padding:0 8px 32px 0;" : "padding:0 0 32px 8px;";
    const imagem = g.foto
      ? `<img src="${g.foto.src}" width="252" alt="${p.escapa(g.foto.alt)}" style="display:block;width:100%;max-width:252px;height:auto;border:0;margin:0 0 14px;">`
      : `<p style="margin:0 0 14px;border-top:3px solid ${AZUL};font-size:0;line-height:0;">&nbsp;</p>`;
    return `<td class="col" width="50%" valign="top" style="${pad}">
        ${imagem}
        <p style="margin:0 0 4px;font-family:${GEORGIA};font-size:18px;line-height:1.3;color:${AZUL};">${p.escapa(g.titulo)}</p>
        <p style="margin:0;font-family:${ARIAL};font-size:14px;line-height:1.55;color:${APOIO};">${g.texto}</p>
      </td>`;
  };
  const linhas: string[] = [];
  for (let i = 0; i < itens.length; i += 2) {
    linhas.push(`<tr>${celula(itens[i], "e")}${itens[i + 1] ? celula(itens[i + 1], "d") : `<td class="col" width="50%">&nbsp;</td>`}</tr>`);
  }
  const d = e.destaque;
  const faixaNumero = d
    ? `<tr><td class="px" bgcolor="${AZUL}" style="background:${AZUL};padding:36px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td class="col" valign="middle" style="padding:0 24px 0 0;white-space:nowrap;"><p class="hero" style="margin:0;font-family:${GEORGIA};font-size:56px;line-height:1;color:#ffffff;">${d.numeros[0].valor}</p></td>
      <td class="col" valign="middle" style="padding:0;">
        <p style="margin:0 0 4px;font-family:${ARIAL};font-size:15px;line-height:1.45;color:#ffffff;">${p.escapa(d.numeros[0].rotulo)}</p>
        ${d.texto ? `<p style="margin:0;font-family:${ARIAL};font-size:13px;line-height:1.5;color:${AZUL_CLARO};">${d.texto}</p>` : ""}
      </td>
    </tr></table>
  </td></tr>`
    : "";
  return `<tr><td class="px" bgcolor="${AZUL_PALIDO}" style="background:${AZUL_PALIDO};padding:36px 40px 44px;">${logoEscuro(p)}
    ${rotulo(p.escapa(e.pilar))}
    <h1 class="h1" style="margin:0;font-family:${GEORGIA};font-size:32px;line-height:1.25;font-weight:normal;color:${AZUL};">${p.escapa(e.manchete[0])}<br>${p.escapa(e.manchete[1])}</h1>
  </td></tr>
  ${abertura(e)}
  <tr><td class="px" style="padding:40px 40px 8px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${linhas.join("")}</table>
  </td></tr>
  ${faixaNumero}
  ${convite(p, e)}`;
}

/** 6: passo a passo com números grandes, sem foto. */
function passos(p: Pecas, e: EmailArquiteto): string {
  const lista = (e.blocos ?? [])
    .map(
      (b, i) => `<tr>
        <td width="72" valign="top" style="padding:0 0 30px;"><p style="margin:0;font-family:${GEORGIA};font-size:40px;line-height:1;color:${AZUL_CLARO};">${String(i + 1).padStart(2, "0")}</p></td>
        <td valign="top" style="padding:2px 0 30px;">
          <p style="margin:0 0 4px;font-family:${GEORGIA};font-size:19px;line-height:1.3;color:#ffffff;">${p.escapa(b.titulo)}</p>
          <p style="margin:0;font-family:${ARIAL};font-size:15px;line-height:1.55;color:#C9CFDB;">${b.texto}</p>
        </td>
      </tr>`,
    )
    .join("");
  return `<tr><td class="px" style="padding:36px 40px 0;">${logoEscuro(p)}
    ${rotulo(p.escapa(e.pilar), VERDE)}
    <h1 class="h1" style="margin:0;font-family:${GEORGIA};font-size:32px;line-height:1.25;font-weight:normal;color:${AZUL};">${p.escapa(e.manchete[0])}<br>${p.escapa(e.manchete[1])}</h1>
  </td></tr>
  ${abertura(e, 28)}
  <tr><td style="padding:44px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td class="px" bgcolor="${AZUL}" style="background:${AZUL};padding:48px 40px 18px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lista}</table>
  </td></tr>
  ${convite(p, e)}`;
}

/** 7: carta do fundador, só texto, com link no lugar do botão. */
function carta(p: Pecas, e: EmailArquiteto): string {
  const paragrafos = (e.blocos ?? [])
    .map((b) => `<p style="margin:0 0 18px;font-family:${GEORGIA};font-size:17px;line-height:1.7;color:${TEXTO};"><strong style="color:${AZUL};">${p.escapa(b.titulo)}.</strong> ${b.texto}</p>`)
    .join("");
  return `<tr><td class="px" style="padding:40px 40px 0;">${logoEscuro(p, "0 0 44px")}
    <p style="margin:0 0 6px;font-family:${ARIAL};font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${APOIO};">Uma carta de ${p.escapa("Armaan Daswani")}</p>
    <h1 class="h1" style="margin:0 0 36px;padding-bottom:28px;border-bottom:1px solid ${LINHA};font-family:${GEORGIA};font-size:30px;line-height:1.3;font-weight:normal;font-style:italic;color:${AZUL};">${p.escapa(e.manchete[0])}<br>${p.escapa(e.manchete[1])}</h1>
    <p style="margin:0 0 22px;font-family:${GEORGIA};font-size:18px;line-height:1.7;color:${TEXTO};">{{SAUDACAO}} ${e.abertura}</p>
    ${paragrafos}
    <p style="margin:8px 0 0;font-family:${GEORGIA};font-size:17px;line-height:1.7;color:${TEXTO};">${p.escapa(e.convite.titulo)} ${e.convite.texto}</p>
    <p style="margin:18px 0 44px;font-family:${ARIAL};font-size:15px;"><a href="${p.link(e.convite.caminho)}" style="color:${AZUL_VIVO};text-decoration:underline;font-weight:700;">${p.escapa(e.convite.botao)}</a></p>
  </td></tr>`;
}

export const ESTILOS = { dado, historia, galeria, passos, carta } as const;
export type Estilo = keyof typeof ESTILOS;

export const CSS_ESTILOS = `
    .hero { font-size: 48px !important; }
    .col { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; border-left: 0 !important; }
    .col img { max-width: 100% !important; }`;
