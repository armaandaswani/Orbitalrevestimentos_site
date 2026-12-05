"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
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
 * voltar do navegador funciona. Dono, 05/12/2026: no celular rolava de lado e
 * cortava os nomes; agora as três abas dividem a largura em partes iguais, sem
 * rolagem, com a situação curta embaixo do nome.
 */
export default function BarraCatalogo() {
  const pathname = usePathname();
  const atual = produtoDoCaminho(pathname);
  const oculto = useSyncExternalStore(assinarCabecalho, cabecalhoOculto, () => false);
  return (
    <nav
      aria-label="Catálogos"
      data-barra-catalogo
      className={`fixed inset-x-0 top-20 z-[45] border-b border-[#e8e8e8] bg-white/95 backdrop-blur-sm transition-transform duration-300 motion-reduce:transition-none ${oculto ? "-translate-y-20" : ""}`}
    >
      <ul className="ds-wrap grid grid-cols-3 sm:flex sm:gap-2">
        {ABAS_CATALOGO.map((a) => {
          const esta = atual === a.chave;
          return (
            <li key={a.chave} className="min-w-0 sm:shrink-0">
              <Link
                href={a.href}
                data-aba={a.chave}
                aria-current={esta ? "page" : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center px-1 text-center sm:items-start sm:px-5 sm:text-left ${esta ? "text-[#0B1F45]" : "text-[#0B1F45]/50 hover:text-[#0B1F45]/80"}`}
              >
                <span className="font-serif text-[0.9375rem] leading-tight whitespace-nowrap min-[400px]:text-[1rem] sm:text-[1.0625rem]">{a.nome}</span>
                <span className="mt-1 flex max-w-full items-center gap-1.5 text-[11px] leading-none whitespace-nowrap sm:mt-0.5 sm:text-sobre">
                  <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${a.chave === "prime" ? "bg-[#36A35C]" : "bg-[#B79B6C]"}`} />
                  <span className="truncate sm:hidden">{a.curta}</span>
                  <span className="hidden sm:inline">{a.situacao}</span>
                </span>
                <span aria-hidden className={`absolute inset-x-2 -bottom-px h-0.5 bg-[#0B1F45] transition-transform duration-300 motion-reduce:transition-none sm:inset-x-5 ${esta ? "scale-x-100" : "scale-x-0"}`} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
