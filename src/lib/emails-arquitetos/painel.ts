/**
 * Aba Campanhas do admin (dono, 07/12/2026: "mais limpa e separada por mês,
 * dezembro, janeiro e assim por diante"). Junta a fila e a jornada num bloco
 * por mês, pela data em que cada e-mail começa a sair (o e-mail forte de 2/1 é
 * uma linha da fila de dezembro, mas aparece em janeiro). O mês seguinte ao
 * último montado aparece como previsão, com os próximos e-mails da jornada.
 * Função pura: quem busca no banco é /api/admin/emails-arquitetos.
 */
import type { EmailArquiteto } from "./jornada.ts";
import { nomeDoMes } from "./calendario.ts";

export type SituacaoLinha = "enviado" | "enviando" | "na_fila" | "esperando_ok" | "previsao" | "falhou";

export interface LinhaPainel {
  chave: string;
  assunto: string;
  preview: string;
  envio_em: string | null;
  situacao: SituacaoLinha;
  enviados?: number;
  total?: number;
  /** Prévia do e-mail. */
  ver: string;
  /** Página do mês onde se aprova ou tira da fila (só linhas da fila). */
  acao?: string;
}

export interface MesPainel {
  mes: string;
  nome: string;
  situacao: "aprovado" | "falta_aprovar" | "previsao";
  /** Página do mês montado (revisar, aprovar). */
  link?: string;
  linhas: LinhaPainel[];
  aviso?: string;
}

export interface FilaPainel {
  id: string;
  mes: string;
  slug: string;
  envio_em: string;
  assunto: string;
  preview: string;
  status: string;
  enviados?: number;
  total?: number;
}

export interface MesMontado {
  mes: string;
  token: string;
  aprovado_em: string | null;
}

const SITUACAO: Record<string, SituacaoLinha> = { enviado: "enviado", enviando: "enviando", na_fila: "na_fila", retirado: "esperando_ok", falhou: "falhou" };

export function mesSeguinte(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

export function montaPainel(
  fila: FilaPainel[],
  meses: MesMontado[],
  jornada: EmailArquiteto[],
  assuntoDe: (e: EmailArquiteto) => string,
): MesPainel[] {
  const porMes = new Map<string, MesPainel>();
  const tokenDe = new Map(meses.map((m) => [m.mes, m.token]));
  const secao = (mes: string): MesPainel => {
    let s = porMes.get(mes);
    if (!s) {
      const montado = meses.find((m) => m.mes === mes);
      s = {
        mes,
        nome: nomeDoMes(mes),
        situacao: montado ? (montado.aprovado_em ? "aprovado" : "falta_aprovar") : "previsao",
        link: montado ? `/api/emails-arquitetos/mes?m=${mes}&t=${montado.token}` : undefined,
        linhas: [],
      };
      porMes.set(mes, s);
    }
    return s;
  };
  for (const m of meses) secao(m.mes);

  for (const i of [...fila].sort((a, b) => a.envio_em.localeCompare(b.envio_em))) {
    const token = tokenDe.get(i.mes);
    secao(i.envio_em.slice(0, 7)).linhas.push({
      chave: i.id,
      assunto: i.assunto,
      preview: i.preview,
      envio_em: i.envio_em,
      situacao: SITUACAO[i.status] ?? "na_fila",
      enviados: i.enviados,
      total: i.total,
      ver: `/api/emails-arquitetos/ver?id=${i.id}&t=${token}`,
      acao: `/api/emails-arquitetos/mes?m=${i.mes}&t=${token}`,
    });
  }

  // Próximo mês ainda não montado: os e-mails da jornada que nunca entraram na fila.
  const ultimo = [...meses.map((m) => m.mes), ...fila.map((i) => i.envio_em.slice(0, 7))].sort().pop();
  if (ultimo) {
    const alvo = meses.some((m) => m.mes === ultimo) ? mesSeguinte(ultimo) : ultimo;
    const usados = new Set(fila.map((i) => i.slug));
    const proximos = jornada.filter((e) => !usados.has(e.slug)).sort((a, b) => a.ordem - b.ordem);
    if (proximos.length || porMes.has(alvo)) {
      const s = secao(alvo);
      for (const e of proximos) {
        s.linhas.push({
          chave: e.slug,
          assunto: assuntoDe(e),
          preview: e.preview,
          envio_em: null,
          situacao: "previsao",
          ver: `/api/admin/emails-arquitetos/previa?slug=${encodeURIComponent(e.slug)}`,
        });
      }
      if (s.situacao === "previsao") {
        const retirados = fila.filter((i) => i.status === "retirado");
        const esperando = retirados.length;
        const deQuando = esperando ? `de ${nomeDoMes(retirados[0].envio_em.slice(0, 7)).split(" de ")[0]}` : "";
        s.aviso =
          `As datas saem no dia 2, quando o mês é montado; nada sai sem o seu OK.` +
          (esperando ? ` ${esperando === 1 ? "O e-mail" : `Os ${esperando} e-mails`} ${deQuando} que ainda ${esperando === 1 ? "espera" : "esperam"} o seu OK no dia 2 ${esperando === 1 ? "passa" : "passam"} para este mês.` : "");
      }
    }
  }
  return [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
