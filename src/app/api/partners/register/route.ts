import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { hashPassword } from "@/lib/admin-auth";
import { EMAIL_EMPRESA } from "@/lib/email-destinos";
import { gerarCupomParceiro } from "@/lib/partner-coupon";
import { emailTopo } from "@/lib/email-marca";
import { instagramDoFormulario } from "@/lib/aniversarios";
import { isMissingColumn } from "@/lib/db-compat";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, email, phone, sales_rep_referral_code, portal_password, birthday, profession } = body;

  if (!name || !email || !phone || !portal_password || !birthday) {
    return NextResponse.json(
      { error: "Todos os campos são obrigatórios." },
      { status: 400 }
    );
  }
  // Instagram não é obrigatório; com ou sem @, guardado sem @.
  const instagram = instagramDoFormulario(typeof body.instagram === "string" ? body.instagram : "");
  if (instagram === undefined) {
    return NextResponse.json({ error: "Confira o @ do Instagram (letras, números, ponto e _)." }, { status: 400 });
  }
  if ((portal_password as string).length < 8) {
    return NextResponse.json(
      { error: "A senha deve ter pelo menos 8 caracteres." },
      { status: 400 }
    );
  }

  const db = supabaseAdmin();

  // Check email uniqueness across both tables
  const [{ data: existingPartner }, { data: existingRep }] = await Promise.all([
    db.from("partners").select("id").eq("email", email).maybeSingle(),
    db.from("sales_reps").select("id").eq("email", email).maybeSingle(),
  ]);
  if (existingPartner || existingRep) {
    return NextResponse.json({ error: "Este e-mail já está cadastrado no sistema." }, { status: 409 });
  }

  // Validate sales_rep_referral_code if provided
  let salesRep: { id: string; name: string; referral_code: string; email: string | null } | null = null;
  if (sales_rep_referral_code) {
    const { data, error: repError } = await db
      .from("sales_reps")
      .select("id, name, referral_code, email")
      .eq("referral_code", (sales_rep_referral_code as string).toUpperCase())
      .eq("status", "active")
      .single();

    if (repError || !data) {
      return NextResponse.json(
        { error: "Código de representante inválido ou inativo." },
        { status: 400 }
      );
    }
    salesRep = data;
  }

  const couponCode = await gerarCupomParceiro(db, name as string);

  // Insert partner with pending status
  const { data: partner, error: insertError } = await db
    .from("partners")
    .insert({
      name,
      email,
      phone,
      coupon_code: couponCode,
      status: "pending",
      is_self_registered: true,
      discount_type: "percentage",
      discount_value: 0,
      commission_type: "percentage",
      commission_value: 0,
      portal_password: hashPassword(portal_password),
      sales_rep_referral_code: sales_rep_referral_code ? (sales_rep_referral_code as string).toUpperCase() : null,
      birthday: birthday || null,
      profession: profession || null,
    })
    .select()
    .single();

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  // À parte do insert: se a coluna ainda não existe (migração 085), o cadastro segue sem o Instagram.
  if (instagram) {
    const { error: igErr } = await db.from("partners").update({ instagram }).eq("id", partner.id);
    if (igErr && !isMissingColumn(igErr)) console.error("[cadastro] instagram não salvo", igErr.code, igErr.message);
  }

  // Link partner to sales rep in junction table (critical for commission tracking)
  if (salesRep) {
    const { error: linkError } = await db
      .from("partner_sales_reps")
      .insert({ partner_id: partner.id, sales_rep_id: salesRep.id });
    if (!linkError || linkError.code === "23505") {
      await db
        .from("rep_partner_crm")
        .insert({
          partner_id: partner.id,
          sales_rep_id: salesRep.id,
          first_contact_at: new Date().toISOString(),
        });
    }
  }

  // Send "under review" email to the partner (non-fatal)
  try {
    const { getResend } = await import("@/lib/resend");
    const resend = getResend();
    const envio = await resend.emails.send({
      from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
      to: email,
      subject: "Recebemos o seu cadastro — Orbital Revestimentos",
      html: `
        ${emailTopo(520)}<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0D1830">
          <h2 style="font-size:22px;margin-bottom:8px;color:#0B1F45">Cadastro recebido!</h2>
          <p style="color:#555;margin-bottom:20px">Olá, ${name}. Recebemos o seu cadastro como parceiro Orbital e ele está em análise pela nossa equipe.</p>
          <div style="background:#F6F5F2;border-left:4px solid #0B1F45;padding:16px 20px;margin-bottom:24px">
            <p style="margin:0;font-size:14px;color:#0B1F45;font-weight:600">O que acontece agora?</p>
            <p style="margin:8px 0 0;font-size:13px;color:#555">Nossa equipe irá revisar o seu cadastro e, uma vez aprovado, você receberá um e-mail com todas as informações para acessar o portal de parceiro.</p>
          </div>
          <p style="color:#888;font-size:13px;margin-bottom:4px">Dúvidas? Entre em contato pelo WhatsApp:</p>
          <a href="https://wa.me/5592988150149" style="color:#0B1F45;font-weight:600;font-size:13px">+55 (92) 98815-0149</a>
          <p style="color:#888;font-size:12px;margin-top:32px;border-top:1px solid #eee;padding-top:16px">Orbital Revestimentos · Manaus, AM</p>
        </div>
      `,
    });
    // O Resend não lança exceção quando recusa — devolve { error }.
    if (envio.error) console.error("[email] confirmação para o parceiro falhou:", envio.error);
  } catch (e) {
    console.error("[email] partner confirmation failed:", e);
  }

  // Send admin notification email (non-fatal)
  try {
    const { getResend } = await import("@/lib/resend");
    const resend = getResend();
    const repLabel = sales_rep_referral_code ? (sales_rep_referral_code as string).toUpperCase() : "Sem código";
    const waText = encodeURIComponent(
      `Novo parceiro aguardando aprovação!\nNome: ${name}\nEmail: ${email}\nTelefone: ${phone}\nCupom: ${couponCode}\nRepresentante: ${repLabel}`
    );
    const waLink = `https://wa.me/5592988150149?text=${waText}`;

    const envio = await resend.emails.send({
      from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
      to: EMAIL_EMPRESA,
      subject: `Novo parceiro aguardando aprovação: ${name}`,
      html: `
        ${emailTopo(520)}<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0D1830">
          <h2 style="font-size:22px;margin-bottom:8px;color:#0B1F45">Novo parceiro aguardando aprovação</h2>
          <p style="color:#555;margin-bottom:24px">Um novo parceiro se cadastrou e aguarda aprovação no portal.</p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Nome</td>
              <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${name}</td>
            </tr>
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Email</td>
              <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${email}</td>
            </tr>
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Telefone</td>
              <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${phone}</td>
            </tr>
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Cupom gerado</td>
              <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right;letter-spacing:0.1em">${couponCode}</td>
            </tr>
            <tr>
              <td style="padding:10px 0;color:#555;font-size:14px">Representante</td>
              <td style="padding:10px 0;font-weight:600;font-size:14px;text-align:right">${repLabel}</td>
            </tr>
          </table>
          <div style="display:flex;gap:12px;flex-wrap:wrap">
            <a href="https://orbitalrevestimentos.com.br/admin" style="display:inline-block;background:#0B1F45;color:#fff;text-decoration:none;padding:12px 24px;font-size:14px;font-weight:600">
              Acessar Painel Admin
            </a>
            <a href="${waLink}" style="display:inline-block;background:#25D366;color:#fff;text-decoration:none;padding:12px 24px;font-size:14px;font-weight:600">
              Abrir no WhatsApp
            </a>
          </div>
          <p style="color:#888;font-size:12px;margin-top:32px">Orbital Revestimentos · Manaus, AM</p>
        </div>
      `,
    });
    // O Resend não lança exceção quando recusa — devolve { error }.
    if (envio.error) console.error("[email] aviso de novo parceiro para a empresa falhou:", envio.error);
  } catch (e) {
    console.error("[email] admin notification failed:", e);
  }

  // Send notification to the sales rep (non-fatal)
  if (salesRep?.email) {
    try {
      const { getResend } = await import("@/lib/resend");
      const resend = getResend();
      const envio = await resend.emails.send({
        from: "Orbital Revestimentos <noreply@orbitalrevestimentos.com.br>",
        to: salesRep.email,
        subject: `Novo parceiro cadastrado: ${name}`,
        html: `
          ${emailTopo(520)}<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0D1830">
            <h2 style="font-size:22px;margin-bottom:8px;color:#0B1F45">Novo parceiro indicado por você!</h2>
            <p style="color:#555;margin-bottom:24px">Olá, ${salesRep.name}. Um novo parceiro se cadastrou usando seu código de indicação <strong>${salesRep.referral_code}</strong> e aguarda aprovação.</p>
            <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Nome</td>
                <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${name}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Email</td>
                <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${email}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;border-bottom:1px solid #eee;color:#555;font-size:14px">Telefone</td>
                <td style="padding:10px 0;border-bottom:1px solid #eee;font-weight:600;font-size:14px;text-align:right">${phone}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;color:#555;font-size:14px">Cupom gerado</td>
                <td style="padding:10px 0;font-weight:600;font-size:14px;text-align:right;letter-spacing:0.1em">${couponCode}</td>
              </tr>
            </table>
            <p style="color:#74777f;font-size:13px;margin-bottom:0">Assim que a equipe Orbital aprovar o cadastro, o parceiro já poderá começar a indicar clientes.</p>
            <p style="color:#888;font-size:12px;margin-top:32px">Orbital Revestimentos · Manaus, AM</p>
          </div>
        `,
      });
      // O Resend não lança exceção quando recusa — devolve { error }.
      if (envio.error) console.error("[email] aviso para o representante falhou:", envio.error);
    } catch (e) {
      console.error("[email] sales rep notification failed:", e);
    }
  }

  const { portal_password: _pw, ...safePartner } = partner;
  return NextResponse.json(safePartner, { status: 201 });
}
