import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import {
  composeOpenAIMultiPrompt,
  composeOpenAIPrompt,
  composePrompt,
  composeRelightPrompt,
  finishDescription,
  DEFAULT_PANEL_WIDTH_M,
  DEFAULT_PANEL_HEIGHT_M,
  texturaEhPlacaInteira,
  type FinishKind,
} from "@/lib/render-prompt";
import sharp from "sharp";
import { OpenAIImageError, openaiConfigured, openaiEditImage } from "@/lib/openai-image";
import { acabamentoExtra } from "@/lib/acabamentos-simulador";

// Gemini image generation ("nano-banana"): takes the client's wall photo +
// the chosen PFB panel reference image and renders the panel applied to that
// exact wall, keeping the original viewpoint, perspective and lighting.
//
// The prompt is resolved PER MODEL: when the request carries a productId and
// that product has per-model render fields set (migration 011), the prompt is
// composed from a fixed scaffold + those fields. Otherwise it falls back to
// the legacy per-line (matte/polished/wood) prompt so existing products keep
// rendering during rollout.
// GPT Image edits often take 30–90 s; at 60 s the function was cut off and the
// client saw an error. 300 s is accepted on this Vercel plan.
export const maxDuration = 300;

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

interface RenderProduct {
  image_path: string | null;
  render_texture_path: string | null;
  linha: string | null;
  render_finish_description: string | null;
  render_panel_width_m: number | string | null;
  render_panel_height_m: number | string | null;
  render_context_image_path: string | null;
  render_extra_notes: string | null;
}

// Loads the product's render fields. Returns null on ANY failure (product not
// found, migration 011 not yet applied, etc.) so the caller falls back to the
// legacy per-line prompt instead of breaking the render.
async function loadRenderProduct(productId: string): Promise<RenderProduct | null> {
  // PFB Luxury e TechStone não estão na tabela: o id com prefixo resolve pela
  // lista do site (acabamentos-simulador), com a textura de lá (nunca a URL do
  // cliente). A linha só escolhe a regra de acabamento do prompt (Elegance =
  // madeira fosca, Classic = fosco); o resto do prompt é o mesmo do Prime.
  const extra = acabamentoExtra(productId);
  if (extra) {
    return {
      image_path: null,
      render_texture_path: extra.referencia,
      linha: extra.acabamento === "wood" ? "Elegance" : "Classic",
      render_finish_description: null,
      render_panel_width_m: extra.placaLarguraM,
      render_panel_height_m: extra.placaAlturaM,
      render_context_image_path: null,
      render_extra_notes: null,
    };
  }
  try {
    const sb = supabaseAdmin();
    const { data, error } = await sb
      .from("products")
      .select(
        "image_path, render_texture_path, linha, render_finish_description, render_panel_width_m, render_panel_height_m, render_context_image_path, render_extra_notes"
      )
      .eq("id", productId)
      .single();
    if (error || !data) return null;
    return data as RenderProduct;
  } catch {
    return null;
  }
}

