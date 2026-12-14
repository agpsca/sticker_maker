begin;

alter table public.stickers
  add column if not exists user_id uuid
  references auth.users(id) on delete set null;

create index if not exists stickers_user_id_idx
  on public.stickers (user_id);

-- Reuse the existing admin_users table when upgrading an installation.
do $$
begin
  if to_regclass('public.user_roles') is null then
    if to_regclass('public.admin_users') is not null then
      alter table public.admin_users rename to user_roles;
    else
      create table public.user_roles (
        user_id uuid not null references auth.users(id) on delete cascade,
        created_at timestamptz not null default now()
      );
    end if;
  end if;
end
$$;

alter table public.user_roles
  add column if not exists role text;

update public.user_roles
set role = 'admin'
where role is null;

alter table public.user_roles
  alter column role set not null;

alter table public.user_roles
  drop constraint if exists admin_users_pkey;

alter table public.user_roles
  drop constraint if exists user_roles_pkey;

alter table public.user_roles
  add constraint user_roles_pkey primary key (user_id, role);

alter table public.user_roles
  drop constraint if exists user_roles_role_check;

alter table public.user_roles
  add constraint user_roles_role_check check (role in ('admin'));

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;

grant select, insert, update, delete
  on table public.stickers
  to service_role;

grant select
  on table public.user_roles
  to service_role;

comment on column public.stickers.user_id is
  'Authenticated Supabase user that owns the sticker.';

comment on table public.user_roles is
  'Server-managed application roles. Direct client access is blocked.';

comment on column public.user_roles.role is
  'Application role assigned to the user. Currently supports admin.';

commit;

-- After creating a user in Authentication > Users, make it an administrator:
-- insert into public.user_roles (user_id, role)
-- select id, 'admin' from auth.users where email = 'your-email@example.com'
-- on conflict (user_id, role) do nothing;
