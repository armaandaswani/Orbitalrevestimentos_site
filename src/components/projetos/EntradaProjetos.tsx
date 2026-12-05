"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type TouchEvent } from "react";
import Image from "next/image";
import { TRAVA_SEGURANCA } from "@/lib/movimento/introTempo";
import type { Projeto } from "@/lib/projetos-tipos";

/**
 * Quanto cada destaque fica na tela. Dono, 01/12/2026: 3 s, o primeiro 1,5 s;
 * dono, 05/12/2026: 40% mais lento (4,2 s; o primeiro 2,1 s), com fusão mais longa.
 */
const DURACAO_MS = 4200;
const PRIMEIRO_MS = 2100;
/**
 * Corte máximo da foto: se encher o quadro cortaria mais que isto da largura
 * ou da altura, a foto aparece inteira sobre ela mesma desfocada (dono: no
 * celular a foto deitada ficava "extremamente zoomed in").
 */
const CORTE_MAX = 0.22;

// Intro da órbita na tela: o atributo some quando ela acaba (e o fim avisa com orbital:intro-fim).
// Reserva: passada a trava de segurança da intro, não espera mais.
let introLiberada = false;
const semAssinatura = () => () => {};
const lerIntro = () => !introLiberada && document.documentElement.dataset.intro === "1";
function assinarIntro(avisar: () => void) {
  const mo = new MutationObserver(avisar);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
  window.addEventListener("orbital:intro-fim", avisar);
  const trava = window.setTimeout(() => { introLiberada = true; avisar(); }, TRAVA_SEGURANCA + 250);
  return () => { mo.disconnect(); window.removeEventListener("orbital:intro-fim", avisar); window.clearTimeout(trava); };
}

/** Quanto do lado mais comprido some quando a foto (proporção `foto`) enche o quadro (`quadro`). */
export function corteAoEncher(foto: number, quadro: number): number {
  if (!(foto > 0) || !(quadro > 0)) return 0;
  return 1 - Math.min(foto / quadro, quadro / foto);
}

/**
 * Entrada de /projetos (dono, 01/12/2026: os destaques em quatro telas cheias
 * empilhadas quebravam a história e quase ninguém chegava à grade). Agora é
 * um palco só, menor que a tela, que passa sozinho pelos destaques do painel
 * como um filme curto; logo abaixo já aparece o começo de "Todos os projetos".
 *
 * Celular: a foto num quadro 4:5, com uma barrinha por destaque no alto (a
 * que está tocando enche); embaixo dela, o nome, a linha e "Ver projeto".
 * Deslizar troca, tocar na foto abre o projeto, segurar o dedo pausa.
 *
 * Computador: a foto à direita, na altura do palco. À esquerda, o destaque
 * que está tocando e a lista de todos, cada um com a sua barra; clicar num
 * deles leva a ele. Passar o mouse no palco pausa.
 *
 * Em qualquer tela, a foto enche o quadro só se isso cortar pouco dela
 * (CORTE_MAX); senão aparece inteira sobre ela mesma desfocada.
 *
 * Um botão pausa e retoma (conteúdo que anda sozinho precisa de pausa). Fora
 * da tela ou com a aba escondida, para. Com movimento reduzido anda igual, no
 * mesmo tempo e com a mesma fusão, só sem o zoom da foto (dono, 02/12/2026).
 * O tempo é a própria animação da barra (globals.css › /projetos entrada):
 * pausar a barra pausa tudo.
 */
