-- Execute depois de profiles.sql. O trigger cria o perfil e registra a versão
-- dos termos dentro da mesma transação que cria auth.users.

begin;

create table if not exists public.terms_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version),
  constraint terms_acceptances_version_format check (version ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$')
);

alter table public.terms_acceptances enable row level security;
revoke all on table public.terms_acceptances from public, anon, authenticated;
grant select on table public.terms_acceptances to service_role;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_username text;
  terms_version text;
begin
  new_username := lower(trim(new.raw_user_meta_data ->> 'username'));
  terms_version := trim(new.raw_user_meta_data ->> 'terms_version');

  if new_username is null or new_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'valid username is required';
  end if;
  if terms_version is distinct from '2026-12-21' then
    raise exception 'current terms must be accepted';
  end if;

  insert into public.profiles (user_id, username)
  values (new.id, new_username);

  insert into public.terms_acceptances (user_id, version)
  values (new.id, terms_version);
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
  ) and to_regclass('public.terms_acceptances') is not null;
$$;

revoke all on function public.signup_profile_trigger_installed() from public, anon, authenticated;
grant execute on function public.signup_profile_trigger_installed() to service_role;

commit;
