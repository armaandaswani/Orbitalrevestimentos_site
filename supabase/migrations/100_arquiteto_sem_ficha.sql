-- ============================================================================
-- 100 — Aba "Arquitetos": aviso de quem conversou e ainda não tem ficha (dono, 14/12/2026)
-- ============================================================================
-- A VM da Ste manda o dia de toda conversa que ela marcou como arquiteto
-- (Direct e WhatsApp). Quando o @ ou o número não está em ficha nenhuma, o dia
-- fica guardado em arquiteto_sem_ficha (só contagens e horas, nunca texto) e
-- aparece no topo da aba, para o admin e os representantes:
--   Ligar a uma ficha → o contato entra em arquiteto_instagrams (098) ou
--                       arquiteto_telefones (abaixo), ligado à ficha escolhida;
--   Criar ficha       → a mesma linha, só com nome e escritório (sem aniversário
--                       nem e-mail: essas tabelas alimentam parabéns, Stories e Brevo);
--   Não é arquiteto   → resolvido = 'ignorado': sai da lista e não volta.
-- Ligar e criar rodam a consolidação na hora e põem na linha do tempo os dias
-- guardados, também os que já saíram da janela de 3 dias da VM.
-- arquiteto_telefones é o par de arquiteto_instagrams para o WhatsApp; a
-- consolidação (src/lib/arquitetos/identidade.ts, passo 5) lê as duas.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e grava.
-- ============================================================================

create table if not exists arquiteto_telefones (
  telefone    text primary key check (telefone ~ '^[0-9]{8,15}$'),  -- só dígitos, como veio do WhatsApp
  ref         text,
  membro      text,          -- chave de um registro da ficha ('par:<id>', 'mail:<e-mail>', 'ig:<@>'…)
  nome        text,
  profissao   text,
  escritorio  text,
  origem      text not null default 'portal',
  observacao  text,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists arquiteto_sem_ficha (
  chave         text primary key check (chave ~ '^(ig|wa):[a-z0-9._]{2,30}$'),  -- 'ig:<@>' ou 'wa:<8 últimos dígitos>'
  canal         text not null check (canal in ('instagram', 'whatsapp')),
  contato       text not null,                 -- o @ sem arroba, ou o número só com dígitos
  dias          jsonb not null default '[]',   -- dias de conversa como a VM manda: contagens e horas, sem texto
  primeiro_em   timestamptz,
  ultimo_em     timestamptz,
  resolvido     text check (resolvido in ('ligado', 'criado', 'ignorado')),  -- nulo = esperando alguém resolver
  resolvido_em  timestamptz,
  resolvido_por text,
  arquiteto_id  uuid references arquitetos (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists arquiteto_sem_ficha_pendentes_idx on arquiteto_sem_ficha (ultimo_em desc) where resolvido is null;

alter table arquiteto_telefones enable row level security;
alter table arquiteto_sem_ficha enable row level security;
revoke all on public.arquiteto_telefones, public.arquiteto_sem_ficha from public, anon, authenticated;

comment on table arquiteto_telefones is
  'WhatsApp ligado a uma ficha da aba Arquitetos (ou que virou ficha) pelo aviso "sem ficha". A consolidação lê. Sem aniversário e sem e-mail.';
comment on table arquiteto_sem_ficha is
  'Quem conversou com a Ste, foi marcado como arquiteto e não tem ficha: dias de conversa (só contagens) até alguém ligar, criar a ficha ou marcar "Não é arquiteto".';

-- O @ do dono conversa com a Ste para testar: nunca vira ficha nem aparece no aviso.
insert into arquiteto_sem_ficha (chave, canal, contato, resolvido, resolvido_em, resolvido_por)
values ('ig:armaan.daswani', 'instagram', 'armaan.daswani', 'ignorado', now(), 'dono (migração 100)')
on conflict (chave) do nothing;
