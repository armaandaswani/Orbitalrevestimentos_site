"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TRAVA_SEGURANCA } from "@/lib/movimento/introTempo";
import { relogio } from "@/lib/movimento/relogio";
import { criarToque, type EstadoToque, type Toque } from "@/lib/movimento/toque";

/**
 * Seção de uma tela que toca sozinha, como um vídeo. Escreve no elemento os
 * mesmos sinais do useProgresso (`--p`, `data-p10`, `data-ativo`), então o CSS
 * das seções que andavam pela rolagem continua valendo: só a fonte do --p muda.
 *
 * Toca quando pelo menos `limiar` da seção está na tela e a rolagem parou (o
 * encaixe da página terminou). Volta ao começo quando a seção sai inteira da tela, para
 * tocar de novo na próxima chegada. Com movimento reduzido toca igual, no mesmo
 * tempo: quem troca o movimento por fusões de opacidade é o CSS de cada seção
 * (dono, 02/12/2026: com "Efeitos de animação" desligado no Windows a seção
 * abria no último quadro e o visitante perdia a história).
 * `data-ativo` chega uma tela antes (margem de 100%), como no useProgresso com
 * margem, para o CSS ligar will-change e a seção decodificar imagens fora da vista.
 */
export function useToque<T extends HTMLElement>(
  duracaoMs: number,
  opcoes?: {
    limiar?: number;
    /** A cada quadro com o progresso novo, para quem desenha em React e não só em CSS (teste de água do PFB). */
    aoAndar?: (p: number) => void;
    /**
     * Seletor (dentro da seção) do quadro a centrar na tela quando a rolagem para
     * com a seção à vista: a página desliza sozinha até o quadro ficar inteiro e
     * no meio, e a seção toca. Uma vez por chegada (dono, 05/12/2026: "quando vir
     * essa área, auto centralize e auto play; ninguém vai clicar no play").
     */
    centrar?: string;
    /**
     * A seção nunca fica em branco (dono, 14/12/2026, "falha gravíssima" na tecnologia do PFB:
     * no iPhone a rolagem parou com a seção cobrindo menos de 60% da tela e ela ficou vazia até
     * ele tocar no play). Com esta opção: toca assim que uma fatia pequena aparece, mesmo
     * rolando; chegando por baixo (topo bem acima da tela) abre no último quadro; depois de
     * tocar não volta ao começo ao sair; e uma trava por setTimeout, fora do relógio de quadros,
     * leva ao último quadro se os quadros não chegarem (Modo Pouca Energia, aparelho ocupado).
     */
    nuncaEmBranco?: boolean;
  },
) {
  const ref = useRef<T>(null);
  const toqueRef = useRef<Toque | null>(null);
  const [estado, setEstado] = useState<EstadoToque>("parado");
  const limiar = opcoes?.limiar ?? 0.6;
  const centrar = opcoes?.centrar;
  const nuncaEmBranco = !!opcoes?.nuncaEmBranco;
  /** Trava do nuncaEmBranco: o efeito a põe aqui para o botão de pausa armar de novo ao continuar. */
  const vigiarRef = useRef<(() => void) | null>(null);
  const aoAndar = useRef(opcoes?.aoAndar);
  useEffect(() => { aoAndar.current = opcoes?.aoAndar; });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const toque = criarToque(duracaoMs);
    toqueRef.current = toque;
    let fracao = 0;
    /** Quanto da altura da tela a seção ocupa: seção mais alta que a tela (janela larga e baixa) nunca chegaria ao limiar pela fração dela. */
    let cobreTela = 0;
    let rolando = false;
    let parada = 0;
    /** Já centrou nesta chegada: só centra de novo depois que a seção sai da tela. */
    let centrado = false;
    /** Dedo na tela: a página nunca desliza sozinha embaixo dele. */
    let dedo = false;

    /**
     * Mede a seção agora. O IntersectionObserver só avisa nos limiares, então a
     * fração guardada pode estar velha quando a rolagem para entre dois deles
     * (seção alta: o limiar de 60% da tela passava sem ninguém ver).
     */
    const medir = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const visivel = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      fracao = r.height > 0 ? visivel / r.height : 0;
      cobreTela = vh > 0 ? visivel / vh : 0;
    };

    /**
     * Desliza a página até o quadro ficar no meio da área livre da tela. Descendo,
     * o cabeçalho se recolhe (Navbar.tsx), então a área livre é a tela toda;
     * subindo, ele volta e ocupa o alto. Quadro mais alto que a área livre: encosta
     * o pé dele no pé da tela, para o mapa, a etapa e a pausa ficarem à vista.
     * Devolve true se começou a deslizar.
     */
    const centralizar = () => {
      if (!centrar || centrado || dedo || cobreTela < 0.4) return false;
      const quadro = el.querySelector<HTMLElement>(centrar);
      if (!quadro) return false;
      centrado = true;
      const vh = window.innerHeight;
      const r = quadro.getBoundingClientRect();
      const cabecalho = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
      const alvoCom = (topoLivre: number) => {
        const livre = vh - topoLivre;
        const margem = 16;
        return r.height <= livre - 2 * margem
          ? r.top - topoLivre - (livre - r.height) / 2
          : r.bottom - vh + margem;
      };
      let delta = alvoCom(0);
      if (delta < 0) delta = alvoCom(cabecalho);
      if (Math.abs(delta) < 12) return false;
      const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: window.scrollY + delta, behavior: reduzido ? "instant" : "smooth" });
      return true;
    };

    const escrever = (p: number) => {
      el.style.setProperty("--p", p.toFixed(4));
      const decimo = String(Math.floor(p * 10));
      if (el.dataset.p10 !== decimo) el.dataset.p10 = decimo;
      if (el.dataset.toque !== toque.estado) el.dataset.toque = toque.estado;
      setEstado(toque.estado);
      aoAndar.current?.(p);
    };

    const assinante = {
      tick(dt: number) {
        const antes = toque.p;
        const p = toque.avancar(dt);
        if (p !== antes || el.dataset.toque !== toque.estado) escrever(p);
        return toque.estado === "tocando";
      },
    };
    const sair = relogio.assinar(assinante);

    // Na primeira visita a intro da órbita cobre a página (html[data-intro]):
    // tocar atrás dela esconderia o começo. O fim dela chama de novo.
    // Reserva: passada a trava de segurança da intro, toca mesmo sem o aviso.
    /** Trava fora do relógio de quadros (nuncaEmBranco): passado o tempo da seção e uma folga, vai ao fim. */
    let vigia = 0;
    const vigiar = () => {
      window.clearTimeout(vigia);
      if (!nuncaEmBranco || toque.estado !== "tocando") return;
      vigia = window.setTimeout(() => {
        if (toque.estado !== "tocando") return;
        toque.terminar();
        escrever(toque.p);
      }, (1 - toque.p) * duracaoMs + 900);
    };
    vigiarRef.current = vigiar;
    let esperaIntro = true;
    const fimDaEspera = window.setTimeout(() => { esperaIntro = false; talvezTocar(); }, TRAVA_SEGURANCA + 250);
    const naIntro = () => esperaIntro && document.documentElement.dataset.intro === "1";
    const talvezTocar = () => {
      if (naIntro() || toque.estado !== "parado") return;
      if (nuncaEmBranco) {
        // Uma fatia pequena já basta, rolando ou não.
        if (fracao < 0.12 && cobreTela < 0.12) return;
        // Chegou por baixo ou no meio (topo da seção bem acima da tela): não há começo para ver.
        if (el.getBoundingClientRect().top < -window.innerHeight * 0.25) {
          toque.terminar();
          escrever(toque.p);
          return;
        }
      } else if (rolando || (fracao < limiar && cobreTela < 0.6)) return;
      toque.tocar();
      escrever(toque.p);
      relogio.acordar();
      vigiar();
    };

    const io = new IntersectionObserver((entradas) => {
      const entrada = entradas[entradas.length - 1];
      fracao = entrada.intersectionRatio;
      cobreTela = entrada.intersectionRect.height / (entrada.rootBounds?.height || window.innerHeight);
      // Só zera com a seção praticamente fora da tela (menos de 2%): com um pedaço à
      // vista, a volta ao primeiro quadro apareceria na saída. Não dá para esperar o
      // isIntersecting falso: seção encostada na borda da tela ainda conta como dentro.
      if (fracao < 0.02) {
        centrado = false;
        // nuncaEmBranco: o que já apareceu fica (voltar ao começo deixaria a seção vazia na volta).
        if (toque.estado !== "parado" && !nuncaEmBranco) {
          toque.zerar();
          escrever(0);
        }
      }
      talvezTocar();
    }, { threshold: [0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 1] });
    io.observe(el);

    const perto = new IntersectionObserver((entradas) => {
      if (entradas[entradas.length - 1].isIntersecting) el.dataset.ativo = "";
      else delete el.dataset.ativo;
    }, { rootMargin: "100% 0px" });
    perto.observe(el);

    // A rolagem parou: scrollend onde existe, 180 ms sem scroll como reserva.
    const rolou = () => {
      rolando = true;
      // nuncaEmBranco: mede na hora, sem esperar o observador (ele só avisa nos limiares).
      if (nuncaEmBranco && toque.estado === "parado") { medir(); talvezTocar(); }
      window.clearTimeout(parada);
      parada = window.setTimeout(parou, 180);
    };
    const parou = () => {
      window.clearTimeout(parada);
      rolando = false;
      medir();
      // Centrar rola a página de novo: o fim dessa rolagem chama parou outra vez e aí toca.
      if (!naIntro() && centralizar()) return;
      talvezTocar();
    };
    const voltou = () => { if (!document.hidden) relogio.acordar(); };
    // Soltou o dedo: conta de novo a parada (a inércia pode continuar a rolagem).
    const pos = () => { dedo = true; };
    const soltou = (e: TouchEvent) => { if (e.touches.length === 0) { dedo = false; rolou(); } };
    window.addEventListener("scroll", rolou, { passive: true });
    window.addEventListener("scrollend", parou);
    if (centrar) {
      window.addEventListener("touchstart", pos, { passive: true });
      window.addEventListener("touchend", soltou, { passive: true });
      window.addEventListener("touchcancel", soltou, { passive: true });
    }
    window.addEventListener("orbital:intro-fim", talvezTocar);
    document.addEventListener("visibilitychange", voltou);
    // Primeira escrita: põe o data-toque (as varreduras procuram por ele) e o --p no começo.
    toque.zerar();
    escrever(0);
    talvezTocar();

    return () => {
      sair();
      io.disconnect();
      perto.disconnect();
      window.clearTimeout(parada);
      window.clearTimeout(fimDaEspera);
      window.clearTimeout(vigia);
      vigiarRef.current = null;
      window.removeEventListener("scroll", rolou);
      window.removeEventListener("scrollend", parou);
      window.removeEventListener("touchstart", pos);
      window.removeEventListener("touchend", soltou);
      window.removeEventListener("touchcancel", soltou);
      window.removeEventListener("orbital:intro-fim", talvezTocar);
      document.removeEventListener("visibilitychange", voltou);
      delete el.dataset.ativo;
      toqueRef.current = null;
    };
  }, [duracaoMs, limiar, centrar, nuncaEmBranco]);

  /** Botão de pausa: pausa, continua ou, no fim, toca de novo. */
  const alternar = useCallback(() => {
    const toque = toqueRef.current;
    const el = ref.current;
    if (!toque || !el) return;
    if (toque.estado === "tocando") toque.pausar();
    else toque.tocar();
    el.style.setProperty("--p", toque.p.toFixed(4));
    el.dataset.toque = toque.estado;
    setEstado(toque.estado);
    relogio.acordar();
    vigiarRef.current?.();
  }, []);

  /** Vai a um ponto do progresso e pausa ali (marcas do trilho). */
  const ir = useCallback((p: number) => {
    const toque = toqueRef.current;
    const el = ref.current;
    if (!toque || !el) return;
    toque.ir(p);
    el.style.setProperty("--p", toque.p.toFixed(4));
    el.dataset.p10 = String(Math.floor(toque.p * 10));
    el.dataset.toque = toque.estado;
    setEstado(toque.estado);
  }, []);

  return { ref, estado, alternar, ir };
}
