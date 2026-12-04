-- ============================================================================
-- 089 — @ do Instagram do parceiro (aplicada em 04/12/2026)
-- ============================================================================
-- O parceiro informa o Instagram ao aceitar o convite ou no cadastro do site
-- (campo sem asterisco: não é obrigatório). Mesma convenção de
-- partner_showrooms.instagram e aniversarios.instagram: só o usuário, sem @,
-- em minúsculas.
-- Idempotente e só acrescenta. O código tolera a coluna ausente: enquanto esta
-- migração não roda, o cadastro funciona e o Instagram só não é guardado.
-- ============================================================================
alter table partners add column if not exists instagram text; -- usuário, sem @

comment on column partners.instagram is 'Usuário do Instagram, sem @ (opcional).';
