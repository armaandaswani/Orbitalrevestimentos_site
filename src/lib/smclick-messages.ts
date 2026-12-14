/**
 * PT-BR WhatsApp message builders for the SM Click automations.
 *
 * Kept in one place so the wording stays consistent across the simulador flow,
 * the CRM status automations, and the recovery cron. Pure functions — no I/O.
 */

function fmtBRL(n: number | null | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] || "tudo bem";
}

export interface VisualizadorItem {
  local?: string | null;
  productName?: string | null;
  productCode?: string | null;
}

/**
 * Visualizador — Message 1. Sent with the generated render image when the
 * client finishes the Visualizador. Names the product line and lists exactly
 * the finishes/areas they picked, then points them to the instant orçamento.
 * The render image itself is attached separately (sent as a media message, or
 * appended as a link in the text fallback) — this is just the caption text.
 */
export function visualizadorRenderMessage(items: VisualizadorItem[]): string {
  const parts = items.filter((it) => it && (it.productName || it.local));
  // Sai pelo número da Ste (SM Click), e ela segue a conversa daqui (dono, 06/11/2026).
  const lines: string[] = ["Oi, tudo bem? Aqui é a Ste, da Orbital 😊", "", "Aqui está a simulação que você gerou no nosso site:"];
  if (parts.length > 0) {
    lines.push("");
    for (const it of parts) {
      const code = it.productCode ? ` (${it.productCode})` : "";
      const prod = it.productName ? `*${it.productName}*${code}` : "Acabamento escolhido";
      lines.push(it.local ? `${it.local}: ${prod}` : prod);
    }
  }
  // O link da imagem e a pergunta entram no envio (visualizadorCaption), porque o link só existe depois do upload.
  return lines.join("\n");
}

/**
 * The full WhatsApp caption: saved summary + short link + the question Ste picks up from. Drops lines of
 * the older wording ("Gostou do resultado? Veja mais projetos…", catalog links) kept in summaries saved before.
 * With the name the client typed, the greeting uses it ("Oi, Mariana, tudo bem?"); Ste reads it from there for the
 * follow-ups (dono, 08/11/2026).
 */
export function visualizadorCaption(summary: string, link: string, name?: string | null): string {
  const first = greetingName(name);
  const base = summary
    .split("\n")
    .filter((l) => !/\/produtos(\/pfb)?(\?|$)/.test(l.trim()) && !/^Gostou do resultado\?/.test(l.trim()))
    .map((l, i) => (i === 0 && first ? l.replace(/^Oi, tudo bem\?/, `Oi, ${first}, tudo bem?`) : l))
    .join("\n")
    .trimEnd();
  return `${base}\n${link}\n\nO que você achou do resultado?`;
}

/**
 * Caption for whoever marked "Sou arquiteto" in the Visualizador (dono, 14/12/2026). Since 11/12/2026 the Ste
 * doesn't serve architects: the owner does. So instead of the Ste's greeting and question, the render goes with
 * the owner's fixed welcome (the same one the Ste sends to the architect who comes through the site form). Keeps
 * "Aqui está a simulação que você gerou no nosso site:", the line the Ste uses to recognize the site's message
 * (SITE_AUTOMATION in the Ste's visualizer-lead.ts).
 */
export function visualizadorCaptionArquiteto(summary: string, link: string, name?: string | null): string {
  const first = greetingName(name);
  const corpo = summary
    .split("\n")
    .filter((l) => !/\/produtos(\/pfb)?(\?|$)/.test(l.trim()) && !/^Gostou do resultado\?/.test(l.trim()))
    .slice(1) // sai o "Oi, tudo bem? Aqui é a Ste, da Orbital 😊"
    .join("\n")
    .trim();
  return [
    `${first ? `Oii ${first}!` : "Oii!"} Que bom lhe ver por aqui ☺️`,
    "",
    `${corpo}\n${link}`,
    "",
    "Vou pedir para o Armaan, nosso CEO, entrar em contato assim que conseguir. Ele insiste em fazer essas tratativas pessoalmente!",
    "",
    "~ Ste",
  ].join("\n");
}

/** WhatsApp alert to the owner when an architect generates a simulation in the Visualizador (dono, 14/12/2026). */
export function avisoDonoArquitetoVisualizador(name: string | null, phone: string | null, summary: string, link: string): string {
  const modelos = [...summary.matchAll(/\*([^*\n]{2,60})\*/g)].map((m) => m[1].trim());
  return [
    `🏛️ Arquiteto(a) no Visualizador: ${name?.trim() || "sem nome"}${phone ? ` (${phone})` : ""}`,
    `Gerou uma simulação${modelos.length ? ` com ${modelos.join(", ")}` : ""}: ${link}`,
    "A Ste mandou a imagem com a sua boas-vindas e não vai atender. É seu.",
  ].join("\n");
}

