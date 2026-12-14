import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, verifySessionToken, verifySteDiarioToken } from "@/lib/admin-auth";
import { dataLonga, dataValida, fmtNota, hojeEmManaus, normaliza, resumo, veredito, type Braco, type Cenario, type Noite, type Status } from "@/lib/ste-diario.ts";
import { banco, lerDia, lerVotos, listarDias } from "@/lib/ste-diario-servidor";
import Entrar from "./Entrar";
import Avaliacao from "./Avaliacao";
import ComentarioGeral from "./ComentarioGeral";

/**
 * Relatório diário da Ste (dono, 10/12/2026), aberto pelo botão do e-mail das 7h.
 * Lido no celular em poucos minutos: primeiro o que falhou na Ste de hoje, depois o placar, depois cliente por
 * cliente (do pior da Ste de hoje para o melhor) com 👍/👎 e comentário. Tudo vem do JSON do teste; o HTML
 * completo abre à parte, em sandbox.
 */

export const metadata: Metadata = { title: "Teste da Ste · Orbital Admin", robots: { index: false, follow: false } };

const serif = { fontFamily: "var(--font-noto-serif)" };

function corNota(n: number | null): string {
  if (n == null) return "text-[#74777f]";
  return n >= 8 ? "text-[#1e7a3c]" : n >= 5 ? "text-[#8a5a00]" : "text-[#b3261e]";
}

