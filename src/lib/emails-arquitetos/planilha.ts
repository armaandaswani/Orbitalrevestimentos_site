/**
 * Planilha de acompanhamento dos e-mails aos arquitetos (dono, 07/12/2026).
 *
 * A planilha "Aniversários Profissionais – Arquitetos" lê este CSV com
 * IMPORTDATA: uma linha por pessoa e uma coluna por e-mail da jornada. Cada
 * célula traz o dia em que a pessoa recebeu ("07/12/2026"), "X" quando não
 * recebeu (falhou ou o e-mail dela voltou) ou "X (saiu da lista)" quando ela
 * se descadastrou. Vazio = ainda não chegou a vez dela.
 * Depois da data vem " · abriu" ou " · abriu e clicou" (logs do Brevo, ver
 * aberturas.ts) e " · saiu da lista" para quem recebeu e depois se descadastrou.
 * Quem saiu pela página /sair respondendo as perguntas ganha o resumo junto
 * ("X (saiu da lista · já conhecia · indicação de Maria · viu aplicado · e-mails demais)",
 * com o canal, o resultado de quem especificou e o interesse de quem não conhecia); quem
 * escolheu ficar com 1 e-mail por mês ganha " · só 1 por mês" nas datas e
 * "pulado · só 1 por mês" nos e-mails do mês que não recebeu.
 * Puro, para testar com `node --test`.
 */
import { resumoSaida, type RespostasSaida } from "./saida.ts";

export interface ItemPlanilha {
  id: string;
  slug: string;
  assunto: string;
  status: string;
  enviados: number;
}

export interface EnvioPlanilha {
  fila_id: string;
  email: string;
  nome: string | null;
  status: "reservado" | "enviado" | "falhou";
  enviado_em: string | null;
  aberto_em?: string | null;
  clicou_em?: string | null;
}

export interface JornadaPlanilha {
  slug: string;
  ordem: number;
  assunto: string;
}

/** "2026-12-07T14:05:00Z" → "07/12/2026", no dia de Manaus (UTC-4). */
export function diaManaus(isoUtc: string): string {
  const d = new Date(new Date(isoUtc).getTime() - 4 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function csv(v: string): string {
  return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** " · abriu", " · abriu e clicou" ou nada. Clique sem abertura registrada = imagem bloqueada. */
function leitura(e: EnvioPlanilha): string {
  if (e.clicou_em) return " · abriu e clicou";
  return e.aberto_em ? " · abriu" : "";
}

/** O que veio da página /sair: respostas de quem saiu e quem ficou com 1 por mês. */
export interface ExtrasPlanilha {
  respostas?: Map<string, Partial<RespostasSaida>>;
  mensais?: Set<string>;
}

export function montaPlanilha(
  jornada: JornadaPlanilha[],
  itens: ItemPlanilha[],
  envios: EnvioPlanilha[],
  sairam: Set<string>,
  devolvidos: Set<string>,
  pessoas: number,
  extras: ExtrasPlanilha = {},
): string[][] {
  // " · já conhecia · viu aplicado · e-mails demais" de quem saiu respondendo; vazio sem respostas.
  const resumo = (email: string) => {
    const r = resumoSaida(extras.respostas?.get(email));
    return r ? ` · ${r}` : "";
  };
  const mensal = (email: string) => !sairam.has(email) && !!extras.mensais?.has(email);
  const ordem = [...jornada].sort((a, b) => a.ordem - b.ordem);
  // O item da fila de cada e-mail da jornada que já começou (o mais recente, se houver dois).
  const itemDe = new Map<string, ItemPlanilha>();
  for (const it of itens) if (it.status === "enviando" || it.status === "enviado") itemDe.set(it.slug, it);

  const porItem = new Map<string, Map<string, EnvioPlanilha>>();
  const nomes = new Map<string, string>();
  for (const e of envios) {
    const email = e.email.toLowerCase();
    if (!porItem.has(e.fila_id)) porItem.set(e.fila_id, new Map());
    porItem.get(e.fila_id)!.set(email, e);
    if (e.nome && !nomes.has(email)) nomes.set(email, e.nome);
  }

  const cabecalho = ["E-mail", "Nome"];
  for (const j of ordem) {
    const it = itemDe.get(j.slug);
    const lista = it ? porItem.get(it.id) : undefined;
    const datas = lista ? [...lista.values()].filter((e) => e.enviado_em).map((e) => e.enviado_em!).sort() : [];
    const recebidos = lista ? [...lista.values()].filter((e) => e.status === "enviado").length : 0;
    const abriram = lista ? [...lista.values()].filter((e) => e.aberto_em || e.clicou_em).length : 0;
    const clicaram = lista ? [...lista.values()].filter((e) => e.clicou_em).length : 0;
    const total = lista?.size ?? pessoas;
    const situacao = !it
      ? "ainda não saiu"
      : `1º envio ${datas[0] ? diaManaus(datas[0]).slice(0, 5) : "-"} · ${recebidos} de ${total} receberam · ${abriram} ${abriram === 1 ? "abriu" : "abriram"} · ${clicaram} ${clicaram === 1 ? "clicou" : "clicaram"}`;
    cabecalho.push(`E-mail ${j.ordem} · ${j.assunto} · ${situacao}`);
  }

  const emails = [...nomes.keys(), ...[...new Set(envios.map((e) => e.email.toLowerCase()))].filter((e) => !nomes.has(e))];
  const linhas = emails.sort().map((email) => {
    const linha = [email, nomes.get(email) ?? ""];
    for (const j of ordem) {
      const it = itemDe.get(j.slug);
      if (!it) {
        linha.push("");
        continue;
      }
      const e = porItem.get(it.id)?.get(email);
      if (e?.status === "enviado" && e.enviado_em) {
        linha.push(
          devolvidos.has(email)
            ? "X"
            : diaManaus(e.enviado_em) + leitura(e) + (sairam.has(email) ? ` · saiu da lista${resumo(email)}` : mensal(email) ? " · só 1 por mês" : ""),
        );
      } else if (e?.status === "enviado") linha.push("recebeu");
      else if (e?.status === "falhou" || devolvidos.has(email)) linha.push("X");
      else if (sairam.has(email)) linha.push(`X (saiu da lista${resumo(email)})`);
      // Sem linha neste e-mail que já começou: o "1 por mês" foi pulado (já tinha recebido um no mês).
      else if (!e && mensal(email)) linha.push("pulado · só 1 por mês");
      else linha.push("");
    }
    return linha;
  });
  return [cabecalho, ...linhas];
}

export function paraCsv(tabela: string[][]): string {
  return tabela.map((l) => l.map(csv).join(",")).join("\n") + "\n";
}
