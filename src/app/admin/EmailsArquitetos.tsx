"use client";

import { useEffect, useState } from "react";
import type { MesPainel, LinhaPainel } from "@/lib/emails-arquitetos/painel";
import type { SaidaPainel, TotaisSaidas, TotalSaida } from "@/lib/emails-arquitetos/saida";

/**
 * Aba Campanhas: os e-mails aos arquitetos separados por mês (dono, 07/12/2026).
 * Cada e-mail aparece no mês em que começa a sair; o mês seguinte vem como
 * previsão. Aprovar e tirar da fila continuam na página de cada mês.
 */
export default function EmailsArquitetos() {
  const [meses, setMeses] = useState<MesPainel[] | null>(null);
  const [saidas, setSaidas] = useState<{ lista: SaidaPainel[]; mensais: number; totais: TotaisSaidas | null } | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    fetch("/api/admin/emails-arquitetos")
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
        setMeses(j.meses ?? []);
        setSaidas({ lista: j.saidas ?? [], mensais: j.mensais ?? 0, totais: j.totais ?? null });
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Falha ao carregar."));
  }, []);

  return (
    <section className="mb-8">
      <div className="mb-4">
        <p className="text-[9px] uppercase tracking-widest font-bold text-[#74777f] mb-1">Jornada · Brevo</p>
        <h2 className="font-serif text-[#0B1F45] text-xl font-normal">E-mails aos arquitetos</h2>
        <p className="text-[#74777f] text-xs mt-1">Cada e-mail aparece no mês em que começa a sair. Aprovar e tirar da fila é na página do mês.</p>
      </div>
      {erro && <p className="text-xs text-[#b42318]">{erro}</p>}
      {!meses && !erro && <p className="text-xs text-[#74777f]">Carregando…</p>}
      {meses && meses.length === 0 && <p className="text-xs text-[#74777f]">Nenhum mês montado ainda.</p>}
      <div className="space-y-3">
        {meses?.map((m) => <Mes key={m.mes} m={m} />)}
        {saidas && <QuemSaiu lista={saidas.lista} mensais={saidas.mensais} totais={saidas.totais} />}
      </div>
    </section>
  );
}

const CHIP: Record<MesPainel["situacao"], [string, string]> = {
  aprovado: ["Aprovado", "bg-green-100 text-green-800"],
  falta_aprovar: ["Falta aprovar", "bg-yellow-100 text-yellow-800"],
  previsao: ["Previsão", "bg-[#eef2f8] text-[#2347A0]"],
};

function Mes({ m }: { m: MesPainel }) {
  const terminado = m.linhas.length > 0 && m.linhas.every((l) => l.situacao === "enviado");
  const [rotulo, cor] = CHIP[m.situacao];
  const enviados = m.linhas.filter((l) => l.situacao === "enviado").length;
  return (
    <details open={!terminado} className="group bg-white border border-[#e2e2e2]">
      <summary className="list-none cursor-pointer px-5 sm:px-6 py-4 flex items-center gap-3 [&::-webkit-details-marker]:hidden">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#74777f" strokeWidth="2" className="flex-shrink-0 transition-transform group-open:rotate-90" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="font-serif text-[#0B1F45] text-lg first-letter:uppercase">{m.nome}</span>
        <span className={`px-2 py-0.5 text-[9px] font-bold tracking-wide rounded-full ${cor}`}>{rotulo}</span>
        <span className="ml-auto text-[11px] text-[#74777f] hidden sm:inline">
          {m.linhas.length} e-mail{m.linhas.length === 1 ? "" : "s"}{enviados ? ` · ${enviados} enviado${enviados === 1 ? "" : "s"}` : ""}
        </span>
      </summary>
      <div className="border-t border-[#f0f0f0] px-5 sm:px-6 pb-4">
        {m.aviso && <p className="text-xs text-[#5b6470] mt-3 leading-relaxed">{m.aviso}</p>}
        {m.linhas.length === 0 ? (
          <p className="text-xs text-[#74777f] mt-3">Nenhum e-mail neste mês.</p>
        ) : (
          <ul>
            {m.linhas.map((l) => <Linha key={l.chave} l={l} />)}
          </ul>
        )}
        {m.link && (
          <a href={m.link} target="_blank" rel="noopener noreferrer"
            className="mt-4 inline-block border border-[#0B1F45] text-[#0B1F45] text-xs tracking-[0.12em] uppercase font-bold px-5 py-2.5 hover:bg-[#0B1F45] hover:text-white transition-colors">
            Abrir a página do mês
          </a>
        )}
      </div>
    </details>
  );
}

