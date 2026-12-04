import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest, hashPassword } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase";
import { isMissingTable } from "@/lib/db-compat";
import { emailTopo } from "@/lib/email-marca";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseAdmin();
  let { data, error } = await db
    .from("partners")
    .select("*, partner_sales_reps(sales_reps(id, name, referral_code))")
    .order("created_at", { ascending: false });

  if (error && isMissingTable(error)) {
    ({ data, error } = await db
      .from("partners")
      .select("*")
      .order("created_at", { ascending: false }));
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Never expose password hashes — expose only whether a password is set.
  const safe = (data ?? []).map((row: Record<string, unknown>) => {
    const { portal_password, ...rest } = row;
    return { ...rest, has_portal_password: !!portal_password };
  });
  return NextResponse.json(safe);
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const {
    name, email, phone, coupon_code,
    discount_type, discount_value,
    commission_type, commission_value,
    portal_password,
    birthday,
    profession,
  } = body;

  if (!coupon_code) {
    return NextResponse.json({ error: "coupon_code is required" }, { status: 400 });
  }
  if (portal_password && (portal_password as string).length < 8) {
    return NextResponse.json({ error: "A senha deve ter pelo menos 8 caracteres." }, { status: 400 });
  }

  const db = supabaseAdmin();

  // Check email uniqueness across both tables
  if (email) {
    const [{ data: existingPartner }, { data: existingRep }] = await Promise.all([
      db.from("partners").select("id").eq("email", email).maybeSingle(),
      db.from("sales_reps").select("id").eq("email", email).maybeSingle(),
    ]);
    if (existingPartner || existingRep) {
      return NextResponse.json({ error: "Este e-mail já está cadastrado no sistema." }, { status: 409 });
    }
  }

  const { data, error } = await db
    .from("partners")
    .insert({
      name,
      email,
      phone,
      coupon_code: coupon_code.toUpperCase(),
      discount_type,
      discount_value,
      commission_type,
      commission_value,
      portal_password: portal_password ? hashPassword(portal_password) : null,
      birthday: birthday || null,
      profession: profession || null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Código de cupom já existe." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (email) {
    try {
      const { getResend } = await import("@/lib/resend");
      const { generatePartnerWelcomeEmail, formatValueLabel } = await import("@/lib/partner-email-content");
      const resend = getResend();

      if (portal_password) {
        // Has password — send beautiful branded welcome email with credentials
        const { subject, html } = generatePartnerWelcomeEmail({
          partnerName: name as string,
          couponCode: (coupon_code as string).toUpperCase(),
          discountLabel: (Number(discount_value) || 0) > 0
            ? formatValueLabel((discount_type as "percentage" | "fixed") ?? "percentage", discount_value as number)
            : null,
          bonusLabel: formatValueLabel(
            (commission_type as "percentage" | "fixed") ?? "percentage",
            (commission_value as number) ?? 0
          ),
          portalPassword: portal_password as string,
        });
        await resend.emails.send({
          from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
          to: email as string,
          subject,
          html,
        });
      } else {
        // No password set — generate reset token and send "create your password" email
        const { TAMANHO_TOKEN_SENHA, caminhoSenha, tokenBase62 } = await import("@/lib/link-curto");
        const token = tokenBase62(TAMANHO_TOKEN_SENHA);
        const expires = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
        const db2 = supabaseAdmin();
        await db2.from("partners").update({ reset_token: token, reset_token_expires_at: expires }).eq("id", data.id);
        // Link curto: orbitalrevestimentos.com.br/senha/<token>.
        const resetUrl = `https://orbitalrevestimentos.com.br${caminhoSenha(token)}`;

        await resend.emails.send({
          from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
          to: email as string,
          subject: `Orbital — crie sua senha de acesso`,
          html: `
            ${emailTopo(520)}<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0D1830">
              <h2 style="font-size:22px;margin-bottom:8px">Olá, ${name}!</h2>
              <p style="color:#555;margin-bottom:24px">Sua conta como parceiro da <strong>Orbital Revestimentos</strong> foi criada. Clique no botão abaixo para criar sua senha de acesso.</p>
              <div style="background:#F6F5F2;border:1px solid #e2e2e2;padding:20px 24px;margin-bottom:24px">
                <p style="margin:0 0 4px 0;font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#74777f">Seu código de cupom</p>
                <p style="margin:0;font-size:26px;font-weight:bold;letter-spacing:0.15em;color:#0B1F45">${(coupon_code as string).toUpperCase()}</p>
              </div>
              <a href="${resetUrl}" style="display:inline-block;background:#0B1F45;color:#fff;text-decoration:none;padding:14px 28px;font-size:14px;font-weight:600;letter-spacing:0.05em;margin-bottom:20px">
                Criar minha senha →
              </a>
              <p style="color:#888;font-size:12px">Este link expira em 48 horas.</p>
              <p style="color:#888;font-size:12px;margin-top:32px;border-top:1px solid #eee;padding-top:16px">Orbital Revestimentos · Manaus, AM</p>
            </div>
          `,
        });
      }
    } catch {
      // email failure is non-fatal
    }
  }

  const { portal_password: _pw, ...safeData } = data;
  return NextResponse.json({ ...safeData, has_portal_password: !!portal_password }, { status: 201 });
}
