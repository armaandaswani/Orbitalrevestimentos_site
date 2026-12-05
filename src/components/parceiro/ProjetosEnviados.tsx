"use client";

import { useCallback, useEffect, useState } from "react";
import { rotuloProduto, rotuloSituacao, situacaoValida, type SituacaoProjeto } from "@/lib/projeto-parceiro";

/**
 * "Projetos enviados" no Meu Portal: os projetos que o arquiteto mandou pela
 * folha "Enviar projeto à Orbital", com a situação em chip. Sem a tabela (503)
 * ou sem sessão, a lista simplesmente não aparece. Recarrega sozinha quando a
 * folha avisa que um projeto saiu (EVENTO_PROJETO_ENVIADO).
 */

export const EVENTO_PROJETO_ENVIADO = "orbital:projeto-enviado";

/** Cores discretas da marca para cada situação (contraste AA no texto). */
export const CHIP_SITUACAO: Record<SituacaoProjeto, string> = {
  enviado: "bg-[#F1EFEA] text-[#43474e]",
  em_atendimento: "bg-[#E9EFFB] text-[#2347A0]",
  orcamento_enviado: "bg-[#FBF1DA] text-[#6E4B00]",
  fechado: "bg-[#E4F3E9] text-[#1A6B3B]",
  nao_seguiu: "bg-[#EEEEEE] text-[#5a606b]",
};

interface ProjetoEnviado {
  codigo: string;
  client_name: string;
  produto: string;
  status: string;
  created_at: string;
  qtd_arquivos: number;
}

export default function ProjetosEnviados() {
  const [lista, setLista] = useState<ProjetoEnviado[] | null>(null);

  const carregar = useCallback(async () => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch("/api/parceiro/projetos", { signal: ctrl.signal, cache: "no-store" });
      const j = res.ok ? await res.json().catch(() => null) : null;
      setLista(Array.isArray(j) ? (j as ProjetoEnviado[]) : null);
    } catch {
      setLista(null);
    } finally {
      clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => { void carregar(); });
    const ouvir = () => { void carregar(); };
    window.addEventListener(EVENTO_PROJETO_ENVIADO, ouvir);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener(EVENTO_PROJETO_ENVIADO, ouvir);
    };
  }, [carregar]);

  if (!lista) return null;

  return (
    <section aria-labelledby="projetos-enviados-titulo" data-projetos-enviados className="mb-8">
      <h2 id="projetos-enviados-titulo" className="text-[#0B1F45] text-[13px] font-bold uppercase tracking-[0.12em] mb-3">
        Projetos enviados
      </h2>
      {lista.length === 0 ? (
        <p className="bg-white border border-[#e2e2e2] px-5 py-4 text-[14px] text-[#43474e]">
          Os projetos que você mandar aparecem aqui, com a situação de cada um.
        </p>
      ) : (
        <ul className="bg-white border border-[#e2e2e2] divide-y divide-[#ecebe6]">
          {lista.map((p) => {
            const s = situacaoValida(p.status) ? p.status : "enviado";
            const data = new Date(p.created_at);
            return (
              <li key={p.codigo} data-projeto={p.codigo} className="flex items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-[16px] text-[#0B1F45] truncate">{p.client_name}</p>
                  <p className="text-[13px] text-[#43474e] mt-0.5">
                    {[
                      rotuloProduto(p.produto),
                      Number.isNaN(data.getTime()) ? "" : data.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }),
                      p.qtd_arquivos > 0 ? `${p.qtd_arquivos} arquivo${p.qtd_arquivos > 1 ? "s" : ""}` : "",
                    ].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span data-situacao={s} className={`flex-shrink-0 inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold ${CHIP_SITUACAO[s]}`}>
                  {rotuloSituacao(s)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
