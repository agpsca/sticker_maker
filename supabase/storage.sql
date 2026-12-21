-- Execute depois de auth.sql, profiles.sql e rate_limits.sql.
-- Endurece a leitura direta da tabela e torna os buckets privados.

begin;

alter table public.stickers enable row level security;

-- Remove políticas antigas para evitar que regras permissivas se somem à regra atual.
do $$
declare
  policy_record record;
begin
  for policy_record in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'stickers'
  loop
    execute format('drop policy %I on public.stickers', policy_record.policyname);
  end loop;
end
$$;

revoke all on table public.stickers from anon, authenticated;
grant select on table public.stickers to anon, authenticated;
grant select, insert, update, delete on table public.stickers to service_role;

create policy stickers_public_read_approved
  on public.stickers
  for select
  to anon, authenticated
  using (status = 'approved');

update storage.buckets
set public = false,
    file_size_limit = 512000,
    allowed_mime_types = array['image/webp']::text[]
where id = 'sticker-images';

update storage.buckets
set public = false,
    file_size_limit = 1048576,
    allowed_mime_types = array['audio/ogg', 'audio/opus']::text[]
where id = 'sticker-sounds';

-- O navegador não acessa as tabelas do Storage. Upload, assinatura e remoção
-- passam apenas pelas Route Handlers autenticadas com service_role.
revoke all on table storage.objects from anon, authenticated;
revoke all on table storage.buckets from anon, authenticated;

grant select, insert, update, delete on table storage.objects to service_role;
grant select on table storage.buckets to service_role;

commit;
