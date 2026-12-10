"use client";

import { useRef, useState } from "react";

type Voto = "bom" | "ruim" | null;
type Estado = { voto: Voto; comentario: string };

/**
 * 👍/👎 e comentário de um cliente simulado. Salva a cada toque (e o comentário ao sair da caixa ou depois de
 * uma pausa na digitação); a gente lê no dia seguinte para ajustar a Ste.
 * Sempre manda o estado mais novo (refs), um envio por vez: um toque no 👍 logo depois de digitar não é
 * desfeito pelo salvamento atrasado do comentário.
 */
export default function Avaliacao({ data, t = "", cenario, voto: v0, comentario: c0 }: { data: string; t?: string; cenario: string; voto: Voto; comentario: string }) {
  const [voto, setVoto] = useState<Voto>(v0);
  const [comentario, setComentario] = useState(c0);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const atual = useRef<Estado>({ voto: v0, comentario: c0 });
  const salvo = useRef<Estado>({ voto: v0, comentario: c0 });
  const enviando = useRef(false);
  const pausa = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function salvar() {
    if (pausa.current) { clearTimeout(pausa.current); pausa.current = null; }
    if (enviando.current) return; // quem está enviando confere de novo ao terminar
    const novo = { ...atual.current };
    if (novo.voto === salvo.current.voto && novo.comentario.trim() === salvo.current.comentario.trim()) return;
    enviando.current = true;
    setEstado("salvando");
    const r = await fetch("/api/admin/ste-diario/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data, t: t || undefined, cenario, ...novo }),
    }).catch(() => null);
    enviando.current = false;
    if (!r?.ok) return setEstado("erro");
    salvo.current = novo;
    const mudou = atual.current.voto !== novo.voto || atual.current.comentario.trim() !== novo.comentario.trim();
    if (mudou) salvar();
    else setEstado("salvo");
  }

  function votar(x: Exclude<Voto, null>) {
    const novo = atual.current.voto === x ? null : x;
    atual.current = { ...atual.current, voto: novo };
    setVoto(novo);
    salvar();
  }

  function digitar(t: string) {
    atual.current = { ...atual.current, comentario: t };
    setComentario(t);
    if (pausa.current) clearTimeout(pausa.current);
    pausa.current = setTimeout(salvar, 1500);
  }

  const botao = (x: Exclude<Voto, null>, emoji: string, rotulo: string) => (
    <button
      type="button"
      onClick={() => votar(x)}
      aria-pressed={voto === x}
      className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold border transition-colors ${
        voto === x
          ? x === "bom" ? "bg-[#E6F4EA] border-[#1e7a3c] text-[#1e7a3c]" : "bg-[#FCE8E6] border-[#b3261e] text-[#b3261e]"
          : "bg-white border-[#d5d7dc] text-[#43474e]"
      }`}
    >
      <span className="text-lg leading-none">{emoji}</span> {rotulo}
    </button>
  );

  return (
    <div className="mt-4 pt-4 border-t border-[#eef0f3]">
      <p className="text-sm text-[#1b1f27] mb-2">A Ste consultiva atendeu bem este cliente?</p>
      <div className="flex gap-2">
        {botao("bom", "👍", "Atendeu bem")}
        {botao("ruim", "👎", "Não atendeu")}
      </div>
      <label className="block text-xs text-[#43474e] mt-3 mb-1" htmlFor={`c-${cenario}`}>O que você mudaria nesta conversa?</label>
      <textarea
        id={`c-${cenario}`}
        rows={2}
        maxLength={1000}
        value={comentario}
        onChange={(e) => digitar(e.target.value)}
        onBlur={() => salvar()}
        placeholder="Ex.: não precisava perguntar a cidade de novo"
        className="w-full border border-[#d5d7dc] px-3 py-2 text-base outline-none focus:border-[#0B1F45] placeholder:text-[#a0a3a8]"
      />
      <p className="text-xs h-4 mt-1 text-[#74777f]" aria-live="polite">
        {estado === "salvando" ? "Salvando…" : estado === "salvo" ? "Salvo ✓" : estado === "erro" ? "Não salvou. Toque de novo?" : ""}
      </p>
    </div>
  );
}
