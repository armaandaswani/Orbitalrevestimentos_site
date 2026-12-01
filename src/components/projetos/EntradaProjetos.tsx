"use client";

import { useEffect, useRef, useState, type TouchEvent } from "react";
import Image from "next/image";
import type { Projeto } from "@/lib/projetos-tipos";

/** Quanto cada destaque fica na tela antes de passar ao próximo. */
const DURACAO_MS = 6000;

/**
 * Entrada de /projetos (dono, 01/12/2026: os destaques em quatro telas cheias
 * empilhadas quebravam a história e quase ninguém chegava à grade). Agora é
 * um palco só, menor que a tela, que passa sozinho pelos destaques do painel
 * como um filme curto; logo abaixo já aparece o começo de "Todos os projetos".
 *
 * Celular: a foto cobre o palco; em cima, uma barrinha por destaque (a que
 * está tocando enche); embaixo, o nome, a linha e "Ver projeto". Deslizar
 * troca, tocar na foto abre o projeto, segurar o dedo pausa.
 *
 * Computador: as fotos são em pé ou quadradas, com 1080 px de lado: ficam à
 * direita, na altura do palco. À esquerda, o destaque que está tocando e a
 * lista de todos, cada um com a sua barra; clicar num deles leva a ele.
 * Passar o mouse no palco pausa.
 *
 * Um botão pausa e retoma (conteúdo que anda sozinho precisa de pausa). Fora
 * da tela ou com a aba escondida, para. Com movimento reduzido, não anda nem
 * dá zoom: troca só quando a pessoa pede. O tempo é a própria animação da
 * barra (globals.css › /projetos entrada): pausar a barra pausa tudo.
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
  const toque = useRef<{ x: number; y: number; moveu: boolean } | null>(null);
  const pausado = pausadoPelaPessoa || segurando || fora;

  const ir = (i: number) => { setAtual(((i % n) + n) % n); setVolta((v) => v + 1); };
  const proximo = () => ir(atual + 1);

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
  const detalhe = linha(p);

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
        style={{ "--pj-dur": `${DURACAO_MS}ms` } as React.CSSProperties}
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
      data-pausado={pausado ? "" : undefined}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setSegurando(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setSegurando(false); }}
      className="relative bg-white pt-20">
      <h1 id="projetos-titulo" className="sr-only">Projetos</h1>

      <div className="relative h-[clamp(26rem,calc(100svh-5rem-8.5rem),46rem)] lg:h-[clamp(30rem,calc(100svh-5rem-7.5rem),50rem)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ── Fotos: todas empilhadas, só a atual aparece (troca por esmaecer). ── */}
        <div className="absolute inset-0 overflow-hidden bg-[#07122A] lg:relative lg:inset-auto lg:col-start-2 lg:row-start-1 lg:h-full"
          onTouchStart={aoTocar} onTouchMove={aoMover} onTouchEnd={aoSoltar}
          onTouchCancel={() => { toque.current = null; setSegurando(false); }}>
          {destaques.map((d, i) => (
            <a key={d.id} href={hrefProjeto(d)} tabIndex={-1} aria-hidden={i !== atual}
              onClick={(e) => { if (toque.current?.moveu) { e.preventDefault(); return; } abrir(e, d); }}
              className="pj-foto absolute inset-0 block" data-ativa={i === atual ? "" : undefined} data-destaque={d.slug}>
              <Image src={d.image_after} alt={i === atual ? d.title : ""} fill priority={i === 0}
                sizes="(max-width: 1023px) 100vw, 60vw"
                className="object-cover"
                style={{ objectPosition: `${Number(d.cover_focus_x ?? 0.5) * 100}% ${Number(d.cover_focus_y ?? 0.5) * 100}%` }} />
            </a>
          ))}
          {/* Véu só no celular, sob o texto. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#07122A]/90 via-[#07122A]/45 to-transparent lg:hidden" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#07122A]/45 to-transparent lg:hidden" />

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

        {/* ── Texto: sobre a foto no celular, ao lado no computador. ── */}
        {/* Margem esquerda igual à do ds-wrap (a da grade logo abaixo): o texto começa na mesma linha. */}
        <div className="absolute inset-x-0 bottom-0 px-[clamp(1rem,4.2vw,4rem)] pb-7 text-white
          lg:static lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:justify-center lg:pb-0 lg:pl-[calc(max(0px,(100vw-80rem)/2)+clamp(1rem,4.2vw,4rem))] lg:pr-12 lg:text-primary">
          <div aria-live={pausado ? "polite" : "off"}>
            <h2 className="font-serif font-normal leading-[1.04] tracking-[-0.02em] text-balance text-[clamp(1.75rem,1.2rem+2.6vw,3.75rem)] max-w-[24ch] lg:max-w-[15ch]">
              <a href={hrefProjeto(p)} onClick={(e) => abrir(e, p)} className="outline-none focus-visible:underline">{p.title}</a>
            </h2>
            {detalhe && <p className="mt-2 lg:mt-3 text-white/80 lg:text-on-surface-variant text-corpo">{detalhe}</p>}
          </div>
          <div className="mt-5 lg:mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            <a href={hrefProjeto(p)} data-ver-projeto onClick={(e) => abrir(e, p)}
              className="ds-botao ds-botao-claro lg:bg-primary lg:text-white lg:hover:bg-[#13285a] min-h-12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:focus-visible:outline-primary">
              Ver projeto
            </a>
            <a href="#obras" data-todos-projetos onClick={(e) => { if (!onTodos) return; e.preventDefault(); onTodos(); }}
              className="inline-flex items-center gap-2 min-h-11 text-legenda underline decoration-1 underline-offset-4 text-white/90 decoration-white/40 hover:decoration-white lg:text-primary lg:decoration-primary/30 lg:hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
              Ver as {total} obras
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M12 5v14M5 12l7 7 7-7" /></svg>
            </a>
          </div>

          {/* Computador: a lista dos destaques, cada um com a sua barra. */}
          {n > 1 && (
            <div className="hidden lg:block mt-12">
              <ol className="grid gap-1" aria-label="Destaques">
                {destaques.map((d, i) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => ir(i)} aria-current={i === atual ? "true" : undefined} data-capitulo={d.slug}
                      className={`group w-full text-left py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${i === atual ? "text-primary" : "text-on-surface-variant hover:text-primary"}`}>
                      <span className="block text-legenda font-medium truncate">{d.title}</span>
                      {barra(i, "mt-2 h-[3px] bg-[#e8e6e1] text-primary")}
                    </button>
                  </li>
                ))}
              </ol>
              {botaoPausa("mt-2 -ml-3 text-primary focus-visible:outline-primary")}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
