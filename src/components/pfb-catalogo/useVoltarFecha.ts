"use client";

import { useEffect, useRef } from "react";

/** Marca no history.state da entrada que o detalhe aberto empurrou. */
const MARCA = "orbitalModeloAberto";

/**
 * Voltar do navegador (o gesto de borda do iPhone, o botão do Android) fecha o
 * detalhe do modelo em vez de sair da página, como no catálogo do PFB Prime
 * (lá o ?modelo= faz isso). Usado na fila de madeiras do PFB Luxury e nas
 * amostras da página do PFB Prime (auditoria de 05/12/2026: o voltar levava à
 * página anterior com o detalhe aberto).
 *
 * Ao abrir, empurra uma entrada no histórico com o mesmo endereço (o estado do
 * roteador do Next vai junto, para ele não recarregar a página). O voltar tira
 * essa entrada e fecha. Fechando pelo botão ou pelo Esc, a entrada sai com um
 * history.back(), só se ela ainda for a de cima: se o visitante saiu por um
 * link de dentro do detalhe, o histórico já andou e fica como está.
 */
export function useVoltarFecha(aberto: boolean, fechar: () => void) {
  const fecharRef = useRef(fechar);
  useEffect(() => { fecharRef.current = fechar; });

  useEffect(() => {
    if (!aberto) return;
    window.history.pushState({ ...(window.history.state ?? {}), [MARCA]: true }, "");
    let voltou = false;
    const aoVoltar = () => { voltou = true; fecharRef.current(); };
    window.addEventListener("popstate", aoVoltar);
    return () => {
      window.removeEventListener("popstate", aoVoltar);
      if (!voltou && window.history.state?.[MARCA]) window.history.back();
    };
  }, [aberto]);
}
