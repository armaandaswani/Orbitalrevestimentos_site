import { NextRequest, NextResponse } from "next/server";
import { contaDoToken, dataValida, tokenDoPedido } from "@/lib/instagram-agenda";
import { avisarDono, avisarSemana, avisarTexto } from "@/lib/instagram-aviso";

/**
 * Avisos ao dono pedidos pelo publicador do Mac. Só aceita o token do Instagram da
 * Orbital; os destinos são fixos (número do dono e, no tipo "texto", o e-mail da
 * Orbital). Nos avisos de aniversário o texto é montado aqui; no tipo "texto" ele
 * vem do Mac (dono, 01/12/2026: avisos das tarefas automáticas no WhatsApp e no e-mail).
 *   POST { nome, handle? }                              → Story no ar, falta marcar
 *        (o cron dos agendados avisa sozinho)
 *   POST { tipo: "semana", inicio, fim, prontos, faltaFoto: [{ nome, data }] }
 *        → semana pronta para aprovar (tarefa do sábado 8h)
 *   ← { ok, detalhe }
 *   POST { tipo: "texto", titulo (até 80), texto (até 3000) }
 *        → WhatsApp da Ste ao dono + e-mail para orbitalrevestimentos@gmail.com
 *   ← { ok, whatsapp: { ok, detalhe }, email: { ok, detalhe } }  (200 se uma via saiu, 502 se nenhuma)
 */

export const dynamic = "force-dynamic";

const nomeLimpo = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 120) : "");

export async function POST(req: NextRequest) {
  if (!(await contaDoToken(tokenDoPedido(req)))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = await req.json().catch(() => ({}));

  if (b.tipo === "texto") {
    // O título vira assunto do e-mail: uma linha só. O texto mantém as quebras de linha.
    const titulo = typeof b.titulo === "string" ? b.titulo.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    const texto = typeof b.texto === "string" ? b.texto.trim().slice(0, 3000) : "";
    if (!titulo || !texto) return NextResponse.json({ error: "titulo e texto são obrigatórios" }, { status: 400 });
    const r = await avisarTexto(titulo, texto);
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  }

  if (b.tipo === "semana") {
    const prontos = Number(b.prontos);
    const lista: unknown[] = Array.isArray(b.faltaFoto) ? b.faltaFoto : [];
    if (!dataValida(b.inicio) || !dataValida(b.fim) || b.fim < b.inicio || !Number.isInteger(prontos) || prontos < 0 || prontos > 100 || lista.length > 50) {
      return NextResponse.json({ error: "semana inválida" }, { status: 400 });
    }
    const faltaFoto = lista.map((f) => {
      const x = (f ?? {}) as { nome?: unknown; data?: unknown };
      return { nome: nomeLimpo(x.nome), data: x.data };
    });
    if (faltaFoto.some((f) => !f.nome || !dataValida(f.data))) return NextResponse.json({ error: "faltaFoto inválida" }, { status: 400 });
    const r = await avisarSemana({ inicio: b.inicio, fim: b.fim, prontos, faltaFoto: faltaFoto as { nome: string; data: string }[] });
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  }

  const nome = nomeLimpo(b.nome);
  if (!nome) return NextResponse.json({ error: "nome é obrigatório" }, { status: 400 });
  const handle = typeof b.handle === "string" && b.handle.trim() ? b.handle.trim().toLowerCase() : null;
  if (handle && !/^[a-z0-9._]{1,30}$/.test(handle)) return NextResponse.json({ error: "handle inválido" }, { status: 400 });
  const r = await avisarDono(nome, handle);
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
