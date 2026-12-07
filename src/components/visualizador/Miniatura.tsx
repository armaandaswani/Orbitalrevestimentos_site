"use client";

// Miniatura de um acabamento (grade do Acabamento, barra de ação e faixa da
// foto). Passa pelo otimizador do Next com um `sizes` fixo: na grade, na barra e
// na faixa o navegador escolhe a mesma variante pequena (128 a 384 px conforme a
// tela), que vem do cache na segunda vez. Endereço fora dos padrões do
// next.config (só /images/ e o storage do site) vira <img> comum: o otimizador
// recusaria. Fundo neutro enquanto carrega; a imagem entra com um fade curto
// (sem fade com movimento reduzido, globals.css › .viz-mini).
import React, { useState } from "react";
import Image, { getImageProps } from "next/image";

/** Largura com que a miniatura aparece (px CSS): a grade tem ~110 px no celular e ~120 no computador. */
export const MINI_SIZES = "120px";

const STORAGE = /^https:\/\/hjyquuhlnswzftqpebdi\.supabase\.co\/storage\/v1\/object\/public\//;

export function otimizavel(src: string): boolean {
  return /^\/images\/[^?#]+$/.test(src) || STORAGE.test(src);
}

/** Endereço da variante pequena (fundo da faixa da foto). */
export function urlMiniatura(src: string, largura = 256): string {
  if (!otimizavel(src)) return src;
  // Sem sizes: o src é a variante 2x da largura pedida (192 → 384), a mesma que a grade já baixou.
  // Com sizes sem vw o Next devolveria a maior largura configurada (1920).
  return getImageProps({ src, alt: "", width: Math.round(largura / 2), height: Math.round(largura / 2) }).props.src;
}

export default function Miniatura({
  src,
  zoom = false,
  prioridade = false,
  className = "",
}: {
  src: string;
  /** Foto do catálogo (o painel de pé numa parede clara): zoom de 1.8 para mostrar o material. */
  zoom?: boolean;
  /** Primeiras da grade, à vista ao abrir: carregam já, sem esperar a rolagem. */
  prioridade?: boolean;
  className?: string;
}) {
  const [carregada, setCarregada] = useState(false);
  const classe = `viz-mini object-cover ${zoom ? "scale-[1.8]" : ""} ${className}`;
  const marcar = carregada ? "" : undefined;
  if (!otimizavel(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        draggable={false}
        decoding="async"
        loading={prioridade ? "eager" : "lazy"}
        onLoad={() => setCarregada(true)}
        ref={(el) => { if (el?.complete && el.naturalWidth > 0 && !carregada) setCarregada(true); }}
        data-carregada={marcar}
        className={`absolute inset-0 h-full w-full ${classe}`}
      />
    );
  }
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={MINI_SIZES}
      draggable={false}
      loading={prioridade ? "eager" : "lazy"}
      fetchPriority={prioridade ? "high" : undefined}
      onLoad={() => setCarregada(true)}
      // Como no <img> comum: a que já chegou aparece mesmo se o onLoad não vier (07/12/2026, dono: modelos demoravam a aparecer no iPhone).
      ref={(el) => { if (el?.complete && el.naturalWidth > 0 && !carregada) setCarregada(true); }}
      data-carregada={marcar}
      className={classe}
    />
  );
}
