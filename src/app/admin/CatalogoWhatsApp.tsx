"use client";

import { useRef, useState } from "react";
import { btnGhost, btnPrimary, cardCls, inputCls } from "./ui";
import { copiarTexto } from "./copiar";

/**
 * Link secreto da lista de produtos para o catálogo do WhatsApp Business (dono,
 * 06/12/2026). O Meta Commerce Manager lê o link uma vez por dia; os modelos do
 * catálogo do site com preço aparecem no WhatsApp com foto, preço por placa e link.
 */
export default function CatalogoWhatsApp() {
  const [url, setUrl] = useState("");
  const [aberto, setAberto] = useState(false);
  const [copiado, setCopiado] = useState<"ok" | "a-mao" | null>(null);
  const [erro, setErro] = useState("");
  const campo = useRef<HTMLInputElement>(null);

  async function mostrar() {
    setAberto(true);
    if (url) return;
    const res = await fetch("/api/admin/catalogo-meta", { cache: "no-store" });
    if (res.ok) setUrl((await res.json()).url);
    else setErro("Não foi possível gerar o link. Entre de novo no painel e tente outra vez.");
  }
  async function copiar() {
    if (await copiarTexto(url, campo.current)) {
      setCopiado("ok");
      setTimeout(() => setCopiado(null), 2000);
    } else setCopiado("a-mao");
  }

  return (
    <div className={`${cardCls} p-4 mb-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[#0B1F45] text-sm font-semibold">Catálogo do WhatsApp</p>
          <p className="text-[#74777f] text-xs mt-0.5">Os modelos do PFB Prime do catálogo do site aparecem no WhatsApp Business, com foto, preço por placa e link do modelo. Atualiza sozinho uma vez por dia.</p>
        </div>
        {!aberto && <button type="button" onClick={mostrar} className={btnGhost}>Mostrar link</button>}
      </div>
      {aberto && (
        <div className="mt-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input ref={campo} readOnly value={erro || url || "Carregando…"} onFocus={(ev) => ev.currentTarget.select()} className={`${inputCls} w-full font-mono text-[11px]`} aria-label="Link do catálogo do WhatsApp" />
            <button type="button" onClick={copiar} disabled={!url} className={`${btnPrimary} w-full sm:w-auto whitespace-nowrap`}>{copiado === "ok" ? "Copiado ✓" : "Copiar link"}</button>
          </div>
          {copiado === "a-mao" && <p role="status" className="mt-2 text-xs text-[#9a3412]">Este navegador não deixou copiar sozinho. O link já está selecionado: copie à mão (⌘C no Mac; no celular, toque e segure → Copiar).</p>}
          <ol className="mt-3 text-xs text-[#43474e] list-decimal pl-5 space-y-1">
            <li>No computador, abra o <strong>Commerce Manager</strong> do Meta e crie um catálogo de <strong>E-commerce</strong> chamado Orbital.</li>
            <li>No catálogo, adicione os itens por <strong>feed de dados</strong> com link agendado: cole este link, atualização <strong>diária</strong>, moeda <strong>BRL</strong>.</li>
            <li>No celular, no catálogo do WhatsApp Business, toque em <strong>Connect a catalog from Meta Business Suite</strong> e escolha o catálogo Orbital. Antes, tire um print dos itens atuais: eles podem ser trocados pelos do site.</li>
          </ol>
          <p className="mt-2 text-[11px] text-[#74777f]">Entra só modelo do PFB Prime ativo, visível no catálogo, com foto e preço. Para tirar um modelo, desmarque &quot;Exibir no catálogo público&quot; ou deixe o preço vazio. O link é secreto: não compartilhe.</p>
        </div>
      )}
    </div>
  );
}
