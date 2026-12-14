"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ACOMPANHA, CIDADES, CONHECE, ESCRITORIO_MAX, EVENTO_CONTATO, ORIGEM_EMAIL, ORIGEM_INSTAGRAM, PERFIS, PRAZOS, PROJETO_ARQ, TEM_MODELO, VALORIZA,
  VISITA_DIAS, VISITA_DIA_TANTO, VISITA_LOCAL, VISITA_LOCAL_MAX, VISITA_PERIODO, visitaRespondida,
  areaTexto, linkWhatsappContato, pendenciasContato, visitaTexto,
  type ProdutoContato, type RespostasContato,
} from "@/lib/contato";
import { modelosDoProjeto } from "@/lib/projeto-modelos";
import { lerCupom } from "@/lib/cupom-indicacao";

/**
 * Pré-contato — o único caminho até o WhatsApp da Orbital (abrirContato, de
 * qualquer botão do site e do assistente de IA, ou ?contato na URL).
 *
 * Uma pergunta por tela, com barra de progresso: responder vira tocar numa
 * opção, sem a cara de questionário. Dois fluxos, o mesmo formulário:
 *   A. veio de um produto → o revestimento já vem escolhido;
 *   B. veio de qualquer outro lugar → a primeira tela é o catálogo visual
 *      (fotos grandes, ampliar, projetos com aquele modelo).
 * Depois: já conhece o Painel Flexível em Fibra de Bambu? (se não, 3 pontos
 * rápidos) → perfil (proprietário: tem arquiteto?) → o que valoriza → quando →
 * medidas → cidade → enviar. Medidas e nome são opcionais. O WhatsApp do
 * cliente não é pedido: a conversa já traz o número.
 *
 * Arquiteto (dono, 09/12/2026): depois de "Sou arquiteto" vem "Tem um projeto
 * agora?" no lugar do que valoriza, quando e medidas, e o nome é pedido no
 * fim. Quem toca em "Receber as amostras" no e-mail aos arquitetos
 * (?contato&utm_medium=arquitetos, com a=…&k=… assinados) vê só quatro telas:
 * modelos (pode pular: a gente leva o mostruário), projeto agora, onde e
 * quando prefere a visita (tudo opcional, começa em "No meu escritório") e o
 * resumo com o nome já preenchido.
 *
 * Instagram (dono, 14/12/2026): o link /ig abre com a origem marcada. A
 * primeira tela pergunta "Você já escolheu um modelo?"; só quem diz "Sim" vê
 * o catálogo, e a mensagem leva "Cheguei pelo: Instagram".
 *
 * Layout: no celular, tela cheia (100dvh, a área visível, com o branco
 * seguindo por baixo das barras do navegador até 100lvh, para a página de
 * trás nunca aparecer sob a barra translúcida do Safari); no computador,
 * cartão com a altura do conteúdo, preso ao topo para o título não pular de
 * uma pergunta para outra. A barra de ação só aparece quando tem o que fazer
 * (escolha única segue sozinha).
 * Movimento: só transform/opacity (globals.css, classes pc-*), desligado com
 * prefers-reduced-motion.
 */

type Passo = "temModelo" | "modelo" | "conhece" | "explica" | "perfil" | "acompanha" | "projeto" | "visita" | "valoriza" | "prazo" | "medidas" | "cidade" | "fim";
type Opcao = { readonly value: string; readonly label: string };

interface ModeloCatalogo {
  code: string;
  name: string;
  linha: string;
  fotos: string[];
}
interface ProjetoCatalogo {
  title: string;
  image: string;
  codigos: string[];
}
interface Catalogo {
  modelos: ModeloCatalogo[];
  projetos: ProjetoCatalogo[];
}

const LINHAS: { key: string; desc: string }[] = [
  { key: "Classic", desc: "Mármore fosco" },
  { key: "Brilliance", desc: "Mármore polido" },
  { key: "Elegance", desc: "Madeira texturizada" },
];

/** Amostras do e-mail aos arquitetos: até 3 modelos. Cliente escolhe um só (dono, 14/12/2026). */
const MAX_MODELOS = 3;

/** Passos de escolha única: tocar na opção já segue para o próximo. */
const AUTOMATICOS: readonly Passo[] = ["temModelo", "conhece", "perfil", "acompanha", "projeto", "valoriza", "prazo"];

// Catálogo do pré-contato: as mesmas rotas públicas (e em cache) do site.
let catalogoPromise: Promise<Catalogo> | null = null;
function carregarCatalogo(): Promise<Catalogo> {
  if (!catalogoPromise) {
    catalogoPromise = Promise.all([
      fetch("/api/products").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      fetch("/api/projects/photos").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ]).then(([prods, projs]) => {
      type ProdRow = { code?: string; name?: string; linha?: string; image_path?: string; product_images?: { image_path: string; sort_order?: number }[] };
      type ProjRow = { title?: string; image_after?: string; product_code?: string | null; extra_product_codes?: string[] | null };
      const modelos = (Array.isArray(prods) ? (prods as ProdRow[]) : [])
        .filter((p) => p.code && p.image_path)
        .map((p) => {
          const extras = [...(p.product_images ?? [])]
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
            .map((i) => i.image_path);
          return {
            code: p.code!,
            name: p.name || p.code!,
            linha: p.linha || "",
            fotos: [...new Set([p.image_path!, ...extras].filter(Boolean))],
          };
        });
      const projetos = (Array.isArray(projs) ? (projs as ProjRow[]) : [])
        .filter((p) => p.image_after)
        .map((p) => ({ title: p.title || "Projeto", image: p.image_after!, codigos: modelosDoProjeto(p) }));
      // Falhou tudo: deixa tentar de novo na próxima abertura.
      if (!modelos.length) catalogoPromise = null;
      return { modelos, projetos };
    });
  }
  return catalogoPromise;
}

function ehObrigatorioOk(p: Passo, r: RespostasContato, produtos: ProdutoContato[], semCatalogo: boolean): boolean {
  switch (p) {
    // Sem fotos (catálogo não carregou), segue sem modelo: o consultor mostra.
    // Arquiteto pode pular: o consultor leva o mostruário.
    case "modelo": return produtos.length > 0 || semCatalogo || r.perfil === "arquiteto";
    case "temModelo": return !!r.temModelo;
    case "conhece": return !!r.conhece;
    case "perfil": return !!r.perfil;
    case "acompanha": return !!r.acompanha;
    case "projeto": return !!r.projeto;
    case "valoriza": return !!r.valoriza;
    case "prazo": return !!r.prazo;
    case "cidade": return !!r.cidade && (r.cidade !== "outra" || !!r.cidadeOutra?.trim());
    // Dia e período obrigatórios (dono, 11/12/2026); "Tanto faz" conta como resposta.
    case "visita": return visitaRespondida(r);
    default: return true;
  }
}

export const foco = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36A35C] focus-visible:ring-offset-2";
export const linkCls = `inline-flex items-center min-h-11 px-1 -mx-1 text-[15px] text-[#2347A0] underline underline-offset-2 hover:text-[#0B1F45] ${foco}`;
export const campoCls = "w-full border border-[#d9dce1] bg-white px-4 text-[17px] text-[#0B1F45] placeholder-[#9aa0aa] focus:outline-none focus:border-[#0B1F45] focus-visible:ring-2 focus-visible:ring-[#36A35C]";

