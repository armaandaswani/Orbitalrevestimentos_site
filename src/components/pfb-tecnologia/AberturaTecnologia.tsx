import Image from "next/image";
import Link from "next/link";
import { ROTAS } from "@/lib/rotas-produtos";
import { FOTO_MIOLO } from "@/lib/pfb-carbon";
import { TEXTOS_TECNOLOGIA as T } from "@/lib/pfb-tecnologia-textos";

/**
 * Abertura da página da tecnologia PFB (dono, 02/12/2026). O nome, uma frase e as
 * duas variantes lado a lado já na primeira tela: cada metade é um botão para
 * quem já sabe o que quer. Quem quer entender desce para a tecnologia.
 */
export default function AberturaTecnologia() {
  const metades = [
    { href: ROTAS.prime, nome: T.prime.nome, situacao: "Pronta-entrega", foto: "/images/academia/escadaria-residencial.jpg", alt: T.prime.alt, posicao: "50% 40%" },
    { href: ROTAS.luxury, nome: T.luxury.nome, situacao: "Em chegada", foto: FOTO_MIOLO.estudio.src, alt: T.luxury.alt, posicao: "50% 50%" },
  ];
  return (
    <section
      id="abertura"
      aria-labelledby="tec-titulo"
      className="flex flex-col bg-[#0B1F45] lg:min-h-[calc(100svh-5rem)] lg:flex-row"
    >
      <div className="ds-wrap flex flex-col justify-center pt-8 pb-6 lg:w-[38%] lg:max-w-none lg:px-14 lg:py-16">
        <h1 id="tec-titulo" className="font-serif pfb-h1 text-white">{T.abertura.titulo}</h1>
        <p className="pfb-corpo mt-3 text-[#F6F5F2]/85 lg:mt-6">{T.abertura.lead}</p>
        <a
          href="#comum"
          className="mt-4 inline-flex min-h-11 items-center self-start pfb-legenda text-white underline decoration-1 underline-offset-4 hover:decoration-2 lg:mt-8"
        >
          {T.abertura.conhecer}<span aria-hidden="true" className="ml-1.5">↓</span>
        </a>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-px bg-[#0B1F45] lg:min-h-0">
        {metades.map((m) => (
          <Link
            key={m.href}
            href={m.href}
            data-escolher
            className="group relative flex h-[min(44svh,24rem)] flex-col justify-end lg:h-auto overflow-hidden p-4 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white lg:p-8"
          >
            <Image
              src={m.foto}
              alt={m.alt}
              fill
              preload
              sizes="(min-width: 1024px) 31vw, 50vw"
              className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              style={{ objectPosition: m.posicao }}
            />
            <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#0B1F45]/85 via-[#0B1F45]/20 to-transparent" />
            <span className="relative pfb-legenda text-white/75">{m.situacao}</span>
            <span className="relative mt-1 flex items-center justify-between font-serif text-[1.375rem] leading-tight text-white lg:text-t2">
              {m.nome}
              <span aria-hidden="true" className="ml-2 text-base transition-transform group-hover:translate-x-1 motion-reduce:transition-none">→</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
