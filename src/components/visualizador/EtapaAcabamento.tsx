"use client";

// Acabamento, uma área por vez. No alto, numa linha só, o nome da área ("1 de
// 2"), o onde aplicar em texto miúdo e o botão "Onde e ajustes" (uma folha com
// a descrição, o que manter igual, o tipo de superfície, as medidas e "Editar
// as áreas"). O resto da etapa é a escolha do material: o produto (PFB Prime,
// PFB Luxury, TechStone) num seletor de três partes, os filtros do produto
// (linhas do Prime, tamanhos da TechStone) e a grade de amostras, que mostra
// muitos modelos de uma vez e cresce para baixo com a página (nunca de lado).
// A faixa da foto e a barra de ação mostram o modelo escolhido. Só
// apresentação: escolher, descrever e ajustar chamam o wizard.
import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { VizProduct, Zone } from "../VisualizadorWizard";
import CartaoAcabamento from "./CartaoAcabamento";
import Miniatura, { urlMiniatura } from "./Miniatura";
import { FAMILIAS, familiaDoId, type FamiliaAcabamento } from "@/lib/acabamentos-simulador";
import Folha from "./Folha";
import SurfaceCanvas from "./SurfaceCanvas";
import { useProporcao } from "./EditorMarcacao";
import { LINE_ORDER, VIZ_SPACES } from "./fluxo";

type Analise = "idle" | "loading" | "done" | "error";

const ROTULO = "block text-[11px] font-bold uppercase tracking-[0.14em] text-[#5b5f66]";
const CAMPO =
  "min-h-11 w-full rounded-sm border border-[#dfe2e6] bg-white px-3 py-2.5 text-[15px] text-[#0B1F45] placeholder:text-[#8c9098] focus:border-[#0B1F45] focus:outline-none";
const LINK =
  "inline-flex min-h-11 min-w-11 items-center text-[13px] font-semibold text-[#0B1F45] underline decoration-[#0B1F45]/25 underline-offset-4 hover:text-[#2347A0] hover:decoration-[#2347A0]/40";
const BOTAO_FOLHA =
  "mt-6 inline-flex min-h-12 w-full items-center justify-center bg-[#0B1F45] px-6 text-xs font-bold uppercase tracking-[0.12em] text-white hover:bg-[#2347A0]";

/** Modelo escolhido na área atual, como a faixa da foto e a barra mostram. */
export type Escolhido = { nome: string; textura: string; plana: boolean };

const higienizarMedida =(v: string) => v.replace(/[^0-9.,]/g, "").replace(",", ".");

const nada = () => {};

// ── Foto do Acabamento ────────────────────────────────────────────────────────

type Ponto = { x: number; y: number };

const centroDaCaixa = (xs: number[], ys: number[]): Ponto => ({
  x: (Math.min(...xs) + Math.max(...xs)) / 2,
  y: (Math.min(...ys) + Math.max(...ys)) / 2,
});

/** Centro da área (0..1) pelo polígono, pela caixa ou pelos cantos; null se só houver máscara. */
function centroDireto(z: Zone): Ponto | null {
  if (z.polygon && z.polygon.length >= 3) return centroDaCaixa(z.polygon.map((p) => p[0]), z.polygon.map((p) => p[1]));
  if (z.rect) return { x: z.rect.x + z.rect.w / 2, y: z.rect.y + z.rect.h / 2 };
  if (z.quad) return centroDaCaixa(z.quad.map((p) => p[0]), z.quad.map((p) => p[1]));
  return null;
}

// Centro da máscara (caixa dos pixels visíveis), lido uma vez por URL. O
// resultado fica guardado também de forma síncrona (as últimas 24 máscaras),
// para a faixa enquadrar na hora ao voltar para uma área já vista.
const centrosResolvidos = new Map<string, Ponto | null>();
const centrosPendentes = new Map<string, Promise<Ponto | null>>();
const LIMITE_CENTROS = 24;
function guardarCentro(url: string, c: Ponto | null) {
  centrosResolvidos.delete(url);
  centrosResolvidos.set(url, c);
  while (centrosResolvidos.size > LIMITE_CENTROS) {
    const maisAntigo = centrosResolvidos.keys().next().value;
    if (maisAntigo === undefined) break;
    centrosResolvidos.delete(maisAntigo);
  }
}
function centroDaMascara(url: string): Promise<Ponto | null> {
  let p = centrosPendentes.get(url);
  if (!p) {
    p = new Promise<Ponto | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = 96;
          const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          const ctx = c.getContext("2d");
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0, w, h);
          const d = ctx.getImageData(0, 0, w, h).data;
          let x0 = w, y0 = h, x1 = -1, y1 = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          resolve(x1 < 0 ? null : { x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h });
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    }).then((c) => {
      guardarCentro(url, c);
      centrosPendentes.delete(url);
      return c;
    });
    centrosPendentes.set(url, p);
  }
  return p;
}

