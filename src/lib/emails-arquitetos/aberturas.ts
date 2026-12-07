/**
 * Quem abriu e quem clicou nos e-mails aos arquitetos (dono, 07/12/2026: "ver
 * quem abriu e o quê" na planilha).
 *
 * O cron de hora em hora lê os eventos dos últimos dias na API de logs do
 * Brevo (GET /v3/smtp/statistics/events) e grava a primeira abertura e o
 * primeiro clique de cada mensagem em arq_email_envios (aberto_em, clicou_em),
 * casando pelo messageId, que é o resend_id guardado no envio. Ler de novo a
 * mesma janela não muda nada: só preenche o que está vazio.
 *
 * A API junta "First opening" e "Opened" do painel num só evento `opened`: a
 * primeira abertura é o `opened` mais cedo. `loadedByProxy` (o serviço de
 * e-mail carregou as imagens sozinho, sem prova de que a pessoa viu) não conta.
 * Clique sem abertura registrada conta como abertura (imagem bloqueada).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const EVENTOS_API = "https://api.brevo.com/v3/smtp/statistics/events";
/** Dias para trás que cada rodada relê: cobre fim de semana e feriado sem cron de envio. */
export const DIAS_DE_JANELA = 4;
const POR_PAGINA = 1000;

export interface EventoLog {
  messageId?: string;
  event?: string;
  date?: string;
  link?: string;
}

export interface Marca {
  aberto_em: string | null;
  clicou_em: string | null;
}

const maisCedo = (a: string | null, b: string) => (a && a <= b ? a : b);

/** messageId → primeira abertura e primeiro clique (UTC, ISO). */
export function marcasDosEventos(eventos: EventoLog[]): Map<string, Marca> {
  const m = new Map<string, Marca>();
  for (const e of eventos) {
    if (!e.messageId || !e.date || (e.event !== "opened" && e.event !== "clicks")) continue;
    const quando = new Date(e.date);
    if (Number.isNaN(quando.getTime())) continue;
    const iso = quando.toISOString();
    const marca = m.get(e.messageId) ?? { aberto_em: null, clicou_em: null };
    if (e.event === "opened") marca.aberto_em = maisCedo(marca.aberto_em, iso);
    else marca.clicou_em = maisCedo(marca.clicou_em, iso);
    m.set(e.messageId, marca);
  }
  return m;
}

/** "2026-12-07" menos n dias. */
function diasAntes(hoje: string, n: number): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Todos os eventos de um tipo na janela, página por página. */
async function lerEventos(apiKey: string, tipo: "opened" | "clicks", de: string, ate: string, f: typeof fetch): Promise<EventoLog[]> {
  const todos: EventoLog[] = [];
  for (let offset = 0; offset < 50 * POR_PAGINA; offset += POR_PAGINA) {
    const url = `${EVENTOS_API}?event=${tipo}&startDate=${de}&endDate=${ate}&limit=${POR_PAGINA}&offset=${offset}&sort=asc`;
    const r = await f(url, { headers: { "api-key": apiKey, accept: "application/json" } });
    if (!r.ok) throw new Error(`Brevo eventos ${tipo}: ${r.status}`);
    const j = (await r.json().catch(() => ({}))) as { events?: EventoLog[] };
    const pagina = j.events ?? [];
    todos.push(...pagina);
    if (pagina.length < POR_PAGINA) break;
  }
  return todos;
}

/**
 * Lê aberturas e cliques da janela e grava em arq_email_envios o que faltava.
 * Devolve quantas linhas ganharam abertura e quantas ganharam clique.
 */
export async function sincronizarAberturas(db: SupabaseClient, apiKey: string, hoje: string, f: typeof fetch = fetch): Promise<{ eventos: number; abriu: number; clicou: number }> {
  const de = diasAntes(hoje, DIAS_DE_JANELA);
  const [abertos, cliques] = await Promise.all([lerEventos(apiKey, "opened", de, hoje, f), lerEventos(apiKey, "clicks", de, hoje, f)]);
  const marcas = marcasDosEventos([...abertos, ...cliques]);
  const ids = [...marcas.keys()];
  let abriu = 0;
  let clicou = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    const { data, error } = await db.from("arq_email_envios").select("fila_id, email, resend_id, aberto_em, clicou_em").in("resend_id", lote);
    if (error) throw new Error(`aberturas: ${error.message}`);
    for (const linha of (data ?? []) as { fila_id: string; email: string; resend_id: string; aberto_em: string | null; clicou_em: string | null }[]) {
      const marca = marcas.get(linha.resend_id)!;
      const novo: Partial<Marca> = {};
      const aberto = marca.aberto_em ?? marca.clicou_em;
      if (!linha.aberto_em && aberto) novo.aberto_em = aberto;
      if (!linha.clicou_em && marca.clicou_em) novo.clicou_em = marca.clicou_em;
      if (!Object.keys(novo).length) continue;
      const { error: eU } = await db.from("arq_email_envios").update(novo).eq("fila_id", linha.fila_id).eq("email", linha.email);
      if (eU) throw new Error(`aberturas: ${eU.message}`);
      if (novo.aberto_em) abriu++;
      if (novo.clicou_em) clicou++;
    }
  }
  return { eventos: abertos.length + cliques.length, abriu, clicou };
}
