"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Cormorant_Garamond } from "next/font/google";
import { OpcaoCard, OpcaoMulti, Seta, cascata, foco, linkCls, campoCls } from "@/components/ContatoSheet";
import { SELOS } from "@/lib/pfb-textos";
import {
  CONHECIA, COMO_CONHECEU, COMO_DETALHE_MAX, INTERESSE, MAX_MOTIVOS, MOTIVOS, MOTIVO_OUTRO, MOTIVO_OUTRO_MAX,
  RECADO_MAX, RESPOSTAS_VAZIAS, RESULTADO, RESULTADO_DETALHE_MAX, RESULTADO_PROBLEMA, VIU_PAINEL,
  podaRespostas, querConsultor, respondeuAlgo, temDetalhe, type AcaoSaida, type OpcaoSaida, type RespostasSaida,
} from "@/lib/emails-arquitetos/saida";
import { TELAS_PREVIA, passoAnterior, progresso, proximoPasso, type Fim, type Passo } from "@/lib/emails-arquitetos/saida-caminho";

/**
 * "Sair da lista" passo a passo (dono, 07/12/2026; maquete aprovada v5).
 * Mesmo jeito do pré-contato (ContatoSheet): uma pergunta por tela, barra de
 * progresso, opções grandes que seguem sozinhas, cascata pc-* (desligada com
 * movimento reduzido). Cores do logo: barra azul → verde, seleção azul,
 * botões verdes com texto navy.
 *
 * Página dinâmica (dono, 08/12/2026): cada resposta decide a próxima pergunta
 * (o caminho está em src/lib/emails-arquitetos/saida-caminho.ts).
 * Abertura → já conhecia a Orbital? → (sim/ouviu) como conheceu? → já viu o
 * painel? → (especificou) como ficou o resultado? / (ainda não) o painel em 10
 * segundos; ou (não conhecia) apresentação da Orbital → faz sentido para os
 * seus projetos? → motivo (até 2) → (e-mails demais) e se fosse 1 por mês? →
 * recado → Pronto. Opção com campo embaixo ("Quem indicou?") não segue
 * sozinha: abre o campo e o Continuar. Voltar anda pelo caminho feito e
 * guarda as respostas; trocar uma resposta tira as do ramo que deixou de
 * valer. "Sair agora" no topo tira da lista na hora, com o que já foi respondido.
 */

const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: "400", display: "swap" });

const FOTO = "https://hjyquuhlnswzftqpebdi.supabase.co/storage/v1/object/public/site-images/projetos/rascunho-mw3nlo2d/1793889725277-img_7487.webp";
const ERRO = "Não deu para salvar agora. Tenta de novo em instantes?";
/** Id do campo que abre embaixo de uma opção ("Quem indicou?", "O que aconteceu?"). */
const ID_DETALHE = "sair-detalhe";

interface Props {
  e: string;
  t: string;
  email: string;
  nome: string | null;
  jaSaiu: boolean;
  /** Só fora de produção: nada é gravado. */
  previa?: boolean;
  /** Prévia: pula direto para uma tela (ver TELAS_PREVIA em saida-caminho.ts). */
  tela?: string;
}

interface Estado {
  modo: "abertura" | "perguntas" | "fim";
  passo: Passo;
  fim: Fim;
  /** Saiu sem responder nada ("Sair agora" na abertura, ou já tinha saído). */
  semResponder: boolean;
  r: RespostasSaida;
}

const VAZIO = RESPOSTAS_VAZIAS;

/** Estado inicial (e o da prévia, que pula para uma tela). */
function inicial(jaSaiu: boolean, tela?: string): Estado {
  const base: Estado = { modo: jaSaiu ? "fim" : "abertura", passo: "conhecia", fim: "saiu", semResponder: jaSaiu, r: VAZIO };
  const t = tela ? TELAS_PREVIA[tela] : undefined;
  if (!t) return base;
  const r = podaRespostas({ ...VAZIO, ...t.r });
  if (t.fim) return { ...base, modo: "fim", fim: t.fim, semResponder: !respondeuAlgo(r), r };
  return { ...base, modo: "perguntas", passo: t.passo ?? "conhecia", r };
}

