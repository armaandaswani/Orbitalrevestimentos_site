import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { isMissingColumn } from "@/lib/db-compat";
import {
  ACOMPANHA_ACEITOS, CAMPOS_NOVOS, CIDADES, ESCRITORIO_MAX, ORIGEM_EMAIL, ORIGEM_INSTAGRAM, PROJETO_ARQ, CONHECE, ESPERA, ESPERA_DETALHE_MAX, MAX_ESPERA, PERFIS, PRAZOS, VALORIZA, VALORIZA_LEGADO,
  VISITA_DIAS, VISITA_DIA_TANTO, VISITA_LOCAL, VISITA_LOCAL_MAX, VISITA_PERIODO,
  areaTexto, detalheEspera, nomeProduto, numero, pendenciasContato, rotuloValoriza, rotulosEspera, visitaLinha,
  type ProdutoContato, type RespostasContato,
} from "@/lib/contato";
import { normalizarCupom } from "@/lib/cupom-indicacao";
import { confere, deB64url, normalizaEmail } from "@/lib/emails-arquitetos/links.ts";

/**
 * POST /api/contato — registra um envio do pré-contato.
 *
 * O formulário abre o WhatsApp na hora e chama esta rota em paralelo
 * (keepalive): o cliente nunca espera o banco. O envio vira uma linha em
 * site_contatos (tela "Contatos do site" + Excel). O pré-contato não pede mais
 * o WhatsApp do cliente — a conversa já traz o número —, então o lead no CRM
 * nasce da própria conversa no WhatsApp, não daqui.
 */

/** Texto de uma linha, sem caracteres de controle (o Postgres recusa \0), no limite. */
function limpo(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max) : "";
}

function rotulo(lista: ReadonlyArray<{ value: string; label: string }>, v?: string): string {
  return lista.find((o) => o.value === v)?.label ?? "";
}

