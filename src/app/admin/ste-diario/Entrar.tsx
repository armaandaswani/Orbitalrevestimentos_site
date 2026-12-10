"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasskeyLoginButton } from "@/components/Passkey";

/**
 * Login no próprio relatório: quem chega pelo botão do e-mail entra (Face ID ou senha) e continua no mesmo dia,
 * sem passar pelo painel.
 */
export default function Entrar() {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: senha }),
    }).catch(() => null);
    setEnviando(false);
    if (r?.ok) return router.refresh();
    const j = await r?.json().catch(() => null);
    setErro(j?.error ?? "Não deu para entrar agora. Tenta de novo?");
  }

  return (
    <main className="min-h-screen bg-[#F6F5F2] flex items-center justify-center px-5">
      <div className="bg-white border border-[#e2e2e2] w-full max-w-sm px-6 py-8">
        <p className="text-[#0B1F45] text-xl" style={{ fontFamily: "var(--font-noto-serif)" }}>Teste da Ste</p>
        <p className="text-[#74777f] text-sm mt-1 mb-6">Entre para ver as conversas da noite e avaliar.</p>
        <PasskeyLoginButton tipo="admin" onSuccess={() => router.refresh()} />
        <form onSubmit={entrar} className="mt-4 flex flex-col gap-3">
          <label className="text-xs text-[#43474e]" htmlFor="senha">Senha do painel</label>
          <input
            id="senha"
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className="border border-[#d5d7dc] px-3 py-3 text-base outline-none focus:border-[#0B1F45]"
          />
          <button
            disabled={!senha || enviando}
            className="bg-[#0B1F45] text-white text-sm font-bold py-3 disabled:opacity-50"
          >
            {enviando ? "Entrando…" : "Entrar"}
          </button>
          {erro && <p className="text-sm text-[#b3261e]">{erro}</p>}
        </form>
      </div>
    </main>
  );
}