function Conversa({ titulo, b }: { titulo: string; b: Braco | null }) {
  if (!b) return null;
  return (
    <div className="flex-1 min-w-0">
      <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#43474e] mb-2">
        {titulo} · <span className={corNota(b.nota)}>{fmtNota(b.nota)}</span>
      </p>
      <div className="flex flex-col gap-1.5">
        {b.linhas.map((l, i) =>
          l.quem === "fim" ? (
            <p key={i} className="text-xs text-[#74777f] mt-1">Fim: {l.textos[0]}</p>
          ) : (
            <div key={i} className={`flex flex-col gap-1 ${l.quem === "loja" ? "items-end" : "items-start"}`}>
              {(l.textos.length ? l.textos : ["(nada foi enviado)"]).map((t, k) => (
                <p
                  key={k}
                  className={`max-w-[92%] px-3 py-2 text-sm whitespace-pre-line rounded-lg ${
                    l.quem === "loja" ? "bg-[#E3EBFA] text-[#0B1F45]" : "bg-white border border-[#e6e8ec] text-[#1b1f27]"
                  }`}
                >
                  {t}
                </p>
              ))}
              {l.leitura && <p className="max-w-[92%] text-xs italic text-[#74777f]">O que ela pensou (não enviado): {l.leitura}</p>}
              {l.limites.length > 0 && <p className="max-w-[92%] text-xs text-[#b3261e]">⛔ {l.limites.join("; ")}</p>}
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function Falhas({ lista }: { lista: string[] }) {
  if (!lista.length) return <p className="text-sm text-[#1e7a3c]">✅ Nenhuma falha marcada.</p>;
  return (
    <ul className="flex flex-col gap-1">
      {lista.map((f) => (
        <li key={f} className="text-sm text-[#1b1f27] flex gap-2"><span aria-hidden>⚠️</span><span>{f}</span></li>
      ))}
    </ul>
  );
}

function CartaoCenario({ c, data, t, voto, soNoAr }: { c: Cenario; data: string; t: string; voto?: { voto: "bom" | "ruim" | null; comentario: string }; soNoAr: boolean }) {
  if (soNoAr) {
    const b = c.consultiva;
    return (
      <article className="bg-white border border-[#e2e2e2] px-4 py-4 sm:px-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-lg text-[#0B1F45] leading-snug" style={serif}>{c.titulo}</h3>
          <span className={`text-2xl shrink-0 ${corNota(b?.nota ?? null)}`} style={serif}>{fmtNota(b?.nota ?? null)}</span>
        </div>
        {c.esperado && <p className="text-sm text-[#43474e] mt-2"><span aria-hidden>🎯 </span>O que você esperaria: {c.esperado}</p>}
        <div className="mt-3">
          {b?.porque && <p className="text-sm text-[#43474e] mb-1">{b.porque}</p>}
          <Falhas lista={b?.falhas ?? []} />
        </div>
        <details className="mt-3 group">
          <summary className="cursor-pointer text-sm font-bold text-[#2347A0] py-2 list-none">
            <span className="group-open:hidden">💬 Ver a conversa</span>
            <span className="hidden group-open:inline">💬 Esconder a conversa</span>
          </summary>
          <div className="mt-2 bg-[#F6F5F2] p-3">
            <Conversa titulo="Ste no ar" b={b} />
          </div>
        </details>
        <Avaliacao data={data} t={t} cenario={c.chave} voto={voto?.voto ?? null} comentario={voto?.comentario ?? ""} />
      </article>
    );
  }
  return (
    <article className="bg-white border border-[#e2e2e2] px-4 py-4 sm:px-5">
      <h3 className="text-lg text-[#0B1F45] leading-snug" style={serif}>{c.titulo}</h3>
      <div className="flex gap-5 mt-2 text-sm">
        <p>Consultiva <span className={`text-2xl ${corNota(c.consultiva?.nota ?? null)}`} style={serif}>{fmtNota(c.consultiva?.nota ?? null)}</span></p>
        <p>Ste de hoje <span className={`text-2xl ${corNota(c.atual?.nota ?? null)}`} style={serif}>{fmtNota(c.atual?.nota ?? null)}</span></p>
      </div>
      {c.esperado && <p className="text-sm text-[#43474e] mt-2"><span aria-hidden>🎯 </span>O que você esperaria: {c.esperado}</p>}
      <div className="grid gap-3 sm:grid-cols-2 mt-3">
        <div>
          <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#43474e] mb-1">Ste de hoje</p>
          {c.atual?.porque && <p className="text-sm text-[#43474e] mb-1">{c.atual.porque}</p>}
          <Falhas lista={c.atual?.falhas ?? []} />
        </div>
        <div>
          <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#43474e] mb-1">Consultiva</p>
          {c.consultiva?.porque && <p className="text-sm text-[#43474e] mb-1">{c.consultiva.porque}</p>}
          <Falhas lista={c.consultiva?.falhas ?? []} />
        </div>
      </div>
      <details className="mt-3 group">
        <summary className="cursor-pointer text-sm font-bold text-[#2347A0] py-2 list-none">
          <span className="group-open:hidden">💬 Ver as duas conversas</span>
          <span className="hidden group-open:inline">💬 Esconder as conversas</span>
        </summary>
        <div className="flex flex-col md:flex-row gap-5 mt-2 bg-[#F6F5F2] p-3">
          <Conversa titulo="Consultiva" b={c.consultiva} />
          <Conversa titulo="Ste de hoje" b={c.atual} />
        </div>
      </details>
      <Avaliacao data={data} t={t} cenario={c.chave} voto={voto?.voto ?? null} comentario={voto?.comentario ?? ""} />
    </article>
  );
}

const SELO: Record<string, { texto: string; cor: string }> = {
  publicado: { texto: "Publicada no ar", cor: "bg-[#E4F3E8] text-[#1e7a3c]" },
  ensaio: { texto: "Ensaio, não foi ao ar", cor: "bg-[#FFF4D6] text-[#8a5a00]" },
  recusada: { texto: "Recusada pelo teste", cor: "bg-[#FBE7E6] text-[#b3261e]" },
};

/** O ciclo noturno: o que mudou no manual (ou por que não), o teste que decidiu, o que o Claude viu nas conversas reais. */
function ANoite({ n }: { n: Noite }) {
  const selo = n.publicado === true ? SELO.publicado : n.publicado === "ensaio" ? SELO.ensaio : n.mudanca && n.portao ? SELO.recusada : null;
  const p = n.portao;
  const rodou = p && (p.mediaViva != null || p.mediaCandidato != null);
  return (
    <section className="bg-white border border-[#e2e2e2] px-5 py-5 flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg text-[#0B1F45]" style={serif}>O manual esta noite</h2>
          {selo && <span className={`shrink-0 text-xs font-bold px-2 py-1 ${selo.cor}`}>{selo.texto}</span>}
        </div>
        {n.mudanca ? (
          <p className="text-[15px] leading-6 text-[#1b1f27] mt-2 whitespace-pre-line">{n.mudanca}</p>
        ) : (
          <p className="text-sm text-[#43474e] mt-2">
            {n.publicado === true ? "O manual mudou, mas a descrição ficou só na VM (tinha um dado de cliente)." : "Nenhuma mudança no manual esta noite."}
          </p>
        )}
        {n.podeDesfazer && (
          <p className="text-sm text-[#43474e] mt-2">↩️ Não gostou? No painel da Ste, em Hoje, toque em “Desfazer esta mudança”: o manual anterior está guardado.</p>
        )}
      </div>

      {p && (
        <div className="bg-[#F6F5F2] px-4 py-3">
          <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#43474e]">O teste que decidiu</p>
          {rodou && (
            <div className="flex gap-5 mt-2 text-sm">
              <p>Manual novo <span className={`text-2xl ${corNota(p.mediaCandidato)}`} style={serif}>{fmtNota(p.mediaCandidato)}</span></p>
              <p>Manual no ar <span className={`text-2xl ${corNota(p.mediaViva)}`} style={serif}>{fmtNota(p.mediaViva)}</span></p>
            </div>
          )}
          {p.casosDoDono && <p className="text-sm text-[#43474e] mt-2">Seus casos: {p.casosDoDono.replace(/candidato/g, "manual novo")}</p>}
          {p.motivos.length > 0 ? (
            <ul className="flex flex-col gap-1 mt-2">
              {p.motivos.map((m) => (
                <li key={m} className="text-sm text-[#1b1f27] flex gap-2"><span aria-hidden>🛑</span><span>{m}</span></li>
              ))}
            </ul>
          ) : (
            p.publicar && <p className="text-sm text-[#1e7a3c] mt-2">✅ Passou em tudo: nota acima da margem, nenhum cliente caiu, seus casos seguem passando.</p>
          )}
          {p.porCliente.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-bold text-[#2347A0] py-1">A nota de cada cliente no teste</summary>
              <ul className="flex flex-col gap-1 mt-1">
                {p.porCliente.map((c) => (
                  <li key={c.id} className="text-sm flex justify-between gap-3">
                    <span className="text-[#1b1f27]">{c.titulo}</span>
                    <span className="shrink-0 text-[#43474e]">
                      {fmtNota(c.candidato)} × {fmtNota(c.viva)}
                      {c.diferenca != null && c.diferenca !== 0 && (
                        <span className={c.diferenca > 0 ? "text-[#1e7a3c]" : "text-[#b3261e]"}> ({c.diferenca > 0 ? "+" : ""}{fmtNota(c.diferenca)})</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {n.sinaisHoje && (
        <div>
          <p className="text-xs font-bold tracking-[0.08em] uppercase text-[#43474e]">Nas conversas reais do dia</p>
          <p className="text-sm text-[#43474e] mt-1">
            {n.sinaisHoje.conversas} {n.sinaisHoje.conversas === 1 ? "conversa" : "conversas"}, {n.sinaisHoje.respostas} {n.sinaisHoje.respostas === 1 ? "resposta" : "respostas"} da Ste.
          </p>
          {n.sinaisHoje.marcas.length > 0 && (
            <ul className="flex flex-col gap-1 mt-2">
              {n.sinaisHoje.marcas.map((m) => {
                const antes = n.sinaisAntes.map((s) => s.marcas.find((x) => x.texto === m.texto)?.n ?? 0);
                return (
                  <li key={m.texto} className="text-sm text-[#1b1f27] flex gap-2">
                    <span aria-hidden>🔎</span>
                    <span>
                      {m.texto}: {m.n}
                      {antes.length > 0 && <span className="text-xs text-[#74777f]"> (noites anteriores: {antes.join(", ")})</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {n.analise && (
        <details className="group">
          <summary className="cursor-pointer text-sm font-bold text-[#2347A0] py-1 list-none">
            <span className="group-open:hidden">📝 Ler o que o Claude viu nas conversas</span>
            <span className="hidden group-open:inline">📝 Esconder a análise</span>
          </summary>
          <p className="text-sm leading-6 text-[#1b1f27] mt-2 whitespace-pre-line">{n.analise}</p>
        </details>
      )}
    </section>
  );
}

export default async function SteDiarioPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = (await cookies()).get(ADMIN_COOKIE)?.value;
  const sp = await searchParams;
  const pedido = typeof sp.d === "string" ? sp.d : "";
  const data = dataValida(pedido) ? pedido : hojeEmManaus();
  // Link do e-mail: abre só este dia, sem login. Quem tem a sessão do painel vê todos os dias.
  const admin = verifySessionToken(sessao);
  const t = !admin && typeof sp.t === "string" && verifySteDiarioToken(data, sp.t) ? sp.t : "";
  if (!admin && !t) return <Entrar />;
  const db = banco();
  const [{ dia, exemplo }, dias] = await Promise.all([lerDia(db, data), admin ? listarDias(db) : Promise.resolve([])]);
  const votos = new Map((await lerVotos(db, data, exemplo)).map((v) => [v.cenario, v]));

  const rel = dia && dia.status !== "falhou" ? normaliza(dia.json) : null;
  const status: Status = rel ? dia!.status : "falhou";
  const r = rel ? resumo(rel) : null;
  const linhas = dia ? veredito(status, r, dia.motivo) : [];
  const cenarios = rel
    ? [...rel.cenarios].sort((a, b) => (r?.soNoAr ? (a.consultiva?.nota ?? 11) - (b.consultiva?.nota ?? 11) : (a.atual?.nota ?? 11) - (b.atual?.nota ?? 11)))
    : [];
  const avaliados = cenarios.filter((c) => votos.get(c.chave)?.voto).length;
  const soNoAr = !!r?.soNoAr;
  const falhas = r ? (soNoAr ? r.falhasConsultiva : r.falhasAtual) : [];

  return (
    <main className="min-h-screen bg-[#F6F5F2] px-4 py-5 sm:py-8">
      <div className="max-w-[760px] mx-auto flex flex-col gap-5">
        <header>
          <Link href="/admin" className="text-xs text-[#74777f]">← Painel</Link>
          <h1 className="text-[28px] leading-tight text-[#0B1F45] mt-1" style={serif}>Teste da Ste, {dataLonga(data)}</h1>
          <p className="text-sm text-[#43474e] mt-1">
            {soNoAr
              ? "Toda noite a Ste no ar atende clientes simulados e o Claude lê as conversas reais do dia, com nome, telefone e @ trocados."
              : "A Ste de hoje e a versão consultiva atendem os mesmos clientes simulados toda noite. Nenhum dado de cliente real."}
          </p>
          {admin ? (
          <nav className="flex gap-2 mt-3 overflow-x-auto pb-1" aria-label="Outros dias">
            {dias.map((x) => (
              <Link
                key={x.data}
                href={`/admin/ste-diario?d=${x.data}`}
                className={`shrink-0 px-3 py-1.5 text-xs border ${x.data === data ? "bg-[#0B1F45] text-white border-[#0B1F45]" : "bg-white text-[#43474e] border-[#d5d7dc]"}`}
              >
                {x.status === "falhou" ? "⚠️ " : ""}{dataLonga(x.data)}
              </Link>
            ))}
            <form method="get" className="shrink-0 flex gap-1">
              <input type="date" name="d" defaultValue={data} aria-label="Escolher o dia" className="border border-[#d5d7dc] bg-white px-2 py-1 text-xs" />
              <button className="px-3 py-1.5 text-xs bg-white border border-[#d5d7dc] text-[#43474e]">Ir</button>
            </form>
          </nav>
          ) : (
            <Link href="/admin/ste-diario" className="inline-block text-xs text-[#2347A0] mt-3">Ver outros dias (pede o login do painel)</Link>
          )}
        </header>

        {exemplo && (
          <p className="text-sm bg-[#FFF4D6] border border-[#e8c96a] px-4 py-3">
            Exemplo fictício para teste local (a tabela do relatório ainda não existe neste ambiente). Os votos ficam só na memória.
          </p>
        )}

        <ComentarioGeral key={data} data={data} t={t} inicial={votos.get("geral")?.comentario ?? ""} />

        {!dia && (
          <section className="bg-white border border-[#e2e2e2] px-5 py-6">
            <p className="text-[#0B1F45] text-lg" style={serif}>O relatório deste dia ainda não chegou.</p>
            <p className="text-sm text-[#43474e] mt-1">O teste roda à noite (a partir das 18h30 de Manaus) e o e-mail sai às 7h. Escolha outro dia acima.</p>
          </section>
        )}

        {dia && r && (
          <section className="bg-white border border-[#e2e2e2] px-5 py-5">
            <h2 className="text-lg text-[#0B1F45]" style={serif}>{soNoAr ? "O que falhou na Ste no ar" : "O que falhou na Ste de hoje"}</h2>
            {falhas.length ? (
              <ul className="flex flex-col gap-3 mt-3">
                {falhas.slice(0, 5).map((f) => (
                  <li key={f.texto} className="flex gap-3">
                    <span aria-hidden className="text-lg leading-6">⚠️</span>
                    <div>
                      <p className="text-[15px] text-[#1b1f27] leading-6">{f.texto}</p>
                      <p className="text-xs text-[#74777f]">{f.n} de {r.total}: {f.titulos.slice(0, 3).join(" · ")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#1e7a3c] mt-2">✅ Nenhuma falha marcada hoje.</p>
            )}
          </section>
        )}

        {dia && (
          <section className="bg-white border border-[#e2e2e2] px-5 py-5">
            {r && soNoAr && (
              <div className="bg-[#EEF2FA] px-4 py-3 mb-3">
                <p className="text-xs text-[#43474e]">Ste no ar · nota média</p>
                <p className={`text-[30px] leading-9 ${corNota(r.mediaConsultiva)}`} style={serif}>{fmtNota(r.mediaConsultiva)}</p>
              </div>
            )}
            {r && !soNoAr && (
              <div className="flex gap-3 mb-3">
                <div className="flex-1 bg-[#EEF2FA] px-4 py-3">
                  <p className="text-xs text-[#43474e]">Consultiva</p>
                  <p className={`text-[30px] leading-9 ${corNota(r.mediaConsultiva)}`} style={serif}>{fmtNota(r.mediaConsultiva)}</p>
                </div>
                <div className="flex-1 bg-[#EEF2FA] px-4 py-3">
                  <p className="text-xs text-[#43474e]">Ste de hoje</p>
                  <p className={`text-[30px] leading-9 ${corNota(r.mediaAtual)}`} style={serif}>{fmtNota(r.mediaAtual)}</p>
                </div>
              </div>
            )}
            <ul className="flex flex-col gap-2">
              {linhas.map((l) => (
                <li key={l.texto} className="flex gap-3 text-[15px] leading-6 text-[#1b1f27]"><span aria-hidden>{l.icone}</span><span>{l.texto}</span></li>
              ))}
            </ul>
          </section>
        )}

        {rel?.noite && <ANoite n={rel.noite} />}

        {cenarios.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg text-[#0B1F45]" style={serif}>Cliente por cliente</h2>
              <p className="text-xs text-[#74777f]">{avaliados} de {cenarios.length} avaliados</p>
            </div>
            <p className="text-sm text-[#43474e] -mt-2">{soNoAr ? "Do pior para o melhor." : "Do pior da Ste de hoje para o melhor."} Um 👍 ou 👎 já ajuda.</p>
            {cenarios.map((c) => (
              <CartaoCenario key={c.chave} c={c} data={data} t={t} voto={votos.get(c.chave)} soNoAr={soNoAr} />
            ))}
          </section>
        )}

        {rel && rel.perguntas.length > 0 && (
          <section className="bg-white border border-[#e2e2e2] px-5 py-5">
            <h2 className="text-lg text-[#0B1F45]" style={serif}>Perguntas para você</h2>
            <ul className="flex flex-col gap-2 mt-2">
              {rel.perguntas.map((p) => (
                <li key={p} className="flex gap-3 text-sm text-[#1b1f27]"><span aria-hidden>💬</span><span>{p}</span></li>
              ))}
            </ul>
          </section>
        )}

        {rel && (
          <a
            href={`/api/admin/ste-diario/completo?d=${data}${t ? `&t=${encodeURIComponent(t)}` : ""}`}
            className="text-sm text-[#2347A0] font-bold py-2"
          >
            📄 Abrir o relatório completo da noite
          </a>
        )}
      </div>
    </main>
  );
}
