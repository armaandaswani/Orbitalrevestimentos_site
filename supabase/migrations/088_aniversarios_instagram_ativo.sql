-- Migration 088: Instagram ativo antes de qualquer aniversário (pedido do dono, 04/12/2026).
--
-- A automação de aniversário (Story, Direct, e-mail das 8h) é a cara pública da
-- Orbital: não pode dar parabéns a perfil abandonado ou apagado. Cada
-- profissional ganha o resultado da última checagem do Instagram:
--   ativo       post (não fixado) há até 4 meses, ou Story no ar na checagem;
--   parado      último post não fixado há mais de 4 meses (regra do dono);
--   inexistente o @ não existe mais;
--   privado     perfil fechado sem acesso: desconhecido, NUNCA vira parado;
--   null        ainda não checado (segue como hoje).
-- Parado e inexistente saem da lista de aniversariantes; continuam na base.
-- Aditiva e segura para rodar mais de uma vez.

alter table aniversarios add column if not exists ig_status text;
alter table aniversarios add column if not exists ig_ultimo_post date;
alter table aniversarios add column if not exists ig_checado_em timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'aniversarios_ig_status_chk') then
    alter table aniversarios add constraint aniversarios_ig_status_chk
      check (ig_status is null or ig_status in ('ativo', 'parado', 'inexistente', 'privado'));
  end if;
end $$;

comment on column aniversarios.ig_status is
  'Última checagem do Instagram: ativo | parado (sem post há mais de 4 meses) | inexistente | privado; null = não checado.';
