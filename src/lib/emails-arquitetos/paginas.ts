/** Páginas simples (HTML do servidor) das rotas dos e-mails aos arquitetos. */

export function pagina(titulo: string, corpo: string, status = 200): Response {
  return new Response(
    `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>${titulo} · Orbital Revestimentos</title>
<style>
  body{margin:0;background:#EFEDE8;font-family:Arial,Helvetica,sans-serif;color:#2B2F36}
  .topo{background:#0B1F45;padding:18px 24px}
  .topo img{display:block;width:130px;height:auto}
  main{max-width:640px;margin:28px auto;background:#fff;padding:32px 28px}
  h1{font:normal 24px/1.3 Georgia,serif;color:#0B1F45;margin:0 0 14px}
  p{font-size:15px;line-height:1.6;margin:0 0 14px}
  button,.botao{display:inline-block;background:#0B1F45;color:#fff;border:0;padding:13px 22px;font:700 13px Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;text-decoration:none}
  .leve{background:#fff;color:#0B1F45;border:1px solid #CFCBC2;text-transform:none;letter-spacing:0;font-weight:400;padding:8px 14px}
  table{width:100%;border-collapse:collapse;margin:18px 0}
  td{padding:12px 6px;border-bottom:1px solid #eee;vertical-align:top;font-size:14px}
  .data{color:#74777f;white-space:nowrap}
  .riscado{text-decoration:line-through;color:#9a9da3}
  .ok{color:#15803d;font-weight:700}
  .espera{color:#B45309;font-weight:700}
</style>
</head>
<body>
<div class="topo"><img src="https://orbitalrevestimentos.com.br/images/brand/orbital-assinatura-negativo-email.png" alt="Orbital Revestimentos"></div>
<main>${corpo}</main>
</body>
</html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export function escapaHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
