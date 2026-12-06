/**
 * Envio dos e-mails aos arquitetos pelo Brevo grátis (300 por dia), decisão do
 * dono em 04/12/2026. A Resend grátis (100/dia) segue com os outros e-mails do
 * sistema; a campanha só volta para ela se BREVO_API_KEY faltar.
 *
 * Uma chamada por destinatário (POST /v3/smtp/email): o List-Unsubscribe é
 * diferente para cada pessoa e o envio em lote do Brevo (messageVersions) não
 * deixa trocar cabeçalho nem texto puro por versão. 300 chamadas por dia ficam
 * muito abaixo do limite da API (1.000 por segundo).
 *
 * Docs lidas em 04/12/2026: developers.brevo.com/reference/sendtransacemail,
 * /docs/batch-send-transactional-emails, /docs/api-limits,
 * /docs/transactional-webhooks e /docs/secured-webhooks.
 */

export const BREVO_API = "https://api.brevo.com/v3/smtp/email";

export interface Mensagem {
  from: string; // "Nome <email>"
  to: string;
  nome?: string | null;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

/**
 * Resultado de um envio: id do provedor, ou erro. `limite` (cota do dia) e
 * `parar` (erro da conta: chave, remetente, servidor fora, rede) param a rodada
 * e deixam todo mundo reservado para amanhã; só erro do destinatário vira falha.
 */
export interface Resultado {
  id?: string;
  erro?: string;
  limite?: boolean;
  parar?: boolean;
}

export type Enviador = (m: Mensagem) => Promise<Resultado>;

/** "Orbital Revestimentos <noreply@x.com>" → { name, email }. */
export function separaRemetente(from: string): { name?: string; email: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { ...(m[1] ? { name: m[1].slice(0, 70) } : {}), email: m[2] } : { email: from.trim() };
}

/**
 * O Brevo põe um List-Unsubscribe próprio quando o envio não traz nenhum, e o
 * Mail/Gmail mostram a faixa "lista de e-mails / Descadastrar". O dono não quer
 * a faixa (05/12/2026): mandamos o cabeçalho vazio, o Brevo mantém o nosso e o
 * cliente de e-mail não acha link para mostrar. Testado no Mail em 05/12.
 * A saída da lista continua no link "Sair da lista" do rodapé.
 */
export const SEM_FAIXA_DE_LISTA = { "List-Unsubscribe": "" } as const;

export function corpoBrevo(m: Mensagem) {
  return {
    sender: separaRemetente(m.from),
    to: [{ email: m.to, ...(m.nome ? { name: m.nome.slice(0, 70) } : {}) }],
    replyTo: { email: m.replyTo },
    subject: m.subject,
    htmlContent: m.html,
    textContent: m.text,
    headers: { ...SEM_FAIXA_DE_LISTA, ...(m.headers ?? {}) },
  };
}

/**
 * Erro de limite do Brevo: 429 (excesso de pedidos) ou falta de crédito/cota
 * do dia (code not_enough_credits ou mensagem de limite). Não é culpa do
 * destinatário: o e-mail fica reservado e sai no dia seguinte.
 */
export function ehLimiteBrevo(status: number, code?: string | null): boolean {
  return status === 429 || status === 402 || code === "not_enough_credits" || code === "too_many_requests";
}

/**
 * Erro só deste destinatário (endereço recusado): 400 com parâmetro inválido
 * que cita o e-mail. Qualquer outro erro é da conta ou do serviço: para a rodada.
 */
export function ehErroDoDestinatario(status: number, code?: string | null, message?: string | null): boolean {
  return status === 400 && (code === "invalid_parameter" || code === "missing_parameter") && /e-?mail|\bto\b|recipient/i.test(message ?? "");
}

export function enviadorBrevo(apiKey: string, f: typeof fetch = fetch): Enviador {
  return async (m) => {
    let r: Response;
    try {
      r = await f(BREVO_API, {
        method: "POST",
        headers: { "api-key": apiKey, accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify(corpoBrevo(m)),
      });
    } catch (e) {
      return { parar: true, erro: `rede: ${e instanceof Error ? e.message : String(e)}` };
    }
    let j: { messageId?: string; messageIds?: string[]; code?: string; message?: string } = {};
    try {
      j = await r.json();
    } catch {
      /* corpo vazio */
    }
    const erro = `${r.status} ${j.code ?? ""} ${j.message ?? ""}`.replace(/\s+/g, " ").trim();
    if (r.ok) {
      const id = j.messageId ?? j.messageIds?.[0];
      return id ? { id } : { parar: true, erro: "resposta sem messageId" };
    }
    if (ehLimiteBrevo(r.status, j.code)) return { limite: true, erro };
    if (ehErroDoDestinatario(r.status, j.code, j.message)) return { erro };
    return { parar: true, erro };
  };
}

/** O que fazer com um evento do webhook transacional do Brevo. */
export type Acao = "devolvido" | "descadastro" | "ignorar";

export interface EventoBrevo {
  event?: string;
  email?: string;
  reason?: string;
  "message-id"?: string;
}

/**
 * hard_bounce e invalid_email: endereço morto (sai da lista, troca pelo
 * alternativo). spam e unsubscribed: descadastro. O resto (entregue, aberto,
 * soft_bounce, blocked...) não muda nada.
 */
export function acaoDoEvento(e: EventoBrevo): Acao {
  switch (e.event) {
    case "hard_bounce":
    case "invalid_email":
      return "devolvido";
    case "spam":
    case "unsubscribed":
      return "descadastro";
    default:
      return "ignorar";
  }
}

/** O webhook manda um evento ou uma lista (webhooks em lote). */
export function eventosDoCorpo(corpo: unknown): EventoBrevo[] {
  const lista = Array.isArray(corpo) ? corpo : [corpo];
  return lista.filter((e): e is EventoBrevo => !!e && typeof e === "object" && typeof (e as EventoBrevo).email === "string");
}

/** Comparação em tempo constante do "Authorization: Bearer <token>". */
export function tokenConfere(header: string | null, token: string): boolean {
  const esperado = `Bearer ${token}`;
  const veio = header ?? "";
  if (!token || veio.length !== esperado.length) return false;
  let d = 0;
  for (let i = 0; i < veio.length; i++) d |= veio.charCodeAt(i) ^ esperado.charCodeAt(i);
  return d === 0;
}
