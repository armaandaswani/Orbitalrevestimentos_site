"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as PointerReact } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import BotaoToque from "@/components/techstone/BotaoToque";
import { useToque } from "@/components/ds/useToque";
import ModeloAberto, { type ApresentacaoModelo } from "@/components/pfb-catalogo/ModeloAberto";
import { useTravaRolagem } from "@/components/pfb-catalogo/useTravaRolagem";
import { useVoltarFecha } from "@/components/pfb-catalogo/useVoltarFecha";
import { SITE_URL } from "@/lib/product-link";
import {
  CATALOGO_CARBON, ESPESSURA, MEDIDA, MODELOS_CARBON, PASSO_MADEIRA, TEXTOS,
  codigoLuxury, linkModelo, madeiraNoCentro, pontoDaMadeira, textura, texturaDownload,
} from "@/lib/pfb-carbon";

/** Duração da seção, em ms: uns 2 s por madeira. */
const DURACAO = 10000;
/** O dedo precisa andar isto de lado para trocar de madeira. */
const ARRASTO_MIN = 40;

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** Ícones dos atributos no painel Detalhes, no traço dos do PFB Prime (24 × 24, 1,5). */
const ICONES_ATRIBUTOS = [
  <><path d="M12 3 2.5 8 12 13l9.5-5L12 3z" /><path d="m2.5 12 9.5 5 9.5-5" /><path d="m2.5 16 9.5 5 9.5-5" /></>,
  <><path d="M5 19C5 11 10.5 5 20 5c0 9.5-6 15-14 15" /><path d="M5 19l8-8" /></>,
  <><path d="M3 11 12 4l9 7" /><path d="M5.5 9.5V20h13V9.5" /></>,
  <><rect x="3.5" y="5" width="17" height="15.5" rx="1" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
];
const ATRIBUTOS = TEXTOS.modelos.atributos.map((texto, i) => ({ texto, icone: ICONES_ATRIBUTOS[i] }));
const FICHA = [
  { label: "Espessura", value: ESPESSURA },
  { label: "Dimensão", value: MEDIDA },
];

/**
 * "Cinco madeiras": as placas em pé, lado a lado, na proporção real
 * (1,20 × 2,80 m). Toca sozinha (useToque): uma madeira acende por vez, com o
 * nome; no fim as cinco ficam acesas. No computador as cinco cabem na tela; em
 * tela estreita a fila desliza (transform) para trazer a da vez ao centro. As
 * marcas embaixo levam a uma madeira e pausam ali.
 *
 * Dedo (dono, 05/12/2026): com o dedo na fila o automático para; arrastar para o
 * lado troca de madeira (a fila acompanha o dedo pelo --arrasto) e pausa nela;
 * arrastar na vertical rola a página, e a fila volta a tocar. A fila tem
 * touch-action: pan-y e corta o que passa dela (overflow: clip, contain: paint):
 * nada do gesto chega à página como rolagem de lado.
 *
 * Tocar numa madeira foca nela e abre o detalhe do catálogo (ModeloAberto, o
 * mesmo do PFB Prime): consultor, Detalhes, textura, QR Code e compartilhar.
 *
 * Com movimento reduzido toca igual, só em fusões: em tela estreita a fila não
 * corre, as placas ficam empilhadas no centro e trocam em fusão (--k é a
 * posição de cada uma; dono, 02/12/2026). Sem JavaScript ou em tela baixa, a
 * fila vira uma faixa que rola de lado com o dedo, só ela (globals.css).
 */
