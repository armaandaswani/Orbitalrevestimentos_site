-- "Enviar projeto à Orbital" (portal do parceiro, dono, 05/12/2026).
-- O arquiteto manda o projeto do cliente pelo portal: a linha guarda o pedido,
-- o código curto do link /p/<codigo> e a lista de arquivos do bucket privado.
-- Só o servidor (service_role) lê e escreve; o site nunca fala com a tabela
-- nem com o bucket pela chave anon. Escrita, NÃO aplicada: o dono aprova à parte.
begin;

create table public.partner_project_requests (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null check (codigo ~ '^[0-9A-Za-z]{12}$'),
  partner_id uuid not null references public.partners on delete cascade,
  client_name text not null,
  client_phone text not null,
  produto text not null check (produto in ('prime','luxury','techstone','nao_sei')),
  ambientes text,
  arquivos jsonb not null default '[]'::jsonb check (jsonb_typeof(arquivos) = 'array'),
  status text not null default 'enviado'
    check (status in ('enviado','em_atendimento','orcamento_enviado','fechado','nao_seguiu')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_project_requests_partner on public.partner_project_requests(partner_id, created_at desc);

alter table public.partner_project_requests enable row level security;
revoke all on public.partner_project_requests from public, anon, authenticated;
grant select, insert, update, delete on public.partner_project_requests to service_role;

-- Bucket privado dos arquivos (PDF e fotos, até 25 MB cada).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('projetos-parceiros', 'projetos-parceiros', false, 26214400,
        array['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict(id) do nothing;
-- Nenhum acesso de cliente: a subida usa URL assinada pelo servidor e a leitura,
-- URL assinada de 10 min na página do admin. A política restritiva protege o
-- bucket mesmo se um dia entrar uma política permissiva global.
create policy projetos_parceiros_private on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'projetos-parceiros') with check (bucket_id <> 'projetos-parceiros');

commit;