function dia(iso: string | null): string {
  if (!iso) return "";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

function situacao(l: LinhaPainel): { texto: string; cor: string } {
  switch (l.situacao) {
    case "enviado":
      return { texto: `Enviado a ${l.enviados ?? 0} de ${l.total ?? 0}`, cor: "text-[#1F7A44]" };
    case "enviando":
      return { texto: `Saindo · ${l.enviados ?? 0} de ${l.total ?? 0} já receberam`, cor: "text-[#1F7A44]" };
    case "na_fila":
      return { texto: "Aprovado · na fila", cor: "text-[#1F7A44]" };
    case "esperando_ok":
      return { texto: "Esperando seu OK", cor: "text-[#8a5a00]" };
    case "falhou":
      return { texto: "Não saiu: veja a página do mês", cor: "text-[#b42318]" };
    default:
      return { texto: "Previsão", cor: "text-[#2347A0]" };
  }
}

function Linha({ l }: { l: LinhaPainel }) {
  const s = situacao(l);
  return (
    <li className="py-3 border-b border-[#f0f0f0] last:border-b-0 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4">
      <span className="text-[11px] text-[#74777f] sm:w-24 flex-shrink-0 sm:pt-0.5">{dia(l.envio_em) || "a definir"}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#0B1F45]">{l.assunto}</p>
        <p className="text-xs text-[#74777f] mt-0.5 line-clamp-2">{l.preview}</p>
        <p className="text-xs mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={`font-semibold ${s.cor}`}>{s.texto}</span>
          <a href={l.ver} target="_blank" rel="noopener noreferrer" className="text-[#2347A0] underline underline-offset-2">Ver o e-mail</a>
          {l.situacao === "esperando_ok" && l.acao && (
            <a href={l.acao} target="_blank" rel="noopener noreferrer" className="text-[#2347A0] underline underline-offset-2">Aprovar na página do mês</a>
          )}
        </p>
      </div>
    </li>
  );
}

/** "Quem saiu e por quê": respostas da página /sair (mais recentes primeiro), com os totais de todas no topo. */
function QuemSaiu({ lista, mensais, totais }: { lista: SaidaPainel[]; mensais: number; totais: TotaisSaidas | null }) {
  const sairam = lista.filter((s) => s.situacao === "Saiu da lista").length;
  const juntos = (t: TotalSaida[]) => t.map((x) => `${x.rotulo} ${x.n}`).join(" · ");
  return (
    <details className="group bg-white border border-[#e2e2e2]">
      <summary className="list-none cursor-pointer px-5 sm:px-6 py-4 flex items-center gap-3 [&::-webkit-details-marker]:hidden">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#74777f" strokeWidth="2" className="flex-shrink-0 transition-transform group-open:rotate-90" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="font-serif text-[#0B1F45] text-lg">Quem saiu e por quê</span>
        <span className="ml-auto text-[11px] text-[#74777f]">
          {sairam} saíram pela página · {mensais} com 1 por mês
        </span>
      </summary>
      <div className="border-t border-[#f0f0f0] px-5 sm:px-6 pb-4">
        {totais && lista.length > 0 && (
          <div className="mt-3 bg-[#F6F5F2] px-3 py-2.5 text-xs text-[#5b6470] leading-relaxed space-y-0.5">
            {totais.canais.length > 0 && <p><span className="font-semibold text-[#0B1F45]">Como conheceram:</span> {juntos(totais.canais)}</p>}
            {totais.conhecia.length > 0 && <p><span className="font-semibold text-[#0B1F45]">Antes dos e-mails:</span> {juntos(totais.conhecia)}</p>}
            <p>
              <span className="font-semibold text-[#0B1F45]">Quer saber mais:</span> {totais.querSaberMais}
              {" · "}<span className="font-semibold text-[#0B1F45]">Com 1 por mês:</span> {mensais}
              {totais.problemas > 0 && <>{" · "}<span className="font-semibold text-[#b42318]">Tiveram problema:</span> {totais.problemas}</>}
            </p>
          </div>
        )}
        {lista.length === 0 ? (
          <p className="text-xs text-[#74777f] mt-3">Ninguém respondeu as perguntas de saída ainda.</p>
        ) : (
          <ul>
            {lista.map((s) => (
              <li key={s.email} className="py-3 border-b border-[#f0f0f0] last:border-b-0 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4">
                <span className="text-[11px] text-[#74777f] sm:w-24 flex-shrink-0 sm:pt-0.5">
                  {new Date(s.quando).toLocaleDateString("pt-BR", { day: "numeric", month: "short", timeZone: "America/Manaus" })}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0B1F45] break-words">
                    {s.nome ?? s.email}
                    {s.nome && <span className="font-normal text-xs text-[#74777f]"> · {s.email}</span>}
                    {s.lead && <span className="ml-2 align-[1px] px-2 py-0.5 text-[9px] font-bold tracking-wide rounded-full bg-green-100 text-green-800">Quer saber mais</span>}
                    {s.problema && <span className="ml-2 align-[1px] px-2 py-0.5 text-[9px] font-bold tracking-wide rounded-full bg-[#fdecea] text-[#b42318]">Teve problema</span>}
                  </p>
                  <p className={`text-xs font-semibold mt-0.5 ${s.situacao === "Saiu da lista" ? "text-[#b42318]" : "text-[#1F7A44]"}`}>{s.situacao}</p>
                  {s.respostas.length > 0 && <p className="text-xs text-[#5b6470] mt-1 leading-relaxed">{s.respostas.join(" · ")}</p>}
                  {s.problemaTexto && (
                    <p className="text-xs text-[#0B1F45] mt-1.5 bg-[#fdf3f2] border-l-2 border-[#b42318] px-3 py-2 whitespace-pre-line break-words">
                      <span className="font-semibold">O que aconteceu:</span> “{s.problemaTexto}”
                    </p>
                  )}
                  {s.recado && <p className="text-xs text-[#0B1F45] mt-1.5 bg-[#F6F5F2] px-3 py-2 whitespace-pre-line break-words">“{s.recado}”</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 pt-3 border-t border-[#f0f0f0] text-xs text-[#74777f] leading-relaxed">
          <a href="/api/admin/emails-arquitetos/testar-sair" target="_blank" rel="noopener" className="inline-block mr-2 px-3 py-1.5 rounded-full border border-[#CFCBC2] text-[#0B1F45] font-semibold no-underline hover:bg-[#F6F5F2]">
            Testar a página Sair
          </a>
          Abre a página de verdade com o endereço teste-sair@orbitalrevestimentos.com.br, que não recebe e-mail.
        </p>
      </div>
    </details>
  );
}
