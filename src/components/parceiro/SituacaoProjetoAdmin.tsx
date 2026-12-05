"use client";

import { useState } from "react";
import { SITUACOES_PROJETO, rotuloSituacao, type SituacaoProjeto } from "@/lib/projeto-parceiro";
import { CHIP_SITUACAO } from "@/components/parceiro/ProjetosEnviados";

/** Botões de situação do projeto na página /p/<codigo> (só aparece com a sessão do admin). */
export default function SituacaoProjetoAdmin({ codigo, inicial }: { codigo: string; inicial: SituacaoProjeto }) {
  const [status, setStatus] = useState<SituacaoProjeto>(inicial);
  const [salvando, setSalvando] = useState<SituacaoProjeto | null>(null);
  const [erro, setErro] = useState("");

  async function mudar(s: SituacaoProjeto) {
    if (s === status || salvando) return;
    setSalvando(s);
    setErro("");
    try {
      const res = await fetch(`/api/admin/projetos-parceiros/${codigo}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: s }),
      });
      const j = await res.json().catch(() => null);
      if (res.ok) setStatus(s);
      else setErro(res.status === 401 ? "A sessão do painel expirou. Entre de novo." : j?.error || "Não deu para salvar.");
    } catch {
      setErro("Sem conexão. Tente de novo.");
    }
    setSalvando(null);
  }

  return (
    <div className="mt-3">
      <div role="group" aria-label="Situação do projeto" className="flex flex-wrap gap-2">
        {SITUACOES_PROJETO.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === status}
            disabled={!!salvando}
            onClick={() => mudar(s)}
            className={`min-h-11 px-4 text-[14px] font-medium border transition-colors ${
              s === status ? `${CHIP_SITUACAO[s]} border-current` : "bg-white text-[#0B1F45] border-[#d9dce1] hover:border-[#0B1F45]"
            } disabled:opacity-60`}
          >
            {salvando === s ? "Salvando…" : rotuloSituacao(s)}
          </button>
        ))}
      </div>
      {erro && <p role="alert" className="mt-2 text-[14px] text-[#b3261e]">{erro}</p>}
    </div>
  );
}