export default function Modelos() {
  const { ref, estado, alternar, ir } = useToque<HTMLElement>(DURACAO);
  const [aberto, setAberto] = useState<number | null>(null);

  const gesto = useRef<{ id: number; x: number; y: number; eixo: null | "x" | "y"; retomar: boolean; k: number } | null>(null);
  /** Quando o último arrasto terminou (timeStamp do evento): o clique que o navegador manda depois dele não abre a madeira. */
  const fimDoArrasto = useRef(0);
  const retomada = useRef(0);

  const pAgora = () => parseFloat(ref.current?.style.getPropertyValue("--p") ?? "") || 0;
  const tocando = () => ref.current?.dataset.toque === "tocando";
  /** Tela baixa: a fila é uma faixa que rola sozinha com o dedo, sem gesto nosso. */
  const faixa = () => window.matchMedia("(max-height: 600px)").matches;

  const soltar = (animar: boolean) => {
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty("--arrasto");
    if (!animar) return;
    // A fila desliza até a madeira nova (no reduzido, troca em fusão).
    el.dataset.solta = "";
    window.setTimeout(() => { delete el.dataset.solta; }, 450);
  };

  const aoDescer = (e: PointerReact<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || !e.isPrimary || faixa()) return;
    window.clearTimeout(retomada.current);
    const retomar = tocando();
    // Dedo na fila: o automático para enquanto ele está ali.
    if (retomar) alternar();
    gesto.current = { id: e.pointerId, x: e.clientX, y: e.clientY, eixo: null, retomar, k: madeiraNoCentro(pAgora()) };
  };

  const aoMover = (e: PointerReact<HTMLDivElement>) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId || g.eixo === "y") return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.eixo === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.eixo = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (g.eixo === "y") return;
    }
    // Nas pontas a fila resiste: anda um terço do dedo.
    const ponta = (dx > 0 && g.k === 0) || (dx < 0 && g.k === MODELOS_CARBON.length - 1);
    ref.current?.style.setProperty("--arrasto", `${Math.round(ponta ? dx / 3 : dx)}px`);
  };

  const aoSoltar = (e: PointerReact<HTMLDivElement>, cancelou = false) => {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    gesto.current = null;
    if (g.eixo === "x" && !cancelou) {
      fimDoArrasto.current = e.timeStamp;
      const dx = e.clientX - g.x;
      const passo = Math.abs(dx) >= ARRASTO_MIN ? (dx < 0 ? 1 : -1) : 0;
      const k = Math.min(MODELOS_CARBON.length - 1, Math.max(0, g.k + passo));
      soltar(true);
      ir(pontoDaMadeira(k));
      return;
    }
    soltar(g.eixo === "x");
    if (!g.retomar) return;
    // Rolou a página: a fila volta a tocar. O toque parado espera o clique, que
    // pode abrir a madeira e deixá-la pausada; se não abrir nada, volta a tocar.
    if (g.eixo === "y" || cancelou) alternar();
    else retomada.current = window.setTimeout(() => {
      if (!tocando() && !document.querySelector('[data-teste="modal-modelo"]')) alternar();
    }, 400);
  };

  const focar = useCallback((k: number) => ir(pontoDaMadeira(k)), [ir]);

  const abrir = (k: number, quando: number) => {
    if (fimDoArrasto.current && quando - fimDoArrasto.current < 450) return;
    window.clearTimeout(retomada.current);
    focar(k);
    setAberto(k);
  };

  const trocar = (k: number) => { focar(k); setAberto(k); };
  const fechar = useCallback(() => setAberto(null), []);
  // Voltar do navegador fecha o detalhe em vez de sair da página.
  useVoltarFecha(aberto !== null, fechar);
  // Depois do useVoltarFecha: a entrada do histórico guarda a rolagem antes da trava zerá-la.
  useTravaRolagem(aberto !== null);

  // Ao fechar, o foco volta à placa da madeira vista por último (e a fila fica nela).
  const ultimo = useRef<number | null>(null);
  useEffect(() => {
    if (aberto !== null) { ultimo.current = aberto; return; }
    const k = ultimo.current;
    if (k === null) return;
    ultimo.current = null;
    ref.current?.querySelector<HTMLElement>(`.cbn-mod-placa:nth-child(${k + 1}) button`)?.focus({ preventScroll: true });
  }, [aberto, ref]);
  useEffect(() => () => window.clearTimeout(retomada.current), []);

  const m = aberto === null ? null : MODELOS_CARBON[aberto];
  const apresentacao: ApresentacaoModelo | undefined = m ? {
    rotulo: TEXTOS.modelos.rotulo,
    ficha: FICHA,
    atributos: ATRIBUTOS,
    link: `${SITE_URL}${linkModelo(m)}`,
    nomeTextura: `pfb-luxury-${m.slug}`,
    // "Jatobá (PFB Luxury)" no pré-contato e na mensagem: o Luxury é variante, não linha.
    contato: { code: "PFB Luxury", name: m.nome, image: textura(m) },
  } : undefined;

  return (
    <section ref={ref} aria-labelledby="cbn-modelos-titulo" className="cbn-modelos cbn-toca ts-encaixe-ponto relative min-h-[100svh] bg-[#131211]">
      <div className="flex min-h-[100svh] flex-col justify-center pt-20 pb-20 lg:pt-24">
        <div className="ds-wrap flex w-full items-end justify-between gap-6">
          <h2 id="cbn-modelos-titulo" className="font-serif font-normal text-t1 text-[#F2EEE6]">{TEXTOS.modelos.titulo}</h2>
          <Link href={CATALOGO_CARBON} className="cbn-link inline-flex items-center min-h-11 shrink-0 text-corpo">
            {TEXTOS.modelos.link}
          </Link>
        </div>

        <div className="cbn-mod-trilho mt-8 lg:mt-10"
          onPointerDown={aoDescer} onPointerMove={aoMover}
          onPointerUp={(e) => aoSoltar(e)} onPointerCancel={(e) => aoSoltar(e, true)}>
          <ul className="cbn-mod-fila">
            {MODELOS_CARBON.map((mod, k) => (
              <li key={mod.slug} className="cbn-mod-placa" style={{ "--a": k === 0 ? -1 : k * PASSO_MADEIRA, "--b": (k + 1) * PASSO_MADEIRA, "--k": k } as Vars}>
                <button type="button" onClick={(e) => abrir(k, e.timeStamp)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) focar(k); }} aria-haspopup="dialog"
                  aria-label={`${mod.nome}: ver os detalhes`}
                  className="group block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#B08D57]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={textura(mod)} alt="" width={600} height={1400} loading="lazy" decoding="async" draggable={false} className="cbn-mod-img block w-full object-cover" />
                  <span className="cbn-mod-nome mt-4 block font-serif text-[1.0625rem] leading-snug text-[#F2EEE6] lg:text-t3">{mod.nome}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <ol className="ds-wrap mt-3 flex w-full justify-center lg:mt-5">
          {MODELOS_CARBON.map((mod, k) => (
            <li key={mod.slug}>
              <button type="button" onClick={() => focar(k)} aria-label={`Ver a madeira ${mod.nome}`}
                className="grid h-11 w-11 place-items-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B08D57]">
                <span aria-hidden className="cbn-mod-marca block h-px w-7 bg-[#F2EEE6]" style={{ "--a": k === 0 ? -1 : k * PASSO_MADEIRA, "--b": (k + 1) * PASSO_MADEIRA } as Vars} />
              </button>
            </li>
          ))}
        </ol>
      </div>
      <BotaoToque estado={estado} alternar={alternar} nome="as madeiras do PFB Luxury" />

      {/* No body: um ancestral com transform prenderia o position: fixed do modelo. */}
      {m && aberto !== null && createPortal(
        <ModeloAberto
          modelo={{ code: codigoLuxury(m), name: m.nome, linha: "Luxury", description: "", image_path: textura(m), render_texture_path: texturaDownload(m) }}
          fotos={[textura(m)]}
          foto={0}
          setFoto={() => {}}
          material={`${MEDIDA} × ${ESPESSURA}`}
          posicao={aberto}
          total={MODELOS_CARBON.length}
          anterior={aberto > 0 ? () => trocar(aberto - 1) : undefined}
          proximo={aberto < MODELOS_CARBON.length - 1 ? () => trocar(aberto + 1) : undefined}
          fechar={fechar}
          quebrou={() => {}}
          apresentacao={apresentacao}
        />,
        document.body,
      )}
    </section>
  );
}