async function fetchAsBase64(url: string): Promise<{ data: string; mime: string }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar a imagem de referência (${res.status}).`);
  const mime = res.headers.get("content-type") || "image/jpeg";
  const buf = Buffer.from(await res.arrayBuffer());
  return { data: buf.toString("base64"), mime };
}

// Accepts a data URL or a bare base64 string and normalizes it.
function parseInline(input: string, fallbackMime = "image/jpeg"): { data: string; mime: string } {
  const m = input.match(/^data:([^;]+);base64,([\s\S]*)$/);
  if (m) return { mime: m[1], data: m[2] };
  return { mime: fallbackMime, data: input };
}

function toPositiveNumber(v: number | string | null | undefined, fallback: number): number {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return typeof n === "number" && isFinite(n) && n > 0 ? n : fallback;
}

export async function POST(req: NextRequest) {
  // Image generation talks to Google's Gemini API DIRECTLY, so it needs a real
  // Google Generative Language API key (from AI Studio) — NOT FREE_LLM_API_KEY,
  // which is the key for the OpenAI-compatible proxy the chat/CRM routes use.
  // Prefer a dedicated var; fall back to FREE_LLM_API_KEY only for back-compat.
  const apiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.FREE_LLM_API_KEY;
  if (!apiKey && !openaiConfigured()) {
    return NextResponse.json(
      { error: "Serviço de visualização não configurado no servidor." },
      { status: 503 }
    );
  }

  let body: {
    photo?: string;
    productId?: string;
    referenceUrl?: string;
    finish?: FinishKind;
    // Optional real wall measurements typed by the client (meters).
    wallWidthM?: number | string;
    wallHeightM?: number | string;
    // True when the measurements were estimated by the analysis AI, not typed.
    estimated?: boolean;
    surface?: string;
    // Optional description of WHERE to apply the panel (the guided flow's
    // "Aplicação" step): a preset surface phrase or the client's own text.
    applicationArea?: string;
    // Optional rectangular zone the client drew (normalized 0..1). Confines the
    // panel to that region so multi-zone renders keep each panel in its zone.
    rect?: { x?: number; y?: number; w?: number; h?: number };
    // Optional black-and-white mask (data URL) aligned to the photo: white =
    // the exact target surface, black = leave untouched. Far more precise than
    // rect — the model follows the masked surface's real shape and perspective
    // and won't paint over foreground objects. When present it supersedes rect.
    maskImage?: string;
    // "relight" = hybrid Stage 2: `photo` is the already-projected exact panel;
    // only add lighting/shadows, never re-apply or change the material. Anything
    // else (or absent) = the legacy generative "apply the panel" path (fallback).
    mode?: "apply" | "relight";
    // Photo width/height ratio, so the model returns the same framing.
    aspect?: number;
    // AI-guided flow: every area in ONE call, described in text, no mask.
    areas?: Array<AreaIn>;
    // What must stay identical (written by the analysis AI, edited by the client).
    keep?: string;
    // Resposta em NDJSON com prévias ({type:"partial"} … {type:"final"}).
    stream?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  if (Array.isArray(body.areas)) return renderAreas(req, body.photo, body.areas, body.keep, body.stream === true, body.maskImage);

  const { photo, productId } = body;
  // Luxury e TechStone: o acabamento vem da lista do site (madeira ou fosco).
  const finish: FinishKind = acabamentoExtra(productId)?.acabamento ?? body.finish ?? "matte";
  const isRelight = body.mode === "relight";

  if (!photo) return NextResponse.json({ error: "Foto da parede obrigatória." }, { status: 400 });

  // Per-model path: resolve the product's curated render fields server-side.
  const product = productId ? await loadRenderProduct(productId) : null;
  const finishText = product?.render_finish_description?.trim() || null;
  const usePerModel = !!finishText;

  // The panel reference Gemini must reproduce. Prefer the FLAT, rectified slab
  // texture (render_texture_path) — that's the exact, glare-free, front-on
  // sample. Fall back to the styled catalogue photo (image_path), then the
  // legacy client referenceUrl. Using the flat texture here is what lets the
  // generative render reproduce the real material instead of a look-alike.
  const referenceUrl =
    product?.render_texture_path?.trim() || product?.image_path || body.referenceUrl;
  const usingFlatTexture = !!product?.render_texture_path?.trim();
  if (!referenceUrl)
    return NextResponse.json({ error: "Acabamento de referência obrigatório." }, { status: 400 });

  // Resolve relative reference paths (e.g. /images/...) against this request's origin.
  const toAbsolute = (url: string) =>
    /^https?:\/\//.test(url) ? url : new URL(url, req.nextUrl.origin).toString();

  // The in-ambience context image is NOT sent anymore: even told not to, the
  // model copied that room's objects (sink, round mirror, countertop) onto the
  // client's empty wall. The flat texture/catalogue reference is enough.
  const contextImagePath: string | null = null;

  // Optional binary mask supplied by the client (data URL). Parsed defensively:
  // a malformed mask must never break a render — we just fall back to the rect.
  const maskInline =
    typeof body.maskImage === "string" && body.maskImage.startsWith("data:")
      ? parseInline(body.maskImage, "image/png")
      : null;

  let wall: { data: string; mime: string };
  let reference: { data: string; mime: string };
  let contextImage: { data: string; mime: string } | null = null;
  try {
    wall = parseInline(photo);
    reference = await fetchAsBase64(toAbsolute(referenceUrl));
    if (contextImagePath) {
      // The in-ambience reference is optional — if it fails to load, render
      // without it rather than failing the whole request.
      contextImage = await fetchAsBase64(toAbsolute(contextImagePath)).catch(() => null);
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Falha ao preparar as imagens." },
      { status: 502 }
    );
  }

  // Client-provided wall measurements (optional, capped to sane values).
  const wallW = toPositiveNumber(body.wallWidthM ?? null, 0);
  const wallH = toPositiveNumber(body.wallHeightM ?? null, 0);
  const hasWallDims = wallW > 0 && wallW <= 50 && wallH > 0 && wallH <= 20;

  // WHERE to apply the panel (optional). This is client-supplied text that goes
  // straight into the LLM prompt, so collapse whitespace and cap the length.
  // Allow a full sentence-length description (e.g. "the grey walls at the back,
  // behind the sofa") since that's often clearer than a drawn rectangle.
  const applicationArea =
    typeof body.applicationArea === "string"
      ? body.applicationArea.replace(/\s+/g, " ").trim().slice(0, 240) || null
      : null;

  // Optional drawn rectangle (normalized 0..1), clamped to valid bounds.
  const clamp01 = (n: unknown) => (typeof n === "number" && isFinite(n) ? Math.min(1, Math.max(0, n)) : null);
  let rect: { x: number; y: number; w: number; h: number } | null = null;
  if (body.rect && typeof body.rect === "object") {
    const x = clamp01(body.rect.x), y = clamp01(body.rect.y), w = clamp01(body.rect.w), h = clamp01(body.rect.h);
    if (x !== null && y !== null && w !== null && h !== null && w > 0.02 && h > 0.02) {
      rect = { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) };
    }
  }

  // ── OpenAI (GPT Image) — main path ─────────────────────────────────────────
  // The model's FLAT texture is the material reference (catalogue photo only
  // when a model has no texture yet) and the finish is spelled out per line.
  // Gemini below stays only as a fallback while OPENAI_API_KEY isn't set.
  if (openaiConfigured() && !isRelight) {
    const lineFinish: FinishKind =
      product?.linha === "Brilliance" ? "polished" : product?.linha === "Elegance" ? "wood" : product?.linha === "Classic" ? "matte" : finish;
    const openaiPrompt = composeOpenAIPrompt({
      finish: lineFinish,
      productNotes: finishText,
      extraNotes: usePerModel ? product?.render_extra_notes : null,
      panelWidthM: toPositiveNumber(product?.render_panel_width_m, DEFAULT_PANEL_WIDTH_M),
      panelHeightM: toPositiveNumber(product?.render_panel_height_m, DEFAULT_PANEL_HEIGHT_M),
      hasMask: !!maskInline,
      applicationArea,
      wallWidthM: hasWallDims ? wallW : null,
      wallHeightM: hasWallDims ? wallH : null,
      estimated: hasWallDims && body.estimated === true,
      surface: body.surface === "teto" ? "teto" : "parede",
      referenceIsTexture: usingFlatTexture,
    });
    if (!usingFlatTexture) console.warn("[render/openai] modelo sem textura plana; usando a foto do catálogo:", productId);
    try {
      const out = await openaiEditImage({
        photo: Buffer.from(wall.data, "base64"),
        textures: [{ data: Buffer.from(reference.data, "base64"), mime: reference.mime }],
        mask: maskInline ? Buffer.from(maskInline.data, "base64") : null,
        prompt: openaiPrompt,
      });
      return NextResponse.json({ image: out.image, engine: "openai", model: out.model });
    } catch (e) {
      const err = e instanceof OpenAIImageError ? e : new OpenAIImageError("Não foi possível gerar a visualização.", 502, String(e));
      const busy = err.status === 429 || err.status >= 500;
      return NextResponse.json(
        {
          error: busy ? "O gerador de imagem está ocupado. Aguarde alguns segundos e tente novamente." : err.message,
          detail: err.detail,
        },
        { status: err.status === 400 ? 400 : 502 }
      );
    }
  }

  if (!apiKey) {
    return NextResponse.json({ error: "Serviço de visualização não configurado no servidor." }, { status: 503 });
  }

  const prompt = isRelight
    ? composeRelightPrompt({
        finish,
        finishText: finishText ?? finishDescription(finish),
        hasTextureRef: true, // IMAGE 2 = the slab texture (reference)
        hasMaskImage: !!maskInline,
      })
    : composePrompt({
        finishText: finishText ?? finishDescription(finish),
        panelWidthM: toPositiveNumber(product?.render_panel_width_m, DEFAULT_PANEL_WIDTH_M),
        panelHeightM: toPositiveNumber(product?.render_panel_height_m, DEFAULT_PANEL_HEIGHT_M),
        extraNotes: usePerModel ? product?.render_extra_notes : null,
        hasContextImage: !!contextImage,
        hasMaskImage: !!maskInline,
        wallWidthM: hasWallDims ? wallW : null,
        wallHeightM: hasWallDims ? wallH : null,
        applicationArea,
        rect,
        referenceIsFlatTexture: usingFlatTexture,
      });

  // Image order MUST match composePrompt's numbering: photo (1), panel (2),
  // mask (3 if present), context (next if present).
  const parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }> = [
    { text: prompt },
    { inline_data: { mime_type: wall.mime, data: wall.data } },
    { inline_data: { mime_type: reference.mime, data: reference.data } },
  ];
  if (maskInline) {
    parts.push({ inline_data: { mime_type: maskInline.mime, data: maskInline.data } });
  }
  if (contextImage) {
    parts.push({ inline_data: { mime_type: contextImage.mime, data: contextImage.data } });
  }

  // Ask for the photo's own aspect ratio: a different framing makes the output
  // shift against the original when it is cut back in by the mask (the
  // "stepped floor" / torn edge). Nearest ratio the model supports.
  const RATIOS: Array<[string, number]> = [
    ["1:1", 1], ["2:3", 2 / 3], ["3:2", 3 / 2], ["3:4", 3 / 4], ["4:3", 4 / 3],
    ["4:5", 4 / 5], ["5:4", 5 / 4], ["9:16", 9 / 16], ["16:9", 16 / 9], ["21:9", 21 / 9],
  ];
  const aspect = typeof body.aspect === "number" && isFinite(body.aspect) && body.aspect > 0.2 && body.aspect < 5 ? body.aspect : null;
  const aspectRatio = aspect
    ? RATIOS.reduce((best, r) => (Math.abs(Math.log(r[1] / aspect)) < Math.abs(Math.log(best[1] / aspect)) ? r : best))[0]
    : null;

  const payloadFor = (withRatio: boolean) => ({
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["IMAGE"],
      ...(withRatio && aspectRatio ? { imageConfig: { aspectRatio } } : {}),
    },
  });

  // Retry on transient Gemini failures — 503 (overloaded), 429 (rate) and 500
  // (sporadic server error), which are the usual "worked the second time"
  // cases. Exponential-ish backoff between attempts.
  const RETRYABLE = new Set([429, 500, 503]);
  let res: Response | null = null;
  let withRatio = !!aspectRatio;
  let bodyStr = JSON.stringify(payloadFor(withRatio));
  const url = `${GEMINI_BASE}/models/${MODEL}:generateContent?key=${apiKey}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });
      // A model/version that doesn't accept imageConfig answers 400: retry once
      // without it instead of failing the render.
      if (res.status === 400 && withRatio) {
        console.warn("[render] imageConfig recusado; repetindo sem proporção:", (await res.clone().text()).slice(0, 300));
        withRatio = false;
        bodyStr = JSON.stringify(payloadFor(false));
        continue;
      }
      if (!RETRYABLE.has(res.status)) break;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    } catch {
      if (attempt === 2) {
        return NextResponse.json({ error: "Não foi possível contatar o gerador de imagem." }, { status: 502 });
      }
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
    }
  }
  if (!res) {
    return NextResponse.json({ error: "Não foi possível contatar o gerador de imagem." }, { status: 502 });
  }

  if (!res.ok) {
    const errText = await res.text();
    const isBusy = res.status === 503 || res.status === 429;
    // Log to Vercel function logs so the admin can see what Gemini actually says.
    console.error(`[render] Gemini ${res.status} using model ${MODEL}:`, errText.slice(0, 800));
    return NextResponse.json(
      {
        error: isBusy
          ? "O gerador de imagem está temporariamente sobrecarregado. Aguarde alguns segundos e tente novamente."
          : `Erro do gerador de imagem (${res.status}).`,
        detail: errText.slice(0, 500),
      },
      { status: 502 }
    );
  }

  const json = await res.json();
  const outParts: Array<{ inlineData?: { data: string; mimeType?: string }; inline_data?: { data: string; mime_type?: string } }> =
    json?.candidates?.[0]?.content?.parts ?? [];

  let outData: string | null = null;
  let outMime = "image/png";
  for (const p of outParts) {
    const inline = p.inlineData ?? p.inline_data;
    if (inline?.data) {
      outData = inline.data;
      outMime = (p.inlineData?.mimeType ?? p.inline_data?.mime_type) || outMime;
      break;
    }
  }

  if (!outData) {
    const finishReason = json?.candidates?.[0]?.finishReason;
    return NextResponse.json(
      {
        error:
          finishReason === "SAFETY" || finishReason === "PROHIBITED_CONTENT"
            ? "A imagem foi bloqueada pelo filtro de conteúdo. Tente outra foto."
            : "O gerador não retornou uma imagem. Tente novamente.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ image: `data:${outMime};base64,${outData}` });
}

// ── Fluxo guiado por IA: todas as áreas numa só chamada, sem máscara ─────────
type AreaIn = { productId?: string; description?: string; wallWidthM?: number | string; wallHeightM?: number | string; visibleWidthM?: number | string; referenceUrl?: string; estimated?: unknown; surface?: unknown };

// Referência enviada pelo cliente (só se o produto não carregar do banco):
// apenas imagens do próprio site ou do storage do Supabase.
function safeReference(url: unknown): string | null {
  if (typeof url !== "string") return null;
  if (/^\/images\/[\w\-./%]+$/.test(url)) return url;
  if (/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\//i.test(url)) return url;
  return null;
}
const cleanText = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

async function renderAreas(
  req: NextRequest,
  photo: string | undefined,
  rawAreas: Array<AreaIn>,
  rawKeep: unknown,
  wantStream = false,
  rawMask?: unknown
) {
  // Sem OpenAI o cliente volta ao fluxo antigo (uma área por vez).
  if (!openaiConfigured()) return NextResponse.json({ error: "multi-area indisponível" }, { status: 501 });
  if (!photo) return NextResponse.json({ error: "Foto da parede obrigatória." }, { status: 400 });
  const areas = rawAreas
    .slice(0, 6)
    .map((a) => ({ ...a, productId: cleanText(a.productId, 64), description: cleanText(a.description, 400) }))
    .filter((a) => a.productId && a.description);
  if (areas.length === 0) return NextResponse.json({ error: "Descreva onde aplicar o revestimento." }, { status: 400 });

  const toAbsolute = (url: string) => (/^https?:\/\//.test(url) ? url : new URL(url, req.nextUrl.origin).toString());

  // Uma textura por modelo (duas áreas com o mesmo modelo usam a mesma imagem).
  const productIds = [...new Set(areas.map((a) => a.productId))];
  const loaded = new Map<string, { product: RenderProduct | null; texture: { data: string; mime: string }; isTexture: boolean; wholeSheet: boolean; imageNumber: number }>();
  try {
    await Promise.all(
      productIds.map(async (id, i) => {
        const product = await loadRenderProduct(id);
        const ref = product?.render_texture_path?.trim() || product?.image_path || safeReference(areas.find((a) => a.productId === id)?.referenceUrl);
        if (!ref) throw new Error("Acabamento de referência não encontrado.");
        const texture = await fetchAsBase64(toAbsolute(ref));
        const isTexture = !!product?.render_texture_path?.trim();
        // Textura com a proporção da placa = a placa inteira (dono, 11/12/2026: placas estreitas).
        let wholeSheet = false;
        if (isTexture) {
          const m = await sharp(Buffer.from(texture.data, "base64")).metadata().catch(() => null);
          wholeSheet = texturaEhPlacaInteira(m?.width ?? 0, m?.height ?? 0,
            toPositiveNumber(product?.render_panel_width_m, DEFAULT_PANEL_WIDTH_M), toPositiveNumber(product?.render_panel_height_m, DEFAULT_PANEL_HEIGHT_M));
        }
        loaded.set(id, { product, texture, isTexture, wholeSheet, imageNumber: i + 2 });
      })
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha ao preparar as imagens." }, { status: 502 });
  }

  // Máscara das áreas detectadas pelo SAM2 (branco = revestir). Só vem quando
  // TODAS as áreas têm recorte; senão o cliente manda só o texto.
  const maskInline =
    typeof rawMask === "string" && rawMask.startsWith("data:") ? parseInline(rawMask, "image/png") : null;

  const finishOf = (p: RenderProduct | null): FinishKind =>
    p?.linha === "Brilliance" ? "polished" : p?.linha === "Elegance" ? "wood" : "matte";
  const prompt = composeOpenAIMultiPrompt({
    areas: areas.map((a) => {
      const l = loaded.get(a.productId)!;
      const w = toPositiveNumber(a.wallWidthM ?? null, 0), h = toPositiveNumber(a.wallHeightM ?? null, 0);
      const dims = w > 0 && w <= 50 && h > 0 && h <= 20;
      const vis = toPositiveNumber(a.visibleWidthM ?? null, 0);
      // Uma linha por área para o próximo relato de placa errada ser diagnosticável (dono, 10/12/2026).
      console.info("[render/areas] medidas", JSON.stringify({ w, h, vis, estimated: a.estimated === true, surface: a.surface, wholeSheet: l.wholeSheet }));
      const perModel = !!l.product?.render_finish_description?.trim();
      return {
        description: a.description,
        imageNumber: l.imageNumber,
        finish: finishOf(l.product),
        productNotes: l.product?.render_finish_description?.trim() || null,
        extraNotes: perModel ? l.product?.render_extra_notes : null,
        panelWidthM: toPositiveNumber(l.product?.render_panel_width_m, DEFAULT_PANEL_WIDTH_M),
        panelHeightM: toPositiveNumber(l.product?.render_panel_height_m, DEFAULT_PANEL_HEIGHT_M),
        wallWidthM: dims ? w : null,
        wallHeightM: dims ? h : null,
        visibleWidthM: dims && vis > 0 && vis < w ? vis : null,
        estimated: dims && a.estimated === true,
        surface: a.surface === "teto" ? "teto" : "parede",
        referenceIsTexture: l.isTexture,
        textureIsWholeSheet: l.wholeSheet,
      };
    }),
    keep: cleanText(rawKeep, 400) || null,
    hasMask: !!maskInline,
  });

  const wall = parseInline(photo);
  const edit = (onPartial?: (image: string) => void) =>
    openaiEditImage({
      photo: Buffer.from(wall.data, "base64"),
      textures: productIds.map((id) => {
        const t = loaded.get(id)!.texture;
        return { data: Buffer.from(t.data, "base64"), mime: t.mime };
      }),
      mask: maskInline ? Buffer.from(maskInline.data, "base64") : null,
      prompt,
      onPartial,
    });
  const errorBody = (e: unknown) => {
    const err = e instanceof OpenAIImageError ? e : new OpenAIImageError("Não foi possível gerar a visualização.", 502, String(e));
    const busy = err.status === 429 || err.status >= 500;
    return {
      status: err.status === 400 ? 400 : 502,
      body: { error: busy ? "O gerador de imagem está ocupado. Aguarde alguns segundos e tente novamente." : err.message, detail: err.detail },
    };
  };

  if (!wantStream) {
    try {
      const out = await edit();
      return NextResponse.json({ image: out.image, engine: "openai", model: out.model });
    } catch (e) {
      const { status, body } = errorBody(e);
      return NextResponse.json(body, { status });
    }
  }

  // NDJSON: uma linha por evento. Prévias chegam em segundos; a final no fim.
  const encoder = new TextEncoder();
  const streamBody = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      try {
        const out = await edit((image) => send({ type: "partial", image }));
        send({ type: "final", image: out.image, model: out.model });
      } catch (e) {
        const { status, body } = errorBody(e);
        send({ type: "error", status, ...body });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(streamBody, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
