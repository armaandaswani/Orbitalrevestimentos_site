"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Opcoes, Seta, campoCls, cascata, foco, linkCls } from "@/components/ContatoSheet";
import { EVENTO_PROJETO_ENVIADO } from "@/components/parceiro/ProjetosEnviados";
import { WHATSAPP_VENDAS } from "@/lib/contato";
import { digitosFone, foneValido, mascaraFone } from "@/lib/parceiro-contato";
import {
  ACEITA_ARQUIVOS, AMBIENTES_MAX, APOIO_PRODUTO, CHAVE_RASCUNHO_PROJETO, MAX_ARQUIVOS, MAX_BYTES_ARQUIVO,
  NOME_CLIENTE_MAX, PRODUTOS_PROJETO, formatoCodigo, linkProjeto, linkWhatsappProjeto, mimeDoArquivo,
  rascunhoDeTexto, rascunhoParaTexto, rotuloProduto,
  type ArquivoProjeto, type ProdutoProjeto,
} from "@/lib/projeto-parceiro";

/**
 * "Enviar projeto à Orbital" no Meu Portal (dono, 05/12/2026): o cartão de
 * destaque e a folha em etapas, no molde do ParceiroSheet (classes pc-* do
 * globals.css): uma pergunta por tela, barra de progresso, Voltar, Esc fecha,
 * o foco volta ao botão. Cliente → WhatsApp → produto → ambientes → anexos →
 * resumo. Ao enviar, os arquivos sobem por URL assinada direto ao bucket
 * privado, o pedido é gravado e a tela final traz o "Abrir o WhatsApp" (âncora:
 * o Safari bloqueia window.open depois de await) com a mensagem pronta e o
 * link curto /p/<código>.
 *
 * O banco fora do ar não segura ninguém: se a subida ou a gravação falhar
 * (inclusive 503 enquanto a migração não roda), a tela final é a mesma, sem o
 * link e pedindo o anexo na conversa. Sessão expirada (401) no meio: o que foi
 * digitado vai para o sessionStorage e, ao entrar de novo, a folha reabre.
 *
 * O parceiro (id, nome, cupom) vem do portal só para a mensagem e o rascunho;
 * as rotas tiram o parceiro do cookie, nunca do corpo.
 */

type Passo = "cliente" | "whatsapp" | "produto" | "ambientes" | "anexos" | "resumo";
const PASSOS: Passo[] = ["cliente", "whatsapp", "produto", "ambientes", "anexos", "resumo"];
type Fase = "form" | "enviando" | "fim" | "expirou";

interface Parceiro { id: string; name: string; coupon_code: string }
interface Dados { cliente: string; fone: string; produto: ProdutoProjeto | ""; ambientes: string }
interface Subida { nome: string; progresso: number; falhou: boolean }

const vazio = (): Dados => ({ cliente: "", fone: "", produto: "", ambientes: "" });
const primeiroNome = (s: string) => s.trim().split(/\s+/)[0] ?? "";
const TEMPO_JSON_MS = 15000;
const TEMPO_ARQUIVO_MS = 180000;

function IconeWhats() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

/** POST de JSON com prazo: nada de folha presa num servidor que não responde. */
async function postarJson(url: string, corpo: unknown): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_JSON_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: ctrl.signal,
    });
    return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  } catch {
    return { status: 0, json: null };
  } finally {
    clearTimeout(t);
  }
}

/** PUT do arquivo na URL assinada, com progresso (o fetch não dá progresso de subida). */
function subirArquivo(url: string, arquivo: File, mime: string, onProgresso: (p: number) => void): Promise<boolean> {
  return new Promise((ok) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.timeout = TEMPO_ARQUIVO_MS;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgresso(e.loaded / e.total); };
    xhr.onload = () => ok(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => ok(false);
    xhr.ontimeout = () => ok(false);
    xhr.onabort = () => ok(false);
    xhr.send(arquivo);
  });
}

