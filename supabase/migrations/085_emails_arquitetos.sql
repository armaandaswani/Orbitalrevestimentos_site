-- ============================================================================
-- 085 — E-mails aos arquitetos: aprovação mensal e fila de terça e quinta
-- ============================================================================
-- Substitui a campanha semanal (email_campaigns), que esperava aprovação toda
-- segunda e nunca saía. Agora: no dia 2 a fila do mês é montada e o dono
-- recebe uma revisão; no dia 5 o silêncio vale como aprovação; os e-mails saem
-- terça e quinta às 10h de Manaus. Ver src/lib/emails-arquitetos/.
--
-- Idempotente e só acrescenta. Nenhuma tabela existente muda. Só o service
-- role (as rotas do site) lê e grava: RLS ligado e sem política pública.
-- ============================================================================

create table if not exists arq_email_meses (
  mes text primary key check (mes ~ '^\d{4}-\d{2}$'),
  token uuid not null default gen_random_uuid(),
  revisao_enviada_em timestamptz,
  lembrete_enviado_em timestamptz,
  aprovado_em timestamptz,
  aprovado_por text check (aprovado_por in ('dono', 'silencio')),
  created_at timestamptz not null default now()
);

create table if not exists arq_email_fila (
  id uuid primary key default gen_random_uuid(),
  mes text not null references arq_email_meses (mes),
  slug text not null unique,
  envio_em date not null unique,
  assunto text not null,
  preview text not null,
  html text not null,
  texto text not null,
  status text not null default 'na_fila'
    check (status in ('na_fila', 'retirado', 'enviando', 'enviado', 'falhou')),
  enviados int not null default 0,
  falhas int not null default 0,
  enviado_em timestamptz,
  created_at timestamptz not null default now()
);

-- Uma linha por pessoa e por e-mail: a chave impede envio duplicado se o cron
-- rodar duas vezes (a linha é reservada antes do envio).
create table if not exists arq_email_envios (
  fila_id uuid not null references arq_email_fila (id) on delete cascade,
  email text not null,
  nome text,
  status text not null default 'reservado' check (status in ('reservado', 'enviado', 'falhou')),
  resend_id text,
  erro text,
  created_at timestamptz not null default now(),
  primary key (fila_id, email)
);

create table if not exists arq_email_descadastros (
  email text primary key,
  origem text not null default 'link',
  created_at timestamptz not null default now()
);

-- "Este e-mail foi útil?": um voto por pessoa e por e-mail (o último vale).
create table if not exists arq_email_votos (
  fila_id uuid not null references arq_email_fila (id) on delete cascade,
  email text not null,
  util boolean not null,
  created_at timestamptz not null default now(),
  primary key (fila_id, email)
);

alter table arq_email_meses enable row level security;
alter table arq_email_fila enable row level security;
alter table arq_email_envios enable row level security;
alter table arq_email_descadastros enable row level security;
alter table arq_email_votos enable row level security;

-- 086 (02/12/2026): profissionais sem aniversário (ex.: achados na rede de
-- outras lojas) também recebem. A tabela `aniversarios` exige dia e mês.
create table if not exists arq_email_contatos (
  email text primary key,
  nome text,
  ref text,
  instagram text,
  fonte text,
  created_at timestamptz not null default now()
);
alter table arq_email_contatos enable row level security;