/** Perguntas de escolha única: título, opções e o campo que guarda a resposta. */
type CampoUnico = "conhecia" | "como_conheceu" | "viu_painel" | "resultado" | "interesse";
interface Unica {
  titulo: (r: RespostasSaida) => string;
  lista: readonly OpcaoSaida[];
  campo: CampoUnico;
  /** O campo de texto que a opção com `detalhe` abre embaixo dela. */
  detalhe?: { campo: "como_detalhe" | "resultado_detalhe"; max: number; longo?: boolean };
}
const UNICAS: Partial<Record<Passo, Unica>> = {
  conhecia: { titulo: () => "Você já conhecia a Orbital antes dos nossos e-mails?", lista: CONHECIA, campo: "conhecia" },
  como: {
    titulo: (r) => (r.conhecia === "ouviu" ? "Onde você ouviu falar da Orbital?" : "Como você conheceu a Orbital?"),
    lista: COMO_CONHECEU,
    campo: "como_conheceu",
    detalhe: { campo: "como_detalhe", max: COMO_DETALHE_MAX },
  },
  painel: { titulo: () => "E o Painel Flexível em Fibra de Bambu, você já viu de perto?", lista: VIU_PAINEL, campo: "viu_painel" },
  resultado: {
    titulo: () => "Como ficou o resultado?",
    lista: RESULTADO,
    campo: "resultado",
    detalhe: { campo: "resultado_detalhe", max: RESULTADO_DETALHE_MAX, longo: true },
  },
  faz_sentido: { titulo: () => "Faz sentido para os seus projetos?", lista: INTERESSE, campo: "interesse" },
};

/** A tela está com uma opção que abriu campo (então tem o Continuar embaixo)? */
function campoAberto(passo: Passo, r: RespostasSaida): boolean {
  const u = UNICAS[passo];
  return !!u?.detalhe && temDetalhe(u.lista, r[u.campo]);
}

