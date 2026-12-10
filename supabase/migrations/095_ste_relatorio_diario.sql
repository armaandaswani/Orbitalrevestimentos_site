-- ============================================================================
-- 095 — Relatório diário da Ste (dono, 10/12/2026)
-- ============================================================================
-- Toda noite a VM roda um teste com clientes SIMULADOS (nenhum dado de cliente
-- real): a Ste de hoje contra a versão consultiva. O resultado chega por
-- POST /api/atendente/relatorio-diario (mesmo token das células), o cron
-- /api/cron/ste-diario manda o e-mail às 7h de Manaus e a página
-- /admin/ste-diario mostra o dia, com 👍/👎 e um comentário por cenário.
--
-- json e html ficam como chegaram: se o formato do teste mudar, só o leitor
-- (src/lib/ste-diario.ts) muda, nunca a tabela.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e
-- grava: RLS ligado e sem política pública.
-- ============================================================================

create table if not exists ste_relatorio_diario (
  data date primary key,                     -- dia em Manaus em que o relatório chegou
  status text not null check (status in ('ok', 'parcial', 'falhou')),
  motivo text,                               -- por que ficou parcial ou falhou, em português
  json jsonb,                                -- consult-sim-latest.json, como veio
  html text,                                 -- consult-sim-latest.html, como veio (servido à parte, em sandbox)
  enviado_em timestamptz,                    -- e-mail ao dono já saiu: o cron não manda duas vezes
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists ste_relatorio_feedback (
  data date not null,
  cenario text not null,                     -- id do cenário + "#" + repetição (ex.: c-mofo-adiou#1)
  voto text check (voto in ('bom', 'ruim')),
  comentario text,
  atualizado_em timestamptz not null default now(),
  primary key (data, cenario)
);
create index if not exists ste_relatorio_feedback_atualizado_idx on ste_relatorio_feedback (atualizado_em desc);

alter table ste_relatorio_diario enable row level security;
alter table ste_relatorio_feedback enable row level security;

comment on table ste_relatorio_diario is 'Relatório noturno da Ste (clientes simulados): um por dia de Manaus. Grava só a rota /api/atendente/relatorio-diario.';
comment on table ste_relatorio_feedback is 'Reação do dono por cenário (👍/👎 e comentário) na página /admin/ste-diario; lida no dia seguinte para ajustar a Ste.';
