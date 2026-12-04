-- 087 (04/12/2026): e-mails devolvidos (bounce permanente) pela Resend.
-- Saem da lista de envio; o webhook troca pelo e-mail alternativo da
-- observação quando há, ou marca "CORRIGIR E-MAIL" para a busca manual.
create table if not exists arq_email_devolvidos (
  email text primary key,
  motivo text,
  ref text,
  trocado_por text,
  created_at timestamptz not null default now()
);
alter table arq_email_devolvidos enable row level security;
