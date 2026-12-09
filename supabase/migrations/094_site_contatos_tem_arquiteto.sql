-- Migration 094: pré-contato, proprietário com arquiteto? (dono, 08/12/2026)
--
-- O proprietário agora diz se tem arquiteto ou profissional acompanhando
-- ("Sim, tenho" / "Ainda não, estou procurando" / "Não, vou cuidar da obra por
-- conta própria"). É o que decide o caminho da Ste. Entrou no lugar de "O que
-- te trouxe até aqui?" (as colunas espera e espera_detalhe ficam para os
-- envios antigos).
--
-- Até rodar, o site continua gravando: a resposta vai no campo de áreas.
-- Segura para rodar mais de uma vez.

alter table site_contatos add column if not exists tem_arquiteto text;

comment on column site_contatos.tem_arquiteto is 'Proprietário com arquiteto ou profissional, em texto (null para arquiteto e nos envios antes de 08/12/2026).';
