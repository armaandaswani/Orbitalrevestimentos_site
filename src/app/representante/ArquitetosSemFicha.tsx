"use client";

/**
 * Aviso no topo da aba Arquitetos (dono, 14/12/2026): quem conversou com a Ste
 * no Direct ou no WhatsApp, foi marcado como arquiteto e ainda não tem ficha.
 * Três saídas, com um toque: Ligar a uma ficha, Criar ficha, Não é arquiteto.
 * Admin e representantes veem e resolvem.
 */
import { useEffect, useMemo, useState } from "react";
import { semAcento } from "@/lib/arquitetos/atencao.ts";

const NAVY = "#0B1F45";

interface Pendente { chave: string; canal: "instagram" | "whatsapp"; contato: string; dias: number; mensagens: number; ultima_em: string | null; respondido: boolean }
interface FichaCurta { id: string; nome: string; escritorio?: string | null; instagram?: string | null }
type Modo = { chave: string; tipo: "ligar" | "criar" | "ignorar"; escolhida?: FichaCurta } | null;

async function pedir<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; erro: string }> {
  try {
    const r = await fetch(url, { cache: "no-store", ...init });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, erro: (j as { error?: string }).error || "Não deu certo agora. Tente de novo." };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, erro: "Sem conexão. Confira a internet e tente de novo." };
  }
}

export function telefoneBonito(d: string): string {
  const n = d.replace(/\D/g, "");
  const local = n.length >= 12 && n.startsWith("55") ? n.slice(2) : n;
  if (local.length < 10) return n;
  const resto = local.slice(2);
  return `(${local.slice(0, 2)}) ${resto.slice(0, -4)}-${resto.slice(-4)}`;
}

