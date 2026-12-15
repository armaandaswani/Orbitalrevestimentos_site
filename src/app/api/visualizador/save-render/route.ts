import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { smclickConfigured, normalizePhone, sendImage, sendText } from "@/lib/smclick";
import { visualizadorRenderMessage, visualizadorCaption, visualizadorCaptionArquiteto, avisoDonoArquitetoVisualizador, renderShortLink, type VisualizadorItem } from "@/lib/smclick-messages";
import { enviarAoDono } from "@/lib/instagram-aviso";
import { SITE_URL } from "@/lib/product-link";
import { isMissingColumn } from "@/lib/db-compat";
import { perfilLead } from "@/lib/visualizador-lead";

// POST /api/visualizador/save-render — public, best-effort.
//
// Two modes:
//   1. Image upload (body.image present): upload to Storage, append to images[]
//      in visualizador_renders, optionally store name+phone.
//   2. Contact-only update (no body.image): update name+phone on an existing
//      row identified by body.id. Used when the render was already auto-saved
//      and the client just collected lead info.

export const maxDuration = 30;

const BUCKET = "site-images";
const FOLDER = "visualizador-renders";

interface StoredRender {
  url: string;
  local: string | null;
  productName: string | null;
  productCode: string | null;
}

function parseDataUrl(input: string): { buf: Buffer; ext: string; mime: string } | null {
  const m = input.match(/^data:(image\/([a-zA-Z0-9.+-]+));base64,([\s\S]+)$/);
  if (!m) return null;
  const mime = m[1];
  const ext = (m[2] || "png").toLowerCase().replace("jpeg", "jpg");
  try {
    return { buf: Buffer.from(m[3], "base64"), ext, mime };
  } catch {
    return null;
  }
}

// Best-effort: deliver the saved render to the client's WhatsApp via SM Click,
// exactly once. Sends one message: the render image with a caption that
// lists what they visualized, the short link and the question Ste picks up
// from. Reads the row for the latest image URL, the stored caption and the
// dedup stamp; records whatsapp_sent_at after the first message lands so we
// never double-send. Never throws.
async function maybeSendRenderWhatsapp(
  db: SupabaseClient,
  id: string,
  phoneRaw: string | null
): Promise<void> {
  try {
    if (!phoneRaw || !smclickConfigured()) return;
    const tel = normalizePhone(phoneRaw);
    if (!tel) return;

    const { data } = await db
      .from("visualizador_renders")
      .select("images, summary, name, perfil, whatsapp_sent_at")
      .eq("id", id)
      .maybeSingle();
    const row = data as { images?: StoredRender[]; summary?: string | null; name?: string | null; perfil?: string | null; whatsapp_sent_at?: string | null } | null;
    if (!row || row.whatsapp_sent_at) return; // missing or already sent

    const imgs = Array.isArray(row.images) ? row.images : [];
    const url = imgs[imgs.length - 1]?.url;
    if (!url) return;

    // Texto salvo no momento do render (modelos escolhidos) + o link curto da
    // imagem (/v/…: o link do Storage era enorme e o WhatsApp lia o UUID como
    // chave Pix) + a pergunta de onde a Ste segue a qualificação.
    const summary =
      (row.summary && row.summary.trim()) ||
      visualizadorRenderMessage(imgs.map((i) => ({ local: i.local, productName: i.productName, productCode: i.productCode })));
    // Com o nome que o cliente digitou, a saudação usa o nome; a Ste o lê dali para os follow-ups (dono, 08/11/2026).
    const link = renderShortLink(id, SITE_URL) ?? url;
    // Arquiteto é do dono (11/12/2026): a imagem vai com a boas-vindas fixa dele, não com a pergunta da Ste (dono, 14/12/2026).
    const arquiteto = row.perfil === "arquiteto";
    const caption = arquiteto ? visualizadorCaptionArquiteto(summary, link, row.name) : visualizadorCaption(summary, link, row.name);

    // Message 1 — the render. Image with caption (link included); fall back to text.
    let r = await sendImage(tel, url, caption);
    if (!r.ok) r = await sendText(tel, caption);
    if (!r.ok) console.error("[save-render] whatsapp render send failed", r.error);
    else await db.from("visualizador_renders").update({ whatsapp_sent_at: new Date().toISOString() }).eq("id", id);
    // O dono fica sabendo na hora, no WhatsApp pessoal (como o 🏛️ do arquiteto que vem pelo formulário),
    // também quando a imagem não saiu pelo SM Click: aí o aviso diz que é ele quem chama (15/12/2026).
    if (arquiteto) {
      let aviso = avisoDonoArquitetoVisualizador(row.name ?? null, phoneRaw, summary, link);
      if (!r.ok) aviso += "\n\n⚠️ A imagem NÃO chegou ao cliente pelo WhatsApp (o SM Click falhou). Chame você.";
      const a = await enviarAoDono(aviso, "visualizador-arquiteto");
      if (!a.ok) console.error("[save-render] aviso ao dono falhou", a.detalhe);
    }
    // No second "Descubra o Painel…" message any more (owner, 2026-11-06): the client answers what they
    // thought, and Ste asks whether they already know the panels before explaining.
  } catch (e) {
    console.error("[save-render] whatsapp send error", e instanceof Error ? e.message : e);
  }
}

