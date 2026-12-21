-- Execute depois de profiles.sql. O trigger cria o perfil dentro da mesma
-- transação que cria auth.users e rejeita usernames ausentes ou inválidos.

begin;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_username text;
begin
  new_username := lower(trim(new.raw_user_meta_data ->> 'username'));
  if new_username is null or new_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'valid username is required';
  end if;

  insert into public.profiles (user_id, username)
  values (new.id, new_username);
  return new;
exception
  when unique_violation then
    raise exception 'username is already in use';
end;
$$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.signup_profile_trigger_installed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from pg_catalog.pg_trigger
    where tgname = 'create_profile_after_signup'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  );
$$;

revoke all on function public.signup_profile_trigger_installed() from public, anon, authenticated;
grant execute on function public.signup_profile_trigger_installed() to service_role;

commit;
