-- Execute depois de moderation.sql, antes de publicar a rota de exclusão.
begin;

-- O Storage não participa da transação SQL. Só o worker confirma a remoção física.
create table if not exists public.account_media_cleanup (
  bucket text not null,
  path text not null,
  primary key (bucket, path)
);
alter table public.account_media_cleanup enable row level security;
revoke all on public.account_media_cleanup from public, anon, authenticated;
grant select, delete on public.account_media_cleanup to service_role;

create or replace function public.delete_sticker_account(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Bloqueia novos envios (FK) e serializa esta decisão com a moderação.
  perform 1 from auth.users where id = p_user_id for update;
  if not found then raise exception 'account not found'; end if;
  perform 1 from public.stickers where user_id = p_user_id order by id for update;

  with removed as (
    delete from public.stickers where user_id = p_user_id and status is distinct from 'approved'
    returning image_bucket, image_path, sound_bucket, sound_path
  )
  insert into public.account_media_cleanup (bucket, path)
    select image_bucket, image_path from removed
    union all select sound_bucket, sound_path from removed
    on conflict do nothing;

  update public.stickers set user_id = null, uploader_name = 'Conta excluída'
    where user_id = p_user_id and status = 'approved';
  delete from auth.users where id = p_user_id;
end;
$$;
revoke all on function public.delete_sticker_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_sticker_account(uuid) to service_role;
commit;