function useCentroDaArea(z: Zone | undefined): Ponto {
  const direto = z ? centroDireto(z) : null;
  const url = !direto && z?.maskUrl ? z.maskUrl : null;
  const [mascara, setMascara] = useState<{ url: string; c: Ponto | null } | null>(null);
  const guardado = url && centrosResolvidos.has(url) ? centrosResolvidos.get(url) ?? null : undefined;
  useEffect(() => {
    if (!url || centrosResolvidos.has(url)) return;
    let vivo = true;
    void centroDaMascara(url).then((c) => { if (vivo) setMascara({ url, c }); });
    return () => { vivo = false; };
  }, [url]);
  const daMascara = guardado !== undefined ? guardado : url && mascara?.url === url ? mascara.c : null;
  return direto ?? daMascara ?? { x: 0.5, y: 0.5 };
}

const consultaComputador = "(min-width: 1024px)";
function assinarLargura(aviso: () => void) {
  const mq = window.matchMedia(consultaComputador);
  mq.addEventListener("change", aviso);
  return () => mq.removeEventListener("change", aviso);
}
/** Layout de computador (duas colunas, ≥ 1024 px); falso no servidor. */
function useLarguraComputador(): boolean {
  return useSyncExternalStore(assinarLargura, () => window.matchMedia(consultaComputador).matches, () => false);
}

/**
 * A foto do Acabamento, parada (interativo={false}). No computador, inteira na
 * coluna da esquerda, com as áreas e os nomes. No celular, uma faixa da largura
 * do conteúdo e altura fixa, recortada como object-fit: cover e centrada na
 * área atual: a foto com as áreas (SurfaceCanvas na proporção certa, então as
 * máscaras continuam alinhadas) é escalada e deslocada só com transform. Na
 * faixa só a área atual tem cor cheia, as outras ficam quase apagadas e não há
 * rótulos (o nome está no título logo abaixo). Na troca de área a foto desliza
 * até a nova (instantâneo com movimento reduzido).
 */
export function FotoAcabamento({ photoData, zones, rotulos, zonaAtualId, escolhido = null }: {
  photoData: string; zones: Zone[]; rotulos: string[]; zonaAtualId: string | null;
  /** Modelo escolhido na área atual: prévia da textura no recorte e o selo com o nome. */
  escolhido?: Escolhido | null;
}) {
  const computador = useLarguraComputador();
  const textura = escolhido?.plana ? urlMiniatura(escolhido.textura, 384) : null;
  return computador
    ? <FotoInteira photoData={photoData} zones={zones} rotulos={rotulos} zonaAtualId={zonaAtualId} textura={textura} escolhido={escolhido} />
    : <FaixaFoto photoData={photoData} zones={zones} zonaAtualId={zonaAtualId} textura={textura} escolhido={escolhido} />;
}

/** Selo no canto da foto com o modelo escolhido; entra de novo a cada troca. */
function SeloEscolhido({ escolhido }: { escolhido: Escolhido }) {
  return (
    <span
      key={escolhido.nome}
      data-viz-selo-escolhido
      className="viz-escolha-chip pointer-events-none absolute bottom-2 left-2 z-[3] flex max-w-[calc(100%-1rem)] items-center gap-2 rounded-full bg-white/92 py-1 pl-1 pr-3 text-[12px] font-semibold text-[#0B1F45] shadow-[0_4px_14px_-6px_rgba(11,31,69,0.45)]"
    >
      <span className="relative block h-6 w-6 shrink-0 overflow-hidden rounded-full bg-[#eef0f2]">
        <Miniatura src={escolhido.textura} zoom={!escolhido.plana} prioridade />
      </span>
      <span className="min-w-0 truncate">{escolhido.nome}</span>
    </span>
  );
}