/** Índice da animação em cascata (globals.css, .pc-item). */
export const cascata = (k: number) => ({ "--i": k }) as React.CSSProperties;

export function Seta({ dir = "dir" }: { dir?: "dir" | "esq" }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      {dir === "dir" ? <path d="M5 12h14M13 6l6 6-6 6" /> : <path d="M19 12H5M11 6l-6 6 6 6" />}
    </svg>
  );
}

function IconeWhats() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

/**
 * Cores das opções. "padrao": as do pré-contato (navy e verde). "marca": as
 * do logo, azul (página /sair): borda e fundo azuis, bolinha/quadrado azul
 * com a marca branca. Classes inteiras, para o Tailwind achar cada uma.
 */
const CORES_OPCAO = {
  padrao: {
    caixa: ["border-[#0B1F45] bg-[#F6F5F2]", "border-[#d9dce1] bg-white hover:border-[#0B1F45]"],
    marca: "border-[#36A35C] bg-[#36A35C]",
    bolinha: "bg-[#0B1F45]",
    visto: "text-[#0B1F45]",
  },
  marca: {
    caixa: ["border-[#2347A0] bg-[#EEF2FB]", "border-[#d9dce1] bg-white hover:border-[#2347A0]"],
    marca: "border-[#2347A0] bg-[#2347A0]",
    bolinha: "bg-white",
    visto: "text-white",
  },
} as const;
export type CoresOpcao = keyof typeof CORES_OPCAO;

