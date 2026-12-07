"use client";

/**
 * Aviso para quando /api/products não responde (auditoria 04/12, A7): no lugar
 * da página quebrada, uma frase curta e o "Tentar de novo". Sem sombra, nas
 * cores da marca, toque de 44 px.
 */
export default function AvisoProdutos({ onTentarDeNovo, compacto = false }: {
  onTentarDeNovo: () => void;
  /** Dentro de um passo (simulador): menos respiro. */
  compacto?: boolean;
}) {
  return (
    <div role="status" data-aviso-produtos
      className={`flex flex-col items-start gap-3 border border-[#e2e2e2] bg-white ${compacto ? "p-4" : "p-6 lg:p-8"}`}>
      <p className={`font-serif text-[#0B1F45] ${compacto ? "text-lg" : "text-xl lg:text-2xl"}`}>Os modelos não carregaram agora.</p>
      <p className="text-[#43474e] text-sm">Costuma ser rápido. Tente de novo em instantes.</p>
      <button type="button" onClick={onTentarDeNovo}
        className="inline-flex min-h-11 items-center font-semibold text-[#0B1F45] underline underline-offset-4 cursor-pointer">
        Tentar de novo
      </button>
    </div>
  );
}