function FotoInteira({ photoData, zones, rotulos, zonaAtualId, textura, escolhido }: {
  photoData: string; zones: Zone[]; rotulos: string[]; zonaAtualId: string | null;
  textura: string | null; escolhido: Escolhido | null;
}) {
  const proporcao = useProporcao(photoData);
  return (
    <div
      className="viz-acab-foto relative mx-auto overflow-hidden"
      style={proporcao ? { width: `min(100%, calc(var(--viz-foto-h) * ${proporcao}))` } : { maxHeight: "var(--viz-foto-h)" }}
    >
      <SurfaceCanvas
        interativo={false}
        photoData={photoData} zones={zones} rotulos={rotulos} activeZoneId={zonaAtualId} setActiveZoneId={nada}
        mode="tap" onTapPhoto={nada} onDrawRect={nada} updateZone={nada}
        retargeting={false} onConfirmQuad={nada} texturaAtual={textura}
      />
      {escolhido && <SeloEscolhido escolhido={escolhido} />}
    </div>
  );
}

function FaixaFoto({ photoData, zones, zonaAtualId, textura, escolhido }: {
  photoData: string; zones: Zone[]; zonaAtualId: string | null; textura: string | null; escolhido: Escolhido | null;
}) {
  const proporcao = useProporcao(photoData);
  const centro = useCentroDaArea(zones.find((z) => z.id === zonaAtualId));
  const moldura = useRef<HTMLDivElement | null>(null);
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = moldura.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const posicionada = !!tam && !!proporcao && tam.w > 0 && tam.h > 0;
  let estilo: React.CSSProperties = { width: "100%" };
  if (posicionada) {
    // Cobre a faixa (escala mínima 1) e põe o centro da área no meio, sem sair da foto.
    const altNatural = tam.w / proporcao;
    const s = Math.max(1, tam.h / altNatural);
    const larg = tam.w * s;
    const alt = altNatural * s;
    const tx = Math.min(0, Math.max(tam.w - larg, tam.w / 2 - centro.x * larg));
    const ty = Math.min(0, Math.max(tam.h - alt, tam.h / 2 - centro.y * alt));
    estilo = { width: tam.w, transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${s.toFixed(4)})` };
  }
  // A transição só liga depois do primeiro enquadramento: a foto não "voa" ao aparecer.
  useEffect(() => {
    if (!posicionada) return;
    const el = moldura.current;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => el?.setAttribute("data-animar", "")); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [posicionada]);

  return (
    <div ref={moldura} data-viz-faixa className="viz-acab-faixa relative overflow-hidden rounded-sm bg-[#11151b]">
      <div className="viz-faixa-mov absolute left-0 top-0 origin-top-left" style={estilo}>
        <SurfaceCanvas
          interativo={false}
          destaque="atual"
          photoData={photoData} zones={zones} activeZoneId={zonaAtualId} setActiveZoneId={nada}
          mode="tap" onTapPhoto={nada} onDrawRect={nada} updateZone={nada}
          retargeting={false} onConfirmQuad={nada} texturaAtual={textura}
        />
      </div>
      {escolhido && <SeloEscolhido escolhido={escolhido} />}
    </div>
  );
}

/** Acabamento sem nenhuma área (todas removidas no editor): aviso, nunca tela em branco. */
export function AcabamentoSemAreas({ onEditarAreas }: { onEditarAreas: () => void }) {
  return (
    <div data-viz-acabamento className="py-2">
      <h2 className="font-serif text-xl leading-tight text-[#0B1F45]">Nenhuma área marcada</h2>
      <p className="mt-1 text-sm text-[#5b5f66]">Marque pelo menos uma parede, teto ou móvel para escolher o acabamento.</p>
      <button type="button" onClick={onEditarAreas} className={`${LINK} mt-1`}>Marcar as áreas</button>
    </div>
  );
}

/** Filtro da grade: "todos" ou o valor (linha do Prime, formato da TechStone). */
type Filtro = { valor: string; rotulo: string };
const TODOS = "todos";
const ROTULO_FORMATO: Record<string, string> = { "1200x600": "1200 × 600", "2400x1200": "2400 × 1200" };

/** Recado sob o seletor, para os produtos que ainda vão chegar (um emoji só, no Luxury). */
const RECADO: Partial<Record<FamiliaAcabamento, string>> = {
  luxury: "Você já pode ver na sua parede ✨",
  techstone: "Você já pode ver na sua parede.",
};

export default function EtapaAcabamento({
  zona, rotulo, indice, total, produtos, carregando, analise, erroAnalise, onTentarDeNovo, depurar, projecao = false,
  onEscolher, onAtualizar, keepText, setKeepText, onEditarAreas, abrirOnde = false, onOndeFechada,
}: {
  zona: Zone;
  /** Nome da área para o cliente (Parede 1…); sem ele, o label da zona. */
  rotulo?: string;
  indice: number;
  total: number;
  /** PFB Prime (do banco) e os modelos do PFB Luxury e da TechStone. */
  produtos: VizProduct[];
  /** O PFB Prime ainda está chegando de /api/products. */
  carregando: boolean;
  analise: Analise;
  /** Mensagem do erro da análise, mostrada com "Tentar de novo". */
  erroAnalise?: string;
  onTentarDeNovo?: () => void;
  depurar: boolean;
  /** Projeção pelos 4 cantos ligada no render (só aí os cantos valem para o cliente). */
  projecao?: boolean;
  onEscolher: (productId: string) => void;
  onAtualizar: (patch: Partial<Zone>) => void;
  keepText: string;
  setKeepText: (v: string) => void;
  onEditarAreas: () => void;
  /** Abrir a folha Onde e ajustes ao montar (vindo do aviso "Falta dizer onde aplicar…"). */
  abrirOnde?: boolean;
  /** A folha fechou (o pedido de abrir já foi atendido). */
  onOndeFechada?: () => void;
}) {
  const nome = rotulo || zona.label;
  const idBase = useId();
  const escolhidoId = zona.productChosen ? zona.productId : null;
  const produtoAtual = produtos.find((p) => p.id === zona.productId) ?? null;

  // Produto: abre no do modelo já escolhido nesta área (a etapa remonta a cada
  // área), senão no PFB Prime.
  const [familia, setFamilia] = useState<FamiliaAcabamento>(() => familiaDoId(escolhidoId));
  const [filtro, setFiltro] = useState<string>(TODOS);
  const daFamilia = useMemo(() => produtos.filter((p) => (p.familia ?? "prime") === familia), [produtos, familia]);

  // Filtros só quando separam alguma coisa: as linhas do Prime (na ordem de
  // LINE_ORDER) e os tamanhos da TechStone. O Luxury tem uma medida só.
  const filtros = useMemo<Filtro[]>(() => {
    if (familia === "prime") {
      const linhas = LINE_ORDER.filter((l) => daFamilia.some((p) => p.linha === l)).map((l) => ({ valor: l, rotulo: l }));
      return linhas.length > 1 ? [{ valor: TODOS, rotulo: "Todos" }, ...linhas] : [];
    }
    if (familia === "techstone") {
      const formatos = [...new Set(daFamilia.map((p) => p.formato).filter((f): f is string => !!f))];
      return formatos.length > 1 ? [{ valor: TODOS, rotulo: "Todos" }, ...formatos.map((f) => ({ valor: f, rotulo: ROTULO_FORMATO[f] ?? f }))] : [];
    }
    return [];
  }, [familia, daFamilia]);
  const filtroAtual = filtros.some((f) => f.valor === filtro) ? filtro : TODOS;
  const lista = filtroAtual === TODOS
    ? daFamilia
    : daFamilia.filter((p) => (familia === "techstone" ? p.formato : p.linha) === filtroAtual);

  const trocarFamilia = (f: FamiliaAcabamento) => {
    setFamilia(f);
    setFiltro(TODOS);
  };
  const abasRef = useRef<Array<HTMLButtonElement | null>>([]);
  const teclaAba = (e: React.KeyboardEvent, i: number) => {
    const n = FAMILIAS.length;
    const alvo = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (alvo < 0) return;
    e.preventDefault();
    trocarFamilia(FAMILIAS[alvo].id);
    abasRef.current[alvo]?.focus();
  };
  const indiceFamilia = FAMILIAS.findIndex((f) => f.id === familia);
  const aviso = FAMILIAS[indiceFamilia]?.aviso ?? null;

  // Anúncio da escolha para leitor de tela (a moldura e o selo são visuais).
  const escolhido = escolhidoId ? produtos.find((p) => p.id === escolhidoId) ?? null : null;

  const [folha, setFolha] = useState(abrirOnde);
  // Aberta pela linha "Falta dizer onde aplicar…", a folha não tem quem a abriu
  // nesta tela (a linha some ao trocar de área): ao fechar, o foco vai para o
  // título da área. O efeito roda depois da limpeza da Folha.
  const tituloRef = useRef<HTMLHeadingElement | null>(null);
  const focarTitulo = useRef(false);
  const fecharFolha = () => {
    if (abrirOnde) focarTitulo.current = true;
    setFolha(false);
    onOndeFechada?.();
  };
  useEffect(() => {
    if (folha || !focarTitulo.current) return;
    focarTitulo.current = false;
    tituloRef.current?.focus({ preventScroll: true });
  }, [folha]);
  const lendo = analise === "loading";
  const instrucao = zona.instruction.trim();
  // Refazer os cantos: só quando se aplica (projeção pelos cantos ligada, ou
  // ?debug=1; modelo com textura plana e área com os 4 cantos). Com a projeção
  // desligada os cantos não entram no render, e o cliente não apaga o quad de
  // reserva da detecção. Limpa o quad da área, como o antigo "Redefinir cantos".
  const refazerCantos = (projecao || depurar) && !!produtoAtual?.render_texture_path?.trim() && !!zona.quad;
  const semOnde = !lendo && !instrucao;

  return (
    <div data-viz-acabamento data-erro={analise === "error" ? "" : undefined} className="viz-area">
      {/* Área atual numa linha: nome, "1 de 2" e, miúdo, onde aplicar. As
          saídas secundárias moram na folha "Onde e ajustes". min-h e não
          altura fixa: com fonte grande de acessibilidade a linha cresce. */}
      <div className="flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 ref={tituloRef} tabIndex={-1} className="flex items-baseline font-serif text-lg leading-tight text-[#0B1F45]">
            <span className="min-w-0 truncate">{nome}</span>
            <span className="ml-1.5 shrink-0 whitespace-nowrap font-sans text-[13px] text-[#5b5f66]">· {indice + 1} de {total}</span>
          </h2>
          <p data-viz-onde aria-live="polite" className="mt-0.5 truncate text-[12.5px] leading-4">
            <span className="text-[#5b5f66]">Onde: </span>
            {lendo ? (
              <span className="text-[#0B1F45]">
                <span aria-hidden className="viz-ponto-detectando mr-1.5 inline-block h-1.5 w-1.5 -translate-y-px rounded-full bg-[#2F5FD0] align-middle" />
                Lendo a foto…
              </span>
            ) : instrucao ? (
              <span className="text-[#43474e]">{instrucao}</span>
            ) : (
              <span className="font-semibold text-[#8a5a12]">Descreva onde aplicar</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFolha(true)}
          aria-label={`Onde e ajustes de ${nome}`}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold ${
            semOnde || analise === "error"
              ? "border-[#e8c98f] bg-[#fdf6ea] text-[#8a5a12]"
              : "border-[#dfe2e6] text-[#0B1F45] hover:border-[#0B1F45]"
          }`}
        >
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          Onde e ajustes
        </button>
      </div>

      {depurar && (
        <p data-viz-depurar className="mt-0.5 text-[10px] leading-4 text-[#74777f]">
          {zona.detecting ? "Detectando superfície…"
            : zona.detectFailed ? "Detecção falhou: ajuste manual pelos 4 pontos"
            : (zona.polygon || zona.maskUrl) && zona.detectEngine === "fal" ? "Superfície detectada (SAM2)"
            : (zona.polygon || zona.maskUrl) && zona.detectEngine === "gemini" ? "Contorno aproximado (SAM2 indisponível)"
            : zona.polygon || zona.maskUrl ? "Superfície detectada"
            : zona.manual && zona.rect ? "Área desenhada"
            : "Área descrita em texto"}
          {produtoAtual && (produtoAtual.render_texture_path?.trim() ? " · IA com referência" : " · IA com foto de referência")}
        </p>
      )}

      {analise === "error" && (
        <div className="flex items-center gap-3 text-[13px] text-[#8a5a12]">
          <p className="min-w-0 flex-1 truncate">{erroAnalise || "Não foi possível ler a foto."}</p>
          {onTentarDeNovo && (
            <button type="button" onClick={onTentarDeNovo} className="inline-flex min-h-11 shrink-0 items-center font-semibold underline underline-offset-2">
              Tentar de novo
            </button>
          )}
        </div>
      )}

      {/* Produto: três partes iguais, que cabem em 320 px. O fundo branco
          desliza até a parte escolhida (parado com movimento reduzido). */}
      <div
        role="tablist"
        aria-label="Produto"
        className="viz-segmentos relative mt-3 grid grid-cols-3 rounded-full bg-[#eef0f2] p-1"
        style={{ "--i": indiceFamilia, "--n": FAMILIAS.length } as React.CSSProperties}
      >
        <span aria-hidden className="viz-segmentos-indicador absolute bottom-1 left-1 top-1 rounded-full bg-white shadow-[0_1px_4px_rgba(11,31,69,0.16)]" />
        {FAMILIAS.map((f, i) => {
          const atual = f.id === familia;
          return (
            <button
              key={f.id}
              ref={(el) => { abasRef.current[i] = el; }}
              type="button"
              role="tab"
              id={`${idBase}-produto-${f.id}`}
              aria-selected={atual}
              aria-controls={`${idBase}-modelos`}
              tabIndex={atual ? 0 : -1}
              onClick={() => trocarFamilia(f.id)}
              onKeyDown={(e) => teclaAba(e, i)}
              className={`relative z-[1] min-h-11 min-w-0 truncate rounded-full px-1 text-[13px] ${
                atual ? "font-bold text-[#0B1F45]" : "font-medium text-[#5b5f66] hover:text-[#0B1F45]"
              }`}
            >
              {f.nome}
            </button>
          );
        })}
      </div>

      {/* Disponibilidade (Luxury e TechStone) e filtros do produto. Os filtros
          quebram linha se faltar espaço, nunca vazam de lado. */}
      {aviso && (
        <p data-viz-aviso-produto className="mt-2.5 flex items-start gap-2 text-[13px] leading-5 text-[#43474e]">
          <span aria-hidden className="mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#36A35C]" />
          <span><span className="font-semibold text-[#0B1F45]">{aviso}.</span> {RECADO[familia]}</span>
        </p>
      )}
      {filtros.length > 0 && (
        <div role="group" aria-label={familia === "techstone" ? "Tamanho da placa" : "Linha"} className="mt-1.5 flex flex-wrap gap-x-1.5">
          {filtros.map((f) => {
            const atual = f.valor === filtroAtual;
            return (
              <button
                key={f.valor}
                type="button"
                aria-pressed={atual}
                onClick={() => setFiltro(f.valor)}
                className="group inline-flex min-h-11 items-center"
              >
                <span
                  className={`rounded-full border px-3 py-1.5 text-[12.5px] leading-4 ${
                    atual
                      ? "border-[#0B1F45] bg-[#0B1F45] font-semibold text-white"
                      : "border-[#dfe2e6] text-[#43474e] group-hover:border-[#0B1F45] group-hover:text-[#0B1F45]"
                  }`}
                >
                  {f.rotulo}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Modelos: grade que cresce para baixo (3 colunas no celular, mais no
          tablet e no computador). Só a grade do produto escolhido existe. */}
      <div
        id={`${idBase}-modelos`}
        role="tabpanel"
        aria-labelledby={`${idBase}-produto-${familia}`}
        aria-busy={(familia === "prime" && carregando) || undefined}
        className={filtros.length > 0 || aviso ? "mt-1.5" : "mt-4"}
      >
        {familia === "prime" && carregando ? (
          <div className="viz-grade" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="block">
                <span className="block aspect-square rounded-[6px] bg-[#eef0f2]" />
                <span className="mt-1.5 block h-3.5 w-3/4 rounded-sm bg-[#eef0f2]" />
              </span>
            ))}
          </div>
        ) : lista.length === 0 ? (
          <p className="py-6 text-sm text-[#5b5f66]">
            Não foi possível carregar o PFB Prime agora. Recarregue a página, ou veja o PFB Luxury e a TechStone.
          </p>
        ) : (
          <div key={`${familia}-${filtroAtual}`} data-viz-grade={familia} className="viz-grade viz-grade-entra">
            {lista.map((p, i) => (
              <CartaoAcabamento
                key={p.id}
                produto={p}
                prioridade={i < 6}
                selecionado={escolhidoId === p.id}
                onEscolher={() => onEscolher(p.id)}
              />
            ))}
          </div>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {escolhido ? `Escolhido: ${escolhido.nomeCompleto ?? escolhido.name}` : ""}
      </p>

      <Folha aberta={folha} titulo="Onde e ajustes" onFechar={fecharFolha}>
        <label htmlFor={`${idBase}-onde`} className={ROTULO}>Onde aplicar em {nome}</label>
        <textarea
          id={`${idBase}-onde`}
          value={zona.instruction}
          onChange={(e) => onAtualizar({ instruction: e.target.value })}
          rows={3}
          placeholder="ex: nas paredes cinza ao fundo, atrás do sofá"
          className={`${CAMPO} mt-1.5 resize-none`}
        />
        {lendo && <p className="mt-1.5 text-[13px] text-[#5b5f66]">Lendo a foto… a descrição aparece aqui.</p>}
        {analise === "error" && (
          <p className="mt-1.5 text-[13px] text-[#8a5a12]">
            {erroAnalise || "Não foi possível ler a foto."}{" "}
            {onTentarDeNovo && (
              <button type="button" onClick={onTentarDeNovo} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
                Tentar de novo
              </button>
            )}
          </p>
        )}
        <label htmlFor={`${idBase}-manter`} className={`${ROTULO} mt-5`}>Manter igual</label>
        <textarea
          id={`${idBase}-manter`}
          value={keepText}
          onChange={(e) => setKeepText(e.target.value)}
          rows={2}
          placeholder="ex: os móveis, o piso e a iluminação"
          className={`${CAMPO} mt-1.5 resize-none`}
        />
        <p className="mt-1.5 text-[13px] text-[#5b5f66]">Vale para a foto inteira.</p>

        <label htmlFor={`${idBase}-tipo`} className={`${ROTULO} mt-6`}>Tipo de superfície</label>
        <select
          id={`${idBase}-tipo`}
          value={zona.surface}
          onChange={(e) => onAtualizar({ surface: e.target.value })}
          className={`${CAMPO} mt-1.5`}
        >
          {VIZ_SPACES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          <option value="__custom__">Outro…</option>
        </select>
        {zona.surface === "__custom__" && (
          <input
            aria-label="Nome do local"
            value={zona.customLabel}
            onChange={(e) => onAtualizar({ customLabel: e.target.value })}
            placeholder="ex: parede atrás da TV"
            className={`${CAMPO} mt-2`}
          />
        )}
        <p className={`${ROTULO} mt-5`}>
          Medidas
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <input
            inputMode="decimal"
            aria-label="Largura em metros"
            value={zona.width}
            onChange={(e) => onAtualizar({ width: higienizarMedida(e.target.value) })}
            placeholder="Largura (m)"
            className={CAMPO}
          />
          <input
            inputMode="decimal"
            aria-label="Altura em metros"
            value={zona.height}
            onChange={(e) => onAtualizar({ height: higienizarMedida(e.target.value) })}
            placeholder="Altura (m)"
            className={CAMPO}
          />
        </div>
        {refazerCantos && (
          <button type="button" onClick={() => onAtualizar({ quad: null })} className={`${LINK} mt-3`}>
            Refazer os cantos
          </button>
        )}
        <button
          type="button"
          onClick={() => { fecharFolha(); onEditarAreas(); }}
          className={`${LINK} mt-4`}
        >
          Editar as áreas marcadas
        </button>
        <button type="button" onClick={fecharFolha} className={BOTAO_FOLHA}>Pronto</button>
      </Folha>
    </div>
  );
}