/** Uma opção grande, com a bolinha à direita (escolha única). */
export function OpcaoCard({ label, ativo, onClick, k = 0, cores = "padrao", disabled = false }: { label: string; ativo: boolean; onClick: () => void; k?: number; cores?: CoresOpcao; disabled?: boolean }) {
  const c = CORES_OPCAO[cores];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={ativo}
      disabled={disabled}
      onClick={onClick}
      style={cascata(k)}
      className={`pc-item w-full min-h-[64px] flex items-center justify-between gap-4 px-5 py-4 text-left border transition-[border-color,background-color,transform] duration-150 motion-safe:active:scale-[0.985] ${foco} ${
        ativo ? c.caixa[0] : c.caixa[1]
      }`}
    >
      <span className="text-[17px] leading-snug text-[#0B1F45] font-medium">{label}</span>
      <span
        aria-hidden
        className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors duration-150 ${
          ativo ? c.marca : "border-[#b9bec7]"
        }`}
      >
        {ativo && <span className={`pc-marca w-2.5 h-2.5 rounded-full ${c.bolinha}`} />}
      </span>
    </button>
  );
}

export function Opcoes({ rotulo, opcoes, valor, onPick }: { rotulo: string; opcoes: readonly Opcao[]; valor?: string; onPick: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="space-y-3">
      {opcoes.map((o, k) => (
        <OpcaoCard key={o.value} k={k} label={o.label} ativo={valor === o.value} onClick={() => onPick(o.value)} />
      ))}
    </div>
  );
}

/** Opção de escolha múltipla, com o quadrado à direita. */
export function OpcaoMulti({ label, ativo, cheio, onClick, k, cores = "padrao" }: { label: string; ativo: boolean; cheio: boolean; onClick: () => void; k: number; cores?: CoresOpcao }) {
  const c = CORES_OPCAO[cores];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={ativo}
      aria-disabled={cheio}
      onClick={() => !cheio && onClick()}
      style={cascata(k)}
      className={`pc-item w-full min-h-[64px] flex items-center justify-between gap-4 px-5 py-4 text-left border transition-[border-color,background-color,transform,opacity] duration-150 motion-safe:active:scale-[0.985] ${foco} ${
        ativo ? c.caixa[0] : c.caixa[1]
      } ${cheio ? "opacity-50 cursor-not-allowed hover:border-[#d9dce1]" : ""}`}
    >
      <span className="text-[17px] leading-snug text-[#0B1F45] font-medium">{label}</span>
      <span
        aria-hidden
        className={`flex-shrink-0 w-6 h-6 rounded-[5px] border-2 flex items-center justify-center transition-colors duration-150 ${
          ativo ? `${c.marca} ${c.visto}` : "border-[#b9bec7]"
        }`}
      >
        {ativo && (
          <svg className="pc-marca" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5L20 7" /></svg>
        )}
      </span>
    </button>
  );
}

/** A apresentação rápida do painel: 3 pontos, só fatos da marca. */
const PONTOS: { t: string; d: string; icone: React.ReactNode }[] = [
  {
    t: "Leve e flexível",
    d: "Cerca de 11 kg por placa de 2,90 × 1,20 m, feito de fibra de bambu renovável.",
    icone: <path d="M20 4C11 4 5 9 5 16c0 1.4.3 2.7.8 4M20 4c0 9-5 15-12 15M20 4L9 15" />,
  },
  {
    t: "Resiste à umidade e ao calor",
    // Dono, 08/12/2026: para o cliente final, "absorve 0,2% de umidade" soa como
    // "vai estragar". Aqui fica o que tranquiliza; o número mora na ficha técnica.
    d: "Não propaga chamas. Resistente a mofo e cupim.",
    icone: <path d="M12 3s6 6.4 6 11a6 6 0 01-12 0c0-4.6 6-11 6-11z" />,
  },
  {
    t: "Instalação rápida e limpa",
    d: "Em paredes e tetos.",
    icone: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  },
];

export default function ContatoSheet() {
  const [aberto, setAberto] = useState(false);
  // Cupom de indicação do parceiro guardado do link (lido ao abrir: o localStorage só existe no navegador).
  const [cupomIndicacao, setCupomIndicacao] = useState<string | null>(null);
  useEffect(() => { if (aberto) setCupomIndicacao(lerCupom()); }, [aberto]);
  // Fluxo A (veio do produto): pula a escolha do modelo.
  const [fixo, setFixo] = useState(false);
  const [produtos, setProdutos] = useState<ProdutoContato[]>([]);
  const [r, setR] = useState<RespostasContato>({});
  // Veio do botão do e-mail aos arquitetos (campanha e o link assinado).
  const [doEmail, setDoEmail] = useState<{ campanha: string; a?: string; k?: string } | null>(null);
  // Cliente escolhe um modelo só; as amostras do arquiteto seguem até 3.
  const maxModelos = doEmail ? MAX_MODELOS : 1;
  const [erroNome, setErroNome] = useState(false);
  const nomeRef = useRef<HTMLInputElement | null>(null);
  const [i, setI] = useState(0);
  // Direção da última troca de pergunta (a nova entra pelo lado certo).
  const [dir, setDir] = useState<1 | -1>(1);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [erroCatalogo, setErroCatalogo] = useState(false);
  const [vendo, setVendo] = useState<{ code: string; aba: "fotos" | "projetos" } | null>(null);
  // Linhas finas que só aparecem quando há conteúdo rolado acima / abaixo.
  const [bordas, setBordas] = useState({ topo: false, base: false });
  // Campo-isca anti-robô: fora da tela, só robô preenche.
  const [isca, setIsca] = useState("");
  const folhaRef = useRef<HTMLDivElement | null>(null);
  const corpoRef = useRef<HTMLDivElement | null>(null);
  const tituloRef = useRef<HTMLHeadingElement | null>(null);
  const avancoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cidadeOutraRef = useRef<HTMLInputElement | null>(null);
  const localOutroRef = useRef<HTMLInputElement | null>(null);

  const passos = useMemo<Passo[]>(
    () =>
      doEmail
        ? [...(fixo ? [] : (["modelo"] as Passo[])), "projeto", "visita", "fim"]
        : [
            // Instagram: "Já escolheu um modelo?" e o catálogo só para quem disse sim.
            ...(fixo
              ? []
              : r.origem === ORIGEM_INSTAGRAM
                ? (["temModelo", ...(r.temModelo === "sim" ? ["modelo"] : [])] as Passo[])
                : (["modelo"] as Passo[])),
            "conhece",
            ...(r.conhece === "nao" ? (["explica"] as Passo[]) : []),
            "perfil",
            ...(r.perfil === "proprietario" ? (["acompanha"] as Passo[]) : []),
            ...(r.perfil === "arquiteto" ? (["projeto"] as Passo[]) : (["valoriza", "prazo", "medidas"] as Passo[])),
            "cidade", "fim",
          ],
    [doEmail, fixo, r.conhece, r.perfil, r.origem, r.temModelo],
  );
  const passo = passos[Math.min(i, passos.length - 1)];

  useEffect(() => {
    function abrir(e: Event) {
      const detail = (e as CustomEvent<{ produtos?: ProdutoContato[]; inicial?: RespostasContato }>).detail;
      const lista = detail?.produtos ?? [];
      setProdutos(lista);
      setFixo(lista.length > 0);
      setR(detail?.inicial ?? {});
      setDoEmail(null);
      setErroNome(false);
      setI(0);
      setDir(1);
      setVendo(null);
      setAberto(true);
    }
    window.addEventListener(EVENTO_CONTATO, abrir);
    // ?contato na URL (ex.: /contato): abre sozinho, com o produto se veio junto.
    const id = requestAnimationFrame(() => {
      const q = new URLSearchParams(window.location.search);
      if (q.has("contato")) {
        const code = q.get("produto");
        setProdutos(code ? [{ code }] : []);
        setFixo(!!code);
        if (q.get("utm_medium") === "arquitetos") {
          const a = q.get("a") ?? undefined;
          const k = q.get("k") ?? undefined;
          setDoEmail({ campanha: (q.get("utm_campaign") ?? "").slice(0, 60), a, k });
          setR({ perfil: "arquiteto", origem: ORIGEM_EMAIL, visitaLocal: "escritorio" });
          // Link assinado: o nome vem da base e o formulário já chega preenchido.
          if (a && k) {
            fetch(`/api/contato/arquiteto?a=${encodeURIComponent(a)}&k=${encodeURIComponent(k)}`)
              .then((res) => (res.ok ? res.json() : null))
              .then((d: { email?: string; nome?: string } | null) => {
                if (!d?.email) return;
                setR((x) => ({ ...x, email: d.email, nome: x.nome?.trim() ? x.nome : d.nome || x.nome }));
              })
              .catch(() => {});
          }
        } else if (q.get("utm_source") === "instagram") {
          // Link do Instagram (/ig): marca a origem na mensagem e no CRM.
          setR({ origem: ORIGEM_INSTAGRAM });
        }
        setAberto(true);
      }
    });
    return () => {
      window.removeEventListener(EVENTO_CONTATO, abrir);
      cancelAnimationFrame(id);
    };
  }, []);

  // Catálogo: carrega ao abrir (Fluxo B mostra; Fluxo A completa nome e foto
  // do produto que veio só com o código).
  useEffect(() => {
    if (!aberto || catalogo) return;
    let vivo = true;
    carregarCatalogo().then((c) => {
      if (!vivo) return;
      setCatalogo(c);
      setErroCatalogo(!c.modelos.length);
    });
    return () => { vivo = false; };
  }, [aberto, catalogo]);

  const produtosVistos = useMemo(() => {
    if (!catalogo) return produtos;
    return produtos.map((p) => {
      if (p.name && p.image) return p;
      const m = catalogo.modelos.find((x) => x.code === p.code);
      return m ? { ...p, name: p.name || m.name, linha: p.linha || m.linha, image: p.image || m.fotos[0] } : p;
    });
  }, [produtos, catalogo]);

  // Página parada atrás do formulário; Esc fecha (primeiro as fotos) e o Tab
  // dá a volta dentro da folha, sem escapar para a página de trás.
  useEffect(() => {
    if (!aberto) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (vendo) setVendo(null);
        else setAberto(false);
        return;
      }
      if (e.key !== "Tab") return;
      const folha = folhaRef.current;
      if (!folha) return;
      const raiz = folha.querySelector<HTMLElement>("[data-pc=fotos]") ?? folha;
      const alvos = [...raiz.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([tabindex="-1"]), textarea, select, [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      if (!alvos.length) return;
      const ativo = document.activeElement as HTMLElement | null;
      const primeiro = alvos[0];
      const ultimo = alvos[alvos.length - 1];
      if (!ativo || !raiz.contains(ativo)) { e.preventDefault(); primeiro.focus(); }
      else if (e.shiftKey && ativo === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && ativo === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", tecla);
    return () => {
      html.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
    };
  }, [aberto, vendo]);

  // Cada pergunta começa do topo, com o foco no título (leitor de tela).
  useEffect(() => {
    if (!aberto) return;
    corpoRef.current?.scrollTo({ top: 0 });
    tituloRef.current?.focus({ preventScroll: true });
  }, [passo, aberto]);

  useEffect(() => () => { if (avancoRef.current) clearTimeout(avancoRef.current); }, []);

  // Rolagem: linha fina no topo quando há conteúdo rolado para cima, e na
  // barra de ação quando ainda há conteúdo abaixo dela.
  const medirBordas = useCallback(() => {
    const el = corpoRef.current;
    if (!el) return;
    const topo = el.scrollTop > 2;
    const base = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setBordas((b) => (b.topo === topo && b.base === base ? b : { topo, base }));
  }, []);
  useEffect(() => {
    if (!aberto) return;
    const id = requestAnimationFrame(medirBordas);
    return () => cancelAnimationFrame(id);
  }, [aberto, passo, r, catalogo, produtos.length, erroCatalogo, medirBordas]);

  // A folha mudou de tamanho (outra pergunta no computador, barra do
  // navegador que some ou volta no celular): mede de novo as linhas finas.
  // No celular a folha é tela cheia e não acompanha o conteúdo, então não há
  // borda de cima para deslizar.
  useEffect(() => {
    if (!aberto) return;
    const el = folhaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => medirBordas());
    ro.observe(el);
    return () => ro.disconnect();
  }, [aberto, medirBordas]);

  if (!aberto) return null;

  const total = passos.length;
  const progresso = (Math.min(i, total - 1) + 1) / total;
  const podeSeguir = ehObrigatorioOk(passo, r, produtos, erroCatalogo);

  function irPara(n: number) {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    setVendo(null);
    const alvo = Math.max(0, Math.min(n, total - 1));
    setDir(alvo >= i ? 1 : -1);
    setI(alvo);
  }
  const avancar = () => irPara(i + 1);
  const voltar = () => irPara(i - 1);

  /** Segue sozinho, com um respiro para ver a marca. */
  function seguirSozinho() {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    avancoRef.current = setTimeout(() => {
      setDir(1);
      // `passos` pode ganhar a apresentação ("Não" em conhece): o +1 é sobre a lista nova.
      setI((n) => n + 1);
    }, 260);
  }

  /** Escolha única: marca e segue sozinha. */
  function escolher(campo: "temModelo" | "conhece" | "perfil" | "acompanha" | "projeto" | "valoriza" | "prazo", v: string) {
    setR((x) => ({ ...x, [campo]: v }));
    // "Ainda não": o que tinha sido escolhido antes de voltar sai da mensagem.
    if (campo === "temModelo" && v === "nao") setProdutos([]);
    seguirSozinho();
  }

  function escolherCidade(v: string) {
    setR((x) => ({ ...x, cidade: v }));
    if (v === "outra") {
      // O campo aparece já com o cursor (o teclado abre também no iPhone).
      requestAnimationFrame(() => {
        cidadeOutraRef.current?.focus({ preventScroll: true });
        cidadeOutraRef.current?.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    seguirSozinho();
  }

  function alternarModelo(m: ModeloCatalogo) {
    const novo = { code: m.code, name: m.name, linha: m.linha, image: m.fotos[0] };
    setProdutos((lista) => {
      if (lista.some((p) => p.code === m.code)) return lista.filter((p) => p.code !== m.code);
      // Um modelo só: tocar em outro troca a escolha.
      if (maxModelos === 1) return [novo];
      if (lista.length >= maxModelos) return lista;
      return [...lista, novo];
    });
  }

  const abrirFotos = (code: string) => setVendo({ code, aba: "fotos" });

  function enviar(e: React.MouseEvent<HTMLAnchorElement>) {
    const faltam = pendenciasContato(r);
    if (faltam.length) {
      e.preventDefault();
      // O nome fica nesta mesma tela: avisa e põe o cursor no campo.
      if (faltam[0] === "nome") {
        setErroNome(true);
        nomeRef.current?.focus();
        return;
      }
      const alvo = passos.indexOf(faltam[0] as Passo);
      if (alvo >= 0) irPara(alvo);
      return;
    }
    // Registra (site_contatos) sem segurar o WhatsApp: keepalive deixa a
    // requisição terminar mesmo com a aba indo para o WhatsApp.
    try {
      fetch("/api/contato", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          respostas: { ...r, cupom: lerCupom() ?? undefined },
          produtos: produtosVistos,
          pagina: doEmail
            ? `${window.location.pathname} (e-mail: ${doEmail.campanha || "arquitetos"})`
            : r.origem === ORIGEM_INSTAGRAM ? `${window.location.pathname} (Instagram)` : window.location.pathname,
          website: isca,
          a: doEmail?.a,
          k: doEmail?.k,
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
    setAberto(false);
  }

  const area = areaTexto(r);
  const medida = (v: string) => v.replace(/[^\d.,]/g, "").slice(0, 6);
  const rotulo = (lista: readonly Opcao[], v?: string) => lista.find((o) => o.value === v)?.label ?? "";
  const cidadeTxt = r.cidade === "outra" ? r.cidadeOutra?.trim() : rotulo(CIDADES, r.cidade);
  // Resumo da visita: "No meu escritório / Terça ou quinta / De manhã".
  const maiuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const visita = visitaTexto(r);
  const visitaResumo = [
    visita.outro ? `Em outro local: ${visita.local}` : rotulo(VISITA_LOCAL, r.visitaLocal),
    visita.dias === "tanto faz" ? "Qualquer dia" : maiuscula(visita.dias),
    visita.periodo === "tanto faz" ? "Qualquer período" : maiuscula(visita.periodo),
  ].filter(Boolean).join("\n") || "Sem preferência";
  function alternarDia(d: string) {
    setR((x) => {
      // "Tanto faz" sai sozinho: marcar um dia tira o "Tanto faz", e vice-versa.
      if (d === VISITA_DIA_TANTO) return { ...x, visitaDias: x.visitaDias?.includes(d) ? [] : [d] };
      const dias = (x.visitaDias ?? []).filter((v) => v !== VISITA_DIA_TANTO);
      return { ...x, visitaDias: dias.includes(d) ? dias.filter((v) => v !== d) : [...dias, d] };
    });
  }
  function escolherLocal(v: string) {
    setR((x) => ({ ...x, visitaLocal: v }));
    if (v === "outro") {
      requestAnimationFrame(() => {
        localOutroRef.current?.focus({ preventScroll: true });
        localOutroRef.current?.scrollIntoView({ block: "nearest" });
      });
    }
  }
  const modeloVisto = vendo && catalogo?.modelos.find((m) => m.code === vendo.code);
  const projetosDe = (code: string) => catalogo?.projetos.filter((p) => p.codigos.includes(code)) ?? [];

  // ── Cabeçalho de cada pergunta ────────────────────────────────────────────
  const titulos: Record<Passo, { o?: string; t: string; s?: string }> = {
    modelo: doEmail
      ? { t: "Quais modelos você quer ver?", s: `Escolha até ${MAX_MODELOS}. Se preferir, pode pular: a gente leva o mostruário.` }
      : { t: "Qual revestimento chamou sua atenção?", s: "Escolha um. Toque em ampliar para ver fotos e projetos." },
    temModelo: { t: "Você já escolheu um modelo?", s: "Se ainda não, tudo bem: o consultor te ajuda a escolher 😊" },
    conhece: { t: "Você já conhece o Painel Flexível em Fibra de Bambu?" },
    explica: { o: "Painel Flexível em Fibra de Bambu (PFB)", t: "Pensado para o clima de Manaus" },
    perfil: { t: "Para quem é o projeto?" },
    valoriza: { t: "O que você mais valoriza em um revestimento?" },
    acompanha: { t: "Tem arquiteto ou profissional te acompanhando?", s: "Assim a gente já te mostra o melhor caminho 😊" },
    projeto: { t: "Tem um projeto agora?", s: "Assim o consultor já chega preparado 😊" },
    visita: { t: "Onde e quando fica melhor para você?", s: "É só uma preferência: o consultor confirma o dia com você 😊" },
    prazo: { t: "Quando pretende realizar seu projeto?" },
    medidas: { t: "Qual o tamanho da área?", s: "Se souber, ajuda o consultor a calcular as placas. Pode pular." },
    cidade: { t: "Em qual cidade é a obra?" },
    fim: doEmail
      ? { t: "Tudo pronto. Vamos combinar a visita?", s: "O consultor recebe o seu pedido e confirma com você o dia de levar as amostras." }
      : { t: "Tudo pronto. Vamos conversar?", s: "Suas respostas vão junto na mensagem, e o consultor já começa daqui." },
  };

  const resumoTodo: { rotulo: string; valor: string; passo: Passo }[] = [
    ...(produtosVistos.length || !fixo
      ? [{ rotulo: produtosVistos.length > 1 ? "Revestimentos" : "Revestimento", valor: produtosVistos.length ? produtosVistos.map((p) => (p.name && p.code ? `${p.name} (${p.code})` : p.name || p.code || "")).join("\n") : doEmail ? "Quero ver o mostruário" : "Vou escolher com o consultor", passo: (passos.includes("temModelo") ? "temModelo" : "modelo") as Passo }]
      : []),
    { rotulo: "Já conhecia o PFB", valor: r.conhece === "sim" ? "Sim" : r.conhece === "nao" ? "Ainda não" : "", passo: "conhece" },
    { rotulo: "Perfil", valor: rotulo(PERFIS, r.perfil), passo: "perfil" },
    ...(r.perfil === "proprietario" ? [{ rotulo: "Arquiteto ou profissional", valor: rotulo(ACOMPANHA, r.acompanha), passo: "acompanha" as Passo }] : []),
    { rotulo: "Projeto agora", valor: rotulo(PROJETO_ARQ, r.projeto), passo: "projeto" },
    { rotulo: "Visita", valor: visitaResumo, passo: "visita" },
    { rotulo: "O que mais valoriza", valor: rotulo(VALORIZA, r.valoriza), passo: "valoriza" },
    { rotulo: "Quando", valor: rotulo(PRAZOS, r.prazo), passo: "prazo" },
    ...(area || r.areasDetalhe?.length ? [{ rotulo: "Área", valor: [area, ...(r.areasDetalhe ?? [])].filter(Boolean).join("\n"), passo: "medidas" as Passo }] : []),
    { rotulo: "Cidade", valor: cidadeTxt ?? "", passo: "cidade" },
  ];

  // Só o que este caminho perguntou (o arquiteto não responde o que valoriza, por exemplo).
  const resumo = resumoTodo.filter((it) => it.passo === "modelo" || passos.includes(it.passo));

  const principal = produtosVistos[0];
  // Barra de ação só quando tem o que fazer: escolha única segue sozinha.
  const comRodape = !AUTOMATICOS.includes(passo) && (passo !== "cidade" || r.cidade === "outra");
  const contagem =
    passo === "modelo" && produtos.length && maxModelos > 1 ? `${produtos.length} de ${maxModelos} escolhido${produtos.length > 1 ? "s" : ""}`
    : "";

  return (
    <div
      className={[
        "fixed z-[120] flex justify-center items-start",
        // Celular: cobre a tela grande (100lvh), inclusive o que fica por baixo
        // da barra translúcida do Safari, que um inset-0 não alcança. Sem
        // overflow-hidden, para o ::after branco da folha seguir até o fim.
        "top-0 inset-x-0 h-[100lvh]",
        // Computador: a janela, com o cartão preso ao topo.
        "sm:inset-0 sm:h-auto sm:overflow-hidden sm:px-6 sm:pt-[max(24px,7dvh)]",
      ].join(" ")}
      onClick={() => setAberto(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="contato-titulo"
      style={{ touchAction: "manipulation" }}
    >
      {/* Véu: escuro atrás do cartão; no celular, branco (a folha cobre a tela
          e o véu só garante o branco enquanto ela entra). */}
      <div aria-hidden className="pc-veu absolute inset-0 bg-white sm:bg-[#050b16]/60" />
      <div
        ref={folhaRef}
        data-pc="folha"
        className={[
          "pc-folha relative flex flex-col w-full bg-white text-[#0B1F45]",
          // Celular: tela cheia na área visível (100dvh: o cabeçalho e a barra
          // de ação ficam acima das barras do navegador); o ::after estende o
          // branco por baixo delas.
          "h-svh",
          "after:content-[''] after:absolute after:inset-x-0 after:top-full after:h-[100lvh] after:bg-white",
          // Computador: cartão preso ao topo, altura do conteúdo.
          "sm:h-auto sm:max-w-[640px] sm:max-h-[min(800px,calc(100dvh_-_2*max(24px,7dvh)))]",
          "sm:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.45)] sm:after:hidden",
        ].join(" ")}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra do topo: voltar, progresso, fechar (no celular, abaixo do
            entalhe/ilha quando o site ocupa a tela toda). */}
        <div className="relative flex-none flex items-center gap-3 sm:gap-4 px-3 sm:px-5 box-content h-16 pt-[env(safe-area-inset-top)] sm:pt-0">
          <button
            type="button"
            onClick={voltar}
            aria-label="Voltar"
            className={`w-11 h-11 rounded-full flex items-center justify-center text-[#0B1F45] hover:bg-[#F6F5F2] transition-colors ${foco} ${i === 0 ? "invisible" : ""}`}
          >
            <Seta dir="esq" />
          </button>
          <div
            className="flex-1 h-1.5 rounded-full bg-[#e8ebf0] overflow-hidden"
            role="progressbar"
            aria-label="Progresso"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={Math.min(i, total - 1) + 1}
          >
            <div
              className="h-full w-full bg-[#36A35C] origin-left transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
              style={{ transform: `scaleX(${progresso})` }}
            />
          </div>
          <button
            type="button"
            onClick={() => setAberto(false)}
            aria-label="Fechar"
            className={`w-11 h-11 rounded-full flex items-center justify-center text-[#0B1F45] hover:bg-[#F6F5F2] transition-colors ${foco}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-[#e8ebf0] transition-opacity duration-200" style={{ opacity: bordas.topo ? 1 : 0 }} />
        </div>

        {/* Pergunta da vez */}
        <div
          ref={corpoRef}
          data-pc="corpo"
          onScroll={medirBordas}
          className="flex-auto min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-5 sm:px-10"
          style={{ paddingBottom: comRodape ? "1.25rem" : "calc(1.75rem + env(safe-area-inset-bottom))" }}
        >
          {passo !== "modelo" && passo !== "explica" && passo !== "fim" && principal && (principal.name || principal.code) && (
            <div className="mt-1 flex items-center gap-3 bg-[#F6F5F2] p-2 pr-3">
              {principal.image && (
                <Image src={principal.image} alt="" width={44} height={44} className="w-11 h-11 object-cover flex-shrink-0" />
              )}
              <p className="min-w-0 flex-1 text-[14px] text-[#43474e] truncate">
                <span className="text-[#0B1F45] font-medium">{principal.name || principal.code}</span>
                {produtosVistos.length > 1 && ` e mais ${produtosVistos.length - 1}`}
              </p>
              {!fixo && (
                <button type="button" onClick={() => irPara(0)} className={`flex-shrink-0 ${linkCls} text-[14px]`}>
                  Trocar
                </button>
              )}
            </div>
          )}

          <div key={passo} data-pc="conteudo" className={dir > 0 ? "pc-frente" : "pc-tras"}>
            {titulos[passo].o && (
              <p className="mt-5 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#1F7A44]">{titulos[passo].o}</p>
            )}
            <h2
              id="contato-titulo"
              ref={tituloRef}
              tabIndex={-1}
              className={`${titulos[passo].o ? "mt-2" : "mt-5"} font-serif text-[27px] sm:text-[32px] leading-[1.15] tracking-[-0.01em] text-[#0B1F45] outline-none`}
              style={{ textWrap: "balance" }}
            >
              {titulos[passo].t}
            </h2>
            {titulos[passo].s && <p className="mt-3 text-[15px] leading-relaxed text-[#43474e] max-w-[52ch]">{titulos[passo].s}</p>}

            <div className="mt-6">
              {passo === "modelo" && (
                <div>
                  {!catalogo && !erroCatalogo && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-6" aria-hidden>
                      {Array.from({ length: 6 }, (_, k) => (
                        <div key={k}>
                          <div className="aspect-[3/4] bg-[#eef0f3] motion-safe:animate-pulse" />
                          <div className="mt-2 h-4 w-3/4 bg-[#eef0f3]" />
                        </div>
                      ))}
                    </div>
                  )}
                  {erroCatalogo && (
                    <p className="text-[15px] leading-relaxed text-[#43474e]" role="status">
                      Não foi possível carregar as fotos agora. Pode seguir: o consultor mostra os modelos pelo WhatsApp.
                    </p>
                  )}

                  {catalogo && LINHAS.map(({ key, desc }) => {
                    const modelos = catalogo.modelos.filter((m) => m.linha === key);
                    if (!modelos.length) return null;
                    return (
                      <section key={key} className="mt-2 first:mt-0" aria-labelledby={`linha-${key}`}>
                        {/* Nome da linha fica preso no topo enquanto rola. */}
                        <h3 id={`linha-${key}`} className="sticky top-0 z-[2] -mx-5 sm:-mx-10 px-5 sm:px-10 py-3 bg-white/95 font-serif text-[20px] text-[#0B1F45]">
                          Linha {key} <span className="text-[15px] font-sans text-[#43474e]">{desc}</span>
                        </h3>
                        <div className="mt-1 mb-6 grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-6">
                          {modelos.map((m) => {
                            const escolhido = produtos.some((p) => p.code === m.code);
                            const nProj = projetosDe(m.code).length;
                            const cheio = !escolhido && maxModelos > 1 && produtos.length >= maxModelos;
                            return (
                              <div key={m.code} className="relative min-w-0">
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={escolhido}
                                  aria-disabled={cheio}
                                  onClick={() => !cheio && alternarModelo(m)}
                                  className={`group block w-full text-left ${foco} ${cheio ? "opacity-45" : ""}`}
                                >
                                  <span className={`relative block aspect-[3/4] overflow-hidden bg-[#eef0f3] transition-[box-shadow] duration-150 ${escolhido ? "ring-[3px] ring-[#36A35C] ring-offset-2" : ""}`}>
                                    <Image
                                      src={m.fotos[0]}
                                      alt={`${m.name}, ${m.code}`}
                                      fill
                                      sizes="(max-width: 640px) 50vw, 190px"
                                      className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                                    />
                                    {escolhido && (
                                      <span className="pc-marca absolute left-2 top-2 w-7 h-7 rounded-full bg-[#36A35C] text-[#0B1F45] flex items-center justify-center" aria-hidden>
                                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M5 12l5 5L20 7" /></svg>
                                      </span>
                                    )}
                                  </span>
                                  <span className="mt-2 block text-[15px] leading-tight text-[#0B1F45] font-medium truncate">{m.name}</span>
                                  <span className="block text-[13px] text-[#43474e]">
                                    {m.code}
                                    {nProj > 0 && `, ${nProj} ${nProj === 1 ? "projeto" : "projetos"}`}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => abrirFotos(m.code)}
                                  aria-label={`Ampliar fotos de ${m.name}`}
                                  className={`absolute right-1.5 top-1.5 w-11 h-11 rounded-full bg-white text-[#0B1F45] flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.18)] hover:bg-[#F6F5F2] transition-colors ${foco}`}
                                >
                                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                                  </svg>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}

              {passo === "temModelo" && (
                <Opcoes rotulo={titulos.temModelo.t} opcoes={TEM_MODELO} valor={r.temModelo} onPick={(v) => escolher("temModelo", v)} />
              )}

              {passo === "conhece" && (
                <Opcoes rotulo={titulos.conhece.t} opcoes={CONHECE} valor={r.conhece} onPick={(v) => escolher("conhece", v)} />
              )}

              {passo === "explica" && (
                <ul className="space-y-3">
                  {PONTOS.map((p, k) => (
                    <li key={p.t} style={cascata(k)} className="pc-item flex items-start gap-4 bg-[#F6F5F2] px-4 py-4">
                      <span aria-hidden className="flex-none w-11 h-11 rounded-full bg-[#0B1F45] text-[#36A35C] flex items-center justify-center">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{p.icone}</svg>
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="text-[17px] leading-snug font-semibold text-[#0B1F45]">{p.t}</p>
                        <p className="mt-1 text-[15px] leading-snug text-[#43474e]">{p.d}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {passo === "perfil" && (
                <Opcoes rotulo={titulos.perfil.t} opcoes={PERFIS} valor={r.perfil} onPick={(v) => escolher("perfil", v)} />
              )}
              {passo === "valoriza" && (
                <Opcoes rotulo={titulos.valoriza.t} opcoes={VALORIZA} valor={r.valoriza} onPick={(v) => escolher("valoriza", v)} />
              )}

              {passo === "projeto" && (
                <Opcoes rotulo={titulos.projeto.t} opcoes={PROJETO_ARQ} valor={r.projeto} onPick={(v) => escolher("projeto", v)} />
              )}

              {/* Visita (dono, 09/12/2026): onde, dias e período. Tudo opcional:
                  o local começa no escritório; dia e período tocam de novo para desmarcar. */}
              {passo === "visita" && (
                <div data-pc="visita">
                  <div role="radiogroup" aria-label="Onde" className="space-y-3">
                    {VISITA_LOCAL.map((o, k) => (
                      <OpcaoCard key={o.value} k={k} label={o.label} ativo={r.visitaLocal === o.value} onClick={() => escolherLocal(o.value)} />
                    ))}
                  </div>
                  {r.visitaLocal === "outro" && (
                    <label className="pc-surge-curto block mt-4">
                      <span className="block text-[14px] text-[#43474e] mb-2">Onde fica?</span>
                      <input
                        ref={localOutroRef}
                        name="local"
                        value={r.visitaLocalDetalhe ?? ""}
                        onChange={(e) => setR((x) => ({ ...x, visitaLocalDetalhe: e.target.value.slice(0, VISITA_LOCAL_MAX) }))}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); avancar(); } }}
                        enterKeyHint="next"
                        autoComplete="off"
                        placeholder="Ex.: na obra, no Adrianópolis…"
                        className={`${campoCls} h-14 placeholder:text-[#b4b9c1]!`}
                      />
                    </label>
                  )}

                  <p className="pc-item mt-7 mb-3 text-[15px] font-medium text-[#0B1F45]" style={cascata(2)}>
                    Melhores dias <span className="font-normal text-[#43474e]">(pode marcar mais de um)</span>
                  </p>
                  <div role="group" aria-label="Melhores dias" className="pc-item grid grid-cols-6 gap-1.5" style={cascata(3)}>
                    {VISITA_DIAS.map((d) => {
                      const ativo = !!r.visitaDias?.includes(d.value);
                      return (
                        <button
                          key={d.value}
                          type="button"
                          role="checkbox"
                          aria-checked={ativo}
                          aria-label={d.nome}
                          onClick={() => alternarDia(d.value)}
                          className={`min-h-[52px] border text-[16px] font-medium transition-[border-color,background-color,color,transform] duration-150 motion-safe:active:scale-[0.97] ${foco} ${
                            ativo ? "border-[#0B1F45] bg-[#0B1F45] text-white" : "border-[#d9dce1] bg-white text-[#0B1F45] hover:border-[#0B1F45]"
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                    {(() => {
                      const ativo = !!r.visitaDias?.includes(VISITA_DIA_TANTO);
                      return (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={ativo}
                          aria-label="tanto faz"
                          onClick={() => alternarDia(VISITA_DIA_TANTO)}
                          className={`col-span-6 mt-1 min-h-[52px] border text-[16px] font-medium transition-[border-color,background-color,color,transform] duration-150 motion-safe:active:scale-[0.97] ${foco} ${
                            ativo ? "border-[#0B1F45] bg-[#0B1F45] text-white" : "border-[#d9dce1] bg-white text-[#0B1F45] hover:border-[#0B1F45]"
                          }`}
                        >
                          Tanto faz
                        </button>
                      );
                    })()}
                  </div>

                  <p className="pc-item mt-7 mb-3 text-[15px] font-medium text-[#0B1F45]" style={cascata(4)}>Período</p>
                  <div role="radiogroup" aria-label="Período" className="pc-item grid grid-cols-3 gap-2" style={cascata(5)}>
                    {VISITA_PERIODO.map((p) => {
                      const ativo = r.visitaPeriodo === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          role="radio"
                          aria-checked={ativo}
                          onClick={() => setR((x) => ({ ...x, visitaPeriodo: ativo ? undefined : p.value }))}
                          className={`min-h-[52px] border text-[16px] font-medium transition-[border-color,background-color,color,transform] duration-150 motion-safe:active:scale-[0.97] ${foco} ${
                            ativo ? "border-[#0B1F45] bg-[#0B1F45] text-white" : "border-[#d9dce1] bg-white text-[#0B1F45] hover:border-[#0B1F45]"
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {passo === "acompanha" && (
                <Opcoes rotulo={titulos.acompanha.t} opcoes={ACOMPANHA} valor={r.acompanha} onPick={(v) => escolher("acompanha", v)} />
              )}

              {passo === "prazo" && (
                <Opcoes rotulo={titulos.prazo.t} opcoes={PRAZOS} valor={r.prazo} onPick={(v) => escolher("prazo", v)} />
              )}

              {passo === "medidas" && (
                <div>
                  <div className="grid grid-cols-2 gap-3">
                    {(["largura", "altura"] as const).map((c, k) => (
                      <label key={c} className="pc-item block" style={cascata(k)}>
                        <span className="block text-[14px] text-[#43474e] mb-2">{c === "largura" ? "Largura" : "Altura"}</span>
                        <span className="relative block">
                          <input
                            name={c}
                            value={r[c] ?? ""}
                            onChange={(e) => setR((x) => ({ ...x, [c]: medida(e.target.value) }))}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); avancar(); } }}
                            inputMode="decimal"
                            enterKeyHint={c === "largura" ? "next" : "done"}
                            autoComplete="off"
                            placeholder={c === "largura" ? "Ex.: 3,2" : "Ex.: 2,7"}
                            className={`${campoCls} h-14 pr-10`}
                          />
                          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-[#74777f] pointer-events-none">m</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {area.includes("m²") && (
                    <p className="mt-4 text-[15px] text-[#0B1F45]" aria-live="polite">
                      {area.slice(area.indexOf("(") + 1, -1)} de área
                    </p>
                  )}
                  {!!r.areasDetalhe?.length && (
                    <p className="mt-4 text-[15px] leading-relaxed text-[#43474e]">
                      Medidas do Visualizador: {r.areasDetalhe.join("; ")}
                    </p>
                  )}
                </div>
              )}

              {passo === "cidade" && (
                <div>
                  <Opcoes
                    rotulo={titulos.cidade.t}
                    opcoes={[{ value: "manaus", label: "Manaus" }, { value: "outra", label: "Outra cidade" }]}
                    valor={r.cidade}
                    onPick={escolherCidade}
                  />
                  {r.cidade === "outra" && (
                    <label className="pc-surge-curto block mt-5">
                      <span className="block text-[14px] text-[#43474e] mb-2">Qual cidade?</span>
                      <input
                        ref={cidadeOutraRef}
                        name="cidade"
                        value={r.cidadeOutra ?? ""}
                        onChange={(e) => setR((x) => ({ ...x, cidadeOutra: e.target.value.slice(0, 60) }))}
                        onKeyDown={(e) => { if (e.key === "Enter" && r.cidadeOutra?.trim()) { e.preventDefault(); avancar(); } }}
                        enterKeyHint="next"
                        autoComplete="address-level2"
                        placeholder="Ex.: Itacoatiara…"
                        className={`${campoCls} h-14 placeholder:text-[#b4b9c1]!`}
                      />
                    </label>
                  )}
                </div>
              )}

              {passo === "fim" && (
                <div>
                  <label className="block">
                    <span className="block text-[14px] text-[#43474e] mb-2">{r.perfil === "arquiteto" ? "Seu nome" : "Como podemos te chamar? (opcional)"}</span>
                    <input
                      ref={nomeRef}
                      name="name"
                      value={r.nome ?? ""}
                      onChange={(e) => {
                        setErroNome(false);
                        setR((x) => ({ ...x, nome: e.target.value.slice(0, 80) }));
                      }}
                      autoComplete="name"
                      enterKeyHint={r.perfil === "arquiteto" ? "next" : "done"}
                      placeholder="Seu nome…"
                      aria-invalid={erroNome || undefined}
                      aria-describedby={erroNome ? "erro-nome" : undefined}
                      className={`${campoCls} h-14 ${erroNome ? "border-[#b3261e]" : ""}`}
                    />
                    {erroNome && (
                      <span id="erro-nome" role="alert" className="block mt-2 text-[14px] text-[#b3261e]">
                        Escreve seu nome pra gente te chamar certinho 😊
                      </span>
                    )}
                  </label>
                  {r.perfil === "arquiteto" && (
                    <label className="block mt-4">
                      <span className="block text-[14px] text-[#43474e] mb-2">Escritório</span>
                      <input
                        name="organization"
                        value={r.escritorio ?? ""}
                        onChange={(e) => setR((x) => ({ ...x, escritorio: e.target.value.slice(0, ESCRITORIO_MAX) }))}
                        autoComplete="organization"
                        enterKeyHint="done"
                        placeholder="Nome do escritório…"
                        className={`${campoCls} h-14 placeholder:text-[#b4b9c1]!`}
                      />
                    </label>
                  )}

                  <dl className="mt-6 bg-[#F6F5F2] px-5 py-1">
                    {resumo.map((it, k) => (
                      <div key={it.rotulo} style={cascata(k)} className="pc-item flex items-start gap-4 py-2.5 border-b border-[#e8e6e0] last:border-0">
                        <div className="min-w-0 flex-1 pt-0.5">
                          <dt className="text-[13px] text-[#43474e]">{it.rotulo}</dt>
                          <dd className="mt-0.5 text-[16px] leading-snug text-[#0B1F45] whitespace-pre-line break-words">{it.valor || "Falta responder"}</dd>
                        </div>
                        {passos.includes(it.passo) && (
                          <button
                            type="button"
                            onClick={() => irPara(passos.indexOf(it.passo))}
                            aria-label={`Alterar ${it.rotulo.toLowerCase()}`}
                            className={`flex-shrink-0 ${linkCls} text-[14px]`}
                          >
                            Alterar
                          </button>
                        )}
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Ação: Continuar (escolha múltipla, campos, apresentação) ou o
            WhatsApp (fim). Escolha única não precisa: segue sozinha. */}
        {comRodape && (
          <div
            data-pc="rodape"
            className="relative flex-none bg-white px-5 sm:px-10 pt-3"
            style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
          >
            <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[#e8ebf0] transition-opacity duration-200" style={{ opacity: bordas.base ? 1 : 0 }} />
            {passo === "fim" ? (
              <>
                <a
                  href={linkWhatsappContato(produtosVistos, { ...r, cupom: cupomIndicacao ?? undefined })}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={enviar}
                  className={`w-full min-h-[56px] inline-flex items-center justify-center gap-3 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold px-6 hover:bg-[#2f9150] transition-[background-color,transform] duration-150 motion-safe:active:scale-[0.98] ${foco}`}
                >
                  <IconeWhats />
                  Enviar pelo WhatsApp
                </a>
                <p className="text-[13px] text-[#43474e] text-center mt-2">Você conversa com um consultor da Orbital.</p>
              </>
            ) : (
              <div className="flex items-center justify-between gap-4">
                {/* No passo do painel o Continuar ocupa a largura toda: o contador vazio
                    sai do fluxo, senão o gap de 16 px empurra o botão para fora da tela. */}
                <div className={`min-w-0 text-[14px] text-[#43474e] ${passo === "explica" ? "hidden" : ""}`} aria-live="polite">
                  {contagem}
                  {passo === "modelo" && r.perfil === "arquiteto" && !produtos.length && (
                    <button type="button" onClick={avancar} className={linkCls}>
                      Pular
                    </button>
                  )}
                  {passo === "medidas" && !r.largura && !r.altura && (
                    <button type="button" onClick={avancar} className={linkCls}>
                      Pular
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={avancar}
                  disabled={!podeSeguir}
                  className={`flex-shrink-0 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full pl-6 pr-5 text-[16px] font-semibold transition-[background-color,color,transform] duration-150 ${foco} ${
                    passo === "explica" ? "w-full" : ""
                  } ${
                    podeSeguir ? "bg-[#36A35C] text-[#0B1F45] hover:bg-[#2f9150] motion-safe:active:scale-[0.97]" : "bg-[#e8ebf0] text-[#5f6672] cursor-not-allowed"
                  }`}
                >
                  Continuar
                  <Seta />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Fotos ampliadas de um modelo: as do produto e as dos projetos. */}
        {vendo && modeloVisto && (
          <FotosModelo
            key={`${modeloVisto.code}-${vendo.aba}`}
            modelo={modeloVisto}
            projetos={projetosDe(modeloVisto.code)}
            aba={vendo.aba}
            onAba={(aba) => setVendo({ code: modeloVisto.code, aba })}
            escolhido={produtos.some((p) => p.code === modeloVisto.code)}
            cheio={!produtos.some((p) => p.code === modeloVisto.code) && maxModelos > 1 && produtos.length >= maxModelos}
            onEscolher={() => { alternarModelo(modeloVisto); setVendo(null); }}
            onFechar={() => setVendo(null)}
          />
        )}

        {/* Campo-isca anti-robô. Fora da tela e fora da ordem de tabulação. */}
        <div aria-hidden className="absolute -left-[10000px] w-px h-px overflow-hidden">
          <input tabIndex={-1} autoComplete="off" value={isca} onChange={(e) => setIsca(e.target.value)} />
        </div>
      </div>
    </div>
  );
}

/** Fotos ampliadas de um modelo: as do produto e as dos projetos com ele. */
function FotosModelo({
  modelo, projetos, aba: abaPedida, onAba, escolhido, cheio, onEscolher, onFechar,
}: {
  modelo: ModeloCatalogo;
  projetos: ProjetoCatalogo[];
  aba: "fotos" | "projetos";
  onAba: (aba: "fotos" | "projetos") => void;
  escolhido: boolean;
  cheio: boolean;
  onEscolher: () => void;
  onFechar: () => void;
}) {
  const [slide, setSlide] = useState(0);
  const trilhoRef = useRef<HTMLDivElement | null>(null);
  const aba = abaPedida === "projetos" && projetos.length ? "projetos" : "fotos";
  const itens = aba === "fotos"
    ? modelo.fotos.map((src) => ({ src, legenda: "" }))
    : projetos.map((p) => ({ src: p.image, legenda: p.title }));

  function irSlide(n: number) {
    const el = trilhoRef.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: "smooth" });
  }

  return (
    <div data-pc="fotos" className="absolute inset-0 z-20 bg-[#0B1F45] text-white flex flex-col" role="dialog" aria-modal="true" aria-label={`Fotos de ${modelo.name}`}>
      <div className="flex-shrink-0 flex items-start justify-between gap-4 px-5 sm:px-8 pt-5" style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}>
        <div className="min-w-0">
          <p className="font-serif text-[24px] leading-tight truncate">{modelo.name}</p>
          <p className="text-[14px] text-white/70">Linha {modelo.linha}, {modelo.code}</p>
        </div>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar fotos"
          className="flex-shrink-0 w-11 h-11 -mr-2 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36A35C]"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      </div>

      {projetos.length > 0 && (
        <div className="flex-shrink-0 flex gap-2 px-5 sm:px-8 mt-4" role="tablist" aria-label="O que ver">
          {(["fotos", "projetos"] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => { setSlide(0); trilhoRef.current?.scrollTo({ left: 0 }); onAba(a); }}
              className={`h-11 px-4 rounded-full text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36A35C] ${
                aba === a ? "bg-white text-[#0B1F45] font-semibold" : "text-white hover:bg-white/10"
              }`}
            >
              {a === "fotos" ? `Fotos do modelo (${modelo.fotos.length})` : `Projetos (${projetos.length})`}
            </button>
          ))}
        </div>
      )}

      <div className="relative flex-1 min-h-0 mt-4">
        <div
          ref={trilhoRef}
          className="h-full flex overflow-x-auto snap-x snap-mandatory overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            setSlide(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
          }}
        >
          {itens.map((it, k) => (
            <figure key={`${aba}-${k}`} className="relative w-full h-full flex-shrink-0 snap-center flex flex-col">
              <div className="relative flex-1 min-h-0">
                <Image
                  src={it.src}
                  alt={it.legenda || `${modelo.name}, foto ${k + 1}`}
                  fill
                  sizes="(max-width: 640px) 100vw, 640px"
                  className="object-contain"
                  priority={k === 0}
                />
              </div>
              {it.legenda && <figcaption className="flex-shrink-0 px-5 sm:px-8 pt-3 text-[15px] text-white/85">{it.legenda}</figcaption>}
            </figure>
          ))}
        </div>
        {itens.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => irSlide(Math.max(0, slide - 1))}
              disabled={slide === 0}
              aria-label="Foto anterior"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white text-[#0B1F45] items-center justify-center disabled:opacity-0 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36A35C]"
            >
              <Seta dir="esq" />
            </button>
            <button
              type="button"
              onClick={() => irSlide(Math.min(itens.length - 1, slide + 1))}
              disabled={slide >= itens.length - 1}
              aria-label="Próxima foto"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white text-[#0B1F45] items-center justify-center disabled:opacity-0 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#36A35C]"
            >
              <Seta />
            </button>
          </>
        )}
      </div>

      <div className="flex-shrink-0 px-5 sm:px-8 pt-4" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
        {itens.length > 1 && (
          <p className="text-center text-[14px] text-white/70 mb-3" aria-live="polite">
            {Math.min(slide, itens.length - 1) + 1} de {itens.length}
          </p>
        )}
        <button
          type="button"
          disabled={cheio}
          onClick={onEscolher}
          className={`w-full min-h-[56px] rounded-full text-[16px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
            escolhido ? "bg-white/10 text-white hover:bg-white/15" : "bg-[#36A35C] text-[#0B1F45] hover:bg-[#2f9150] disabled:opacity-50"
          }`}
        >
          {escolhido ? "Remover da escolha" : cheio ? `Você já escolheu ${MAX_MODELOS}` : "Escolher este revestimento"}
        </button>
      </div>
    </div>
  );
}
