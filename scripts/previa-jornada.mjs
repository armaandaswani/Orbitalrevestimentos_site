#!/usr/bin/env node
// Prévia dos e-mails da jornada aos arquitetos: grava um HTML por e-mail, já
// com "Olá!" na saudação e os links por pessoa trocados pelo site.
//
// Uso (na pasta do projeto):
//   node --no-warnings scripts/previa-jornada.mjs <pasta> [--local]
// --local troca as imagens de /images/email pelo arquivo do repo (para ver
// fotos que ainda não foram publicadas no site).

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { JORNADA } from '../src/lib/emails-arquitetos/jornada.ts';
import { renderEmail, personaliza, SITE } from '../src/lib/emails-arquitetos/render.ts';

const pasta = process.argv[2];
if (!pasta) { console.error('Uso: previa-jornada.mjs <pasta> [--local]'); process.exit(2); }
const local = process.argv.includes('--local');
mkdirSync(pasta, { recursive: true });
const publico = `file://${resolve('public')}`;

for (const e of JORNADA) {
  let html = personaliza(renderEmail(e), null, { sair: SITE, utilSim: SITE, utilNao: SITE });
  if (local) html = html.replaceAll(`${SITE}/images/`, `${publico}/images/`);
  const arq = join(pasta, `${String(e.ordem).padStart(2, '0')}-${e.slug}.html`);
  writeFileSync(arq, html);
  console.log(arq);
}
