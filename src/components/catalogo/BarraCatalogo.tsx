"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { ABAS_CATALOGO, produtoDoCaminho } from "@/lib/rotas-produtos";

/** O cabeçalho do site se recolhe ao descer (data-oculto): a barra sobe junto. */
function assinarCabecalho(aviso: () => void) {
  const cab = document.querySelector("header[data-site]");
  if (!cab) return () => {};
  const mo = new MutationObserver(aviso);
  mo.observe(cab, { attributes: true, attributeFilter: ["data-oculto"] });
  return () => mo.disconnect();
}
const cabecalhoOculto = () => document.querySelector("header[data-site]")?.hasAttribute("data-oculto") ?? false;

/**
 * Barra do catálogo único (dono, 02/12/2026): PFB Prime | PFB Luxury | TechStone.
 * Fica fixa logo abaixo do cabeçalho e sobe quando ele se recolhe. A troca é
 * navegação entre rotas irmãs do Next: instantânea, cada uma com seu link, e o
 * voltar do navegador funciona. No celular rola de lado se não couber, com o
 * produto atual à vista.
 */
export default function BarraCatalogo() {
  const pathname = usePathname();
  const atual = produtoDoCaminho(pathname);
  const oculto = useSyncExternalStore(assinarCabecalho, cabecalhoOculto, () => false);
  const ativa = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    ativa.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [atual]);

  return (
    <nav
      aria-label="Catálogos"
      data-barra-catalogo
      className={`fixed inset-x-0 top-20 z-[45] border-b border-[#e8e8e8] bg-white/95 backdrop-blur-sm transition-transform duration-300 motion-reduce:transition-none ${oculto ? "-translate-y-20" : ""}`}
    >
      <ul className="ds-wrap flex gap-1 overflow-x-auto scrollbar-none sm:gap-2">
        {ABAS_CATALOGO.map((a) => {
          const esta = atual === a.chave;
          return (
            <li key={a.chave} className="shrink-0">
              <Link
                ref={esta ? ativa : undefined}
                href={a.href}
                data-aba={a.chave}
                aria-current={esta ? "page" : undefined}
                className={`relative flex min-h-14 flex-col justify-center px-3 sm:px-5 ${esta ? "text-[#0B1F45]" : "text-[#0B1F45]/50 hover:text-[#0B1F45]/80"}`}
              >
                <span className="font-serif text-[1rem] leading-tight sm:text-[1.0625rem]">{a.nome}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none sm:text-sobre">
                  <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${a.chave === "prime" ? "bg-[#36A35C]" : "bg-[#B79B6C]"}`} />
                  {a.situacao}
                </span>
                <span aria-hidden className={`absolute inset-x-3 -bottom-px h-0.5 bg-[#0B1F45] transition-transform duration-300 motion-reduce:transition-none sm:inset-x-5 ${esta ? "scale-x-100" : "scale-x-0"}`} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
