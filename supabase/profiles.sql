begin;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format_check
    check (username ~ '^[a-z0-9_]{3,20}$')
);

create unique index if not exists profiles_username_unique_idx
  on public.profiles (username);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

grant select, insert, update
  on table public.profiles
  to service_role;

comment on table public.profiles is
  'Server-managed public identity for each authenticated application user.';

comment on column public.profiles.username is
  'Unique public username with 3 to 20 lowercase letters, numbers, or underscores.';

commit;

-- Assign a username after creating the Auth user:
-- insert into public.profiles (user_id, username)
-- select id, 'username' from auth.users where email = 'user@example.com'
-- on conflict (user_id) do update
-- set username = excluded.username, updated_at = now();