export default function SairDaLista({ e, t, email, nome, jaSaiu, previa = false, tela }: Props) {
  const [s, setS] = useState<Estado>(() => inicial(jaSaiu, previa ? tela : undefined));
  const [dir, setDir] = useState<1 | -1>(1);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(false);
  const corpoRef = useRef<HTMLDivElement | null>(null);
  const tituloRef = useRef<HTMLHeadingElement | null>(null);
  const avancoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const outroRef = useRef<HTMLInputElement | null>(null);
  const primeiraVez = useRef(true);

  const { r, passo } = s;
  const chave = s.modo === "perguntas" ? passo : s.modo === "fim" ? `fim-${s.fim}` : "abertura";

  // Cada tela começa do topo, com o foco no título (leitor de tela). Na
  // primeira pintura não rouba o foco.
  useEffect(() => {
    corpoRef.current?.scrollTo({ top: 0 });
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    tituloRef.current?.focus({ preventScroll: true });
  }, [chave]);

  useEffect(() => () => { if (avancoRef.current) clearTimeout(avancoRef.current); }, []);

  /** Segue para a próxima tela do caminho (calculado com as respostas do momento). */
  function avancar() {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    setErro(false);
    setDir(1);
    setS((x) => {
      const prox = proximoPasso(x.r, x.passo);
      return prox ? { ...x, modo: "perguntas", passo: prox } : x;
    });
  }

  /** Volta pelo caminho feito; da 1ª pergunta, para a abertura. */
  function voltar() {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    setErro(false);
    setDir(-1);
    setS((x) => {
      const ant = passoAnterior(x.r, x.passo);
      return ant ? { ...x, passo: ant } : { ...x, modo: "abertura", passo: "conhecia" };
    });
  }

  function comecar() {
    setErro(false);
    setDir(1);
    setS((x) => ({ ...x, modo: "perguntas", passo: "conhecia" }));
  }

  /**
   * Escolha única: marca e segue sozinha, com um respiro para ver a marca.
   * Opção com campo embaixo não segue: abre o campo (e o Continuar).
   */
  function escolher(u: Unica, v: string) {
    setS((x) => {
      const novo = { ...x.r, [u.campo]: v };
      // O texto do campo era da opção anterior ("Maria" não vira nome de evento).
      if (u.detalhe && x.r[u.campo] !== v) novo[u.detalhe.campo] = null;
      return { ...x, r: podaRespostas(novo) };
    });
    if (avancoRef.current) clearTimeout(avancoRef.current);
    if (u.detalhe && temDetalhe(u.lista, v)) {
      requestAnimationFrame(() => {
        const campo = document.getElementById(ID_DETALHE);
        campo?.focus({ preventScroll: true });
        campo?.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    avancoRef.current = setTimeout(avancar, 260);
  }

  function alternarMotivo(v: string) {
    setS((x) => {
      const atual = x.r.motivos;
      if (atual.includes(v)) return { ...x, r: podaRespostas({ ...x.r, motivos: atual.filter((m) => m !== v) }) };
      if (atual.length >= MAX_MOTIVOS) return x;
      return { ...x, r: { ...x.r, motivos: [...atual, v] } };
    });
    if (v === MOTIVO_OUTRO && !r.motivos.includes(v) && r.motivos.length < MAX_MOTIVOS) {
      requestAnimationFrame(() => {
        outroRef.current?.focus({ preventScroll: true });
        outroRef.current?.scrollIntoView({ block: "nearest" });
      });
    }
  }

  /** O que vai ao servidor: só o que vale no caminho feito, com os textos aparados. */
  function respostasParaEnviar(extra?: Partial<RespostasSaida>): RespostasSaida {
    const x = podaRespostas({ ...r, ...extra });
    const texto = (v: string | null) => v?.trim() || null;
    return {
      ...x,
      como_detalhe: texto(x.como_detalhe),
      resultado_detalhe: texto(x.resultado_detalhe),
      motivo_outro: texto(x.motivo_outro),
      recado: texto(x.recado),
    };
  }

  async function gravar(acao: AcaoSaida, respostas: RespostasSaida): Promise<boolean> {
    setEnviando(true);
    setErro(false);
    try {
      if (previa) {
        await new Promise((ok) => setTimeout(ok, 350));
        return true;
      }
      const res = await fetch("/api/emails-arquitetos/saida", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ e, t, acao, respostas }),
      });
      if (!res.ok) throw new Error(String(res.status));
      return true;
    } catch {
      setErro(true);
      return false;
    } finally {
      setEnviando(false);
    }
  }

  async function sair(extra?: Partial<RespostasSaida>, semResponder = false) {
    if (enviando) return;
    if (avancoRef.current) clearTimeout(avancoRef.current);
    const respostas = semResponder ? VAZIO : respostasParaEnviar(extra);
    if (await gravar("sair", respostas)) {
      setDir(1);
      setS((x) => ({ ...x, r: respostas, modo: "fim", fim: "saiu", semResponder: semResponder || !respondeuAlgo(respostas) }));
    }
  }

  async function mensal() {
    if (enviando) return;
    const respostas = respostasParaEnviar();
    if (await gravar("mensal", respostas)) {
      setDir(1);
      setS((x) => ({ ...x, r: respostas, modo: "fim", fim: "mensal" }));
    }
  }

  async function voltarParaLista() {
    if (enviando) return;
    if (await gravar("voltar", VAZIO)) {
      setDir(1);
      setS((x) => ({ ...x, modo: "fim", fim: "ficou" }));
    }
  }

  // Posição e total do caminho em que a pessoa está (cresce quando uma resposta acrescenta tela).
  const prog = progresso(r, passo);
  const fracao = s.modo === "fim" ? 1 : prog.fracao;
  const comBarra = s.modo !== "abertura";
  const rodape: TipoRodape | null =
    s.modo !== "perguntas" ? null
      : passo === "motivos" ? "motivos"
        : passo === "prazer" || passo === "painel_so" ? "entendi"
          : passo === "recado" ? "recado"
            : campoAberto(passo, r) ? "continuar"
              : null;

  return (
    <main className="min-h-lvh bg-white sm:bg-[#EFEDE8] sm:px-6 sm:pt-[max(24px,7dvh)] sm:pb-10 text-[#0B1F45]" style={{ touchAction: "manipulation" }}>
      <div
        className={[
          "pc-folha relative flex flex-col w-full bg-white overflow-hidden",
          "h-svh",
          "sm:h-auto sm:mx-auto sm:max-w-[640px] sm:max-h-[min(860px,calc(100dvh_-_2*max(24px,7dvh)))]",
          "sm:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.25)]",
        ].join(" ")}
      >
        {comBarra && (
          <Barra
            progresso={fracao}
            controles={s.modo === "perguntas"}
            onVoltar={voltar}
            onSairAgora={() => sair()}
            enviando={enviando}
            passo={prog.passo}
            total={prog.total}
          />
        )}

        {s.modo === "abertura" ? (
          <Abertura nome={nome} onResponder={comecar} onSairJa={() => sair(undefined, true)} enviando={enviando} erro={erro} tituloRef={tituloRef} corpoRef={corpoRef} />
        ) : (
          <>
            <div
              ref={corpoRef}
              className="flex-auto min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-5 sm:px-10"
              style={{ paddingBottom: "calc(1.75rem + env(safe-area-inset-bottom))" }}
            >
              <div key={chave} className={dir > 0 ? "pc-frente" : "pc-tras"}>
                {s.modo === "fim" ? (
                  <Final
                    fim={s.fim}
                    nome={nome}
                    email={email}
                    semResponder={s.semResponder}
                    consultor={querConsultor(r)}
                    problema={r.resultado === RESULTADO_PROBLEMA}
                    onVoltar={voltarParaLista}
                    enviando={enviando}
                    tituloRef={tituloRef}
                  />
                ) : (
                  <Pergunta
                    passo={passo}
                    r={r}
                    tituloRef={tituloRef}
                    enviando={enviando}
                    outroRef={outroRef}
                    onEscolher={escolher}
                    onDetalhe={(campo, max, v) => setS((x) => ({ ...x, r: { ...x.r, [campo]: v.slice(0, max) } }))}
                    onMotivo={alternarMotivo}
                    onOutro={(v) => setS((x) => ({ ...x, r: { ...x.r, motivo_outro: v.slice(0, MOTIVO_OUTRO_MAX) } }))}
                    onRecado={(v) => setS((x) => ({ ...x, r: { ...x.r, recado: v.slice(0, RECADO_MAX) } }))}
                    onMensal={mensal}
                    onSairMesmo={avancar}
                  />
                )}
                {erro && (
                  <p role="alert" className="mt-5 text-[15px] leading-snug text-[#b42318]">{ERRO}</p>
                )}
              </div>
            </div>

            {rodape && (
              <Rodape
                tipo={rodape}
                motivos={r.motivos.length}
                enviando={enviando}
                onContinuar={avancar}
                onPular={() => sair({ recado: null })}
                onConfirmar={() => sair()}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

// ── Barra do topo: voltar, progresso, "Sair agora" ─────────────────────────────
function Barra({ progresso, controles, onVoltar, onSairAgora, enviando, passo, total }: {
  progresso: number; controles: boolean; onVoltar: () => void; onSairAgora: () => void; enviando: boolean; passo: number; total: number;
}) {
  return (
    <div className="relative flex-none flex items-center gap-3 sm:gap-4 px-3 sm:px-5 box-content h-16 pt-[env(safe-area-inset-top)] sm:pt-0">
      <button
        type="button"
        onClick={onVoltar}
        aria-label="Voltar"
        className={`w-11 h-11 rounded-full flex items-center justify-center text-[#0B1F45] hover:bg-[#F6F5F2] transition-colors ${foco} ${controles ? "" : "invisible"}`}
        tabIndex={controles ? 0 : -1}
      >
        <Seta dir="esq" />
      </button>
      <div
        className="flex-1 h-1.5 rounded-full bg-[#e8ebf0] overflow-hidden"
        role="progressbar"
        aria-label="Progresso"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progresso * 100)}
        aria-valuetext={controles ? `Pergunta ${passo} de ${total}` : "Concluído"}
      >
        <div
          className="h-full w-full bg-[linear-gradient(90deg,#2F5FD0,#36A35C)] origin-left transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${progresso})` }}
        />
      </div>
      <button
        type="button"
        onClick={onSairAgora}
        disabled={enviando || !controles}
        className={`min-h-11 px-1.5 whitespace-nowrap text-[14px] text-[#2347A0] underline underline-offset-2 hover:text-[#0B1F45] disabled:opacity-60 ${foco} ${controles ? "" : "invisible"}`}
        tabIndex={controles ? 0 : -1}
      >
        Sair agora
      </button>
    </div>
  );
}

// ── Tela 1: abertura com a foto do Salão de Festas ────────────────────────────
function Abertura({ nome, onResponder, onSairJa, enviando, erro, tituloRef, corpoRef }: {
  nome: string | null; onResponder: () => void; onSairJa: () => void; enviando: boolean; erro: boolean;
  tituloRef: React.RefObject<HTMLHeadingElement | null>; corpoRef: React.RefObject<HTMLDivElement | null>;
}) {
  const botoes = (
    <div className="flex flex-col items-stretch gap-1.5">
      {erro && <p role="alert" className="mb-2 text-[15px] leading-snug text-[#b42318]">{ERRO}</p>}
      <button type="button" onClick={onResponder} className={`${botaoVerde} w-full`}>
        Responder e sair
        <Seta />
      </button>
      <button type="button" onClick={onSairJa} disabled={enviando} className={`${linkCls} self-center justify-center disabled:opacity-60`}>
        Sair agora, sem responder
      </button>
    </div>
  );
  return (
    <>
      <div ref={corpoRef} className="flex-auto min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain sm:flex sm:overflow-visible">
        <Foto />
        <div className="px-5 sm:flex sm:flex-1 sm:flex-col sm:justify-between sm:px-8 sm:py-9 pc-frente">
          <div>
            <h1
              ref={tituloRef}
              tabIndex={-1}
              className="mt-7 sm:mt-0 font-serif text-[27px] sm:text-[30px] leading-[1.15] tracking-[-0.01em] outline-none"
              style={{ textWrap: "balance" }}
            >
              {nome ? `Poxa, ${nome}, já vai? 🥺` : "Poxa, já vai? 🥺"}
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-[#43474e]">Antes de sair, umas perguntas rápidas, só de tocar. Leva menos de um minuto.</p>
          </div>
          <div className="hidden sm:block mt-8">{botoes}</div>
        </div>
      </div>
      <div className="sm:hidden flex-none bg-white px-5 pt-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
        {botoes}
      </div>
    </>
  );
}

/**
 * Foto de ponta a ponta com os dois rótulos (maquete v5, .hero/.rotulo1/.setas).
 * Palco de proporção fixa (374 × 470, a da maquete): a foto, as linhas, as
 * bolinhas e os nomes ficam todos no mesmo SVG/coordenadas, então os rótulos
 * continuam sobre a parede Bronze Armani e o balcão Imbuia em qualquer largura.
 *
 * Celular de tela baixa (Safari com as barras, navegador do Gmail): a moldura
 * encolhe até sobrar lugar para o título, o texto e os botões (100svh − 270 px),
 * no mínimo 62% do palco, e corta 60% do excesso em cima e 40% embaixo. Assim
 * do rótulo de cima (26% da altura) à bolinha de baixo (83%) tudo fica à vista.
 * No computador a moldura é o palco inteiro (340 × 427).
 */
function Foto() {
  return (
    <div className="relative w-full flex-none overflow-hidden bg-[#d9d4cb] [container-type:size] h-[min(125.67vw,max(78vw,calc(100svh_-_270px)))] sm:w-[340px] sm:h-[427.27px]">
      <div className="absolute left-0 w-full aspect-[374/470]" style={{ top: "calc((100cqh - 100cqw * 470 / 374) * 0.6)" }}>
        {/* Como na maquete: a foto 9% mais larga que a caixa, presa à esquerda, a 66% da altura. */}
        <div className="absolute left-0 top-0 h-full w-[109%]">
          <Image
            src={FOTO}
            alt="Salão de festas com parede curva em PFB Prime Bronze Armani e balcão em PFB Prime Imbuia"
            fill
            priority
            sizes="(max-width: 640px) 110vw, 380px"
            className="object-cover object-[0_66%]"
          />
        </div>
        <svg className={`absolute inset-0 w-full h-full ${cormorant.className}`} viewBox="0 0 374 470" aria-hidden>
          <g fill="none" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.35))" }}>
            <path d="M176 146 H 262 L 290 196" />
            <path d="M22 324 H 96 L 136 392" />
          </g>
          <g fill="#fff" style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,.35))" }}>
            <circle cx="290" cy="196" r="2.6" />
            <circle cx="136" cy="392" r="2.6" />
          </g>
          <g fill="#fff" fontSize="16.5" letterSpacing="0.33" style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,.45))" }}>
            <text x="176" y="137.5">PFB Prime | Bronze Armani</text>
            <text x="22" y="313.5">PFB Prime | Imbuia</text>
          </g>
        </svg>
      </div>
    </div>
  );
}

