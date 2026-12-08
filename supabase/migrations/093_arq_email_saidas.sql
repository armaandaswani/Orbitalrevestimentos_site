-- ============================================================================
-- 093 — E-mails aos arquitetos: "Sair da lista" passo a passo (página /sair)
-- ============================================================================
-- A página /sair pergunta, antes de tirar da lista, se a pessoa já conhecia a
-- Orbital e, conforme a resposta, como conheceu, se já viu o Painel Flexível
-- em Fibra de Bambu (e, se especificou, como ficou o resultado) ou se o painel
-- faz sentido para os projetos de quem não conhecia; depois o motivo (até 2) e
-- um recado. Cada resposta decide a próxima pergunta (saida-caminho.ts).
-- Quem marca "Recebo e-mails demais" pode ficar com só 1 e-mail por mês em vez
-- de sair (arq_email_mensais; ver src/lib/emails-arquitetos/mensais.ts).
--
-- arq_email_descadastros.origem não tem check (085): o valor novo "pagina"
-- entra sem mudar a tabela.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e
-- grava: RLS ligado e sem política pública.
-- ============================================================================

-- Respostas de quem passou pela página (uma linha por e-mail; a última vale).
create table if not exists arq_email_saidas (
  email text primary key,
  conhecia text,
  como_conheceu text,        -- só quem já conhecia ou tinha ouvido falar
  como_detalhe text,         -- "Quem indicou?" / "Qual?" (até 120)
  viu_painel text,
  resultado text,            -- só quem já especificou em projeto
  resultado_detalhe text,    -- "O que aconteceu?" (até 600)
  interesse text,            -- só quem não conhecia: faz sentido para os projetos?
  motivos text[] not null default '{}',
  motivo_outro text,
  recado text,
  escolha text not null check (escolha in ('saiu', 'mensal')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists arq_email_saidas_atualizado_idx on arq_email_saidas (atualizado_em desc);

-- Quem escolheu receber só 1 e-mail da jornada por mês.
create table if not exists arq_email_mensais (
  email text primary key,
  desde timestamptz not null default now()
);

alter table arq_email_saidas enable row level security;
alter table arq_email_mensais enable row level security;

-- Leitura dos envios de uma pessoa no mês (regra do "1 por mês" no cron).
create index if not exists arq_email_envios_email_idx on arq_email_envios (email, status);
