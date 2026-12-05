#!/usr/bin/env node
// Configuração do Brevo para os e-mails aos arquitetos (decisão do dono, 04/12/2026).
//
// Uso (na pasta do projeto, com as chaves num .env.local que NÃO vai para o git):
//   node --env-file=.env.local scripts/brevo-emails-arq.mjs conta
//   node --env-file=.env.local scripts/brevo-emails-arq.mjs webhook https://orbitalrevestimentos.com.br
//   node --env-file=.env.local scripts/brevo-emails-arq.mjs teste dono@exemplo.com
//
// conta:   confere a chave e mostra o plano e os remetentes/domínios do Brevo.
// webhook: cria (ou mostra, se já existe) o webhook transacional dos eventos
//          hard_bounce, invalidEmail, spam e unsubscribed para
//          <site>/api/emails-arquitetos/devolvido, com auth bearer BREVO_WEBHOOK_TOKEN.
// teste:   manda 1 e-mail como o da campanha (sem List-Unsubscribe, decisão do dono
//          em 04/12/2026) para conferir a chegada e o selo "Sent with Brevo".
// Nunca imprime chave nem token.

const API = 'https://api.brevo.com/v3';
const chave = process.env.BREVO_API_KEY;
if (!chave) {
  console.error('BREVO_API_KEY ausente no ambiente (use --env-file=.env.local).');
  process.exit(2);
}

async function brevo(caminho, init = {}) {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { 'api-key': chave, accept: 'application/json', 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  const texto = await r.text();
  let corpo = null;
  try { corpo = texto ? JSON.parse(texto) : null; } catch { corpo = texto; }
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(corpo)}`);
  return corpo;
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'conta') {
  const conta = await brevo('/account');
  console.log('Plano:', JSON.stringify(conta.plan));
  const rem = await brevo('/senders');
  console.log('Remetentes:', (rem.senders ?? []).map((s) => `${s.email} ativo=${s.active}`).join(', ') || 'nenhum');
  const dom = await brevo('/senders/domains');
  console.log('Domínios:', (dom.domains ?? []).map((d) => `${d.domain_name} autenticado=${d.authenticated} verificado=${d.verified}`).join(', ') || 'nenhum');
} else if (cmd === 'webhook') {
  const site = (arg || '').replace(/\/+$/, '');
  if (!/^https:\/\//.test(site)) { console.error('Uso: webhook https://<site>'); process.exit(2); }
  const token = process.env.BREVO_WEBHOOK_TOKEN;
  if (!token) { console.error('BREVO_WEBHOOK_TOKEN ausente.'); process.exit(2); }
  const url = `${site}/api/emails-arquitetos/devolvido`;
  // Conta sem nenhum webhook: o Brevo responde 400 document_not_found em vez de lista vazia.
  const lista = await brevo('/webhooks?type=transactional').catch((e) => {
    if (String(e.message).includes('document_not_found')) return { webhooks: [] };
    throw e;
  });
  const ja = (lista.webhooks ?? []).find((w) => w.url === url);
  if (ja) {
    console.log(`Já existe: id ${ja.id}, eventos ${ja.events.join(', ')}`);
  } else {
    const novo = await brevo('/webhooks', {
      method: 'POST',
      body: JSON.stringify({
        description: 'E-mails aos arquitetos: devolvidos e descadastros',
        url,
        type: 'transactional',
        events: ['hardBounce', 'invalid', 'spam', 'unsubscribed'],
        auth: { type: 'bearer', token },
      }),
    });
    console.log(`Webhook criado: id ${novo.id} → ${url}`);
  }
} else if (cmd === 'teste') {
  if (!arg || !arg.includes('@')) { console.error('Uso: teste <e-mail>'); process.exit(2); }
  const r = await brevo('/smtp/email', {
    method: 'POST',
    body: JSON.stringify({
      sender: { name: 'Orbital Revestimentos', email: 'noreply@orbitalrevestimentos.com.br' },
      to: [{ email: arg }],
      replyTo: { email: 'orbitalrevestimentos@gmail.com' },
      subject: 'Teste do envio pelo Brevo (e-mails aos arquitetos)',
      htmlContent: '<p>Teste do envio da campanha pelo Brevo. Confira se aparece o selo "Sent with Brevo".</p>',
      textContent: 'Teste do envio da campanha pelo Brevo.',
    }),
  });
  console.log('Enviado, messageId:', r.messageId ?? r.messageIds?.[0]);
} else {
  console.error('Comandos: conta | webhook https://<site> | teste <e-mail>');
  process.exit(2);
}
