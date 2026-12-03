/**
 * Desligado em 02/12/2026: os links "Aprovar e Enviar" das campanhas semanais
 * antigas mandavam na hora, para todos os parceiros, textos fora das regras da
 * marca. Os e-mails aos arquitetos agora saem pela fila mensal
 * (src/lib/emails-arquitetos/), aprovada no dia 2.
 */
export async function GET() {
  return new Response(
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Campanha desativada</title></head>
<body style="font-family:Arial,sans-serif;background:#F6F5F2;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
<div style="background:#fff;border:1px solid #e2e2e2;padding:40px 48px;max-width:520px;text-align:center">
<h1 style="color:#0B1F45;font-size:22px">Esta campanha foi desativada</h1>
<p style="color:#43474e;font-size:14px;line-height:1.7">As campanhas semanais foram substituídas pelos e-mails aos arquitetos com aprovação mensal. Nada foi enviado.</p>
</div></body></html>`,
    { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
