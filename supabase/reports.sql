-- Execute depois de auth.sql, profiles.sql, storage.sql e rate_limits.sql.
-- Denúncias e resoluções são acessadas apenas pelo backend com service_role.

begin;

create table if not exists public.sticker_reports (
  id uuid primary key default gen_random_uuid(),
  sticker_id uuid not null references public.stickers(id) on delete cascade,
  reporter_user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'open',
  moderator_note text,
  resolved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz,
  constraint sticker_reports_reason_check
    check (reason in ('nsfw', 'spam', 'violence', 'hate', 'copyright', 'privacy', 'other')),
  constraint sticker_reports_details_length_check
    check (details is null or char_length(details) between 1 and 500),
  constraint sticker_reports_status_check
    check (status in ('open', 'dismissed', 'actioned')),
  constraint sticker_reports_moderator_note_length_check
    check (moderator_note is null or char_length(moderator_note) between 1 and 500),
  constraint sticker_reports_resolution_check
    check (
      (status = 'open' and resolved_at is null and resolved_by is null and moderator_note is null)
      or (status in ('dismissed', 'actioned') and resolved_at is not null)
    )
);

create unique index if not exists sticker_reports_one_open_per_reporter_idx
  on public.sticker_reports (reporter_user_id, sticker_id)
  where status = 'open';

create index if not exists sticker_reports_open_created_at_idx
  on public.sticker_reports (created_at asc)
  where status = 'open';

create index if not exists sticker_reports_sticker_status_idx
  on public.sticker_reports (sticker_id, status);

create or replace function public.touch_sticker_report_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function public.touch_sticker_report_updated_at() from public, anon, authenticated;
grant execute on function public.touch_sticker_report_updated_at() to service_role;

drop trigger if exists touch_sticker_report_updated_at on public.sticker_reports;
create trigger touch_sticker_report_updated_at
  before update on public.sticker_reports
  for each row execute function public.touch_sticker_report_updated_at();

create or replace function public.create_sticker_report(
  p_reporter_user_id uuid,
  p_sticker_id uuid,
  p_reason text,
  p_details text
)
returns table (report_id uuid, outcome text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_report_id uuid;
begin
  if p_reporter_user_id is null
    or p_sticker_id is null
    or p_reason is null
    or p_reason not in ('nsfw', 'spam', 'violence', 'hate', 'copyright', 'privacy', 'other')
    or (p_details is not null and char_length(p_details) not between 1 and 500) then
    raise exception 'invalid sticker report';
  end if;

  begin
    insert into public.sticker_reports (sticker_id, reporter_user_id, reason, details)
    select stickers.id, p_reporter_user_id, p_reason, p_details
    from public.stickers as stickers
    where stickers.id = p_sticker_id
      and stickers.status = 'approved'
      and stickers.user_id is distinct from p_reporter_user_id
    returning id into v_report_id;
  exception
    when unique_violation then
      return query select null::uuid, 'duplicate'::text;
      return;
  end;

  if v_report_id is null then
    return query select null::uuid, 'unavailable'::text;
    return;
  end if;

  return query select v_report_id, 'created'::text;
end;
$$;

alter table public.sticker_reports enable row level security;
revoke all on table public.sticker_reports from public, anon, authenticated;
grant select, insert, update, delete on table public.sticker_reports to service_role;

revoke all on function public.create_sticker_report(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_sticker_report(uuid, uuid, text, text)
  to service_role;

comment on table public.sticker_reports is
  'Server-managed reports for approved stickers. Reports do not change sticker visibility.';

comment on column public.sticker_reports.reporter_user_id is
  'Private reporter identifier. Never expose it through moderation responses.';

commit;
