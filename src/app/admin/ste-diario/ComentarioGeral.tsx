"use client";

import { useRef, useState } from "react";

/**
 * "Comentário geral do dia" (dono, 10/12/2026: "não consigo comentar para você aprender?"): o que ele quer que a
 * Ste aprenda, além do 👍/👎 por cliente. Grava em ste_relatorio_feedback com cenario = "geral" (voto vazio), ao
 * sair da caixa ou depois de uma pausa na digitação. Lido no dia seguinte junto com os votos.
 */
export default function ComentarioGeral({ data, t = "", inicial }: { data: string; t?: string; inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const atual = useRef(inicial);
  const salvo = useRef(inicial);
  const enviando = useRef(false);
  const pausa = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function salvar() {
    if (pausa.current) { clearTimeout(pausa.current); pausa.current = null; }
    if (enviando.current) return;
    const novo = atual.current;
    if (novo.trim() === salvo.current.trim()) return;
    enviando.current = true;
    setEstado("salvando");
    const r = await fetch("/api/admin/ste-diario/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data, t: t || undefined, cenario: "geral", voto: null, comentario: novo }),
    }).catch(() => null);
    enviando.current = false;
    if (!r?.ok) return setEstado("erro");
    salvo.current = novo;
    if (atual.current.trim() !== novo.trim()) salvar();
    else setEstado("salvo");
  }

  return (
    <section className="bg-white border border-[#e2e2e2] px-5 py-5">
      <label htmlFor="comentario-geral" className="block text-lg text-[#0B1F45]" style={{ fontFamily: "var(--font-noto-serif)" }}>
        ✍️ Comentário geral do dia
      </label>
      <p className="text-sm text-[#43474e] mt-1 mb-2">O que você quer que a Ste aprenda? A gente lê amanhã e ajusta.</p>
      <textarea
        id="comentario-geral"
        rows={3}
        maxLength={1000}
        value={texto}
        onChange={(e) => {
          atual.current = e.target.value;
          setTexto(e.target.value);
          if (pausa.current) clearTimeout(pausa.current);
          pausa.current = setTimeout(salvar, 2000);
        }}
        onBlur={() => salvar()}
        placeholder="Ex.: com quem só quer preço, responda o preço primeiro e depois pergunte da obra"
        className="w-full border border-[#d5d7dc] px-3 py-2 text-base outline-none focus:border-[#0B1F45] placeholder:text-[#a0a3a8]"
      />
      <p className="text-xs h-4 mt-1 text-[#74777f]" aria-live="polite">
        {estado === "salvando" ? "Salvando…" : estado === "salvo" ? "Salvo ✓" : estado === "erro" ? "Não salvou. Toque fora da caixa de novo?" : ""}
      </p>
    </section>
  );
}
