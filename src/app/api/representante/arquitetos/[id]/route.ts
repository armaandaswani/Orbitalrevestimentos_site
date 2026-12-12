/**
 * GET   /api/representante/arquitetos/[id] — a ficha: dados, responsável,
 *       linha do tempo, e-mails recebidos/abertos e onde a pessoa está no CRM.
 * PATCH /api/representante/arquitetos/[id] — responsável.
 *       Representante: { acao: "assumir" } (qualquer um pode assumir) ou
 *       { acao: "soltar" } (só quem é o responsável). O id vem do cookie.
 *       Admin: { sales_rep_id: "<id>" | null }.
 *       Cada troca vira um evento na linha do tempo (quem assumiu e quando).
 */
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { quemPede, repsAtivos, UUID } from "@/lib/arquitetos/acesso";

export const dynamic = "force-dynamic";

const MIGRACAO = { error: "A aba Arquitetos ainda está sendo preparada. Volte daqui a pouco 🛠️" };

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });

  const { data: a, error } = await db.from("arquitetos").select("*").eq("id", id).maybeSingle();
  if (error && isMissingTable(error)) return NextResponse.json(MIGRACAO, { status: 503 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!a) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });

  const emails = [...new Set([...(a.emails ?? []), a.email].filter(Boolean).map((e: string) => e.toLowerCase()))];
  const partnerIds = (a.partner_ids ?? []) as string[];
  const crmIds = (a.crm_ids ?? []) as string[];
  const [eventos, envios, parceiros, crm, reps] = await Promise.all([
    db.from("arquiteto_eventos").select("id, tipo, canal, ocorrido_em, resumo, link, autor, fonte, conta_contato, interesse")
      .eq("arquiteto_id", id).order("ocorrido_em", { ascending: false }).limit(300),
    emails.length ? db.from("arq_email_envios").select("status, aberto_em, clicou_em").in("email", emails.slice(0, 20)) : Promise.resolve({ data: [] }),
    partnerIds.length ? db.from("partners").select("id, name, coupon_code, status").in("id", partnerIds.slice(0, 20)) : Promise.resolve({ data: [] }),
    crmIds.length ? db.from("rep_partner_crm").select("id, sales_rep_id, stage").in("id", crmIds.slice(0, 20)) : Promise.resolve({ data: [] }),
    repsAtivos(db),
  ]);
  const listaEnvios = ((envios as { data: unknown[] | null }).data ?? []) as { status: string; aberto_em: string | null; clicou_em: string | null }[];
  const nomeRep = new Map(reps.map((r) => [r.id, r.name]));
  // Campos internos da consolidação ficam no servidor.
  const { fontes: _f, telefones: _t, aniversario_id: _ai, partner_ids: _p, crm_ids: _c, ...ficha } = a; // eslint-disable-line @typescript-eslint/no-unused-vars
  return NextResponse.json({
    arquiteto: { ...ficha, responsavel_nome: a.sales_rep_id ? nomeRep.get(a.sales_rep_id) ?? null : null },
    eventos: eventos.data ?? [],
    emails: {
      recebidos: listaEnvios.filter((e) => e.status === "enviado").length,
      abertos: listaEnvios.filter((e) => e.aberto_em || e.clicou_em).length,
      clicados: listaEnvios.filter((e) => e.clicou_em).length,
    },
    parceiros: ((parceiros as { data: unknown[] | null }).data ?? []) as { id: string; name: string; coupon_code: string | null; status: string }[],
    crm: (((crm as { data: unknown[] | null }).data ?? []) as { id: string; sales_rep_id: string; stage: string }[])
      .map((c) => ({ stage: c.stage, rep: nomeRep.get(c.sales_rep_id) ?? "Representante inativo", meu: c.sales_rep_id === quem.repId })),
    reps,
    eu: { admin: quem.admin, repId: quem.repId },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const quem = await quemPede(req, db);
  if (!quem) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });

  const { data: a, error } = await db.from("arquitetos").select("id, sales_rep_id").eq("id", id).maybeSingle();
  if (error && isMissingTable(error)) return NextResponse.json(MIGRACAO, { status: 503 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!a) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });

  const reps = await repsAtivos(db);
  // Representante: assumir/soltar (o id vem do cookie). Admin: escolhe qualquer um pelo corpo.
  let novo: string | null;
  let peloAdmin = false;
  if (quem.repId && body.acao === "assumir") {
    novo = quem.repId;
  } else if (quem.repId && body.acao === "soltar") {
    if (a.sales_rep_id !== quem.repId) return NextResponse.json({ error: "Só quem cuida pode soltar." }, { status: 403 });
    novo = null;
  } else if (quem.admin && "sales_rep_id" in body) {
    novo = body.sales_rep_id ? String(body.sales_rep_id) : null;
    if (novo && !reps.some((r) => r.id === novo)) return NextResponse.json({ error: "Representante não encontrado." }, { status: 400 });
    peloAdmin = true;
  } else {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  const agora = new Date().toISOString();
  const { error: e2 } = await db.from("arquitetos")
    .update({ sales_rep_id: novo, responsavel_manual: true, responsavel_desde: novo ? agora : null, updated_at: agora })
    .eq("id", id);
  if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });

  const nome = (rid: string | null) => (rid ? reps.find((r) => r.id === rid)?.name ?? "Representante" : null);
  const resumo = novo
    ? (peloAdmin ? `${nome(novo)} ficou responsável (pelo admin)` : `${quem.nome} assumiu`)
    : (peloAdmin ? "Ficou sem responsável (pelo admin)" : `${quem.nome} soltou`);
  await db.from("arquiteto_eventos").insert({
    arquiteto_id: id, origem: `portal:${crypto.randomUUID()}`, fonte: "portal", tipo: "responsavel", canal: null,
    ocorrido_em: agora, resumo, autor: quem.nome, conta_contato: false, interesse: false,
  });
  return NextResponse.json({ sales_rep_id: novo, responsavel_nome: nome(novo) });
}
