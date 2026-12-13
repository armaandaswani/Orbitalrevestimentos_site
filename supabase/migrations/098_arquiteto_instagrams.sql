-- ============================================================================
-- 098 — Aba "Arquitetos": mais de um @ por ficha e ficha só pelo @ (dono, 13/12/2026)
-- ============================================================================
-- (a) arquitetos.instagrams guarda os outros @ da pessoa, além do principal
--     (arquitetos.instagram). A Bianca Machado (P023) tem o @iunaarquitetura na
--     planilha e escreve no Direct pelo pessoal @biancamachado.arq: a conversa
--     agora cai na ficha dela. O principal continua vindo da tabela
--     aniversarios, que o Story de aniversário usa para marcar: nada muda lá.
-- (b) arquiteto_instagrams é a fonte nova que a consolidação
--     (src/lib/arquitetos/identidade.ts, passo 5) lê a cada rodada, para o @
--     que a planilha do site não guarda:
--     - o @ extra de quem já tem ficha, ligado pela ref da planilha (ref) ou
--       pela chave de um registro que já está na ficha (membro: 'par:<id>',
--       'mail:<e-mail>', 'crm:<id>', 'ani:<id>');
--     - quem só existe pelo @ (a Ste marcou como arquiteto no Direct): sem
--       ligação, vira a ficha 'ig:<@>'. Como a linha fica aqui, a ficha não
--       fica inativa quando a conversa sai da janela da VM.
--     Nunca guarda aniversário nem e-mail: essas tabelas alimentam parabéns,
--     Stories e os e-mails do Brevo, e esta não alimenta nada além da aba.
--     ativo = false tira o @ sem apagar a linha.
--
-- Idempotente e só acrescenta. Só o service role (as rotas do site) lê e grava.
-- ============================================================================

alter table arquitetos add column if not exists instagrams text[] not null default '{}';
comment on column arquitetos.instagrams is
  'Outros @ da pessoa além do principal (instagram), sem @ e em minúsculas. A conversa do Direct por qualquer um deles cai na ficha.';

create table if not exists arquiteto_instagrams (
  instagram   text primary key check (instagram ~ '^[a-z0-9._]{2,30}$'),
  ref         text,          -- ref da planilha mestre (P023…), quando há
  membro      text,          -- chave de um registro da ficha ('par:<id>', 'mail:<e-mail>'…) quando a ref não está no site
  nome        text,
  profissao   text,
  escritorio  text,
  origem      text not null default 'dono',
  observacao  text,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table arquiteto_instagrams enable row level security;
revoke all on public.arquiteto_instagrams from public, anon, authenticated;

comment on table arquiteto_instagrams is
  '@ do Instagram que a planilha não guarda: o pessoal de quem já tem ficha (pela ref ou pelo membro) ou quem só existe pelo @. A consolidação da aba Arquitetos lê. Sem aniversário e sem e-mail.';

-- Casos de 13/12/2026 (Direct da Orbital, conferidos na planilha mestre "Aniversários Profissionais – Arquitetos").
insert into arquiteto_instagrams (instagram, ref, membro, nome, profissao, escritorio, origem, observacao) values
  ('biancamachado.arq',   'P023', null, null, null, null, 'Direct da Orbital',
   'Pessoal da Bianca Machado; o principal (@iunaarquitetura) segue na planilha'),
  ('alinenattrodt',       'P212', null, null, null, null, 'Direct da Orbital',
   'Pessoal da Aline Nattrodt; o principal (@alinenattrodt.arq) segue na planilha'),
  ('zumearquitetura',     'P498', 'par:73c12ded-aa08-4af0-ae0c-e40c553aa379', 'Jessica Yumi (Zumê Arquitetura)', 'Arquiteto(a)', 'Zumê Arquitetura', 'Direct da Orbital',
   'Junta à ficha de parceira "Jessica Yumi" (portal), que não tinha @'),
  ('arqnevesbergonci',    'P560', 'mail:bergonci.arq@hotmail.com', 'Bruno Bergonci', 'Arquiteto(a)', 'Neves & Bergonci', 'Direct da Orbital',
   'Escritório do Bruno (P560) com a Thalita Neves (P663); a planilha põe o @ na linha do Bruno, então a conversa vai para a ficha dele'),
  ('caiom.arquitetura',   'P704', 'par:ae0b038c-c76e-4f2c-8148-d4cbf7ce1c55', 'Caio Madureira', 'Arquiteto(a)', null, 'Direct da Orbital',
   'Junta à ficha de parceiro "Caio Madureira" (portal), que não tinha @'),
  ('kaducabral.arquitetura', 'P435', null, null, null, null, 'Direct da Orbital',
   'Do Alysson Kadu Cabral (P435), confirmado pelo dono em 13/12/2026; o principal (@alysson_albuquerque_arq) segue na planilha'),
  ('espacoemme.arq',      'P705', null, 'Mariah Teixeira', 'Arquiteto(a)', 'Espaço Emme Arquitetura & Interiores', 'Direct da Orbital', null),
  ('eng.pabloarchangelo', 'P706', null, 'Pablo Archangelo', 'Engenheiro(a) Civil', 'Rivena Engenharia', 'Direct da Orbital', null)
on conflict (instagram) do nothing;
