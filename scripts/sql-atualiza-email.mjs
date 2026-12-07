#!/usr/bin/env node
// SQL para trocar o conteúdo de UM e-mail que ainda está na fila (status
// "na_fila"): grava a prévia, o HTML e o texto de hoje, sem mexer na data nem
// na aprovação. Imprime no stderr o md5 esperado para conferir com o "returning".
//
// Uso: node --no-warnings scripts/sql-atualiza-email.mjs 2026-12 cinco-milimetros > upd.sql

import { createHash } from 'node:crypto';
import { JORNADA } from '../src/lib/emails-arquitetos/jornada.ts';
import { renderEmail, renderTexto, assuntoDe } from '../src/lib/emails-arquitetos/render.ts';

const [mes, slug] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(mes ?? '') || !slug) { console.error('Uso: sql-atualiza-email.mjs AAAA-MM slug'); process.exit(2); }
const e = JORNADA.find((x) => x.slug === slug);
if (!e) { console.error(`slug desconhecido: ${slug}`); process.exit(2); }
const q = (s) => `$q$${s}$q$`;
const html = renderEmail(e);
const texto = renderTexto(e);
const md5 = (s) => createHash('md5').update(s).digest('hex');
console.error(`esperado: html ${md5(html)} texto ${md5(texto)}`);
console.log(`update arq_email_fila set assunto = ${q(assuntoDe(e))}, preview = ${q(e.preview)}, html = ${q(html)}, texto = ${q(texto)}
where mes = ${q(mes)} and slug = ${q(slug)} and status = 'na_fila'
returning slug, envio_em, md5(html) h, md5(texto) t;`);