export async function POST(req: NextRequest) {
  let body: {
    id?: string;
    image?: string;
    local?: string;
    productName?: string;
    productCode?: string;
    name?: string;
    phone?: string;
    // Arquiteto ou proprietário, escolhido junto do nome e do WhatsApp (dono, 11/12/2026; migração 096).
    perfil?: string;
    // All zones the client visualized, for the WhatsApp caption (multi-zone).
    items?: VisualizadorItem[];
    // Save the render without sending the Visualizador WhatsApp message. Still
    // accepted by the API, but no client sends it today (the Visualizador that
    // was embedded in the Simulador, its only user, was removed).
    suppressWhatsapp?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const db = supabaseAdmin();
  const nameVal = body.name?.trim() || null;
  const phoneVal = body.phone?.trim() || null;
  const perfilVal = perfilLead(body.perfil);
  const suppressWhatsapp = body.suppressWhatsapp === true;

  // ── Contact-only update (no image) ─────────────────────────────────────────
  if (!body.image) {
    const id = body.id?.trim();
    if (!id) return NextResponse.json({ error: "id obrigatório." }, { status: 400 });
    if (!nameVal && !phoneVal && !perfilVal) return NextResponse.json({ error: "Nenhum dado." }, { status: 400 });

    const patch: Record<string, string | null> = {};
    if (nameVal) patch.name = nameVal;
    if (phoneVal) patch.phone = phoneVal;
    if (perfilVal) patch.perfil = perfilVal;

    let { error } = await db.from("visualizador_renders").update(patch).eq("id", id);
    if (error && perfilVal && isMissingColumn(error)) {
      // Migração 096 ainda não rodou: grava o resto e o perfil se perde (só nesse intervalo).
      delete patch.perfil;
      ({ error } = Object.keys(patch).length ? await db.from("visualizador_renders").update(patch).eq("id", id) : { error: null });
    }
    if (error) console.error("[save-render] contact update failed", error.message);
    // Phone just arrived (standalone lead capture) — deliver the render now.
    if (phoneVal && !suppressWhatsapp) await maybeSendRenderWhatsapp(db, id, phoneVal);
    return NextResponse.json({ id });
  }

  // ── Image upload ────────────────────────────────────────────────────────────
  const parsed = parseDataUrl(body.image);
  if (!parsed) return NextResponse.json({ error: "Imagem inválida." }, { status: 400 });

  const id = typeof body.id === "string" && body.id.length > 0 ? body.id : randomUUID();

  const path = `${FOLDER}/${id}/${Date.now()}.${parsed.ext}`;
  const { error: upErr } = await db.storage
    .from(BUCKET)
    .upload(path, parsed.buf, { contentType: parsed.mime, upsert: true });
  if (upErr) {
    console.error("[save-render] upload failed", { path, error: upErr.message });
    return NextResponse.json({ error: "Falha ao salvar a imagem." }, { status: 502 });
  }
  const { data: urlData } = db.storage.from(BUCKET).getPublicUrl(path);

  const entry: StoredRender = {
    url: urlData.publicUrl,
    local: body.local?.trim() || null,
    productName: body.productName?.trim() || null,
    productCode: body.productCode?.trim() || null,
  };

  const { data: existing } = await db
    .from("visualizador_renders")
    .select("images")
    .eq("id", id)
    .maybeSingle();

  const prior = Array.isArray((existing as { images?: unknown } | null)?.images)
    ? (existing as { images: StoredRender[] }).images
    : [];
  const images = [...prior, entry];

  const upsertPayload: Record<string, unknown> = { id, images };
  if (nameVal) upsertPayload.name = nameVal;
  if (phoneVal) upsertPayload.phone = phoneVal;
  if (perfilVal) upsertPayload.perfil = perfilVal;
  // Store the caption describing what was visualized, so it's available when
  // the phone arrives later (standalone flow captures the lead after the save).
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length > 0) upsertPayload.summary = visualizadorRenderMessage(items);

  let { error: writeErr } = await db
    .from("visualizador_renders")
    .upsert(upsertPayload, { onConflict: "id" });
  if (writeErr && perfilVal && isMissingColumn(writeErr)) {
    // Migração 096 ainda não rodou: salva o render sem o perfil.
    delete upsertPayload.perfil;
    ({ error: writeErr } = await db.from("visualizador_renders").upsert(upsertPayload, { onConflict: "id" }));
  }

  if (writeErr) {
    console.error("[save-render] upsert failed", writeErr.message);
    return NextResponse.json({ error: "Falha ao registrar o render." }, { status: 500 });
  }

  // If the phone is already known in standalone Visualizador mode, deliver the
  // render now; the dedup guard prevents double-sends.
  if (phoneVal && !suppressWhatsapp) await maybeSendRenderWhatsapp(db, id, phoneVal);

  return NextResponse.json({ id, count: images.length });
}