const botaoVerde = `min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold px-6 hover:bg-[#2f9150] transition-[background-color,transform] duration-150 motion-safe:active:scale-[0.98] disabled:opacity-60 ${foco}`;
const botaoContorno = `min-h-[52px] w-full inline-flex items-center justify-center rounded-full border border-[#d9dce1] bg-white text-[#0B1F45] text-[16px] font-medium px-6 hover:border-[#2347A0] transition-[border-color,transform] duration-150 motion-safe:active:scale-[0.98] ${foco}`;
const titulo = "font-serif text-[27px] sm:text-[32px] leading-[1.15] tracking-[-0.01em] text-[#0B1F45] outline-none";
const sub = "mt-3 text-[15px] leading-relaxed text-[#43474e] max-w-[52ch]";
const olho = "text-[13px] font-semibold uppercase tracking-[0.08em] text-[#2347A0]";


// ── Perguntas ─────────────────────────────────────────────────────────────────
function Pergunta({ passo, r, tituloRef, enviando, outroRef, onEscolher, onDetalhe, onMotivo, onOutro, onRecado, onMensal, onSairMesmo }: {
  passo: Passo; r: RespostasSaida; tituloRef: React.RefObject<HTMLHeadingElement | null>; enviando: boolean;
  outroRef: React.RefObject<HTMLInputElement | null>;
  onEscolher: (u: Unica, v: string) => void; onDetalhe: (campo: "como_detalhe" | "resultado_detalhe", max: number, v: string) => void;
  onMotivo: (v: string) => void; onOutro: (v: string) => void; onRecado: (v: string) => void; onMensal: () => void; onSairMesmo: () => void;
}) {
  const cabeca = (texto: string, mt = "mt-5") => (
    <h1 id="sair-titulo" ref={tituloRef} tabIndex={-1} className={`${mt} ${titulo}`} style={{ textWrap: "balance" }}>{texto}</h1>
  );

  const u = UNICAS[passo];
  if (u) {
    const d = u.detalhe;
    return (
      <>
        {cabeca(u.titulo(r))}
        <div role="radiogroup" aria-labelledby="sair-titulo" className="mt-6 space-y-3">
          {u.lista.map((o, k) => {
            const ativo = r[u.campo] === o.value;
            return (
              <div key={o.value}>
                <OpcaoCard k={k} cores="marca" label={o.label} ativo={ativo} onClick={() => onEscolher(u, o.value)} />
                {d && ativo && o.detalhe && (
                  <label className="pc-surge-curto block mt-3">
                    <span className="block text-[14px] text-[#43474e] mb-2">{o.detalhe}</span>
                    {d.longo ? (
                      <textarea
                        id={ID_DETALHE}
                        name={d.campo}
                        value={r[d.campo] ?? ""}
                        maxLength={d.max}
                        onChange={(ev) => onDetalhe(d.campo, d.max, ev.target.value)}
                        className={`${campoCls} block h-[120px] py-3.5 resize-none leading-snug scroll-mb-6 focus:border-[#2347A0]`}
                      />
                    ) : (
                      <input
                        id={ID_DETALHE}
                        name={d.campo}
                        value={r[d.campo] ?? ""}
                        maxLength={d.max}
                        onChange={(ev) => onDetalhe(d.campo, d.max, ev.target.value)}
                        autoComplete="off"
                        enterKeyHint="done"
                        className={`${campoCls} h-14 scroll-mb-6 focus:border-[#2347A0]`}
                      />
                    )}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (passo === "prazer" || passo === "painel_so") {
    return (
      <>
        <div className="mt-5 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/brand/orbital-simbolo.svg" alt="" width={34} height={34} className="w-[34px] h-[34px]" />
          <p className={olho}>Em 10 segundos</p>
        </div>
        {passo === "prazer" ? (
          <>
            {cabeca("Prazer, somos a Orbital 👋", "mt-2.5")}
            <p className="mt-2 text-[15px] leading-relaxed text-[#43474e]">Uma marca que fabrica revestimentos feitos para a Amazônia.</p>
          </>
        ) : (
          cabeca("Então olha só o Painel 👀", "mt-2.5")
        )}
        <p className="mt-3.5 border-l-[3px] border-[#2F5FD0] bg-[#EEF2FB] px-3.5 py-3 text-[14.5px] leading-normal">
          <b className="font-semibold">O Painel Flexível em Fibra de Bambu:</b> mármore e madeira em placas leves, para parede e teto.
        </p>
        <ul className="mt-[18px] grid grid-cols-2 gap-2.5">
          {SELOS.map((selo, k) => {
            // Xadrez da maquete: azul, verde / verde, azul / azul, verde.
            const verde = k % 4 === 1 || k % 4 === 2;
            return (
              <li
                key={selo.icone}
                style={cascata(k)}
                className={`pc-item flex items-center gap-2.5 bg-[#F6F5F2] px-2.5 py-3 border-t-[3px] ${verde ? "border-[#36A35C]" : "border-[#2F5FD0]"}`}
              >
                <span
                  aria-hidden
                  className={`flex-none w-[30px] h-[30px] ${verde ? "bg-[#2A8A4C]" : "bg-[#2347A0]"}`}
                  style={{
                    WebkitMask: `url(/images/selos/pfb-icone-${selo.icone}.svg) center / contain no-repeat`,
                    mask: `url(/images/selos/pfb-icone-${selo.icone}.svg) center / contain no-repeat`,
                  }}
                />
                <span className="text-[13.5px] leading-tight font-medium">{selo.nome}</span>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  if (passo === "motivos") {
    const marcados = r.motivos;
    return (
      <>
        {cabeca("O que fez você querer sair?")}
        <p className={sub}>Pode marcar até {MAX_MOTIVOS}.</p>
        <div role="group" aria-labelledby="sair-titulo" className="mt-[18px] space-y-3">
          {MOTIVOS.map((o, k) => {
            const ativo = marcados.includes(o.value);
            return (
              <div key={o.value}>
                <OpcaoMulti k={k} cores="marca" label={o.label} ativo={ativo} cheio={!ativo && marcados.length >= MAX_MOTIVOS} onClick={() => onMotivo(o.value)} />
                {o.value === MOTIVO_OUTRO && ativo && (
                  <label className="pc-surge-curto block mt-3">
                    <span className="block text-[14px] text-[#43474e] mb-2">Qual?</span>
                    <input
                      ref={outroRef}
                      name="motivo-outro"
                      value={r.motivo_outro ?? ""}
                      maxLength={MOTIVO_OUTRO_MAX}
                      onChange={(ev) => onOutro(ev.target.value)}
                      autoComplete="off"
                      enterKeyHint="done"
                      className={`${campoCls} h-14 focus:border-[#2347A0]`}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (passo === "mensal") {
    return (
      <>
        <p className={`mt-5 ${olho}`}>Antes de ir</p>
        {cabeca("E se fosse só 1 e‑mail por mês?", "mt-2")}
        <p className={sub}>Um e-mail por mês, com as novidades e os projetos novos em Manaus. Nada além disso.</p>
        <div role="radiogroup" aria-labelledby="sair-titulo" className="mt-6 space-y-3">
          <OpcaoCard k={0} cores="marca" label="Quero só 1 por mês 🙌" ativo={false} disabled={enviando} onClick={onMensal} />
          <OpcaoCard k={1} cores="marca" label="Não, quero sair mesmo" ativo={false} disabled={enviando} onClick={onSairMesmo} />
        </div>
      </>
    );
  }

  // Recado
  const recado = r.recado ?? "";
  return (
    <>
      {cabeca("Quer deixar um recado para a gente?")}
      <p className={sub}>A gente lê todos, um por um.</p>
      <label className="block mt-6">
        <span className="sr-only">Recado</span>
        <textarea
          name="recado"
          value={recado}
          maxLength={RECADO_MAX}
          onChange={(ev) => onRecado(ev.target.value)}
          placeholder="Escreva aqui, se quiser…"
          className={`${campoCls} block h-[170px] py-3.5 resize-none leading-snug focus:border-[#2347A0]`}
        />
        {recado.length > RECADO_MAX - 100 && (
          <span className="block mt-1 text-right text-[13px] text-[#43474e]" aria-live="polite">{recado.length}/{RECADO_MAX}</span>
        )}
      </label>
    </>
  );
}

// ── Barra de ação (só onde há o que fazer: escolha única segue sozinha) ──────
type TipoRodape = "motivos" | "entendi" | "recado" | "continuar";

function Rodape({ tipo, motivos, enviando, onContinuar, onPular, onConfirmar }: {
  tipo: TipoRodape; motivos: number; enviando: boolean; onContinuar: () => void; onPular: () => void; onConfirmar: () => void;
}) {
  const pode = tipo !== "motivos" || motivos > 0;
  return (
    <div className="relative flex-none bg-white px-5 sm:px-10 pt-3 border-t border-[#e8ebf0]" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
      {tipo === "entendi" ? (
        <button type="button" onClick={onContinuar} className={`${botaoVerde} w-full`}>
          Entendi, continuar
          <Seta />
        </button>
      ) : tipo === "recado" ? (
        <div className="flex items-center justify-between gap-4">
          <button type="button" onClick={onPular} disabled={enviando} className={`${linkCls} disabled:opacity-60`}>Pular</button>
          <button type="button" onClick={onConfirmar} disabled={enviando} aria-busy={enviando} className={botaoVerde}>
            Confirmar saída
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <span className="min-w-0 text-[14px] text-[#43474e]" aria-live="polite">{tipo === "motivos" && motivos ? `${motivos} de ${MAX_MOTIVOS}` : ""}</span>
          <button
            type="button"
            onClick={onContinuar}
            disabled={!pode}
            className={`flex-shrink-0 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full pl-6 pr-5 text-[16px] font-semibold transition-[background-color,color,transform] duration-150 ${foco} ${
              pode ? "bg-[#36A35C] text-[#0B1F45] hover:bg-[#2f9150] motion-safe:active:scale-[0.97]" : "bg-[#e8ebf0] text-[#5f6672] cursor-not-allowed"
            }`}
          >
            Continuar
            <Seta />
          </button>
        </div>
      )}
    </div>
  );
}

// ── Final: Pronto, Combinado ou Que bom que você ficou ────────────────────────
function Final({ fim, nome, email, semResponder, consultor, problema, onVoltar, enviando, tituloRef }: {
  fim: Fim; nome: string | null; email: string; semResponder: boolean;
  /** Quer saber mais ou prefere WhatsApp/Instagram: o 1º botão vira "Falar com um consultor". */
  consultor: boolean;
  /** Especificou e teve algum problema: uma linha a mais no "Pronto". */
  problema: boolean;
  onVoltar: () => void; enviando: boolean;
  tituloRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const textos: Record<Fim, { t: string; p: string }> = {
    saiu: {
      t: "Pronto, você saiu da lista.",
      p: semResponder
        ? `Você não recebe mais estes e-mails em ${email}. E se um dia um projeto pedir algo diferente, a gente continua aqui.`
        : `Obrigado pelas respostas${nome ? `, ${nome}` : ""}. Ajudam muito. 💚 E se um dia um projeto pedir algo diferente, a gente continua aqui.`,
    },
    mensal: { t: "Combinado! 🙌", p: `A partir de agora, só 1 e-mail por mês para ${email}. Obrigado por ficar com a gente. 💚` },
    ficou: { t: "Que bom que você ficou! 💚", p: "Você continua recebendo os nossos e-mails." },
  };
  const comConsultor = consultor && fim !== "ficou";
  return (
    <div>
      <span aria-hidden className="pc-marca mt-12 sm:mt-8 w-[72px] h-[72px] rounded-full bg-[linear-gradient(135deg,#2F5FD0,#36A35C)] text-white flex items-center justify-center">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
      <h1 ref={tituloRef} tabIndex={-1} className={`mt-[22px] ${titulo}`} style={{ textWrap: "balance" }}>{textos[fim].t}</h1>
      <p className={`${sub} break-words`}>{textos[fim].p}</p>
      {fim === "saiu" && problema && <p className={sub}>{"A gente vai ler o que você contou com atenção.\u00a0🙏"}</p>}
      {fim === "saiu" && <p className="mt-3.5 text-[13px] text-[#5f6672] break-words">Você saiu com {email}.</p>}
      <div className="mt-7 flex flex-col gap-2.5">
        {comConsultor ? (
          // <a> simples (não next/link): o pré-contato lê o ?contato ao carregar a página.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/?contato" style={cascata(0)} className={`pc-item ${botaoVerde} w-full`}>Falar com um consultor</a>
        ) : (
          <a href="/projetos" style={cascata(0)} className={`pc-item ${botaoContorno}`}>Ver os projetos em Manaus</a>
        )}
        <a href="https://www.instagram.com/orbitalrevestimentos/" target="_blank" rel="noopener noreferrer" style={cascata(1)} className={`pc-item ${botaoContorno}`}>
          Seguir @orbitalrevestimentos
        </a>
      </div>
      {fim === "saiu" && (
        <button type="button" onClick={onVoltar} disabled={enviando} className={`mt-5 ${linkCls} text-[14px] disabled:opacity-60`}>
          Saiu sem querer? Voltar para a lista
        </button>
      )}
    </div>
  );
}