/** First name for the greeting, as people write it ("mariana souza" → "Mariana"); null if it doesn't look like a name. */
export function greetingName(name?: string | null): string | null {
  const words = (name ?? "").replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/);
  const first = words.find((w) => !/^(dr|dra|sr|sra|srta|arq|eng)$/i.test(w)) ?? "";
  if (first.length < 2 || first.length > 20) return null;
  return first[0].toUpperCase() + first.slice(1).toLowerCase();
}

/** Short link for a render (route /v/[code]): the first 12 hex digits of its UUID; null if it's no UUID. */
export function renderShortLink(id: string, siteUrl: string): string | null {
  const hex = id.toLowerCase().replace(/-/g, "");
  return /^[0-9a-f]{32}$/.test(hex) ? `${siteUrl.replace(/\/+$/, "")}/v/${hex.slice(0, 12)}` : null;
}

/**
 * Message 2 — product education / lead qualification. Sent right after the
 * Visualizador render AND after a Simulador orçamento, to teach the lead what
 * the product actually is and why it holds up to the Amazonian climate.
 */
export function productEducationMessage(): string {
  return [
    "Descubra o *Painel Flexível em Fibra de Bambu*",
    "",
    "💧 Resistente à água, mofo e umidade",
    "🐜 Resistente a cupins",
    "🔥 Não propaga chamas",
    "⚡ Aplicação rápida e limpa",
    "🚚 Pronta entrega em Manaus",
    "🌳 Ecológico",
  ].join("\n");
}

export function clientOrcamentoCtaMessage(): string {
  return "Quer que eu revise com você as medidas e lhe ajude a seguir com o pedido?";
}

export interface MeetingInviteInput {
  inviteeName?: string | null;
  title: string;
  whenLabel: string; // pre-formatted date/time, e.g. "12/07/2026 14:30"
  location?: string | null;
  repName?: string | null;
}

/**
 * Sent to each invitee (WhatsApp and/or email) when a rep schedules a meeting
 * from the CRM. Plain text so it works for both channels.
 */
export function meetingInviteMessage(i: MeetingInviteInput): string {
  const lines: string[] = [
    `Olá${i.inviteeName ? `, ${i.inviteeName.trim().split(/\s+/)[0]}` : ""}! 👋`,
    "",
    `Você tem uma reunião agendada com a Orbital Revestimentos${i.repName ? ` (${i.repName})` : ""}:`,
    "",
    `📅 ${i.whenLabel}`,
    `📌 ${i.title}`,
  ];
  if (i.location && i.location.trim()) lines.push(`📍 ${i.location.trim()}`);
  lines.push("", "Qualquer dúvida, é só responder esta mensagem. Até lá! 🙌");
  return lines.join("\n");
}

export interface AdminMeetingAlertInput {
  repName?: string | null;
  title: string;
  whenLabel: string;
  location?: string | null;
  inviteeNames?: string[];
}

/**
 * Real-time WhatsApp alert to the OWNER when a rep schedules a meeting —
 * previously the admin only got a transactional email (easy to miss) and the
 * next-day digest. Mirrors meetingInviteMessage's style, framed for the admin.
 */
export function adminMeetingAlertMessage(i: AdminMeetingAlertInput): string {
  const lines: string[] = [
    `📆 Nova reunião agendada${i.repName ? ` por ${i.repName}` : ""}:`,
    "",
    `📌 ${i.title}`,
    `📅 ${i.whenLabel}`,
  ];
  if (i.location && i.location.trim()) lines.push(`📍 ${i.location.trim()}`);
  if (i.inviteeNames && i.inviteeNames.length > 0) lines.push(`👥 ${i.inviteeNames.join(", ")}`);
  lines.push("", "Detalhes no painel admin → Representantes.");
  return lines.join("\n");
}

export interface OrcamentoMessageInput {
  name: string | null;
  total: number | null;
  space?: string | null;
  model?: string | null;
  // Exact dimensions the client entered, e.g. "3m × 2,7m" or "8,10 m²".
  dimLabel?: string | null;
  quoteUrl?: string | null;
  // Public URLs of the renders the client generated in the Visualizador.
  renderUrls?: string[] | null;
}

