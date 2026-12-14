/**
 * Cópia da aba Arquitetos para a planilha do dono (=IMPORTDATA, só leitura).
 * O portal manda; a planilha só recebe (dono, 12/12/2026).
 * Puro, para testar com node --test.
 */
import { situacao, ordenar, DIAS_PADRAO, type ArquitetoLista } from "./atencao.ts";

export type LinhaPlanilha = ArquitetoLista & {
  ref?: string | null;
  profissao?: string | null;
  whatsapp?: string | null;
  cupom?: string | null;
  ultimo_contato_resumo?: string | null;
};

export const TIPO_ROTULO: Record<string, string> = {
  whatsapp: "WhatsApp", whatsapp_sem_resposta: "WhatsApp sem resposta", direct_sem_resposta: "Direct sem resposta", comentario: "Comentário no Instagram", mensagem: "Mensagem", mensagem_automatica: "Mensagem automática", ligacao: "Ligação",
  anotacao: "Anotação", followup: "Follow-up", reuniao: "Reunião", reuniao_agendada: "Reunião combinada",
  reuniao_marcada: "Reunião marcada", reuniao_pendente: "Reunião (falta confirmar)", reuniao_cancelada: "Reunião cancelada",
  pre_contato: "Pré-contato pelo site", projeto_enviado: "Projeto pelo portal", primeiro_contato: "Primeiro contato",
  resposta: "Resposta", direct: "Direct", email_resposta: "Resposta de e-mail",
  email_aberto: "Abriu e-mail", email_clicado: "Clicou no e-mail",
  saiu_da_lista: "Saiu da lista", email_mensal: "Pediu 1 e-mail por mês", email_ficou: "Ficou na lista", email_spam: "Marcou como spam",
  email_devolvido: "E-mail não chega", email_util: "Achou o e-mail útil", email_nao_util: "E-mail não foi útil", venda: "Projeto com cupom", virou_parceiro: "Virou parceiro(a)",
  mostruario_enviado: "Mostruário enviado", mostruario_recebido: "Mostruário recebido", especificou: "Especificou",
  projeto_adicionado: "Projeto adicionado", encontro: "Encontro", responsavel: "Responsável", sistema: "Sistema",
};

const MANAUS = 4 * 3_600_000;
function data(s: string | null | undefined): string {
  if (!s) return "";
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t - MANAUS);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

/** Texto que a planilha leria como fórmula vira texto (apóstrofo na frente). */
export function seguro(v: unknown): string {
  const s = String(v ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return /^[=@]/.test(s) || /^[+-][^\d\s(]/.test(s) ? `'${s}` : s;
}

export function linhasPlanilha(lista: LinhaPlanilha[], reps: Map<string, string>, agora: Date, dias = DIAS_PADRAO): string[][] {
  const cab = ["Ref", "Nome", "Profissão", "Escritório", "Instagram", "WhatsApp", "E-mail", "Aniversário", "Cupom", "Responsável",
    "Último contato", "Dias sem contato", "Como foi", "Último sinal", "O que fez", "Situação", "Sugestão"];
  const linhas = ordenar(lista, agora, dias).map((a) => {
    const s = a.situacao ?? situacao(a, agora, dias);
    return [
      a.ref ?? "", a.nome, a.profissao ?? "", a.escritorio ?? "", [a.instagram, ...(a.instagrams ?? [])].filter(Boolean).map((h) => `@${h}`).join(" / "), a.whatsapp ?? "", a.email ?? "",
      a.aniversario_dia && a.aniversario_mes ? `${String(a.aniversario_dia).padStart(2, "0")}/${String(a.aniversario_mes).padStart(2, "0")}` : "",
      a.cupom ?? "", a.sales_rep_id ? reps.get(a.sales_rep_id) ?? "" : "",
      data(a.ultimo_contato_em), s.diasSemContato === null ? "" : String(s.diasSemContato),
      a.ultimo_contato_tipo ? TIPO_ROTULO[a.ultimo_contato_tipo] ?? a.ultimo_contato_tipo : "",
      data(a.ultimo_sinal_em), a.ultimo_sinal_resumo ?? "", s.titulo, s.sugestao,
    ].map(seguro);
  });
  return [cab, ...linhas];
}

const csvCelula = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function paraCsv(tabela: string[][]): string {
  return tabela.map((l) => l.map(csvCelula).join(",")).join("\n") + "\n";
}
