-- ============================================================================
-- 097 — Aba "Arquitetos" do portal dos representantes (dono, 12/12/2026)
-- ============================================================================
-- Uma ficha por arquiteto (arquitetos) e a linha do tempo dele
-- (arquiteto_eventos), montadas sem IA por src/lib/arquitetos/consolidar.ts a
-- partir do que já existe: aniversarios, partners, rep_partner_crm (+ notas e
-- reuniões), arq_email_contatos, arq_email_envios (abriu/clicou) e coupon_uses.
-- Desenho: docs/superpowers/specs/2026-12-12-portal-rep-arquitetos-design.md
--
-- - arquitetos.chave é a âncora estável da pessoa: 'ani:<id>' (planilha),
--   'par:<id>' (parceiro), 'crm:<id>' (prospecto do CRM) ou 'mail:<e-mail>'.
-- - sales_rep_id é o responsável (nulo = sem dono). A consolidação só preenche
--   quando está vazio e ninguém mexeu à mão (responsavel_manual = false).
-- - ultimo_contato_* e ultimo_sinal_* são resumos da linha do tempo, gravados
--   por quem escreve evento (consolidação e rota de "registrar contato"), para
--   a lista sair numa consulta só.
-- - arquiteto_eventos.tipo e .fonte são texto livre: as etapas 2–4 (Ste no
--   WhatsApp, Instagram, respostas de e-mail) gravam tipos novos sem migração.
--   origem é única: rodar de novo nunca duplica. A consolidação só apaga
--   eventos com fonte = 'consolidacao'; os gravados à mão (fonte 'portal') e
--   os das próximas etapas nunca são tocados.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e grava:
-- RLS ligado, sem política, e sem permissão para anon/authenticated.
-- ============================================================================

create table if not exists arquitetos (
  id                    uuid primary key default gen_random_uuid(),
  chave                 text not null unique,
  fontes                text[] not null default '{}',
  nome                  text not null,
  profissao             text,
  escritorio            text,
  instagram             text,          -- usuário, minúsculo, sem @
  whatsapp              text,
  email                 text,
  emails                text[] not null default '{}',
  telefones             text[] not null default '{}',
  aniversario_dia       smallint,
  aniversario_mes       smallint,
  aniversario_ano       smallint,
  ref                   text,          -- aniversarios.ref (P001…)
  aniversario_id        uuid,
  partner_ids           uuid[] not null default '{}',
  crm_ids               uuid[] not null default '{}',
  cupom                 text,
  sales_rep_id          uuid references sales_reps (id) on delete set null,
  responsavel_manual    boolean not null default false,
  responsavel_desde     timestamptz,
  ultimo_contato_em     timestamptz,
  ultimo_contato_tipo   text,
  ultimo_contato_resumo text,
  ultimo_sinal_em       timestamptz,
  ultimo_sinal_resumo   text,
  proxima_reuniao_em    timestamptz,
  ativo                 boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists arquitetos_rep_idx on arquitetos (sales_rep_id) where ativo;
create index if not exists arquitetos_contato_idx on arquitetos (ultimo_contato_em) where ativo;

create table if not exists arquiteto_eventos (
  id             uuid primary key default gen_random_uuid(),
  arquiteto_id   uuid not null references arquitetos (id) on delete cascade,
  tipo           text not null,          -- whatsapp, anotacao, ligacao, reuniao, email_aberto, venda…
  canal          text,                   -- whatsapp, instagram, email, telefone, presencial, site, portal, crm
  ocorrido_em    timestamptz not null,
  resumo         text,
  link           text,
  autor          text,
  origem         text not null unique,   -- 'nota:<id>', 'email:<fila>:<e-mail>', 'portal:<uuid>'…
  fonte          text not null default 'consolidacao',
  conta_contato  boolean not null default false,  -- conversa de verdade: zera o "sem contato há N dias"
  interesse      boolean not null default false,  -- sinal (abriu/clicou e-mail): não zera o contador
  created_at     timestamptz not null default now()
);

create index if not exists arquiteto_eventos_arq_idx on arquiteto_eventos (arquiteto_id, ocorrido_em desc);

-- Uma linha por rodada da consolidação (quando rodou e o que fez).
create table if not exists arquitetos_consolidacoes (
  id        bigserial primary key,
  rodou_em  timestamptz not null default now(),
  origem    text,
  resumo    jsonb
);

alter table arquitetos enable row level security;
alter table arquiteto_eventos enable row level security;
alter table arquitetos_consolidacoes enable row level security;
revoke all on public.arquitetos, public.arquiteto_eventos, public.arquitetos_consolidacoes from public, anon, authenticated;
revoke all on sequence public.arquitetos_consolidacoes_id_seq from public, anon, authenticated;

comment on table arquitetos is
  'Uma ficha por arquiteto (aba Arquitetos do portal do representante). Montada pela consolidação; responsável à mão. Só a service role acessa.';
comment on table arquiteto_eventos is
  'Linha do tempo de cada arquiteto. origem única; a consolidação só mexe em fonte = consolidacao.';
