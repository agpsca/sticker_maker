begin;

alter table public.stickers
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;

create index if not exists stickers_user_id_idx
  on public.stickers (user_id);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

comment on column public.stickers.user_id is
  'Authenticated Supabase user that owns the sticker.';

comment on table public.admin_users is
  'Users allowed to moderate every sticker. Managed only by the server and SQL Editor.';

commit;

-- After creating a user in Authentication > Users, make it an administrator:
-- insert into public.admin_users (user_id)
-- select id from auth.users where email = 'your-email@example.com'
-- on conflict (user_id) do nothing;