function quando(iso: string | null): string {
  if (!iso) return "";
  const dias = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

const btn = "min-h-11 inline-flex items-center px-3.5 text-xs font-bold border disabled:opacity-50";

export default function ArquitetosSemFicha({ arquitetos, versao, onResolvido }: { arquitetos: FichaCurta[]; versao: number; onResolvido: (mensagem: string) => void }) {
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const [modo, setModo] = useState<Modo>(null);
  const [busca, setBusca] = useState("");
  const [nome, setNome] = useState("");
  const [escritorio, setEscritorio] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  // "Não é arquiteto" se desfaz com um toque (regra da casa: aplicar e oferecer Desfazer).
  const [desfazivel, setDesfazivel] = useState<{ chave: string; rotulo: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    void pedir<{ pendentes: Pendente[] }>("/api/representante/arquitetos/sem-ficha").then((r) => { if (vivo && r.ok) setPendentes(r.data.pendentes ?? []); });
    return () => { vivo = false; };
  }, [versao, recarga]);

  const achadas = useMemo(() => {
    const q = semAcento(busca).replace(/^@+/, "");
    if (q.length < 2) return [];
    return arquitetos.filter((a) => q.split(/\s+/).every((p) => semAcento([a.nome, a.escritorio, a.instagram].join(" ")).includes(p))).slice(0, 6);
  }, [busca, arquitetos]);

  if (!pendentes.length && !desfazivel) return null;

  function abrir(chave: string, tipo: "ligar" | "criar" | "ignorar") {
    setModo({ chave, tipo }); setBusca(""); setNome(""); setEscritorio(""); setErro(null);
  }

  async function desfazer() {
    if (!desfazivel) return;
    setOcupado(true);
    const r = await pedir<{ mensagem: string }>("/api/representante/arquitetos/sem-ficha", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chave: desfazivel.chave, acao: "desfazer" }),
    });
    setOcupado(false);
    if (!r.ok) { setErro(r.erro); return; }
    setDesfazivel(null); setErro(null);
    setRecarga((v) => v + 1);
  }

  async function resolver(p: Pendente, corpo: Record<string, unknown>, rotulo: string) {
    setOcupado(true); setErro(null);
    const r = await pedir<{ mensagem: string }>("/api/representante/arquitetos/sem-ficha", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chave: p.chave, ...corpo }),
    });
    setOcupado(false);
    if (!r.ok) { setErro(r.erro); return; }
    setModo(null);
    setPendentes((l) => l.filter((x) => x.chave !== p.chave));
    setRecarga((v) => v + 1);
    if (corpo.acao === "ignorar") { setDesfazivel({ chave: p.chave, rotulo }); return; }
    setDesfazivel(null);
    onResolvido(r.data.mensagem);
  }

  const n = pendentes.length;
  return (
    <section className="bg-white border border-l-4 border-[#e2e2e2] px-4 py-3" style={{ borderLeftColor: "#c2410c" }} data-teste="sem-ficha">
      {desfazivel && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#0B1F45]" data-teste="sem-ficha-desfazer">
          <span>{desfazivel.rotulo} saiu da lista 👍</span>
          <button disabled={ocupado} onClick={() => void desfazer()} className="min-h-11 text-xs font-bold uppercase tracking-wider text-[#0B1F45] underline underline-offset-2 disabled:opacity-50">Desfazer</button>
          {erro && !modo && <p role="alert" className="w-full text-xs text-[#9a3412]">{erro}</p>}
        </div>
      )}
      {n > 0 && <p className={`text-sm font-bold text-[#0B1F45] ${desfazivel ? "mt-3" : ""}`}>
        📸 {n === 1 ? "1 arquiteto conversou com a Ste e ainda não tem ficha" : `${n} arquitetos conversaram com a Ste e ainda não têm ficha`}
      </p>}
      <ul className="mt-2 divide-y divide-[#eef0f3]">
        {pendentes.map((p) => {
          const ig = p.canal === "instagram";
          const rotulo = ig ? `@${p.contato}` : telefoneBonito(p.contato);
          const aberto = modo?.chave === p.chave ? modo : null;
          return (
            <li key={p.chave} className="py-3">
              <p className="text-sm text-[#0B1F45] font-bold break-words">
                <a href={ig ? `https://instagram.com/${p.contato}` : `https://wa.me/${p.contato}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{rotulo}</a>
              </p>
              <p className="text-xs text-[#74777f] mt-0.5">
                {ig ? "Direct" : "WhatsApp"} · {p.dias === 1 ? "1 dia de conversa" : `${p.dias} dias de conversa`}{p.ultima_em ? ` · última ${quando(p.ultima_em)}` : ""}
                {!p.respondido && " · ninguém respondeu ainda"}
              </p>

              {!aberto && (
                <div className="flex flex-wrap gap-2 mt-2">
                  <button onClick={() => abrir(p.chave, "ligar")} className={`${btn} text-white`} style={{ background: NAVY, borderColor: NAVY }}>Ligar a uma ficha</button>
                  <button onClick={() => abrir(p.chave, "criar")} className={`${btn} border-[#0B1F45] text-[#0B1F45]`}>Criar ficha</button>
                  <button onClick={() => abrir(p.chave, "ignorar")} className={`${btn} border-[#d7dbe3] text-[#43474e]`}>Não é arquiteto</button>
                </div>
              )}

              {aberto?.tipo === "ligar" && !aberto.escolhida && (
                <div className="mt-2 space-y-2">
                  <label className="block text-xs text-[#43474e]" htmlFor={`busca-${p.chave}`}>De quem é {rotulo}? Busque pelo nome 🔎</label>
                  <input id={`busca-${p.chave}`} autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, escritório ou @"
                    className="w-full min-h-11 border border-[#d7dbe3] px-3 text-sm" />
                  {achadas.map((a) => (
                    <button key={a.id} onClick={() => setModo({ ...aberto, escolhida: a })} className="w-full min-h-11 text-left px-3 py-2 border border-[#eef0f3] text-sm text-[#0B1F45]">
                      <span className="font-bold">{a.nome}</span>
                      {(a.escritorio || a.instagram) && <span className="block text-xs text-[#74777f]">{[a.escritorio, a.instagram ? `@${a.instagram}` : null].filter(Boolean).join(" · ")}</span>}
                    </button>
                  ))}
                  {busca.trim().length >= 2 && !achadas.length && <p className="text-xs text-[#74777f]">Ninguém com esse nome. Se for alguém novo, use Criar ficha.</p>}
                  <button onClick={() => setModo(null)} className="min-h-11 text-xs font-bold text-[#74777f] underline underline-offset-2">Voltar</button>
                </div>
              )}

              {aberto?.tipo === "ligar" && aberto.escolhida && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm text-[#0B1F45]">Ligar {rotulo} à ficha de <b>{aberto.escolhida.nome}</b>? A conversa entra na linha do tempo dela.</p>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={ocupado} onClick={() => void resolver(p, { acao: "ligar", arquiteto_id: aberto.escolhida!.id }, rotulo)} className={`${btn} text-white`} style={{ background: NAVY, borderColor: NAVY }}>{ocupado ? "Ligando…" : "Ligar"}</button>
                    <button disabled={ocupado} onClick={() => setModo({ chave: p.chave, tipo: "ligar" })} className={`${btn} border-[#d7dbe3] text-[#43474e]`}>Escolher outra</button>
                  </div>
                </div>
              )}

              {aberto?.tipo === "criar" && (
                <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); void resolver(p, { acao: "criar", nome, escritorio }, rotulo); }}>
                  <label className="block text-xs text-[#43474e]" htmlFor={`nome-${p.chave}`}>Nome</label>
                  <input id={`nome-${p.chave}`} autoFocus required minLength={2} maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)}
                    className="w-full min-h-11 border border-[#d7dbe3] px-3 text-sm" />
                  <label className="block text-xs text-[#43474e]" htmlFor={`esc-${p.chave}`}>Escritório</label>
                  <input id={`esc-${p.chave}`} maxLength={120} value={escritorio} onChange={(e) => setEscritorio(e.target.value)}
                    className="w-full min-h-11 border border-[#d7dbe3] px-3 text-sm" />
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={ocupado || nome.trim().length < 2} className={`${btn} text-white`} style={{ background: NAVY, borderColor: NAVY }}>{ocupado ? "Criando…" : "Criar ficha"}</button>
                    <button type="button" disabled={ocupado} onClick={() => setModo(null)} className={`${btn} border-[#d7dbe3] text-[#43474e]`}>Voltar</button>
                  </div>
                </form>
              )}

              {aberto?.tipo === "ignorar" && (
                <div className="mt-2 space-y-2">
                  <p className="text-sm text-[#0B1F45]">Tirar {rotulo} da lista? Ele não volta a aparecer aqui.</p>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={ocupado} onClick={() => void resolver(p, { acao: "ignorar" }, rotulo)} className={`${btn} border-[#0B1F45] text-[#0B1F45]`}>{ocupado ? "Tirando…" : "Sim, não é arquiteto"}</button>
                    <button disabled={ocupado} onClick={() => setModo(null)} className={`${btn} border-[#d7dbe3] text-[#43474e]`}>Voltar</button>
                  </div>
                </div>
              )}

              {aberto && erro && <p role="alert" className="text-xs text-[#9a3412] mt-2">{erro}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
