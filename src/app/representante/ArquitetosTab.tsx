"use client";

/**
 * Aba "Arquitetos" do portal dos representantes (e a mesma visão no admin):
 * lista de todos os arquitetos, ordenada por quem mais precisa de atenção, e a
 * ficha de cada um com responsável, sugestão do que fazer e a linha do tempo
 * montada sozinha. Etapa 1 do desenho de 12/12/2026. Celular primeiro.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { ordenar, passaFiltro, DIAS_PADRAO, situacao, haQuanto, type ArquitetoLista, type FiltroSituacao, type Situacao } from "@/lib/arquitetos/atencao.ts";
import { TIPO_ROTULO } from "@/lib/arquitetos/planilha.ts";
import ArquitetosSemFicha from "./ArquitetosSemFicha";

type Arq = ArquitetoLista & {
  whatsapp?: string | null;
  ref?: string | null;
  ultimo_contato_resumo?: string | null;
  eh_parceiro?: boolean;
  no_crm?: boolean;
};
interface Rep { id: string; name: string }
interface Lista { pronto: boolean; atualizado_em: string | null; arquitetos: Arq[]; reps: Rep[]; eu: { admin: boolean; repId: string | null } }
interface Evento { id: string; tipo: string; canal: string | null; ocorrido_em: string; resumo: string | null; link: string | null; autor: string | null; fonte: string; conta_contato: boolean; interesse: boolean }
interface Ficha {
  arquiteto: Arq & { aniversario_ano?: number | null; responsavel_nome: string | null; responsavel_desde?: string | null; ativo?: boolean };
  eventos: Evento[];
  emails: { recebidos: number; abertos: number; clicados: number; lista?: { assunto: string; enviado_em: string | null; abriu: boolean; clicou: boolean }[] };
  planilha?: { refs: string[]; prioridade: string | null; proximas_acoes: string[]; observacoes: string[]; fontes: string[]; pontuou_metropolitano: boolean } | null;
  parceiros: { id: string; name: string; coupon_code: string | null; status: string }[];
  crm: { stage: string; rep: string; meu: boolean }[];
  reps: Rep[];
  eu: { admin: boolean; repId: string | null };
}

const NAVY = "#0B1F45";
const POR_PAGINA = 40;
const ICONE: Record<string, string> = {
  whatsapp: "💬", whatsapp_sem_resposta: "📩", direct_sem_resposta: "📩", comentario: "🗨️", mensagem: "💬", mensagem_automatica: "🤖", ligacao: "📞", anotacao: "📝", followup: "🔁", reuniao: "🤝", encontro: "🤝",
  reuniao_agendada: "📅", reuniao_marcada: "📅", reuniao_pendente: "⏳", reuniao_cancelada: "✖️", pre_contato: "🌐", projeto_enviado: "📐",
  primeiro_contato: "👋", resposta: "↩️", direct: "📸", email_resposta: "✉️", email_aberto: "📬", email_clicado: "👆", venda: "🧾",
  virou_parceiro: "⭐", mostruario_enviado: "📦", mostruario_recebido: "📦", especificou: "✅", projeto_adicionado: "📐", responsavel: "👤", sistema: "⚙️",
  saiu_da_lista: "🚪", email_mensal: "🗓️", email_ficou: "📨", email_devolvido: "📭", email_util: "👍", email_nao_util: "👎",
};
const ESTAGIO: Record<string, string> = {
  novo_contato: "Novo contato", reuniao_agendada: "Reunião agendada", reuniao_realizada: "Reunião realizada",
  acompanhamento: "Acompanhamento", ativo: "Ativo", inativo: "Inativo",
};
const TOM: Record<Situacao["tom"], { borda: string; fundo: string; texto: string }> = {
  quente: { borda: "#d9a441", fundo: "#fffaf2", texto: "#8a5a12" },
  alerta: { borda: "#c2410c", fundo: "#fff4ed", texto: "#9a3412" },
  calmo: { borda: "#dbe2ec", fundo: "#f7f9fc", texto: "#43474e" },
};
const SITUACOES: { id: FiltroSituacao; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "atencao", rotulo: "Precisam de atenção" },
  { id: "sem_contato", rotulo: "Sem contato" },
  { id: "nunca", rotulo: "Nunca contatados" },
  { id: "sinal", rotulo: "Sinal nos e-mails" },
  { id: "prioridade", rotulo: "Prioridade" },
];
const ehPrioridade = (s: string | null | undefined) => /^prioridade/i.test(s?.trim() ?? "");
const REGISTRO: { id: string; rotulo: string }[] = [
  { id: "mensagem", rotulo: "💬 Mensagem" },
  { id: "ligacao", rotulo: "📞 Ligação" },
  { id: "encontro", rotulo: "🤝 Encontro" },
  { id: "anotacao", rotulo: "📝 Anotação" },
];

const fmtData = (s: string | null | undefined, comHora = false) => {
  if (!s) return "—";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", { timeZone: "America/Manaus", day: "2-digit", month: "2-digit", year: "numeric", ...(comHora ? { hour: "2-digit", minute: "2-digit" } : {}) });
};
const minutosAtras = (s: string | null) => {
  if (!s) return null;
  const m = Math.max(0, Math.round((Date.now() - Date.parse(s)) / 60_000));
  return m < 1 ? "agora há pouco" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dias`;
};
const linkWhats = (t: string | null | undefined) => {
  const d = String(t ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
};
const primeiroNome = (n: string) => n.trim().split(/\s+/)[0] ?? n;

async function pedir<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; erro: string; status: number }> {
  try {
    const r = await fetch(url, { cache: "no-store", ...init });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, erro: (j as { error?: string }).error || "Não deu certo agora. Tente de novo.", status: r.status };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, erro: "Sem conexão. Confira a internet e tente de novo.", status: 0 };
  }
}

export default function ArquitetosTab({ modo = "rep" }: { modo?: "rep" | "admin" }) {
  const [lista, setLista] = useState<Lista | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [filtroSit, setFiltroSit] = useState<FiltroSituacao>("todos");
  const [diasTexto, setDiasTexto] = useState(String(DIAS_PADRAO));
  // Campo vazio ou inválido enquanto a pessoa digita vale o padrão, sem apagar o que ela escreve.
  const dias = Math.min(365, Math.max(1, parseInt(diasTexto, 10) || DIAS_PADRAO));
  const [busca, setBusca] = useState("");
  const [escritorio, setEscritorio] = useState("");
  const [responsavel, setResponsavel] = useState("todos");
  const [pagina, setPagina] = useState({ chave: "", n: POR_PAGINA });
  const [agora, setAgora] = useState(() => new Date());
  const [versao, setVersao] = useState(0);
  const carregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    void pedir<Lista>("/api/representante/arquitetos").then((r) => {
      if (!vivo) return;
      if (r.ok) { setLista(r.data); setErro(null); setAgora(new Date()); }
      else setErro(r.status === 401 ? "Sua sessão expirou. Entre de novo para ver os arquitetos." : r.erro);
    });
    return () => { vivo = false; };
  }, [versao]);

  const ordenados = useMemo(() => (lista ? ordenar(lista.arquitetos, agora, dias) : []), [lista, agora, dias]);
  const filtros = { dias, escritorio, responsavel, busca, meuId: lista?.eu.repId ?? null };
  const contagem = useMemo(() => {
    const c: Record<FiltroSituacao, number> = { todos: 0, atencao: 0, sem_contato: 0, nunca: 0, sinal: 0, prioridade: 0 };
    for (const s of SITUACOES) c[s.id] = ordenados.filter((a) => passaFiltro(a, { ...filtros, situacao: s.id }, agora)).length;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordenados, dias, escritorio, responsavel, busca, agora]);
  const visiveis = useMemo(
    () => ordenados.filter((a) => passaFiltro(a, { ...filtros, situacao: filtroSit }, agora)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ordenados, filtroSit, dias, escritorio, responsavel, busca, agora],
  );
  const escritorios = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of lista?.arquitetos ?? []) if (a.escritorio?.trim()) m.set(a.escritorio.trim().toLowerCase(), a.escritorio.trim());
    return [...m.values()].sort((x, y) => x.localeCompare(y, "pt-BR"));
  }, [lista]);
  const repNome = useMemo(() => new Map((lista?.reps ?? []).map((r) => [r.id, r.name])), [lista]);
  // "Mostrar mais" volta ao começo quando qualquer filtro muda.
  const chaveFiltro = [filtroSit, dias, escritorio, responsavel, busca].join("|");
  const mostrar = pagina.chave === chaveFiltro ? pagina.n : POR_PAGINA;

  async function atualizarAgora() {
    setAtualizando(true);
    const r = await pedir<{ pulou: boolean }>("/api/representante/arquitetos/atualizar", { method: "POST" });
    setAtualizando(false);
    if (!r.ok) { setAviso(r.erro); return; }
    setAviso(r.data.pulou ? "Acabou de ser atualizado. Já está tudo em dia ✨" : "Pronto! Lista atualizada ✨");
    carregar();
  }

  function mudouNaFicha(id: string, patch: Partial<Arq>) {
    setLista((l) => (l ? { ...l, arquitetos: l.arquitetos.map((a) => (a.id === id ? { ...a, ...patch } : a)) } : l));
  }

  if (erro && !lista) {
    return (
      <div role="alert" className="bg-white border border-[#e2e2e2] px-5 py-6 text-sm text-[#43474e]">
        <p>{erro}</p>
        <button onClick={() => void carregar()} className="mt-3 min-h-11 text-[#0B1F45] font-bold underline underline-offset-2">Tentar de novo</button>
      </div>
    );
  }
  if (!lista) return <p role="status" className="text-sm text-[#74777f] py-8">Carregando os arquitetos…</p>;

  if (abertoId) {
    return <FichaArquiteto id={abertoId} modo={modo} onVoltar={() => setAbertoId(null)} onMudou={mudouNaFicha} dias={dias} />;
  }

  const eu = lista.eu;
  return (
    <div className="space-y-4">
      <div>
        <p className="text-[#74777f] text-[10px] tracking-[0.16em] uppercase font-bold mb-1">Relacionamento</p>
        <h2 className="font-serif text-[#0B1F45] text-2xl font-normal">Arquitetos</h2>
        <p className="text-[#74777f] text-sm mt-1">Tudo o que já sabemos de cada um, num lugar só. Comece pelo topo 😉</p>
        <p className="text-[#74777f] text-xs mt-2">
          {lista.atualizado_em ? `Atualizado ${minutosAtras(lista.atualizado_em)}` : "Ainda não atualizado"}
          {" · "}
          <button onClick={() => void atualizarAgora()} disabled={atualizando} className="min-h-11 font-bold text-[#0B1F45] underline underline-offset-2 disabled:opacity-50">
            {atualizando ? "Atualizando…" : "Atualizar agora"}
          </button>
        </p>
      </div>

      {modo === "admin" && <LinkPlanilha />}

      {lista.pronto && <ArquitetosSemFicha arquitetos={lista.arquitetos} versao={versao} onResolvido={(m) => { setAviso(m); carregar(); }} />}

      {aviso && (
        <div role="status" className="flex items-start justify-between gap-3 border border-[#dbe2ec] bg-white px-4 py-3 text-sm text-[#0B1F45]">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-xs font-bold uppercase tracking-wider text-[#74777f]" aria-label="Fechar aviso">Fechar</button>
        </div>
      )}

      {!lista.pronto ? (
        <Vazio titulo="Quase lá! 🛠️" texto="A lista de arquitetos aparece aqui assim que a atualização do sistema for aplicada. Nada para você fazer agora." />
      ) : lista.arquitetos.length === 0 ? (
        <Vazio titulo="Juntando os arquitetos ⏳" texto="A primeira atualização roda em até 1 hora. Se quiser, toque em Atualizar agora." />
      ) : (
        <>
          <div className="-mx-4 px-4 overflow-x-auto" role="group" aria-label="Situação">
            <div className="flex gap-2 w-max pb-1">
              {SITUACOES.map((s) => (
                <button key={s.id} aria-pressed={filtroSit === s.id} onClick={() => setFiltroSit(s.id)}
                  className={`min-h-11 px-3.5 text-xs font-bold border whitespace-nowrap transition-colors ${filtroSit === s.id ? "bg-[#0B1F45] border-[#0B1F45] text-white" : "bg-white border-[#d7dbe3] text-[#43474e]"}`}>
                  {s.id === "sem_contato" ? `Sem contato há ${dias}+ dias` : s.rotulo} · {contagem[s.id]}
                </button>
              ))}
            </div>
          </div>

          <input value={busca} onChange={(e) => setBusca(e.target.value)} type="search" inputMode="search" aria-label="Buscar arquiteto"
            placeholder="Buscar por nome, @ ou e-mail"
            className="w-full min-h-11 border border-[#d7dbe3] bg-white px-3 py-2.5 text-[16px] sm:text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />

          <details className="bg-white border border-[#e2e2e2]">
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-xs font-bold uppercase tracking-[0.12em] text-[#0B1F45]">
              Mais filtros{responsavel !== "todos" || escritorio || dias !== DIAS_PADRAO ? " · ativos" : ""}
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 px-4 pb-4">
              <label className="block">
                <span className="block text-[#74777f] text-[10px] tracking-[0.12em] uppercase font-bold mb-1.5">Quem cuida</span>
                <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)} className="w-full min-h-11 border border-[#d7dbe3] bg-white px-3 text-[16px] sm:text-sm text-[#0B1F45]">
                  <option value="todos">Todos</option>
                  {eu.repId && <option value="meus">Os meus</option>}
                  <option value="sem">Sem responsável</option>
                  {lista.reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-[#74777f] text-[10px] tracking-[0.12em] uppercase font-bold mb-1.5">Escritório</span>
                <select value={escritorio} onChange={(e) => setEscritorio(e.target.value)} className="w-full min-h-11 border border-[#d7dbe3] bg-white px-3 text-[16px] sm:text-sm text-[#0B1F45]">
                  <option value="">Todos</option>
                  {escritorios.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="block text-[#74777f] text-[10px] tracking-[0.12em] uppercase font-bold mb-1.5">Sem contato há quantos dias</span>
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={diasTexto}
                  onChange={(e) => setDiasTexto(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  className="w-full min-h-11 border border-[#d7dbe3] bg-white px-3 text-[16px] sm:text-sm text-[#0B1F45]" />
              </label>
            </div>
          </details>

          <p className="text-[#74777f] text-xs" aria-live="polite">{visiveis.length} {visiveis.length === 1 ? "arquiteto" : "arquitetos"}</p>

          {visiveis.length === 0 ? (
            <Vazio titulo="Ninguém por aqui 🙌" texto={filtroSit === "atencao" ? "Ninguém precisando de atenção agora. Bom trabalho!" : "Nenhum arquiteto com esses filtros. Que tal limpar a busca?"} />
          ) : (
            <ul className="space-y-2" data-teste="lista-arquitetos">
              {visiveis.slice(0, mostrar).map((a) => {
                const s = a.situacao;
                const tom = TOM[s.tom];
                const resp = a.sales_rep_id ? repNome.get(a.sales_rep_id) ?? "Representante" : null;
                return (
                  <li key={a.id}>
                    <button onClick={() => { setAbertoId(a.id); window.scrollTo({ top: 0 }); }}
                      className="w-full text-left bg-white border border-[#e2e2e2] border-l-4 px-4 py-3 hover:border-[#0B1F45] transition-colors"
                      style={{ borderLeftColor: tom.borda }}>
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[#0B1F45] text-[15px] font-semibold leading-snug min-w-0 break-words">{a.nome}</p>
                        <span className="shrink-0 flex gap-1">
                          {ehPrioridade(a.prioridade) && <span title={a.prioridade ?? ""} className="text-[10px] font-bold px-2 py-0.5 bg-[#fffaf2] text-[#8a5a12]">⭐ Prioridade</span>}
                          {a.eh_parceiro && <span className="text-[10px] font-bold px-2 py-0.5 bg-[#eef2f8] text-[#0B1F45]">Parceiro</span>}
                        </span>
                      </div>
                      {(a.escritorio || a.instagram) && (
                        <p className="text-[#74777f] text-xs mt-0.5 truncate">{[a.escritorio, a.instagram ? `@${a.instagram}` : null].filter(Boolean).join(" · ")}</p>
                      )}
                      <p className="text-[13px] font-semibold mt-1.5" style={{ color: tom.texto }}>{s.titulo}</p>
                      <p className="text-[#43474e] text-xs mt-0.5 leading-relaxed">{s.sugestao}</p>
                      <p className="text-[11px] mt-2 text-[#74777f]">
                        {resp ? <>👤 <span className={a.sales_rep_id === eu.repId ? "font-bold text-[#0B1F45]" : ""}>{a.sales_rep_id === eu.repId ? "Você" : resp}</span></> : "Sem responsável"}
                        {a.ultimo_contato_tipo && s.diasSemContato !== null ? ` · ${TIPO_ROTULO[a.ultimo_contato_tipo] ?? "Contato"} ${haQuanto(s.diasSemContato)}` : ""}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {visiveis.length > mostrar && (
            <button onClick={() => setPagina({ chave: chaveFiltro, n: mostrar + POR_PAGINA })}className="w-full min-h-11 border border-[#0B1F45] text-[#0B1F45] text-xs font-bold uppercase tracking-[0.1em] bg-white">
              Mostrar mais ({visiveis.length - mostrar})
            </button>
          )}
        </>
      )}
    </div>
  );
}

function Vazio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="bg-white border border-[#e2e2e2] px-5 py-8 text-center">
      <p className="font-serif text-[#0B1F45] text-lg">{titulo}</p>
      <p className="text-[#74777f] text-sm mt-1">{texto}</p>
    </div>
  );
}

function LinkPlanilha() {
  const [url, setUrl] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  useEffect(() => {
    void pedir<{ url: string }>("/api/admin/arquitetos-planilha").then((r) => { if (r.ok) setUrl(r.data.url); });
  }, []);
  if (!url) return null;
  const formula = `=IMPORTDATA("${url}")`;
  const copiar = async (t: string, oque: string) => {
    try { await navigator.clipboard.writeText(t); setCopiado(oque); } catch { setCopiado(null); }
  };
  return (
    <div className="bg-white border border-[#e2e2e2] px-4 py-3">
      <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-1">Planilha (só leitura)</p>
      <p className="text-[#43474e] text-xs">Cole numa célula da Google Sheet e ela se atualiza sozinha. O portal manda; a planilha só recebe.</p>
      <div className="flex flex-wrap gap-2 mt-2">
        <button onClick={() => void copiar(formula, "fórmula")} className="min-h-11 px-3 text-xs font-bold border border-[#0B1F45] text-[#0B1F45]">Copiar fórmula</button>
        <button onClick={() => void copiar(url, "link")} className="min-h-11 px-3 text-xs font-bold border border-[#d7dbe3] text-[#43474e]">Copiar link</button>
        {copiado && <span className="self-center text-xs text-[#1F7A44]">{copiado === "link" ? "Link copiado ✓" : "Fórmula copiada ✓"}</span>}
      </div>
    </div>
  );
}

function FichaArquiteto({ id, modo, onVoltar, onMudou, dias }: { id: string; modo: "rep" | "admin"; onVoltar: () => void; onMudou: (id: string, patch: Partial<Arq>) => void; dias: number }) {
  const [f, setF] = useState<Ficha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [tipo, setTipo] = useState("mensagem");
  const [texto, setTexto] = useState("");
  const [verTudo, setVerTudo] = useState(false);
  const [agora, setAgora] = useState(() => new Date());
  const [versao, setVersao] = useState(0);
  const carregar = () => setVersao((v) => v + 1);

  useEffect(() => {
    let vivo = true;
    void pedir<Ficha>(`/api/representante/arquitetos/${id}`).then((r) => {
      if (!vivo) return;
      if (r.ok) { setF(r.data); setErro(null); setAgora(new Date()); } else setErro(r.erro);
    });
    return () => { vivo = false; };
  }, [id, versao]);

  const voltar = (
    <button onClick={onVoltar} className="min-h-11 text-xs font-bold uppercase tracking-[0.12em] text-[#0B1F45]">‹ Todos os arquitetos</button>
  );
  if (erro && !f) return <div className="space-y-3">{voltar}<div role="alert" className="bg-white border border-[#e2e2e2] px-5 py-6 text-sm">{erro}</div></div>;
  if (!f) return <div className="space-y-3">{voltar}<p role="status" className="text-sm text-[#74777f]">Abrindo a ficha…</p></div>;

  const a = f.arquiteto;
  const s = situacao(a, agora, dias);
  const tom = TOM[s.tom];
  const meu = !!f.eu.repId && a.sales_rep_id === f.eu.repId;
  const whats = linkWhats(a.whatsapp);

  async function responsavel(body: Record<string, unknown>) {
    setOcupado(true);
    const r = await pedir<{ sales_rep_id: string | null; responsavel_nome: string | null }>(`/api/representante/arquitetos/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    setOcupado(false);
    if (!r.ok) { setAviso(r.erro); return; }
    onMudou(id, { sales_rep_id: r.data.sales_rep_id });
    // Já mostra o novo responsável; a releitura traz o evento na linha do tempo.
    const novo = r.data;
    setF((x) => (x ? { ...x, arquiteto: { ...x.arquiteto, sales_rep_id: novo.sales_rep_id, responsavel_nome: novo.responsavel_nome, responsavel_desde: novo.sales_rep_id ? new Date().toISOString() : null } } : x));
    setAviso(r.data.sales_rep_id ? (r.data.sales_rep_id === f!.eu.repId ? `Agora ${primeiroNome(a.nome)} está com você 🤝` : `Responsável: ${r.data.responsavel_nome}`) : "Pronto, ficou sem responsável.");
    carregar();
  }

  async function registrar() {
    if (tipo === "anotacao" && !texto.trim()) { setAviso("Escreva a anotação antes de salvar."); return; }
    setOcupado(true);
    const r = await pedir<{ resumo: Partial<Arq> | null }>(`/api/representante/arquitetos/${id}/contato`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, resumo: texto.trim() }),
    });
    setOcupado(false);
    if (!r.ok) { setAviso(r.erro); return; }
    if (r.data.resumo) onMudou(id, r.data.resumo);
    setTexto("");
    setAviso(tipo === "anotacao" ? "Anotação salva 📝" : "Contato registrado! O contador voltou a zero ✨");
    carregar();
  }

  const eventos = verTudo ? f.eventos : f.eventos.slice(0, 25);
  const niver = a.aniversario_dia && a.aniversario_mes ? `${String(a.aniversario_dia).padStart(2, "0")}/${String(a.aniversario_mes).padStart(2, "0")}` : null;

  return (
    <div className="space-y-4" data-teste="ficha-arquiteto">
      {voltar}
      {aviso && (
        <div role="status" className="sticky top-2 z-20 flex items-start justify-between gap-3 border border-[#dbe2ec] bg-white px-4 py-3 text-sm text-[#0B1F45]">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-xs font-bold uppercase tracking-wider text-[#74777f]" aria-label="Fechar aviso">Fechar</button>
        </div>
      )}

      <section className="bg-white border border-[#e2e2e2] px-4 py-4">
        <h2 className="font-serif text-[#0B1F45] text-2xl font-normal leading-tight break-words">{a.nome}</h2>
        <p className="text-[#74777f] text-sm mt-1">{[a.profissao, a.escritorio].filter(Boolean).join(" · ") || "Arquitetura"}</p>
        {a.ativo === false && <p className="text-xs text-[#9a3412] mt-1">Esta ficha saiu das bases de origem e não aparece mais na lista.</p>}
        <div className="flex flex-wrap gap-2 mt-3">
          {whats && <a href={whats} target="_blank" rel="noopener noreferrer" className="min-h-11 inline-flex items-center px-3.5 text-xs font-bold text-white" style={{ background: NAVY }}>WhatsApp</a>}
          {a.instagram && <a href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noopener noreferrer" className="min-h-11 inline-flex items-center px-3.5 text-xs font-bold border border-[#0B1F45] text-[#0B1F45]">Instagram</a>}
          {a.email && <a href={`mailto:${a.email}`} className="min-h-11 inline-flex items-center px-3.5 text-xs font-bold border border-[#d7dbe3] text-[#43474e]">E-mail</a>}
        </div>
      </section>

      <section className="border border-l-4 px-4 py-3" style={{ background: tom.fundo, borderColor: tom.borda }} data-teste="alerta">
        <p className="text-sm font-bold" style={{ color: tom.texto }}>{s.titulo}</p>
        <p className="text-sm text-[#43474e] mt-0.5 leading-relaxed">{s.sugestao}</p>
        {a.ultimo_contato_em && (
          <p className="text-xs text-[#74777f] mt-1.5">Último contato: {TIPO_ROTULO[a.ultimo_contato_tipo ?? ""] ?? "Contato"} em {fmtData(a.ultimo_contato_em)}</p>
        )}
      </section>

      {f.planilha && (f.planilha.prioridade || f.planilha.proximas_acoes.length > 0 || f.planilha.observacoes.length > 0) && (
        <section className="bg-white border border-[#e2e2e2] px-4 py-3" data-teste="planilha">
          <div className="flex items-center justify-between gap-3 mb-2">
            <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold">Na planilha</p>
            {f.planilha.prioridade && (
              <span className={`text-[10px] font-bold px-2 py-0.5 ${ehPrioridade(f.planilha.prioridade) ? "bg-[#fffaf2] text-[#8a5a12]" : "bg-[#f3f4f6] text-[#43474e]"}`}>
                {ehPrioridade(f.planilha.prioridade) ? "⭐ " : ""}{f.planilha.prioridade}
              </span>
            )}
          </div>
          {f.planilha.proximas_acoes.map((p, i) => (
            <p key={i} className="text-sm text-[#0B1F45] leading-relaxed"><span className="font-bold">Próxima ação:</span> {p}</p>
          ))}
          {f.planilha.observacoes.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {f.planilha.observacoes.map((o, i) => <li key={i} className="text-xs text-[#43474e] leading-relaxed break-words">📝 {o}</li>)}
            </ul>
          )}
          {(f.planilha.fontes.length > 0 || f.planilha.pontuou_metropolitano) && (
            <p className="text-[11px] text-[#74777f] mt-1.5">
              {[f.planilha.fontes.length ? `Veio de: ${f.planilha.fontes.join(", ")}` : null, f.planilha.pontuou_metropolitano ? "pontuou no Metropolitano" : null].filter(Boolean).join(" · ")}
              {f.planilha.refs.length ? ` · ${f.planilha.refs.join(", ")}` : ""}
            </p>
          )}
        </section>
      )}

      <section className="bg-white border border-[#e2e2e2] px-4 py-3">
        <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-1">Quem cuida</p>
        {modo === "admin" && f.eu.admin ? (
          <select value={a.sales_rep_id ?? ""} disabled={ocupado} aria-label="Responsável"
            onChange={(e) => void responsavel({ sales_rep_id: e.target.value || null })}
            className="w-full min-h-11 border border-[#d7dbe3] bg-white px-3 text-[16px] sm:text-sm text-[#0B1F45]">
            <option value="">Sem responsável</option>
            {f.reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[#0B1F45]">
              {a.responsavel_nome ? <>{meu ? "Você" : a.responsavel_nome}{a.responsavel_desde ? <span className="text-[#74777f]"> · desde {fmtData(a.responsavel_desde)}</span> : null}</> : "Ninguém ainda. Que tal assumir?"}
            </p>
            {meu ? (
              <button disabled={ocupado} onClick={() => void responsavel({ acao: "soltar" })} className="shrink-0 min-h-11 px-3 text-xs font-bold border border-[#d7dbe3] text-[#43474e] disabled:opacity-50">Soltar</button>
            ) : (
              <button disabled={ocupado} onClick={() => void responsavel({ acao: "assumir" })} className="shrink-0 min-h-11 px-3.5 text-xs font-bold text-white disabled:opacity-50" style={{ background: NAVY }}>Assumir</button>
            )}
          </div>
        )}
      </section>

      <section className="bg-white border border-[#e2e2e2] px-4 py-3">
        <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-2">Registrar contato</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="O que aconteceu">
          {REGISTRO.map((r) => (
            <button key={r.id} aria-pressed={tipo === r.id} onClick={() => setTipo(r.id)}
              className={`min-h-11 px-2 text-xs font-bold border ${tipo === r.id ? "bg-[#0B1F45] border-[#0B1F45] text-white" : "bg-white border-[#d7dbe3] text-[#43474e]"}`}>
              {r.rotulo}
            </button>
          ))}
        </div>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={500}
          placeholder={tipo === "anotacao" ? "O que vale lembrar?" : "Como foi? (opcional)"} aria-label="Como foi"
          className="w-full mt-2 border border-[#d7dbe3] px-3 py-2.5 text-[16px] sm:text-sm text-[#0B1F45] focus:outline-none focus:border-[#0B1F45]" />
        <div className="flex items-center justify-between gap-3 mt-2">
          <p className="text-[11px] text-[#74777f] leading-snug">{tipo === "anotacao" ? "Anotação não zera o contador." : "Zera o “sem contato”."}</p>
          <button disabled={ocupado} onClick={() => void registrar()} className="shrink-0 min-h-11 px-4 text-xs font-bold uppercase tracking-[0.1em] text-white disabled:opacity-50" style={{ background: NAVY }}>Registrar</button>
        </div>
      </section>

      <section className="bg-white border border-[#e2e2e2] px-4 py-3">
        <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-2">Dados</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {([
            ["WhatsApp", a.whatsapp],
            ["E-mail", a.email],
            ["Instagram", a.instagram ? [`@${a.instagram}`, ...(a.instagrams?.length ? [`também ${a.instagrams.map((h) => `@${h}`).join(", ")}`] : [])].join(" · ") : null],
            ["Aniversário", niver],
            ["Parceiro", f.parceiros.length ? f.parceiros.map((p) => `${p.coupon_code ? `cupom ${p.coupon_code}` : p.name}`).join(", ") : null],
            ["E-mails", f.emails.recebidos || f.emails.abertos ? `recebeu ${f.emails.recebidos} · abriu ${f.emails.abertos} · clicou ${f.emails.clicados}` : null],
            ["No CRM", f.crm.length ? f.crm.map((c) => `${c.meu ? "você" : c.rep} (${ESTAGIO[c.stage] ?? c.stage})`).join(", ") : null],
            ["Planilha", a.ref],
          ] as const).filter(([, v]) => !!v).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[#74777f] text-xs pt-0.5">{k}</dt>
              <dd className="text-[#0B1F45] break-words min-w-0">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {!!f.emails.lista?.length && (
        <section className="bg-white border border-[#e2e2e2] px-4 py-3" data-teste="emails">
          <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-2">E-mails da Orbital</p>
          <ol className="space-y-2">
            {f.emails.lista.map((m, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-[#0B1F45] min-w-0 break-words">{m.assunto}</span>
                <span className="shrink-0 text-[11px] text-[#74777f]">
                  {m.enviado_em ? fmtData(m.enviado_em).slice(0, 5) : ""}
                  {" · "}
                  <span className={m.clicou ? "font-bold text-[#1F7A44]" : m.abriu ? "text-[#8a5a12]" : ""}>{m.clicou ? "clicou 👆" : m.abriu ? "abriu" : "não abriu"}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="bg-white border border-[#e2e2e2] px-4 py-3" data-teste="linha-do-tempo">
        <p className="text-[#74777f] text-[10px] tracking-[0.15em] uppercase font-bold mb-2">Linha do tempo</p>
        {f.eventos.length === 0 ? (
          <p className="text-sm text-[#74777f]">Nada por aqui ainda. O primeiro contato que você registrar aparece aqui 🌱</p>
        ) : (
          <ol className="space-y-3">
            {eventos.map((e) => {
              const futuro = Date.parse(e.ocorrido_em) > agora.getTime();
              return (
                <li key={e.id} className="flex gap-3">
                  <span aria-hidden className="w-6 shrink-0 text-center text-base leading-6">{ICONE[e.tipo] ?? "•"}</span>
                  <div className="min-w-0 flex-1 border-b border-[#f0f0f0] pb-3">
                    <p className="text-[13px] text-[#0B1F45]">
                      <span className="font-semibold">{TIPO_ROTULO[e.tipo] ?? e.tipo}</span>
                      {e.conta_contato && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 bg-[#eafaf0] text-[#1F7A44]">conversa</span>}
                      {e.interesse && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 bg-[#fffaf2] text-[#8a5a12]">interesse</span>}
                      {futuro && <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 bg-[#eef2f8] text-[#0B1F45]">vem aí</span>}
                    </p>
                    {e.resumo && <p className="text-xs text-[#43474e] mt-0.5 leading-relaxed break-words">{e.resumo}</p>}
                    <p className="text-[11px] text-[#74777f] mt-0.5">
                      {fmtData(e.ocorrido_em, true)}{e.autor ? ` · ${e.autor}` : ""}
                      {e.link && /^https?:\/\//.test(e.link) && <> · <a href={e.link} target="_blank" rel="noopener noreferrer" className="underline text-[#0B1F45]">abrir</a></>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {!verTudo && f.eventos.length > 25 && (
          <button onClick={() => setVerTudo(true)} className="mt-2 min-h-11 text-xs font-bold text-[#0B1F45] underline underline-offset-2">Ver tudo ({f.eventos.length})</button>
        )}
      </section>
    </div>
  );
}