/**
 * Feature 1 — sent to the customer the moment they finish the simulador. Safe
 * inside WhatsApp's 24h window because they just engaged. Confirms the orçamento
 * and drops the shareable quote link.
 */
export function clientOrcamentoMessage(i: OrcamentoMessageInput): string {
  const lines: string[] = [
    `Olá, ${firstName(i.name)}! 👋 Aqui é a Orbital Revestimentos.`,
    ``,
    `Recebemos sua simulação e já deixamos tudo pronto para você revisar com calma:`,
  ];
  if (i.quoteUrl) {
    lines.push(``);
    lines.push(`📄  Acesse seu orçamento completo:`);
    lines.push(i.quoteUrl);
  }
  const renders = (i.renderUrls ?? []).filter(Boolean);
  if (renders.length > 0) {
    lines.push(``);
    lines.push(renders.length === 1 ? `🎨  Sua renderização:` : `🎨  Suas renderizações:`);
    renders.forEach((u) => lines.push(u));
  }
  lines.push(
    ``,
    `*A Orbital fornece somente o material*. A instalação é contratada à parte, mas temos uma empresa parceira especializada nesse tipo de aplicação. O contato dela aparece dentro do link do orçamento.`
  );
  return lines.join("\n");
}

export interface OwnerAlertInput extends OrcamentoMessageInput {
  phone?: string | null;
}

/**
 * Real-time ping to the OWNER for EVERY new orçamento — previously the owner
 * only heard about high-value ones (and only when the threshold env was set),
 * so normal orçamentos arrived silently.
 */
export function ownerNewOrcamentoMessage(i: OwnerAlertInput): string {
  const lines: string[] = [
    `📝 Novo orçamento no site!`,
    ``,
    `👤 ${i.name ?? "—"}${i.phone ? ` (${i.phone})` : ""}`,
    `💰 ${fmtBRL(i.total)}`,
  ];
  const detail = [i.space, i.model].filter(Boolean).join(" · ");
  if (detail) lines.push(`📦 ${detail}`);
  if (i.quoteUrl) lines.push(i.quoteUrl);
  return lines.join("\n");
}

/**
 * Feature 4 — real-time ping to the owner when a high-value orçamento lands,
 * complementing the daily reminder digest.
 */
export function ownerHighValueMessage(i: OwnerAlertInput): string {
  const lines: string[] = [
    `🔥 Orçamento de alto valor recebido!`,
    ``,
    `👤 ${i.name ?? "—"}${i.phone ? ` (${i.phone})` : ""}`,
    `💰 ${fmtBRL(i.total)}`,
  ];
  const detail = [i.space, i.model].filter(Boolean).join(" · ");
  if (detail) lines.push(`📦 ${detail}`);
  if (i.quoteUrl) lines.push(i.quoteUrl);
  lines.push(``);
  lines.push(`Vale um follow-up rápido. 🚀`);
  return lines.join("\n");
}

/**
 * Feature 6 — gentle nudge to someone who entered a phone in the simulador but
 * never submitted. Sent by the recovery cron within the 24h window.
 */
export function abandonedNudgeMessage(name: string | null, space?: string | null): string {
  return [
    `Olá, ${firstName(name)}! 👋`,
    ``,
    `Vi que você começou a montar um orçamento aqui na Orbital Revestimentos${space ? ` para ${space}` : ""}, mas não chegou a finalizar.`,
    ``,
    `Posso te ajudar a concluir? É rapidinho e sem compromisso. 😊`,
  ].join("\n");
}

/**
 * Feature 5 — fired when a lead moves to "ganho" in the CRM.
 */
export function statusGanhoMessage(name: string | null): string {
  return [
    `Olá, ${firstName(name)}! 🎉`,
    ``,
    `Que ótimo ter você com a Orbital Revestimentos! Vamos cuidar de cada detalhe do seu pedido e em breve entramos em contato com os próximos passos.`,
    ``,
    `Obrigado pela confiança! 🙌`,
  ].join("\n");
}

/**
 * Feature 5 — fired when a lead moves to "orçamento" in the CRM.
 */
export function statusOrcamentoMessage(name: string | null): string {
  return [
    `Olá, ${firstName(name)}!`,
    ``,
    `Seu orçamento na Orbital Revestimentos está em andamento. Qualquer dúvida sobre valores, produtos ou prazos, é só chamar por aqui. 🙌`,
  ].join("\n");
}