export default function EntradaProjetos({
  destaques, linha, hrefProjeto, onAbrir, onTodos, total,
}: {
  destaques: Projeto[];
  /** Linha discreta sob o nome (modelo · lugar), a mesma do cartão da grade. */
  linha: (p: Projeto) => string;
  hrefProjeto: (p: Projeto) => string;
  onAbrir?: (p: Projeto) => void;
  /** Desce até a grade (sem JavaScript, a âncora #obras faz o mesmo). */
  onTodos?: () => void;
  /** Quantas obras há na grade, para o convite de baixo. */
  total: number;
}) {
  const n = destaques.length;
  const [atual, setAtual] = useState(0);
  // Cada escolha reinicia a barra do destaque escolhido, mesmo que seja o mesmo.
  const [volta, setVolta] = useState(0);
  const [pausadoPelaPessoa, setPausadoPelaPessoa] = useState(false);
  const [segurando, setSegurando] = useState(false);
  const [fora, setFora] = useState(false);
  const palco = useRef<HTMLElement>(null);
  const moldura = useRef<HTMLDivElement>(null);
  const toque = useRef<{ x: number; y: number; moveu: boolean } | null>(null);
  // Na primeira visita a intro da órbita cobre a página (html[data-intro="1"]): o primeiro
  // destaque espera ela sair, senão os 1,5 s dele passariam escondidos.
  const naIntro = useSyncExternalStore(assinarIntro, lerIntro, () => false);
  // A barra só anda com a página viva: no HTML do servidor ela poderia acabar antes do
  // React chegar, e o fim dela (que passa ao próximo) se perderia.
  const vivo = useSyncExternalStore(semAssinatura, () => true, () => false);
  const pausado = pausadoPelaPessoa || segurando || fora || naIntro;
  // Proporção (largura/altura) do quadro e de cada foto, para decidir entre encher e mostrar inteira.
  const [quadro, setQuadro] = useState(0);
  const [proporcao, setProporcao] = useState<Record<string, number>>({});

  const ir = (i: number) => { setAtual(((i % n) + n) % n); setVolta((v) => v + 1); };
  const proximo = () => ir(atual + 1);
  // O primeiro, na chegada, passa mais rápido; dali em diante todos ficam o mesmo tempo.
  const duracao = atual === 0 && volta === 0 ? PRIMEIRO_MS : DURACAO_MS;

  useEffect(() => {
    const el = moldura.current;
    if (!el) return;
    const medir = () => { if (el.clientHeight > 0) setQuadro(el.clientWidth / el.clientHeight); };
    medir();
    // Foto que carregou antes do React (cache): o onLoad não chega; lê a proporção no próximo quadro.
    const quadroLer = requestAnimationFrame(() => {
      const prontas: Record<string, number> = {};
      el.querySelectorAll<HTMLImageElement>("img.pj-img[data-id]").forEach((img) => {
        if (img.complete && img.naturalHeight > 0) prontas[img.dataset.id!] = img.naturalWidth / img.naturalHeight;
      });
      if (Object.keys(prontas).length) setProporcao((m) => ({ ...prontas, ...m }));
    });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => { cancelAnimationFrame(quadroLer); ro.disconnect(); };
  }, []);

  // Fora da tela (menos de um terço à vista) ou aba escondida: para.
  useEffect(() => {
    const el = palco.current;
    if (!el) return;
    let visivel = true;
    const aplicar = () => setFora(!visivel || document.hidden);
    const io = new IntersectionObserver(([e]) => { visivel = e.intersectionRatio >= 0.33; aplicar(); }, { threshold: [0, 0.33, 0.66, 1] });
    io.observe(el);
    document.addEventListener("visibilitychange", aplicar);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", aplicar); };
  }, []);

  if (n === 0) return null;
  const p = destaques[atual];

  const abrir = (e: React.MouseEvent, alvo: Projeto) => {
    if (!onAbrir || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onAbrir(alvo);
  };
  const aoTocar = (e: TouchEvent) => {
    toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, moveu: false };
    setSegurando(true);
  };
  const aoMover = (e: TouchEvent) => {
    const t = toque.current;
    if (t && Math.hypot(e.touches[0].clientX - t.x, e.touches[0].clientY - t.y) > 10) t.moveu = true;
  };
  const aoSoltar = (e: TouchEvent) => {
    const t = toque.current;
    toque.current = null;
    setSegurando(false);
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    const dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(atual + (dx < 0 ? 1 : -1));
  };

  // Barra de um destaque: cheia se já passou, enchendo se é o atual, vazia se vem depois.
  const barra = (i: number, classe: string) => (
    <span className={`relative block overflow-hidden ${classe}`}>
      <span
        key={i === atual ? `a${volta}` : "x"}
        className="pj-barra absolute inset-0 bg-current"
        data-ativa={i === atual ? "" : undefined}
        data-feita={i < atual ? "" : undefined}
        style={{ "--pj-dur": `${duracao}ms` } as React.CSSProperties}
        onAnimationEnd={i === atual ? proximo : undefined}
      />
    </span>
  );

  const botaoPausa = (classe: string) => n > 1 && (
    <button type="button" onClick={() => setPausadoPelaPessoa((v) => !v)} aria-pressed={pausadoPelaPessoa}
      aria-label={pausadoPelaPessoa ? "Continuar os destaques" : "Pausar os destaques"} data-pausa
      className={`pj-pausa inline-flex h-11 w-11 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 ${classe}`}>
      {pausadoPelaPessoa ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4.5v15l12.5-7.5z" /></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" /></svg>
      )}
    </button>
  );

  return (
    <section ref={palco} aria-labelledby="projetos-titulo" aria-roledescription="carrossel" data-entrada-projetos
      data-pausado={pausado ? "" : undefined} data-vivo={vivo ? "" : undefined}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setSegurando(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setSegurando(false); }}
      className="relative bg-[#0B1F45] pt-20 pb-[clamp(2.75rem,1.75rem+3vw,4.5rem)] lg:pb-0">
      <h1 id="projetos-titulo" className="sr-only">Projetos</h1>

      <div className="relative lg:min-h-[clamp(24rem,calc(100svh-5rem-7.5rem),50rem)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ── Fotos: todas empilhadas, só a atual aparece (troca por esmaecer). No celular o
            quadro é 4:5 (as fotos são em pé ou quadradas), sem passar da altura que deixa o
            texto e o começo da grade na primeira tela. ── */}
        <div ref={moldura} className="relative w-full aspect-[4/5] max-h-[calc(100svh-5rem-18rem)] min-h-[18rem] overflow-hidden bg-[#07122A]
          lg:aspect-auto lg:max-h-none lg:min-h-0 lg:col-start-2 lg:row-start-1 lg:h-auto"
          onTouchStart={aoTocar} onTouchMove={aoMover} onTouchEnd={aoSoltar}
          onTouchCancel={() => { toque.current = null; setSegurando(false); }}>
          {destaques.map((d, i) => {
            const prop = proporcao[d.id];
            // Antes de saber a proporção, a foto fica invisível (não pula de "cheia" para "inteira").
            const inteira = prop ? corteAoEncher(prop, quadro) > CORTE_MAX : false;
            return (
              <a key={d.id} href={hrefProjeto(d)} tabIndex={-1} aria-hidden={i !== atual}
                onClick={(e) => { if (toque.current?.moveu) { e.preventDefault(); return; } abrir(e, d); }}
                className="pj-foto absolute inset-0 block" data-ativa={i === atual ? "" : undefined} data-destaque={d.slug}
                data-cheia={prop && !inteira ? "" : undefined} data-inteira={inteira ? "" : undefined}>
                {/* Foto que cortaria demais: aparece inteira, sobre ela mesma desfocada e escurecida. */}
                {inteira && (
                  <span aria-hidden className="absolute inset-0">
                    <Image src={d.image_after} alt="" fill sizes="16vw" className="object-cover scale-110 blur-2xl opacity-80" />
                    <span className="absolute inset-0 bg-[#07122A]/40" />
                  </span>
                )}
                <Image src={d.image_after} alt={i === atual ? d.title : ""} fill priority={i === 0} data-id={d.id}
                  sizes="(max-width: 1023px) 100vw, 60vw"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalHeight > 0) setProporcao((m) => (m[d.id] ? m : { ...m, [d.id]: img.naturalWidth / img.naturalHeight }));
                  }}
                  className={`pj-img ${inteira ? "object-contain" : "object-cover"} ${prop ? "opacity-100" : "opacity-0"}`}
                  style={inteira ? undefined : { objectPosition: `${Number(d.cover_focus_x ?? 0.5) * 100}% ${Number(d.cover_focus_y ?? 0.5) * 100}%` }} />
              </a>
            );
          })}
          {/* Véu só atrás das barrinhas do celular. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#07122A]/45 to-transparent lg:hidden" />

          {/* Celular: barrinhas no alto e a pausa. */}
          {n > 1 && (
            <div className="absolute inset-x-[clamp(1rem,4.2vw,4rem)] top-3 flex items-center gap-3 text-white lg:hidden">
              <div className="flex flex-1 gap-1" aria-hidden>
                {destaques.map((d, i) => <span key={d.id} className="flex-1">{barra(i, "h-[3px] bg-white/35")}</span>)}
              </div>
              {botaoPausa("-mr-3 text-white focus-visible:outline-white")}
            </div>
          )}
        </div>

        {/* ── Texto: embaixo da foto no celular, ao lado no computador. ── */}
        {/* Margem esquerda igual à do ds-wrap (a da grade logo abaixo): o texto começa na mesma linha. */}
        <div className="px-[clamp(1rem,4.2vw,4rem)] pt-6 text-white
          lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:justify-center lg:py-10 lg:pl-[calc(max(0px,(100vw-80rem)/2)+clamp(1rem,4.2vw,4rem))] lg:pr-12">
          {/* Todos os nomes na mesma célula, só o atual visível: a altura é a do nome mais
              comprido e nada embaixo pula quando um nome de duas linhas entra. */}
          <div className="grid" aria-live={pausado ? "polite" : "off"}>
            {destaques.map((d, i) => {
              const linhaD = linha(d);
              return (
                <div key={d.id} className={`[grid-area:1/1] transition-[opacity,visibility] duration-[900ms] ease-in-out motion-reduce:transition-none ${i === atual ? "opacity-100" : "opacity-0 invisible"}`} aria-hidden={i !== atual}>
                  <h2 className="font-serif font-normal leading-[1.06] tracking-[-0.02em] text-balance text-[clamp(1.625rem,1.15rem+2.6vw,3.75rem)] max-w-[24ch] lg:max-w-none lg:[@media(max-height:760px)]:text-[2.5rem]">
                    <a href={hrefProjeto(d)} onClick={(e) => abrir(e, d)} tabIndex={i === atual ? undefined : -1} className="outline-none focus-visible:underline">{d.title}</a>
                  </h2>
                  {linhaD && <p className="mt-1.5 lg:mt-3 text-white/70 text-corpo">{linhaD}</p>}
                </div>
              );
            })}
          </div>
          <div className="mt-4 lg:mt-8 lg:[@media(max-height:760px)]:mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href={hrefProjeto(p)} data-ver-projeto onClick={(e) => abrir(e, p)}
              className="ds-botao bg-white text-primary hover:bg-[#EEF2FA] min-h-12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Ver projeto
            </a>
            <a href="#obras" data-todos-projetos onClick={(e) => { if (!onTodos) return; e.preventDefault(); onTodos(); }}
              className="inline-flex items-center gap-2 min-h-11 text-legenda underline decoration-1 underline-offset-4 text-white decoration-white/40 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
              Ver as {total} obras
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12l7 7 7-7" /></svg>
            </a>
          </div>

          {/* Computador: a lista dos destaques, cada um com a sua barra. */}
          {n > 1 && (
            <div className="hidden lg:block mt-12 [@media(max-height:760px)]:mt-6">
              <ol className="grid gap-1" aria-label="Destaques">
                {destaques.map((d, i) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => ir(i)} aria-current={i === atual ? "true" : undefined} data-capitulo={d.slug}
                      className={`group w-full text-left py-2.5 lg:[@media(max-height:760px)]:py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${i === atual ? "text-white" : "text-white/60 hover:text-white"}`}>
                      <span className="block text-legenda font-medium truncate">{d.title}</span>
                      {barra(i, "mt-2 h-[3px] bg-white/20 text-white")}
                    </button>
                  </li>
                ))}
              </ol>
              {botaoPausa("mt-2 -ml-3 text-white focus-visible:outline-white")}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
