-- 091 (07/12/2026): dia em que cada pessoa recebeu cada e-mail, para a planilha do dono.
alter table arq_email_envios add column if not exists enviado_em timestamptz;
create index if not exists arq_email_envios_status_idx on arq_email_envios (fila_id, status);
