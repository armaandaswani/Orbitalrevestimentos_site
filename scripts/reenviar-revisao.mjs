#!/usr/bin/env node
// Reenvia ao dono a revisão de um mês dos e-mails aos arquitetos, pelo Brevo.
// Não aprova nada, não mexe na fila e não muda as datas gravadas no banco.
//
// Os dados do mês (linha de arq_email_meses, itens da fila e total de
// destinatários) vêm de um JSON tirado do banco, porque o .env.local local
// só tem a chave do Brevo. O JSON tem o token do mês: guardar fora do git.
//
// Uso (na pasta do projeto):
//   node --env-file=.env.local scripts/reenviar-revisao.mjs <dados.json>

import { readFileSync } from 'node:fs';
import { htmlRevisao, REMETENTE } from '../src/lib/emails-arquitetos/servidor.ts';
import { EMAIL_EMPRESA } from '../src/lib/email-destinos.ts';

const arquivo = process.argv[2];
if (!arquivo) { console.error('Uso: reenviar-revisao.mjs <dados.json>'); process.exit(2); }
const chave = process.env.BREVO_API_KEY;
if (!chave) { console.error('BREVO_API_KEY ausente (use --env-file=.env.local).'); process.exit(2); }

const { mes, itens, total } = JSON.parse(readFileSync(arquivo, 'utf8'));
const { assunto, html } = htmlRevisao(mes, itens, total, 0, false);

const r = await fetch('https://api.brevo.com/v3/smtp/email', {
  method: 'POST',
  headers: { 'api-key': chave, accept: 'application/json', 'content-type': 'application/json' },
  body: JSON.stringify({
    sender: { name: REMETENTE.match(/^(.*?)\s*</)[1], email: REMETENTE.match(/<([^>]+)>/)[1] },
    to: [{ email: EMAIL_EMPRESA }],
    subject: `[Reenvio] ${assunto}`,
    htmlContent: html,
  }),
});
const corpo = await r.json().catch(() => ({}));
if (!r.ok) { console.error('Brevo recusou:', r.status, JSON.stringify(corpo)); process.exit(1); }
console.log(`Revisão de ${mes.mes} reenviada para ${EMAIL_EMPRESA} (${itens.length} e-mails, ${total} destinatários). messageId: ${corpo.messageId}`);