const tamanhoLegivel = (n: number) =>
  n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export default function EnviarProjetoSheet({ partner, onSessaoExpirada }: { partner: Parceiro; onSessaoExpirada: () => void }) {
  // Rascunho de uma sessão que expirou no meio: reabre a folha com ele.
  const [inicio] = useState(() => {
    if (typeof window === "undefined") return null;
    try {
      return rascunhoDeTexto(sessionStorage.getItem(CHAVE_RASCUNHO_PROJETO), partner.id);
    } catch {
      return null;
    }
  });
  const [aberto, setAberto] = useState(!!inicio);
  const [d, setD] = useState<Dados>(() => (inicio ? { cliente: inicio.cliente, fone: inicio.fone, produto: inicio.produto, ambientes: inicio.ambientes } : vazio()));
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [avisoArquivos, setAvisoArquivos] = useState("");
  // Volta na primeira etapa sem resposta; com tudo respondido, nos anexos (se havia) ou no resumo.
  const [i, setI] = useState(() => {
    if (!inicio) return 0;
    const alvo: Passo = !inicio.cliente.trim() ? "cliente" : !foneValido(inicio.fone) ? "whatsapp" : !inicio.produto ? "produto"
      : inicio.tinhaArquivos ? "anexos" : "resumo";
    return PASSOS.indexOf(alvo);
  });
  const [dir, setDir] = useState<1 | -1>(1);
  const [fase, setFase] = useState<Fase>("form");
  const [voltou, setVoltou] = useState(!!inicio);
  const [pedirDeNovo, setPedirDeNovo] = useState(!!inicio?.tinhaArquivos);
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [fim, setFim] = useState<{ link: string | null; comArquivos: boolean } | null>(null);
  const [bordas, setBordas] = useState({ topo: false, base: false });
  // Campo-isca anti-robô: fora da tela, só robô preenche.
  const [isca, setIsca] = useState("");
  const folhaRef = useRef<HTMLDivElement | null>(null);
  const corpoRef = useRef<HTMLDivElement | null>(null);
  const tituloRef = useRef<HTMLHeadingElement | null>(null);
  const campoRef = useRef<HTMLInputElement | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const arquivoRef = useRef<HTMLInputElement | null>(null);
  const botaoRef = useRef<HTMLButtonElement | null>(null);
  const avancoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const passo = PASSOS[Math.min(i, PASSOS.length - 1)];
  const nome = primeiroNome(partner.name);
  const cliente1 = primeiroNome(d.cliente);

  // Enquanto a folha está aberta com algo digitado, o rascunho fica no sessionStorage: se a
  // sessão cair por qualquer caminho (inclusive a checagem de 30 s do portal, que desmonta a
  // folha), nada se perde. Sai ao fechar de propósito e na tela final.
  const temDados = !!(d.cliente.trim() || d.fone || d.produto || d.ambientes.trim() || arquivos.length);
  useEffect(() => {
    if (!aberto || fase === "fim" || !temDados) return;
    try {
      sessionStorage.setItem(CHAVE_RASCUNHO_PROJETO, rascunhoParaTexto(partner.id, { ...d, tinhaArquivos: arquivos.length > 0 }));
    } catch {}
  }, [aberto, fase, temDados, d, arquivos.length, partner.id]);

  const fechar = useCallback(() => {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    // Fechar de propósito apaga o rascunho; com a sessão expirada ele fica para depois do login.
    if (fase !== "expirou") { try { sessionStorage.removeItem(CHAVE_RASCUNHO_PROJETO); } catch {} }
    setAberto(false);
    requestAnimationFrame(() => { if (botaoRef.current?.isConnected) botaoRef.current.focus({ preventScroll: true }); });
  }, [fase]);

  function abrir() {
    if (fase === "fim" || fase === "expirou") {
      setD(vazio());
      setArquivos([]);
      setI(0);
      setFim(null);
      setSubidas([]);
      setFase("form");
    }
    setVoltou(false);
    setDir(1);
    setAberto(true);
  }

  // Página parada atrás; Esc fecha (menos enquanto envia); o Tab dá a volta dentro da janela.
  useEffect(() => {
    if (!aberto) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = "hidden";
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { if (fase !== "enviando") fechar(); return; }
      if (e.key !== "Tab") return;
      const folha = folhaRef.current;
      if (!folha) return;
      const alvos = [...folha.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([tabindex="-1"]), textarea, select, [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      if (!alvos.length) return;
      const ativo = document.activeElement as HTMLElement | null;
      const primeiro = alvos[0];
      const ultimo = alvos[alvos.length - 1];
      if (!ativo || !folha.contains(ativo)) { e.preventDefault(); primeiro.focus(); }
      else if (e.shiftKey && ativo === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && ativo === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    window.addEventListener("keydown", tecla);
    return () => {
      html.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
    };
  }, [aberto, fechar, fase]);

  // Cada tela começa do topo; nas de digitar o cursor vai para o campo, nas outras para o título.
  const chaveTela = fase === "form" ? passo : fase;
  useEffect(() => {
    if (!aberto) return;
    corpoRef.current?.scrollTo({ top: 0 });
    if (chaveTela === "cliente" || chaveTela === "whatsapp") campoRef.current?.focus({ preventScroll: true });
    else if (chaveTela === "ambientes") areaRef.current?.focus({ preventScroll: true });
    else tituloRef.current?.focus({ preventScroll: true });
  }, [chaveTela, aberto]);

  useEffect(() => () => { if (avancoRef.current) clearTimeout(avancoRef.current); }, []);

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
  }, [aberto, chaveTela, arquivos, subidas, medirBordas]);
  useEffect(() => {
    if (!aberto) return;
    const el = folhaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => medirBordas());
    ro.observe(el);
    return () => ro.disconnect();
  }, [aberto, medirBordas]);

  function irPara(alvoBruto: number) {
    if (avancoRef.current) clearTimeout(avancoRef.current);
    const alvo = Math.max(0, Math.min(alvoBruto, PASSOS.length - 1));
    setDir(alvo >= i ? 1 : -1);
    setI(alvo);
  }
  const avancar = () => irPara(i + 1);
  const voltar = () => irPara(i - 1);
  const irParaPasso = (p: Passo) => irPara(PASSOS.indexOf(p));

  function escolherProduto(v: string) {
    setD((x) => ({ ...x, produto: v as ProdutoProjeto }));
    if (avancoRef.current) clearTimeout(avancoRef.current);
    avancoRef.current = setTimeout(() => { setDir(1); setI(PASSOS.indexOf("ambientes")); }, 260);
  }

  function escolherArquivos(lista: FileList | null) {
    if (!lista?.length) return;
    const novos: File[] = [];
    const recusados: string[] = [];
    let cheio = false;
    for (const f of Array.from(lista)) {
      if (!mimeDoArquivo(f.name, f.type)) { recusados.push(`${f.name}: envie PDF ou fotos`); continue; }
      if (f.size > MAX_BYTES_ARQUIVO) { recusados.push(`${f.name}: passa de 25 MB`); continue; }
      if (f.size <= 0) { recusados.push(`${f.name}: arquivo vazio`); continue; }
      if (arquivos.length + novos.length >= MAX_ARQUIVOS) { cheio = true; continue; }
      if (arquivos.some((a) => a.name === f.name && a.size === f.size)) continue;
      novos.push(f);
    }
    setArquivos((a) => [...a, ...novos]);
    setPedirDeNovo(false);
    const avisos = [...recusados];
    if (cheio) avisos.push(`Cabem até ${MAX_ARQUIVOS} arquivos`);
    setAvisoArquivos(avisos.join(". ") + (avisos.length ? "." : ""));
    if (arquivoRef.current) arquivoRef.current.value = "";
  }

  function tirarArquivo(k: number) {
    setArquivos((a) => a.filter((_, j) => j !== k));
    setAvisoArquivos("");
  }

  /** Guarda o que foi digitado e pede para entrar de novo. */
  function expirou() {
    try {
      sessionStorage.setItem(CHAVE_RASCUNHO_PROJETO, rascunhoParaTexto(partner.id, { ...d, tinhaArquivos: arquivos.length > 0 }));
    } catch {}
    setFase("expirou");
  }

  async function enviar() {
    if (!d.cliente.trim()) { irParaPasso("cliente"); return; }
    if (!foneValido(d.fone)) { irParaPasso("whatsapp"); return; }
    if (!d.produto) { irParaPasso("produto"); return; }
    setFase("enviando");
    setSubidas(arquivos.map((f) => ({ nome: f.name, progresso: 0, falhou: false })));

    const subidos: ArquivoProjeto[] = [];
    let subidaFalhou = false;
    if (arquivos.length) {
      const meta = arquivos.map((f) => ({ name: f.name, size: f.size, mime: mimeDoArquivo(f.name, f.type) }));
      const r = await postarJson("/api/parceiro/projetos/assinar", { arquivos: meta });
      if (r.status === 401) { expirou(); return; }
      const uploads = Array.isArray(r.json?.uploads) ? (r.json.uploads as { path?: unknown; signedUrl?: unknown }[]) : [];
      if (r.status !== 200 || uploads.length !== arquivos.length) subidaFalhou = true;
      for (let k = 0; !subidaFalhou && k < arquivos.length; k++) {
        const u = uploads[k];
        const ok = typeof u?.signedUrl === "string" && typeof u?.path === "string"
          && await subirArquivo(u.signedUrl, arquivos[k], meta[k].mime, (p) => setSubidas((s) => s.map((x, j) => (j === k ? { ...x, progresso: p } : x))));
        if (!ok) {
          subidaFalhou = true;
          setSubidas((s) => s.map((x, j) => (j === k ? { ...x, falhou: true } : x)));
          break;
        }
        setSubidas((s) => s.map((x, j) => (j === k ? { ...x, progresso: 1 } : x)));
        subidos.push({ path: u.path as string, name: meta[k].name, size: meta[k].size, mime: meta[k].mime });
      }
    }

    const r2 = await postarJson("/api/parceiro/projetos", {
      client_name: d.cliente.trim(),
      client_phone: digitosFone(d.fone),
      produto: d.produto,
      ambientes: d.ambientes.trim() || undefined,
      arquivos: subidaFalhou ? [] : subidos,
      website: isca,
    });
    if (r2.status === 401) { expirou(); return; }
    const codigo = r2.status === 201 && formatoCodigo(r2.json?.codigo) ? (r2.json!.codigo as string) : null;
    const link = codigo && !subidaFalhou ? linkProjeto(window.location.origin, codigo) : null;
    setFim({ link, comArquivos: !!link && subidos.length > 0 });
    setFase("fim");
    try { sessionStorage.removeItem(CHAVE_RASCUNHO_PROJETO); } catch {}
    if (codigo) window.dispatchEvent(new Event(EVENTO_PROJETO_ENVIADO));
  }

  const linkWhats = fim
    ? linkWhatsappProjeto(WHATSAPP_VENDAS, {
      arquiteto: partner.name, cupom: partner.coupon_code,
      cliente: d.cliente, foneCliente: d.fone, produto: d.produto, ambientes: d.ambientes,
      link: fim.link, comArquivos: fim.comArquivos,
    })
    : "";

  const podeSeguir =
    passo === "cliente" ? !!d.cliente.trim()
    : passo === "whatsapp" ? foneValido(d.fone)
    : passo === "produto" ? !!d.produto
    : passo === "ambientes" ? !!d.ambientes.trim()
    : passo === "anexos" ? arquivos.length > 0
    : true;
  const foneIncompleto = passo === "whatsapp" && digitosFone(d.fone).length > 0 && !foneValido(d.fone);

  const titulo: { t: string; s?: string } =
    fase === "expirou" ? { t: "Sua sessão expirou", s: "Entre de novo e seguimos daqui. Nada do que você digitou se perde." }
    : fase === "enviando" ? { t: "Enviando o seu projeto…", s: "Só um instante, já já o WhatsApp abre." }
    : fase === "fim" ? (fim?.comArquivos
      ?{ t: `Projeto enviado, ${nome}! 🎉`, s: "Obrigado pela confiança. Abra o WhatsApp e mande a mensagem pronta: o consultor já começa com o seu projeto em mãos." }
      : { t: `Quase lá, ${nome}! 🎉`, s: "Abra o WhatsApp e mande a mensagem pronta. Anexe o projeto aqui na conversa 📎" })
    : passo === "cliente" ? { t: "Para quem é o projeto?", s: "Que bom ter você trazendo mais um cliente para a Orbital." }
    : passo === "whatsapp" ? { t: cliente1 ? `Qual é o WhatsApp de ${cliente1}?` : "Qual é o WhatsApp do cliente?", s: "Assim o consultor já sabe com quem falar." }
    : passo === "produto" ? { t: "Qual produto você pensou?", s: "Se ainda não decidiu, tudo bem: o consultor ajuda a escolher." }
    : passo === "ambientes" ? { t: "Quais ambientes e medidas?", s: "Uma linha basta. Se está tudo no projeto, é só tocar em \"Está no projeto\"." }
    : passo === "anexos" ? { t: "Anexe o projeto", s: `PDF ou fotos (JPG, PNG, WEBP, HEIC). Até ${MAX_ARQUIVOS} arquivos, até 25 MB cada.` }
    : { t: "Tudo certo?", s: "Confira antes de enviar. Seu cliente vai estar em ótimas mãos." };

  const resumo: { rotulo: string; valor: string; apoio?: string; k: Passo }[] = [
    { rotulo: "Cliente", valor: d.cliente.trim(), k: "cliente" },
    { rotulo: "WhatsApp do cliente", valor: mascaraFone(d.fone), k: "whatsapp" },
    { rotulo: "Produto", valor: rotuloProduto(d.produto), apoio: d.produto ? APOIO_PRODUTO[d.produto] : undefined, k: "produto" },
    { rotulo: "Ambientes e medidas", valor: d.ambientes.trim() || "Estão no projeto", k: "ambientes" },
    { rotulo: "Arquivos", valor: arquivos.length ? arquivos.map((f) => f.name).join("\n") : "Mando na conversa do WhatsApp", k: "anexos" },
  ];

  const n = fase === "form" ? i + 1 : PASSOS.length;
  const progresso = fase === "form" ? i / PASSOS.length : 1;
  const comRodape = fase === "fim" || fase === "expirou" || (fase === "form" && passo !== "produto");

  return (
    <>
      {/* Cartão de destaque no topo do Meu Portal. */}
      <section data-enviar-projeto className="relative mb-6 bg-[#0B1F45] text-white px-6 py-7 sm:px-8 sm:py-8 overflow-hidden">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#8fd4a6]">Para você{nome ? `, ${nome}` : ""}</p>
        <h2 className="mt-2 font-serif text-[26px] sm:text-[30px] leading-[1.15]">Enviar projeto à Orbital</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-white/80 max-w-[54ch]">
          Mande o projeto do seu cliente em poucos toques. O consultor começa com a sua planta em mãos e o seu cupom junto 🤝
        </p>
        <button
          ref={botaoRef}
          type="button"
          onClick={abrir}
          data-abrir-projeto
          className={`mt-5 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold pl-6 pr-5 hover:bg-[#2f9150] transition-[background-color,transform] duration-150 motion-safe:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1F45]`}
        >
          Enviar projeto
          <Seta />
        </button>
      </section>

      {aberto && (
        <div
          className={[
            "fixed z-[120] flex justify-center items-start",
            "top-0 inset-x-0 h-[100lvh]",
            "sm:inset-0 sm:h-auto sm:overflow-hidden sm:px-6 sm:pt-[max(24px,7dvh)]",
          ].join(" ")}
          onClick={() => { if (fase !== "enviando") fechar(); }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="projeto-titulo"
          data-projeto-folha={fase === "form" ? passo : fase}
          style={{ touchAction: "manipulation" }}
        >
          <div aria-hidden className="pc-veu absolute inset-0 bg-white sm:bg-[#050b16]/60" />
          <div
            ref={folhaRef}
            data-pc="folha"
            className={[
              "pc-folha relative flex flex-col w-full bg-white text-[#0B1F45]",
              "h-svh",
              "after:content-[''] after:absolute after:inset-x-0 after:top-full after:h-[100lvh] after:bg-white",
              "sm:h-auto sm:max-w-[640px] sm:max-h-[min(800px,calc(100dvh_-_2*max(24px,7dvh)))]",
              "sm:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.45)] sm:after:hidden",
            ].join(" ")}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Barra do topo: voltar, progresso, fechar. */}
            <div className="relative flex-none flex items-center gap-3 sm:gap-4 px-3 sm:px-5 box-content h-16 pt-[env(safe-area-inset-top)] sm:pt-0">
              <button
                type="button"
                onClick={voltar}
                aria-label="Voltar"
                className={`w-11 h-11 rounded-full flex items-center justify-center text-[#0B1F45] hover:bg-[#F6F5F2] transition-colors ${foco} ${fase !== "form" || i === 0 ? "invisible" : ""}`}
              >
                <Seta dir="esq" />
              </button>
              <div
                className="flex-1 h-1.5 rounded-full bg-[#e8ebf0] overflow-hidden"
                role="progressbar"
                aria-label="Progresso"
                aria-valuemin={0}
                aria-valuemax={PASSOS.length}
                aria-valuenow={fase === "form" ? i : PASSOS.length}
              >
                <div
                  data-pc="barra"
                  className="h-full w-full bg-[#36A35C] origin-left transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
                  style={{ transform: `scaleX(${progresso})` }}
                />
              </div>
              <button
                type="button"
                onClick={fechar}
                disabled={fase === "enviando"}
                aria-label="Fechar"
                className={`w-11 h-11 rounded-full flex items-center justify-center text-[#0B1F45] hover:bg-[#F6F5F2] transition-colors disabled:opacity-30 ${foco}`}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-[#e8ebf0] transition-opacity duration-200" style={{ opacity: bordas.topo ? 1 : 0 }} />
            </div>

            <div
              ref={corpoRef}
              data-pc="corpo"
              onScroll={medirBordas}
              className="flex-auto min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-5 sm:px-10"
              style={{ paddingBottom: comRodape ? "1.25rem" : "calc(1.75rem + env(safe-area-inset-bottom))" }}
            >
              <div key={chaveTela} data-pc="conteudo" data-passo={n} data-total={PASSOS.length} className={dir > 0 ? "pc-frente" : "pc-tras"}>
                {voltou && fase === "form" && (
                  <p role="status" className="mt-5 bg-[#E4F3E9] text-[#1A6B3B] text-[14px] px-4 py-3">
                    Que bom te ver de volta! Seguimos de onde você parou.
                  </p>
                )}
                <h2
                  id="projeto-titulo"
                  ref={tituloRef}
                  tabIndex={-1}
                  className="mt-5 font-serif text-[27px] sm:text-[32px] leading-[1.15] tracking-[-0.01em] text-[#0B1F45] outline-none"
                  style={{ textWrap: "balance" }}
                >
                  {titulo.t}
                </h2>
                {titulo.s && <p className="mt-3 text-[15px] leading-relaxed text-[#43474e] max-w-[52ch]">{titulo.s}</p>}

                <div className="mt-6">
                  {fase === "form" && passo === "cliente" && (
                    <label className="block">
                      <span className="block text-[14px] text-[#43474e] mb-2">Nome do cliente</span>
                      <input
                        ref={campoRef}
                        name="cliente"
                        required
                        value={d.cliente}
                        onChange={(e) => setD((x) => ({ ...x, cliente: e.target.value.slice(0, NOME_CLIENTE_MAX) }))}
                        onKeyDown={(e) => { if (e.key === "Enter" && podeSeguir) { e.preventDefault(); avancar(); } }}
                        autoComplete="off"
                        enterKeyHint="next"
                        placeholder="Ex.: Maria Souza"
                        className={`${campoCls} h-14`}
                      />
                    </label>
                  )}

                  {fase === "form" && passo === "whatsapp" && (
                    <label className="block">
                      <span className="block text-[14px] text-[#43474e] mb-2">WhatsApp com DDD</span>
                      <input
                        ref={campoRef}
                        name="whatsapp"
                        type="tel"
                        inputMode="tel"
                        required
                        aria-invalid={foneIncompleto || undefined}
                        aria-describedby="projeto-fone-ajuda"
                        value={mascaraFone(d.fone)}
                        onChange={(e) => setD((x) => ({ ...x, fone: digitosFone(e.target.value).slice(0, 11) }))}
                        onKeyDown={(e) => { if (e.key === "Enter" && podeSeguir) { e.preventDefault(); avancar(); } }}
                        autoComplete="off"
                        enterKeyHint="next"
                        placeholder="(92) 90000-0000"
                        className={`${campoCls} h-14`}
                      />
                      <span id="projeto-fone-ajuda" className="block mt-2 text-[13px] text-[#43474e]" aria-live="polite">
                        {foneIncompleto ? "Confira o número: são 10 ou 11 dígitos com o DDD." : "Só o número, com o DDD."}
                      </span>
                    </label>
                  )}

                  {fase === "form" && passo === "produto" && (
                    <>
                      <Opcoes rotulo={titulo.t} opcoes={PRODUTOS_PROJETO} valor={d.produto || undefined} onPick={escolherProduto} />
                      <p className="mt-4 text-[14px] text-[#43474e]" data-apoio-luxury>
                        PFB Luxury: {APOIO_PRODUTO.luxury?.toLowerCase()}.
                      </p>
                    </>
                  )}

                  {fase === "form" && passo === "ambientes" && (
                    <label className="block">
                      <span className="block text-[14px] text-[#43474e] mb-2">Ambientes e medidas</span>
                      <textarea
                        ref={areaRef}
                        name="ambientes"
                        rows={3}
                        value={d.ambientes}
                        onChange={(e) => setD((x) => ({ ...x, ambientes: e.target.value.slice(0, AMBIENTES_MAX) }))}
                        placeholder="Ex.: Sala 12 m², painel da TV"
                        className={`${campoCls} py-3 resize-none leading-snug`}
                      />
                    </label>
                  )}

                  {fase === "form" && passo === "anexos" && (
                    <div>
                      {pedirDeNovo && (
                        <p className="mb-4 text-[14px] text-[#6E4B00] bg-[#FBF1DA] px-4 py-3">Escolha os arquivos de novo, por favor: eles não ficam guardados quando a sessão expira.</p>
                      )}
                      <input
                        ref={arquivoRef}
                        type="file"
                        multiple
                        accept={ACEITA_ARQUIVOS}
                        tabIndex={-1}
                        aria-label="Arquivos do projeto"
                        className="sr-only"
                        onChange={(e) => escolherArquivos(e.target.files)}
                      />
                      <button
                        type="button"
                        onClick={() => arquivoRef.current?.click()}
                        disabled={arquivos.length >= MAX_ARQUIVOS}
                        data-escolher-arquivos
                        className={`w-full min-h-[64px] flex items-center justify-center gap-3 border-2 border-dashed border-[#b9bec7] bg-[#F6F5F2] text-[16px] font-semibold text-[#0B1F45] hover:border-[#0B1F45] transition-colors disabled:opacity-50 ${foco}`}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                          <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
                        </svg>
                        {arquivos.length ? "Escolher mais arquivos" : "Escolher arquivos"}
                      </button>
                      <p aria-live="polite" className="mt-2 text-[13px] text-[#b3261e] min-h-[1em]">{avisoArquivos}</p>
                      {arquivos.length > 0 && (
                        <ul className="mt-2 space-y-2" aria-label="Arquivos escolhidos">
                          {arquivos.map((f, k) => (
                            <li key={`${f.name}-${f.size}-${k}`} style={cascata(k)} className="pc-item flex items-center justify-between gap-3 border border-[#d9dce1] px-4 py-2">
                              <span className="min-w-0 truncate text-[15px] text-[#0B1F45]">
                                {f.name}<span className="text-[13px] text-[#43474e]"> · {tamanhoLegivel(f.size)}</span>
                              </span>
                              <button type="button" onClick={() => tirarArquivo(k)} aria-label={`Tirar ${f.name}`} className={`flex-shrink-0 ${linkCls} text-[14px]`}>
                                Tirar
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {fase === "form" && passo === "resumo" && (
                    <dl className="bg-[#F6F5F2] px-5 py-1">
                      {resumo.map((it, k) => (
                        <div key={it.k} style={cascata(k)} className="pc-item grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 border-b border-[#e8e6e0] last:border-0">
                          <dt className="col-start-1 row-start-1 pt-0.5 text-[13px] text-[#43474e]">{it.rotulo}</dt>
                          <dd className="col-start-1 row-start-2 mt-0.5 text-[16px] leading-snug text-[#0B1F45] whitespace-pre-line break-words">
                            {it.valor || "Falta responder"}
                            {it.apoio && <span className="block text-[13px] text-[#43474e]">{it.apoio}</span>}
                          </dd>
                          <dd className="col-start-2 row-start-1 row-span-2 self-start">
                            <button type="button" onClick={() => irParaPasso(it.k)} aria-label={`Alterar ${it.rotulo.toLowerCase()}`} className={`${linkCls} text-[14px]`}>
                              Alterar
                            </button>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {fase === "enviando" && subidas.length > 0 && (
                    <ul className="space-y-3" aria-label="Arquivos subindo">
                      {subidas.map((s, k) => (
                        <li key={`${s.nome}-${k}`}>
                          <div className="flex justify-between gap-3 text-[14px]">
                            <span className="min-w-0 truncate text-[#0B1F45]">{s.nome}</span>
                            <span className="flex-shrink-0 text-[#43474e]">{s.falhou ? "Não subiu" : `${Math.round(s.progresso * 100)}%`}</span>
                          </div>
                          <div
                            className="mt-1.5 h-1.5 rounded-full bg-[#e8ebf0] overflow-hidden"
                            role="progressbar"
                            aria-label={`Subindo ${s.nome}`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(s.progresso * 100)}
                          >
                            <div className={`h-full ${s.falhou ? "bg-[#b3261e]" : "bg-[#36A35C]"} transition-[width] duration-200`} style={{ width: `${Math.round(s.progresso * 100)}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {fase === "fim" && (
                    <p className="text-[15px] text-[#43474e]">
                      Depois, acompanhe a situação em <strong className="font-semibold text-[#0B1F45]">Projetos enviados</strong>, aqui no seu portal.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {comRodape && (
              <div
                data-pc="rodape"
                className="relative flex-none bg-white px-5 sm:px-10 pt-3"
                style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
              >
                <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[#e8ebf0] transition-opacity duration-200" style={{ opacity: bordas.base ? 1 : 0 }} />
                {fase === "fim" ? (
                  <>
                    <a
                      href={linkWhats}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => fechar()}
                      data-pc="whatsapp"
                      className={`w-full min-h-[56px] inline-flex items-center justify-center gap-3 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold px-6 hover:bg-[#2f9150] transition-[background-color,transform] duration-150 motion-safe:active:scale-[0.98] ${foco}`}
                    >
                      <IconeWhats />
                      Abrir o WhatsApp
                    </a>
                    <p className="text-[13px] text-[#43474e] text-center mt-2">Você conversa com um consultor da Orbital.</p>
                  </>
                ) : fase === "expirou" ? (
                  <button
                    type="button"
                    onClick={onSessaoExpirada}
                    data-pc="principal"
                    className={`w-full min-h-[56px] inline-flex items-center justify-center gap-2 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold px-6 hover:bg-[#2f9150] transition-colors ${foco}`}
                  >
                    Entrar de novo
                  </button>
                ) : passo === "resumo" ? (
                  <button
                    type="button"
                    onClick={enviar}
                    data-pc="principal"
                    className={`w-full min-h-[56px] inline-flex items-center justify-center gap-3 rounded-full bg-[#36A35C] text-[#0B1F45] text-[16px] font-semibold px-6 hover:bg-[#2f9150] transition-[background-color,transform] duration-150 motion-safe:active:scale-[0.98] ${foco}`}
                  >
                    <IconeWhats />
                    Enviar e abrir o WhatsApp
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      {passo === "ambientes" && (
                        <button type="button" onClick={() => { setD((x) => ({ ...x, ambientes: "" })); avancar(); }} data-pc="pular" className={`${linkCls} text-[15px]`}>
                          Está no projeto
                        </button>
                      )}
                      {passo === "anexos" && (
                        <button type="button" onClick={() => { setArquivos([]); setAvisoArquivos(""); avancar(); }} data-pc="pular" className={`${linkCls} text-[15px]`}>
                          Mando na conversa
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={avancar}
                      disabled={!podeSeguir}
                      data-pc="principal"
                      className={`flex-shrink-0 min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full pl-6 pr-5 text-[16px] font-semibold transition-[background-color,color,transform] duration-150 ${foco} ${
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

            {/* Campo-isca anti-robô. Fora da tela e fora da ordem de tabulação. */}
            <div aria-hidden className="absolute -left-[10000px] w-px h-px overflow-hidden">
              <input tabIndex={-1} autoComplete="off" value={isca} onChange={(e) => setIsca(e.target.value)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
