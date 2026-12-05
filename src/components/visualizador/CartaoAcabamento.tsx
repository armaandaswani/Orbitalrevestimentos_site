"use client";

// Uma amostra na grade do Acabamento: o material num quadrado, o nome embaixo
// (até duas linhas) e uma linha curta (código do Prime ou medida da placa).
// Usa a miniatura leve (Luxury, TechStone) ou a textura plana do Prime; sem
// textura, a foto do catálogo (o painel de pé numa parede clara) com zoom de
// 1.8, para mostrar o material e não o fundo. Escolhida, ganha a moldura azul,
// o selo de confirmação e cresce para 1.02; tocada, afunda de leve (sem
// movimento com movimento reduzido; globals.css › Acabamento).
import React from "react";
import type { VizProduct } from "../VisualizadorWizard";
import Miniatura from "./Miniatura";

export default function CartaoAcabamento({
  produto,
  selecionado,
  onEscolher,
  prioridade = false,
}: {
  produto: VizProduct;
  selecionado: boolean;
  onEscolher: () => void;
  /** As primeiras da grade, à vista ao abrir a etapa. */
  prioridade?: boolean;
}) {
  const plana = !!(produto.miniatura || produto.render_texture_path?.trim());
  const src = produto.miniatura ?? (produto.render_texture_path?.trim() || produto.image_path);
  const detalhe = produto.detalhe ?? produto.code;
  return (
    <button
      type="button"
      data-cartao
      data-produto={produto.id}
      aria-pressed={selecionado}
      aria-label={`${produto.nomeCompleto ?? produto.name}${detalhe ? `, ${detalhe}` : ""}`}
      onClick={onEscolher}
      className="viz-cartao group relative block min-w-0 text-left outline-none"
    >
      <span
        className={`viz-cartao-moldura relative block aspect-square overflow-hidden rounded-[6px] bg-[#eef0f2] ${
          selecionado
            ? "shadow-[0_0_0_2px_#0B1F45,0_10px_22px_-12px_rgba(11,31,69,0.5)]"
            : "shadow-[0_0_0_1px_#e2e4e8] group-hover:shadow-[0_0_0_1px_#B4BBC8]"
        } group-focus-visible:shadow-[0_0_0_2px_#0B1F45,0_0_0_5px_rgba(47,95,208,0.35)]`}
      >
        {src && <Miniatura src={src} zoom={!plana} prioridade={prioridade} />}
        {selecionado && (
          <span
            aria-hidden
            className="viz-selo absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#0B1F45] text-white shadow-[0_2px_8px_rgba(11,31,69,0.35)]"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
        )}
      </span>
      <span
        className={`mt-1.5 line-clamp-2 block px-0.5 text-[12.5px] leading-4 ${
          selecionado ? "font-bold text-[#0B1F45]" : "font-semibold text-[#1d2733]"
        }`}
      >
        {produto.name}
      </span>
      {detalhe && (
        <span className="block truncate px-0.5 text-[11px] leading-4 tracking-[0.02em] text-[#5b5f66] tabular-nums">{detalhe}</span>
      )}
    </button>
  );
}
