-- Execute este arquivo no SQL Editor depois de auth.sql e profiles.sql.
-- O service role chama a função; clientes anon e authenticated não acessam a tabela.

create table if not exists public.api_rate_limits (
  scope text not null,
  key_hash text not null,
  window_started_at timestamptz not null default clock_timestamp(),
  hit_count integer not null default 1,
  primary key (scope, key_hash),
  constraint api_rate_limits_scope_length check (char_length(scope) between 1 and 64),
  constraint api_rate_limits_key_hash_format check (key_hash ~ '^[0-9a-f]{64}$'),
  constraint api_rate_limits_hit_count_positive check (hit_count > 0)
);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.api_rate_limits to service_role;

create or replace function public.consume_rate_limit(
  p_scope text,
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_row public.api_rate_limits%rowtype;
begin
  if p_scope !~ '^[A-Za-z0-9:_-]{1,64}$'
    or p_key_hash !~ '^[0-9a-f]{64}$'
    or p_limit < 1
    or p_limit > 10000
    or p_window_seconds < 1
    or p_window_seconds > 604800 then
    raise exception 'invalid rate limit policy';
  end if;

  insert into public.api_rate_limits as limits (
    scope,
    key_hash,
    window_started_at,
    hit_count
  ) values (
    p_scope,
    p_key_hash,
    v_now,
    1
  )
  on conflict (scope, key_hash) do update
  set window_started_at = case
        when limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now then v_now
        else limits.window_started_at
      end,
      hit_count = case
        when limits.window_started_at + make_interval(secs => p_window_seconds) <= v_now then 1
        else limits.hit_count + 1
      end
  returning * into v_row;

  if random() < 0.01 then
    delete from public.api_rate_limits
    where window_started_at < v_now - interval '7 days';
  end if;

  return query select
    v_row.hit_count <= p_limit,
    greatest(0, p_limit - v_row.hit_count),
    case
      when v_row.hit_count <= p_limit then 0
      else greatest(
        1,
        ceil(extract(epoch from (
          v_row.window_started_at
          + make_interval(secs => p_window_seconds)
          - v_now
        )))::integer
      )
    end;
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;
