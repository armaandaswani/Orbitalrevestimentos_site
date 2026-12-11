-- Migration 096: perfil de quem deixa o contato no Visualizador (dono, 11/12/2026)
--
-- No fim do Visualizador, além do nome e do WhatsApp, a pessoa escolhe
-- "Sou proprietário" ou "Sou arquiteto". Valores: 'proprietario' | 'arquiteto'.
--
-- Até rodar, o site continua salvando o render e o contato, só sem o perfil.
-- Segura para rodar mais de uma vez.

alter table visualizador_renders add column if not exists perfil text;

comment on column visualizador_renders.perfil is 'Quem deixou o contato no Visualizador: proprietario ou arquiteto (null antes de 11/12/2026).';
