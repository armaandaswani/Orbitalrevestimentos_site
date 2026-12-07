"use client";

import { useEffect, useState } from "react";

interface MesLink { mes: string; nome: string; aprovado: boolean; link: string }

/** Card da aba Campanhas: abre a página de cada mês dos e-mails aos arquitetos. */
export default function EmailsArquitetos() {
  const [meses, setMeses] = useState<MesLink[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    fetch("/api/admin/emails-arquitetos")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
        setMeses(j.meses ?? []);
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Falha ao carregar."));
  }, []);

  return (
    <div className="bg-white border border-[#e2e2e2] px-5 sm:px-6 py-5 mb-6">
      <p className="text-[9px] uppercase tracking-widest font-bold text-[#74777f] mb-1">Jornada · Brevo</p>
      <p className="font-semibold text-[#0B1F45] text-sm mb-1">E-mails aos arquitetos</p>
      <p className="text-[#74777f] text-xs mb-4">
        Veja cada e-mail, aprove ou tire da fila e acompanhe quantos já receberam.
      </p>
      {erro && <p className="text-xs text-red-700">{erro}</p>}
      {!meses && !erro && <p className="text-xs text-[#74777f]">Carregando…</p>}
      {meses && meses.length === 0 && <p className="text-xs text-[#74777f]">Nenhum mês montado ainda.</p>}
      <div className="flex flex-col sm:flex-row flex-wrap gap-2">
        {meses?.map((m, i) => (
          <a
            key={m.mes}
            href={m.link}
            target="_blank"
            rel="noopener noreferrer"
            className={
              i === 0
                ? "w-full sm:w-auto text-center bg-[#0B1F45] text-white text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:opacity-90 transition-opacity"
                : "w-full sm:w-auto text-center border border-[#0B1F45] text-[#0B1F45] text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:bg-[#0B1F45] hover:text-white transition-colors"
            }
          >
            {m.nome}
            {!m.aprovado ? " · falta aprovar" : ""}
          </a>
        ))}
      </div>
    </div>
  );
}