/** Junta pedaços de texto não vazios com "; " (null se não sobrar nada). */
function juntar(...partes: unknown[]): string | null {
  const t = partes.filter((p) => typeof p === "string" && p).join("; ");
  return t || null;
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as
    | { respostas?: RespostasContato; produtos?: ProdutoContato[]; pagina?: string; website?: string; a?: string; k?: string }
    | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  // Campo-isca: só robô preenche. Responde sucesso e não grava.
  if (limpo(body.website, 200)) return NextResponse.json({ ok: true });

  const raw = (body.respostas && typeof body.respostas === "object" ? body.respostas : {}) as RespostasContato;
  // "espera" chega como lista de valores; qualquer outra forma é inválida.
  const esperaBruta: unknown = raw.espera;
  if (esperaBruta != null && !Array.isArray(esperaBruta)) {
    return NextResponse.json({ error: "Opção inválida." }, { status: 400 });
  }
  const espera = [...new Set((Array.isArray(esperaBruta) ? esperaBruta : []).slice(0, 20).map((v) => limpo(v, 40)).filter(Boolean))];

  const r: RespostasContato = {
    conhece: limpo(raw.conhece, 10),
    perfil: limpo(raw.perfil, 20),
    acompanha: limpo(raw.acompanha, 20),
    projeto: limpo(raw.projeto, 20),
    escritorio: limpo(raw.escritorio, ESCRITORIO_MAX),
    origem: [ORIGEM_EMAIL, ORIGEM_INSTAGRAM].find((o) => o === limpo(raw.origem, 10)),
    valoriza: limpo(raw.valoriza, 40),
    espera,
    esperaDetalhe: limpo(raw.esperaDetalhe, ESPERA_DETALHE_MAX),
    prazo: limpo(raw.prazo, 30),
    nome: limpo(raw.nome, 80),
    largura: limpo(raw.largura, 10),
    altura: limpo(raw.altura, 10),
    cidade: limpo(raw.cidade, 20),
    cidadeOutra: limpo(raw.cidadeOutra, 60),
    areasDetalhe: Array.isArray(raw.areasDetalhe) ? raw.areasDetalhe.map((a) => limpo(a, 80)).filter(Boolean).slice(0, 10) : [],
    // Visita das amostras: só preferência; valor desconhecido é descartado, não recusa o envio.
    visitaLocal: VISITA_LOCAL.find((o) => o.value === limpo(raw.visitaLocal, 20))?.value,
    visitaLocalDetalhe: limpo(raw.visitaLocalDetalhe, VISITA_LOCAL_MAX),
    visitaDias: Array.isArray(raw.visitaDias)
      ? (raw.visitaDias as unknown[]).includes(VISITA_DIA_TANTO)
        ? [VISITA_DIA_TANTO]
        : VISITA_DIAS.map((d) => d.value).filter((d) => (raw.visitaDias as unknown[]).includes(d))
      : [],
    visitaPeriodo: VISITA_PERIODO.find((o) => o.value === limpo(raw.visitaPeriodo, 10))?.value,
  };
  const cupom = normalizarCupom(raw.cupom);
  // Conhece / espera são exigidos pelo formulário, mas uma aba aberta antes da
  // troca (out/2026) ainda manda sem eles: o servidor aceita.
  if (pendenciasContato(r).some((c) => !CAMPOS_NOVOS.includes(c))) {
    return NextResponse.json({ error: "Preencha perfil, o que valoriza, quando e cidade." }, { status: 400 });
  }
  if (
    // Presença: pendenciasContato (cada perfil tem as suas). Aqui, só o valor.
    !PERFIS.some((o) => o.value === r.perfil) ||
    (!!r.valoriza && !(VALORIZA.some((o) => o.value === r.valoriza) || VALORIZA_LEGADO.some((o) => o.value === r.valoriza))) ||
    (!!r.prazo && !PRAZOS.some((o) => o.value === r.prazo)) ||
    (!!r.cidade && !CIDADES.some((o) => o.value === r.cidade)) ||
    (!!r.projeto && !PROJETO_ARQ.some((o) => o.value === r.projeto)) ||
    (!!r.conhece && !CONHECE.some((o) => o.value === r.conhece)) ||
    (!!r.acompanha && !ACOMPANHA_ACEITOS.some((o) => o.value === r.acompanha)) ||
    espera.length > MAX_ESPERA ||
    espera.some((v) => !ESPERA.some((o) => o.value === v))
  ) {
    return NextResponse.json({ error: "Opção inválida." }, { status: 400 });
  }

  const produtos = (Array.isArray(body.produtos) ? body.produtos : [])
    .slice(0, 10)
    .map((p) => ({ code: limpo(p?.code, 40), name: limpo(p?.name, 80), linha: limpo(p?.linha, 30) }));
  const produtosTxt = produtos.map(nomeProduto).filter(Boolean).join("; ");
  const cidade = r.cidade === "outra" ? r.cidadeOutra! : rotulo(CIDADES, r.cidade);
  const area = areaTexto(r);
  const esperaRotulos = rotulosEspera(espera);
  const detalhe = detalheEspera(r);
  const conhecePfb = r.conhece === "sim" ? true : r.conhece === "nao" ? false : null;
  // Só proprietário responde; arquiteto que trocou de perfil não leva a resposta.
  const temArquiteto = r.perfil === "proprietario" ? rotulo(ACOMPANHA_ACEITOS, r.acompanha) : "";
  // Arquiteto: tem projeto agora vai na coluna do quando ("Projeto agora: …").
  const projetoArq = r.perfil === "arquiteto" ? rotulo(PROJETO_ARQ, r.projeto) : "";
  // Veio do e-mail: o e-mail só entra se o link assinado conferir.
  const segredo = process.env.CRON_SECRET;
  const eLink = deB64url(limpo(body.a, 200));
  const emailArq = segredo && eLink && confere(segredo, limpo(body.k, 60), "amostras", normalizaEmail(eLink)) ? normalizaEmail(eLink) : "";

  const db = supabaseAdmin();
  let linha: Record<string, unknown> = {
    name: r.nome || null,
    phone: null,
    perfil: r.perfil,
    valoriza: rotuloValoriza(r.valoriza) || null,
    prazo: rotulo(PRAZOS, r.prazo) || (projetoArq ? `Projeto agora: ${projetoArq}` : null),
    largura_m: numero(r.largura),
    altura_m: numero(r.altura),
    areas_detalhe: juntar(
      r.areasDetalhe?.length ? r.areasDetalhe.join("; ") : "",
      cupom ? `Indicação de parceiro: cupom ${cupom}` : "",
      r.perfil === "arquiteto" && r.escritorio ? `Escritório: ${r.escritorio}` : "",
      r.origem === ORIGEM_EMAIL ? `Pediu amostras pelo e-mail${emailArq ? ` (${emailArq})` : ""}` : "",
      r.origem === ORIGEM_EMAIL ? visitaLinha(r) : "",
    ),
    cidade: cidade || "",
    produtos: produtosTxt || null,
    pagina: limpo(body.pagina, 120) || null,
    // Migração 074.
    conhece_pfb: conhecePfb,
    espera: esperaRotulos.length ? esperaRotulos : null,
    espera_detalhe: detalhe || null,
    // Migração 094.
    tem_arquiteto: temArquiteto || null,
  };
  let { error } = await db.from("site_contatos").insert(linha);
  if (error && isMissingColumn(error)) {
    // Migração 094 ainda não rodou: a resposta do arquiteto vai no campo de
    // áreas, e as colunas da 074 continuam valendo.
    const sem094: Record<string, unknown> = { ...linha };
    delete sem094.tem_arquiteto;
    if (temArquiteto) sem094.areas_detalhe = juntar(sem094.areas_detalhe, `Arquiteto ou profissional: ${temArquiteto}`);
    linha = sem094;
    ({ error } = await db.from("site_contatos").insert(linha));
  }
  if (error && isMissingColumn(error)) {
    // Migração 074 ainda não rodou: as respostas novas vão no campo de áreas
    // para não perder o envio.
    const sem074: Record<string, unknown> = { ...linha };
    delete sem074.conhece_pfb;
    delete sem074.espera;
    delete sem074.espera_detalhe;
    sem074.areas_detalhe = juntar(
      sem074.areas_detalhe,
      conhecePfb === null ? "" : `Conhece o PFB: ${conhecePfb ? "Sim" : "Não"}`,
      esperaRotulos.length ? `Espera: ${esperaRotulos.join(", ")}` : "",
      detalhe && `Problema: ${detalhe}`,
    );
    ({ error } = await db.from("site_contatos").insert(sem074));
    if (error && isMissingColumn(error)) {
      // Nem a 071 rodou: o que valoriza e o prazo também vão no campo de áreas
      // (e a coluna de telefone ainda exige valor).
      const sem071: Record<string, unknown> = { ...sem074 };
      delete sem071.valoriza;
      delete sem071.prazo;
      ({ error } = await db.from("site_contatos").insert({
        ...sem071,
        phone: "",
        etapa: "ideacao",
        areas_detalhe: juntar(sem074.areas_detalhe, `Valoriza: ${linha.valoriza}`, `Quando: ${linha.prazo}`, area && `Área: ${area}`),
      }));
    }
  }
  if (error) {
    if (isMissingTable(error)) console.error("[contato] tabela site_contatos ausente — rodar a migration 059");
    else console.error("[contato]", error.message);
  }

  return NextResponse.json({ ok: true });
}
