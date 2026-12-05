"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ModeloAberto, { type ModeloCatalogo } from "@/components/pfb-catalogo/ModeloAberto";
import { fotosDoProduto, MATERIAL_PRIME } from "@/components/pfb-catalogo/fotos";
import { useTravaRolagem } from "@/components/pfb-catalogo/useTravaRolagem";
import { useVoltarFecha } from "@/components/pfb-catalogo/useVoltarFecha";
import { CATALOGO_PATH } from "@/lib/product-link";

/** Uma carta do leque: a foto do estúdio, o modelo que ela mostra e a posição no leque. */
export interface CartaLeque {
  arquivo: string;
  /** Nome do modelo no catálogo (o código do nome do arquivo é antigo; o nome é o que casa). */
  nome: string;
  r: number;
  x: number;
  par: number;
}

type Produto = ModeloCatalogo & {
  linha: "Classic" | "Brilliance" | "Elegance";
  product_images?: { image_path: string; sort_order: number }[];
};

/** Um pedido só por visita, feito no primeiro toque (ou ao passar o mouse) no leque. */
let pedido: Promise<Produto[]> | null = null;
function carregarProdutos(): Promise<Produto[]> {
  pedido ??= fetch("/api/products")
    .then((r) => (r.ok ? r.json() : []))
    .then((d: unknown) => (Array.isArray(d) ? (d as Produto[]) : []))
    .catch(() => { pedido = null; return []; });
  return pedido;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * As cinco amostras do leque da página do PFB Prime (LinhasPfb). Tocar numa
 * carta abre o modelo como no catálogo (ModeloAberto: fotos, consultor e o
 * painel Detalhes com textura, QR Code e compartilhar), e as setas de cima
 * passam pelas cinco. Os dados vêm de /api/products, os mesmos do catálogo.
 * Um modelo que saiu do catálogo leva ao catálogo inteiro.
 */
export default function AmostrasPrime({ cartas }: { cartas: readonly CartaLeque[] }) {
  const [modelos, setModelos] = useState<Produto[]>([]);
  const [aberto, setAberto] = useState<number | null>(null);
  const [foto, setFoto] = useState(0);
  const [quebradas, setQuebradas] = useState<ReadonlySet<string>>(() => new Set());
  const quebrou = useCallback((url: string) => setQuebradas((q) => (q.has(url) ? q : new Set(q).add(url))), []);
  const ultimo = useRef<string | null>(null);

  const abrir = async (i: number) => {
    const lista = await carregarProdutos();
    const achados = cartas
      .map((c) => lista.find((p) => semAcento(p.name) === semAcento(c.nome)))
      .filter((p): p is Produto => !!p);
    const alvo = achados.find((p) => semAcento(p.name) === semAcento(cartas[i].nome));
    if (!alvo) { window.location.assign(CATALOGO_PATH); return; }
    setModelos(achados);
    setFoto(0);
    setAberto(achados.indexOf(alvo));
  };

  const fechar = useCallback(() => setAberto(null), []);
  // Voltar do navegador fecha o detalhe em vez de sair da página.
  useVoltarFecha(aberto !== null, fechar);
  // Depois do useVoltarFecha: a entrada do histórico guarda a rolagem antes da trava zerá-la.
  useTravaRolagem(aberto !== null);
  const ir = useCallback((i: number) => { setAberto(i); setFoto(0); }, []);

  // Ao fechar, o foco volta à carta que abriu (se o visitante passou por outros modelos, à do último visto).
  const modelo = aberto === null ? null : modelos[aberto];
  const nomeAberto = modelo?.name ?? null;
  useEffect(() => {
    if (nomeAberto) { ultimo.current = nomeAberto; return; }
    const nome = ultimo.current;
    if (!nome) return;
    ultimo.current = null;
    document.querySelector<HTMLElement>(`[data-amostra="${CSS.escape(semAcento(nome))}"]`)?.focus({ preventScroll: true });
  }, [nomeAberto]);

  const fotos = modelo ? fotosDoProduto(modelo).filter((u) => !quebradas.has(u)) : [];

  return (
    <>
      {cartas.map(({ arquivo, nome, r, x, par }, i) => (
        <button
          key={arquivo}
          type="button"
          data-carta={i}
          data-teste="amostra-prime"
          data-amostra={semAcento(nome)}
          aria-label={`Ver o modelo ${nome}`}
          onPointerEnter={() => void carregarProdutos()}
          onFocus={() => void carregarProdutos()}
          onClick={() => void abrir(i)}
          className="pfb-leque-carta absolute left-1/2 bottom-6 -ml-16 h-[171px] w-32 cursor-pointer overflow-hidden border-[3px] border-white bg-[#F6F5F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2347A0] lg:bottom-8 lg:-ml-[90px] lg:h-[240px] lg:w-[180px]"
          style={{ "--r": `${r}deg`, "--x": `${x}px`, "--par": par, zIndex: 3 - par } as React.CSSProperties}
        >
          {/* A placa ocupa a metade do meio da foto do estúdio (52% 50%).
              Ampliada 1,5× a partir da borda de dentro da carta, ela vai para a
              faixa de fora, a que as cartas de dentro deixam à vista: cada carta
              mostra a placa e a textura, não o fundo cinza (a do centro amplia
              pelo meio). Só a imagem muda; o transform da carta é o do CSS. */}
          <Image
            src={`/images/catalogue/${arquivo}.jpeg`}
            alt=""
            fill
            sizes="(min-width: 1024px) 270px, 192px"
            className={`object-cover object-[52%_50%] scale-150 ${r < 0 ? "origin-right" : r > 0 ? "origin-left" : "origin-center"}`}
          />
        </button>
      ))}

      {/* No body: dentro do leque, um ancestral com transform prenderia o position: fixed do modelo. */}
      {modelo && aberto !== null && createPortal(
        <ModeloAberto
          modelo={modelo}
          fotos={fotos}
          foto={Math.min(foto, Math.max(0, fotos.length - 1))}
          setFoto={setFoto}
          material={MATERIAL_PRIME[modelo.linha]}
          posicao={aberto}
          total={modelos.length}
          anterior={aberto > 0 ? () => ir(aberto - 1) : undefined}
          proximo={aberto < modelos.length - 1 ? () => ir(aberto + 1) : undefined}
          fechar={fechar}
          quebrou={quebrou}
        />,
        document.body,
      )}
    </>
  );
}
