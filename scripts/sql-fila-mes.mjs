#!/usr/bin/env node
// SQL para refazer a fila de um mês que ainda não saiu (nenhum envio feito):
// apaga os itens "na_fila" do mês e grava os próximos e-mails da jornada nas
// datas do fluxo contínuo (segunda a sábado), com o HTML e o texto de hoje.
// Só serve para o PRIMEIRO mês da jornada (pega da ordem 1). Não aprova nada.
// Rodar o SQL no banco (MCP do Supabase); o mês continua esperando o dono.
//
// Uso: node --no-warnings scripts/sql-fila-mes.mjs 2026-12 <a partir de AAAA-MM-DD> <pessoas> > fila.sql

import { JORNADA } from '../src/lib/emails-arquitetos/jornada.ts';
import { renderEmail, renderTexto, assuntoDe } from '../src/lib/emails-arquitetos/render.ts';
import { agendaFluxo } from '../src/lib/emails-arquitetos/calendario.ts';

const mes = process.argv[2];
const [, , , aPartirDe, pessoasTxt] = process.argv;
const pessoas = Number(pessoasTxt);
if (!/^\d{4}-\d{2}$/.test(mes ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(aPartirDe ?? '') || !(pessoas > 0)) {
  console.error('Uso: sql-fila-mes.mjs AAAA-MM AAAA-MM-DD pessoas');
  process.exit(2);
}
const q = (s) => `$q$${s}$q$`;
const datas = agendaFluxo({ aPartirDe, itens: JORNADA.length, pessoas, cota: 280 })
  .map((j) => j.inicio)
  .filter((d) => d.startsWith(mes));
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
