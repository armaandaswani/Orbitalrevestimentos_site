"use client";

import { useEffect } from "react";

/**
 * Trava a página ao fundo enquanto um modelo está aberto (ModeloAberto), sem
 * perder onde o visitante estava. Usado no catálogo do PFB Prime, na fila de
 * madeiras do PFB Luxury e nas amostras da página do PFB Prime.
 *
 * `overflow: hidden` no body NÃO segura o Safari do iPhone: a página
 * continuava rolando atrás do modal. `position: fixed` segura, mas zera a
 * rolagem; por isso a posição é guardada e devolvida ao fechar.
 *
 * Depende só de "está aberto?": junto com outra coisa o efeito rodaria de
 * novo, e o travar/destravar repetido produziria o salto de posição que se
 * quer evitar. O encaixe por scroll-snap (html.ts-encaixe) sai durante a trava
 * e volta depois da rolagem devolvida, para o navegador não puxar a página
 * para outra tela no meio da volta.
 */
export function useTravaRolagem(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    const y = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const antes = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow };
    const snap = html.style.scrollSnapType;
    html.style.scrollSnapType = "none";
    body.style.position = "fixed";
    body.style.top = `-${y}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    return () => {
      body.style.position = antes.position;
      body.style.top = antes.top;
      body.style.width = antes.width;
      body.style.overflow = antes.overflow;
      // "instant": o html tem scroll-behavior: smooth e a volta não pode ser uma viagem pela página.
      window.scrollTo({ top: y, behavior: "instant" });
      html.style.scrollSnapType = snap;
    };
  }, [ativo]);
}
