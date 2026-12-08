/**
 * O caminho de telas da página /sair (dono, 08/12/2026: "cada resposta decide
 * a próxima pergunta"). Puro, para testar com `node --test`.
 *
 *   conhecia ─ sim/ouviu ─ como ─ painel ─┬ especificou ─ resultado ─┐
 *             (ou ainda sem resposta)     ├ ainda não ── painel_so ──┤
 *                                         └ viu aplicado / fotos ────┤
 *            └ não ─ prazer ─ faz_sentido ───────────────────────────┤
 *                                                                    motivos ─ (e-mails demais) mensal ─ recado
 *
 * Pergunta ainda sem resposta segue o ramo mais curto: o caminho só cresce
 * quando uma resposta acrescenta uma tela.
 */
import { MOTIVO_DEMAIS, VIU_AINDA_NAO, VIU_ESPECIFICOU, RESPOSTAS_VAZIAS, type RespostasSaida } from "./saida.ts";

export type Passo = "conhecia" | "como" | "painel" | "resultado" | "painel_so" | "prazer" | "faz_sentido" | "motivos" | "mensal" | "recado";
export type Fim = "saiu" | "mensal" | "ficou";

/** As telas do caminho de quem deu estas respostas, na ordem. */
export function caminho(r: RespostasSaida): Passo[] {
  const p: Passo[] = ["conhecia"];
  if (r.conhecia === "nao") p.push("prazer", "faz_sentido");
  else {
    p.push("como", "painel");
    if (r.viu_painel === VIU_ESPECIFICOU) p.push("resultado");
    else if (r.viu_painel === VIU_AINDA_NAO) p.push("painel_so");
  }
  p.push("motivos");
  if (r.motivos.includes(MOTIVO_DEMAIS)) p.push("mensal");
  p.push("recado");
  return p;
}

/** As respostas que cada tela guarda. */
const CAMPOS: Record<Passo, (keyof RespostasSaida)[]> = {
  conhecia: ["conhecia"],
  como: ["como_conheceu", "como_detalhe"],
  painel: ["viu_painel"],
  resultado: ["resultado", "resultado_detalhe"],
  painel_so: [],
  prazer: [],
  faz_sentido: ["interesse"],
  motivos: ["motivos", "motivo_outro"],
  mensal: [],
  recado: ["recado"],
};

/** A tela seguinte no caminho (null = a última). */
export function proximoPasso(r: RespostasSaida, atual: Passo): Passo | null {
  const c = caminho(r);
  const k = c.indexOf(atual);
  return k >= 0 && k + 1 < c.length ? c[k + 1] : null;
}

/** A tela anterior no caminho feito (null = volta para a abertura). */
export function passoAnterior(r: RespostasSaida, atual: Passo): Passo | null {
  const k = caminho(r).indexOf(atual);
  return k > 0 ? caminho(r)[k - 1] : null;
}

/**
 * Barra de progresso na tela `atual`: posição e total do caminho contados só
 * com as respostas das telas ANTERIORES (o que se marca na própria tela, como
 * "e-mails demais", só pesa ao seguir). Assim a barra nunca anda para trás
 * ao avançar: cada tela acrescenta no máximo uma tela ao caminho.
 * 25% na 1ª pergunta e 92% na última, como na maquete; o "Pronto" fecha em 100%.
 */
export function progresso(r: RespostasSaida, atual: Passo): { passo: number; total: number; fracao: number } {
  const c = caminho(r);
  const i = Math.max(0, c.indexOf(atual));
  const antes: RespostasSaida = { ...r };
  for (const p of c.slice(i)) for (const campo of CAMPOS[p]) (antes as unknown as Record<string, unknown>)[campo] = RESPOSTAS_VAZIAS[campo];
  const total = caminho(antes).length;
  return { passo: i + 1, total, fracao: 0.25 + (0.67 * i) / Math.max(1, total - 1) };
}

/** Uma tela da prévia (?previa=1&tela=…): as respostas de exemplo e onde abre. */
export interface TelaPrevia {
  r: Partial<RespostasSaida>;
  passo?: Passo;
  fim?: Fim;
}

/**
 * Telas da prévia (só fora de produção). As chaves antigas continuam valendo
 * (1, 2, 3a, 3b, 4, 5, 6, 7, 7b, ficou); "1" e qualquer outra = abertura.
 */
export const TELAS_PREVIA: Record<string, TelaPrevia> = {
  "2": { r: {}, passo: "conhecia" },
  como: { r: { conhecia: "sim" }, passo: "como" },
  "como-ouviu": { r: { conhecia: "ouviu" }, passo: "como" },
  "3a": { r: { conhecia: "sim", como_conheceu: "instagram" }, passo: "painel" },
  resultado: { r: { conhecia: "sim", como_conheceu: "instagram", viu_painel: "especificou" }, passo: "resultado" },
  "painel-so": { r: { conhecia: "ouviu", como_conheceu: "instagram", viu_painel: "nao" }, passo: "painel_so" },
  "3b": { r: { conhecia: "nao" }, passo: "prazer" },
  "faz-sentido": { r: { conhecia: "nao" }, passo: "faz_sentido" },
  "4": { r: { conhecia: "sim", como_conheceu: "instagram", viu_painel: "viu_aplicado" }, passo: "motivos" },
  "5": { r: { conhecia: "sim", como_conheceu: "instagram", viu_painel: "viu_aplicado", motivos: [MOTIVO_DEMAIS] }, passo: "mensal" },
  "6": { r: { conhecia: "sim", como_conheceu: "instagram", viu_painel: "viu_aplicado", motivos: ["assunto"] }, passo: "recado" },
  "7": { r: { conhecia: "sim" }, fim: "saiu" },
  "7-consultor": { r: { conhecia: "nao", interesse: "sim", motivos: ["assunto"] }, fim: "saiu" },
  "7-redes": { r: { conhecia: "sim", motivos: ["prefere_redes"] }, fim: "saiu" },
  "7-problema": { r: { conhecia: "sim", como_conheceu: "indicacao", viu_painel: "especificou", resultado: "problema", resultado_detalhe: "Uma placa descolou na quina." }, fim: "saiu" },
  "7b": { r: {}, fim: "mensal" },
  "7b-consultor": { r: { conhecia: "nao", interesse: "sim", motivos: [MOTIVO_DEMAIS] }, fim: "mensal" },
  ficou: { r: {}, fim: "ficou" },
};
