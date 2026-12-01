import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRequest } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingColumn, isMissingTable } from "@/lib/db-compat";

export const runtime = "nodejs";

/**
 * GET /api/admin/projects — a lista do painel.
 *
 * Existe porque o painel lia /api/projects/photos, que é o endpoint do SITE e
 * filtra is_active = true: um projeto salvo como Rascunho sumia da própria tela
 * que deveria gerenciá-lo. Aqui vem tudo, rascunho incluído, já com o que a
 * lista precisa mostrar (contagem de mídias, parceiro, caminho no site).
 */
export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseAdmin();

  const { data: projects, error } = await db
    .from("project_photos")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (projects ?? []) as Array<Record<string, unknown>>;

  // Contagem de mídias por projeto (project_media guarda o slug, não o id).
  const counts = new Map<string, number>();
  const { data: media } = await db.from("project_media").select("project_slug");
  for (const m of (media ?? []) as Array<{ project_slug: string }>) {
    counts.set(m.project_slug, (counts.get(m.project_slug) ?? 0) + 1);
  }

  // Categorias (rótulo legível) e parceiros. Ambos toleram migração pendente.
  const { data: cats } = await db.from("project_categories").select("slug,label");
  const catLabel = new Map((cats ?? []).map((c) => [(c as { slug: string }).slug, (c as { label: string }).label]));

  let showrooms: Array<{ id: string; name: string; address: string | null }> = [];
  let pendingMigration = false;
  const sr = await db.from("partner_showrooms").select("id,name,address");
  if (sr.error) { if (isMissingTable(sr.error)) pendingMigration = true; }
  else showrooms = (sr.data ?? []) as typeof showrooms;
  const showroomById = new Map(showrooms.map((s) => [s.id, s]));

  const out = rows.map((p) => {
    const slug = String(p.slug ?? "");
    const primary = (p.primary_category as string | null) ?? null;
    const showroom = p.showroom_id ? showroomById.get(String(p.showroom_id)) ?? null : null;

    // "Projetos › Showrooms › Ornare › Sala Principal" — a mesma frase que o
    // formulário mostra, montada num lugar só para não divergirem.
    const trail = ["Projetos"];
    if (primary) trail.push(catLabel.get(primary) ?? primary);
    if (showroom) trail.push(showroom.name);
    trail.push(String(p.title ?? "Sem nome"));

    return {
      id: p.id,
      slug,
      title: p.title,
      product_code: p.product_code ?? "",
      extra_product_codes: (p.extra_product_codes as string[] | null) ?? [],
      projeto_de: (p.projeto_de as string | null) ?? null,
      image_after: p.image_after ?? "",
      cover_focus_x: p.cover_focus_x ?? 0.5,
      cover_focus_y: p.cover_focus_y ?? 0.5,
      cover_zoom: p.cover_zoom ?? 1,
      is_active: p.is_active !== false,
      is_featured: p.is_featured === true,
      feature_order: Number(p.feature_order ?? 0) || 0,
      primary_category: primary,
      category_label: primary ? catLabel.get(primary) ?? primary : null,
      showroom_id: p.showroom_id ?? null,
      showroom_name: showroom?.name ?? null,
      showroom_address: showroom?.address ?? null,
      tags: (p.tags as string[] | null) ?? [],
      needs_review: p.needs_review === true,
      review_reason: (p.review_reason as string | null) ?? null,
      media_count: counts.get(slug) ?? 0,
      site_path: trail.join(" › "),
      // Legado, para a tela conseguir mostrar algo antes da migração 053.
      categories: (p.categories as string[] | null) ?? [],
    };
  });

  return NextResponse.json({ pending_migration: pendingMigration, rows: out });
}

/**
 * POST /api/admin/projects — cria o rascunho silencioso.
 *
 * O editor chama isto ao abrir "novo projeto", ANTES de qualquer salvamento
 * manual, para que as mídias já tenham a que se vincular. Sem isso o usuário
 * teria de salvar primeiro e voltar para subir as fotos — que era exatamente a
 * queixa.
 */
export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseAdmin();

  const stamp = Date.now().toString(36);
  const row: Record<string, unknown> = {
    slug: `rascunho-${stamp}`,
    title: "",
    product_code: "",
    categories: [],
    image_after: "",
    image_before: "",
    note: "",
    is_active: false,
    sort_order: 999,
  };
  // Vindo de um showroom (Organização → "+ Adicionar ambiente"): o rascunho já
  // nasce na categoria Showroom e ligado ao parceiro.
  const body = (await req.json().catch(() => null)) as { showroom_id?: unknown } | null;
  if (typeof body?.showroom_id === "string" && /^[0-9a-f-]{36}$/i.test(body.showroom_id)) {
    row.primary_category = "showroom";
    row.showroom_id = body.showroom_id;
    row.categories = ["showroom"];
  }

  let { data, error } = await db.from("project_photos").insert(row).select().single();
  if (isMissingColumn(error)) {
    delete row.primary_category;
    delete row.showroom_id;
    delete row.categories;
    ({ data, error } = await db.from("project_photos").insert(row).select().single());
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}

// PATCH /api/admin/projects — publicar/despublicar em lote ou individual.
export async function PATCH(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { id?: string; is_active?: boolean; is_featured?: boolean } | null;
  if (!body?.id) return NextResponse.json({ error: "id é obrigatório." }, { status: 400 });

  const db = supabaseAdmin();
  const patch: Record<string, unknown> = {};
  if ("is_active" in body) patch.is_active = body.is_active !== false;
  // Entra ou sai da animação do topo de /projetos (dono, 01/12/2026).
  if ("is_featured" in body) patch.is_featured = body.is_featured === true;

  let { data, error } = await db.from("project_photos").update(patch).eq("id", body.id).select().single();
  if (isMissingColumn(error)) ({ data, error } = await db.from("project_photos").update({}).eq("id", body.id).select().single());
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // A página de Projetos é gerada a cada 5 min: refaz já, para a troca aparecer na hora.
  revalidatePath("/projetos", "layout");
  return NextResponse.json(data);
}
