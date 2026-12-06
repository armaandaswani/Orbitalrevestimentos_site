#!/usr/bin/env node
// Teste: o Brevo põe o próprio List-Unsubscribe quando a gente não manda nenhum, e isso
// faz o Mail/Gmail mostrar a faixa "lista de e-mails / Descadastrar". Aqui mandamos 3
// variantes com um List-Unsubscribe nosso sem link válido, para ver qual some com a faixa.
//
// Uso: node --env-file=.env.local scripts/teste-cabecalho.mjs

const chave = process.env.BREVO_API_KEY;
if (!chave) { console.error('BREVO_API_KEY ausente (use --env-file=.env.local).'); process.exit(2); }

const variantes = [
  ['V1 vazio', ''],
  ['V2 colchetes vazios', '<>'],
  ['V3 texto sem link', 'nao-disponivel'],
];

for (const [nome, valor] of variantes) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': chave, accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Orbital Revestimentos', email: 'noreply@orbitalrevestimentos.com.br' },
      to: [{ email: 'orbitalrevestimentos@gmail.com' }],
      subject: `[Teste faixa] ${nome}`,
      htmlContent: `<p>Teste da faixa de lista de e-mails: ${nome}.</p>`,
      headers: { 'List-Unsubscribe': valor },
    }),
  });
  const corpo = await r.json().catch(() => ({}));
  console.log(`${nome}: ${r.ok ? 'enviado' : `recusado ${r.status} ${JSON.stringify(corpo)}`}`);
}
