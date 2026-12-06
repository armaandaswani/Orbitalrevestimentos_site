#!/usr/bin/env node
// Manda um modelo de e-mail (docs/modelos-email/*.html) para o Gmail da Orbital, pelo Brevo,
// só para o dono ver como chega. Troca {{SAUDACAO}} por "Olá!" e os links pessoais pelo site.
//
// Uso: node --env-file=.env.local scripts/enviar-modelo.mjs docs/modelos-email/modelo-a-editorial.html "[Modelo A] assunto"

import { readFileSync } from 'node:fs';

const [arquivo, assunto] = process.argv.slice(2);
if (!arquivo || !assunto) { console.error('Uso: enviar-modelo.mjs <arquivo.html> "<assunto>"'); process.exit(2); }
const chave = process.env.BREVO_API_KEY;
if (!chave) { console.error('BREVO_API_KEY ausente (use --env-file=.env.local).'); process.exit(2); }

const html = readFileSync(arquivo, 'utf8')
  .replaceAll('{{SAUDACAO}}', 'Olá!')
  .replace(/\{\{(SAIR_URL|UTIL_SIM|UTIL_NAO)\}\}/g, 'https://orbitalrevestimentos.com.br');

const r = await fetch('https://api.brevo.com/v3/smtp/email', {
  method: 'POST',
  headers: { 'api-key': chave, accept: 'application/json', 'content-type': 'application/json' },
  body: JSON.stringify({
    sender: { name: 'Orbital Revestimentos', email: 'noreply@orbitalrevestimentos.com.br' },
    to: [{ email: 'orbitalrevestimentos@gmail.com' }],
    subject: assunto,
    htmlContent: html,
    headers: { 'List-Unsubscribe': '' }, // sem a faixa de lista (ver brevo.ts)
  }),
});
const corpo = await r.json().catch(() => ({}));
if (!r.ok) { console.error('Brevo recusou:', r.status, JSON.stringify(corpo)); process.exit(1); }
console.log(`Enviado: ${assunto}`);
