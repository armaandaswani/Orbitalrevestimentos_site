import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { partnerIdFromRequest } from "@/lib/admin-auth";
import { isMissingTable } from "@/lib/db-compat";
import { tokenBase62 } from "@/lib/link-curto";
import {
  TAMANHO_CODIGO_PROJETO, caminhoProjeto, rotuloProduto, validarProjeto,
} from "@/lib/projeto-parceiro";

/**
 * Projetos que o arquiteto manda pelo portal (partner_project_requests, migração 090).
 * O parceiro vem SÓ do cookie da sessão do portal, nunca do corpo.
 *
 *   GET  → 200 [{ codigo, client_name, produto, status, created_at, qtd_arquivos }]
 *   POST { client_name, client_phone, produto, ambientes?, arquivos?, website? }
 *        → 201 { codigo } | 400 { error } | 401 | 503 (sem banco ou sem a tabela)
 *
 * Enquanto a migração não roda, a tabela não existe: as duas respostas são 503
 * limpos e a folha termina no WhatsApp pedindo o anexo na conversa.
 */

const SEM_SESSAO = { error: "Sessão expirada. Entre de novo no portal." };
const INDISPONIVEL = { error: "Ainda não dá para guardar projetos por aqui." };
const REP_EMAIL = process.env.ATENDENTE_MEETING_REP_EMAIL || "armaandaswani@icloud.com";

function banco(): SupabaseClient | null {
  try {
    return supabaseAdmin();
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const partnerId = partnerIdFromRequest(req);
  if (!partnerId) return NextResponse.json(SEM_SESSAO, { status: 401 });
  const db = banco();
  if (!db) return NextResponse.json(INDISPONIVEL, { status: 503 });

  const { data, error } = await db
    .from("partner_project_requests")
    .select("codigo, client_name, produto, status, created_at, arquivos")
    .eq("partner_id", partnerId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    if (isMissingTable(error)) return NextResponse.json(INDISPONIVEL, { status: 503 });
    console.error("[parceiro/projetos GET]", error.message);
    return NextResponse.json({ error: "Não deu para carregar agora." }, { status: 500 });
  }
  return NextResponse.json(
    (data ?? []).map((p) => ({
      codigo: p.codigo,
      client_name: p.client_name,
      produto: p.produto,
      status: p.status,
      created_at: p.created_at,
      qtd_arquivos: Array.isArray(p.arquivos) ? p.arquivos.length : 0,
    })),
  );
}

export async function POST(req: NextRequest) {
  const partnerId = partnerIdFromRequest(req);
  if (!partnerId) return NextResponse.json(SEM_SESSAO, { status: 401 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  // Campo-isca: só robô preenche. Responde sem gravar.
  if (body && typeof body.website === "string" && body.website.trim()) return NextResponse.json({ ok: true });

  const v = validarProjeto(body, partnerId);
  if (!v.ok) return NextResponse.json({ error: v.erro }, { status: 400 });
  const d = v.dados;

  const db = banco();
  if (!db) return NextResponse.json(INDISPONIVEL, { status: 503 });

  let codigo = "";
  for (let tentativa = 0; tentativa < 3 && !codigo; tentativa++) {
    const novo = tokenBase62(TAMANHO_CODIGO_PROJETO);
    const { error } = await db.from("partner_project_requests").insert({
      codigo: novo,
      partner_id: partnerId,
      client_name: d.client_name,
      client_phone: d.client_phone,
      produto: d.produto,
      ambientes: d.ambientes,
      arquivos: d.arquivos,
    });
    if (!error) { codigo = novo; break; }
    if (error.code === "23505") continue; // código repetido (raríssimo): sorteia outro
    if (isMissingTable(error)) return NextResponse.json(INDISPONIVEL, { status: 503 });
    console.error("[parceiro/projetos POST]", error.message);
    return NextResponse.json({ error: "Não deu para guardar agora." }, { status: 500 });
  }
  if (!codigo) return NextResponse.json({ error: "Não deu para guardar agora." }, { status: 500 });

  // Nota no CRM do representante, como o pré-contato de parceiros faz. Falha aqui
  // não derruba o envio: o pedido já está gravado.
  try {
    await notaNoCrm(db, partnerId, d, `${req.nextUrl.origin}${caminhoProjeto(codigo)}`);
  } catch (e) {
    console.error("[parceiro/projetos POST nota]", e instanceof Error ? e.message : e);
  }

  return NextResponse.json({ codigo }, { status: 201 });
}

async function notaNoCrm(
  db: SupabaseClient,
  partnerId: string,
  d: { client_name: string; produto: string; ambientes: string | null; arquivos: unknown[] },
  link: string,
) {
  // A linha do parceiro no CRM (de qualquer representante); sem ela, cria no do site.
  const { data: linhas } = await db.from("rep_partner_crm").select("id").eq("partner_id", partnerId).limit(1);
  let crmId = (linhas?.[0] as { id: string } | undefined)?.id;
  if (!crmId) {
    const { data: rep } = await db.from("sales_reps").select("id").ilike("email", REP_EMAIL).maybeSingle();
    const salesRepId = (rep as { id: string } | null)?.id;
    if (!salesRepId) throw new Error("representante não encontrado");
    const { data: crm, error } = await db
      .from("rep_partner_crm")
      .insert({ sales_rep_id: salesRepId, partner_id: partnerId, stage: "novo_contato", first_contact_at: new Date().toISOString() })
      .select("id")
      .single();
    if (error || !crm) throw new Error(error?.message ?? "crm");
    crmId = crm.id as string;
  }
  const { error } = await db.from("rep_partner_notes").insert({
    crm_id: crmId,
    kind: "system",
    author: "Portal do parceiro",
    body: [
      "Projeto enviado pelo portal do parceiro.",
      `Cliente: ${d.client_name}`,
      `Produto: ${rotuloProduto(d.produto)}`,
      `Ambientes e medidas: ${d.ambientes || "no projeto"}`,
      `Arquivos: ${d.arquivos.length}`,
      `Ver o projeto: ${link}`,
    ].join("\n"),
  });
  if (error) throw new Error(error.message);
}
