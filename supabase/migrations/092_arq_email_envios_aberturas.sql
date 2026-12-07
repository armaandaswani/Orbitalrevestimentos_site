-- 092 (07/12/2026): quem abriu e quem clicou em cada e-mail aos arquitetos, lido
-- dos logs do Brevo pelo cron e mostrado na planilha do dono.
alter table arq_email_envios add column if not exists aberto_em timestamptz;
alter table arq_email_envios add column if not exists clicou_em timestamptz;
create index if not exists arq_email_envios_resend_id_idx on arq_email_envios (resend_id);
