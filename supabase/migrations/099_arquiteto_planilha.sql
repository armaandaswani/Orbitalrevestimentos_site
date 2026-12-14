-- ============================================================================
-- 099 — Aba "Arquitetos", etapa 4: o que só a planilha mestre sabe (dono, 14/12/2026)
-- ============================================================================
-- "Ler o sheets atualizado para entender o que aconteceu em cada caso e
-- entregar toda a informação em um local só para o meu RP."
--
-- A planilha mestre "Aniversários Profissionais – Arquitetos" (aba
-- Profissionais) é a única que guarda Status (Prioridade 1…), Próxima ação,
-- Observações, Fonte e "Pontuou (Metropolitano)". Um script dentro da própria
-- planilha manda essas colunas de hora em hora para
-- /api/arquitetos/planilha-mestre, que grava aqui. A ficha do representante
-- lê pela ref (P123) ou pelo e-mail da linha. Nada daqui alimenta e-mail,
-- Story ou parabéns: é só leitura para a aba.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e grava.
-- ============================================================================

create table if not exists arquiteto_planilha (
  ref           text primary key check (ref ~ '^P[0-9]{3,5}$'),
  email         text,
  status        text,
  proxima_acao  text,
  observacoes   text,
  fonte         text,
  pontuou       text,
  atualizado_em timestamptz not null default now()
);

create index if not exists arquiteto_planilha_email on arquiteto_planilha (email);

alter table arquiteto_planilha enable row level security;
revoke all on public.arquiteto_planilha from public, anon, authenticated;

comment on table arquiteto_planilha is
  'Cópia das colunas Status, Próxima ação, Observações, Fonte e Pontuou da planilha mestre (aba Profissionais), enviada de hora em hora pelo script da planilha. A ficha da aba Arquitetos lê pela ref ou pelo e-mail.';
