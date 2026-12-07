#!/usr/bin/env node
// SQL para refazer a fila de um mês que ainda não saiu (nenhum envio feito):
// apaga os itens "na_fila" do mês e grava os próximos e-mails da jornada nas
// datas do calendário, com o HTML e o texto de hoje. Não aprova nada.
// Rodar o SQL no banco (MCP do Supabase); o mês continua esperando o dono.
//
// Uso: node --no-warnings scripts/sql-fila-mes.mjs 2026-12 > fila.sql

import { JORNADA } from '../src/lib/emails-arquitetos/jornada.ts';
import { renderEmail, renderTexto, assuntoDe } from '../src/lib/emails-arquitetos/render.ts';
import { datasDoMes } from '../src/lib/emails-arquitetos/calendario.ts';

const mes = process.argv[2];
if (!/^\d{4}-\d{2}$/.test(mes ?? '')) { console.error('Uso: sql-fila-mes.mjs AAAA-MM'); process.exit(2); }
const q = (s) => `$q$${s}$q$`;
const datas = datasDoMes(mes);
const emails = [...JORNADA].sort((a, b) => a.ordem - b.ordem).slice(0, datas.length);
const valores = emails
  .map((e, i) => `(${q(mes)}, ${q(e.slug)}, ${q(datas[i])}, ${q(assuntoDe(e))}, ${q(e.preview)}, ${q(renderEmail(e))}, ${q(renderTexto(e))})`)
  .join(',\n');
console.log(`begin;
do $$ begin
  if exists (select 1 from arq_email_fila where mes = '${mes}' and status <> 'na_fila') then
    raise exception 'o mês já tem e-mail saindo ou enviado: não refaço a fila';
  end if;
end $$;
delete from arq_email_fila where mes = '${mes}' and status = 'na_fila';
insert into arq_email_fila (mes, slug, envio_em, assunto, preview, html, texto) values
${valores};
commit;`);
