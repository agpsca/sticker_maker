-- Executar somente em banco descartável com profiles.sql e signup.sql instalados.
begin;
do $$
declare
  google_id uuid := gen_random_uuid();
  email_id uuid := gen_random_uuid();
  v_name text := 'g_' || left(replace(google_id::text, '-', ''), 16);
begin
  insert into auth.users(id, raw_app_meta_data, raw_user_meta_data)
    values (email_id, '{"provider":"email"}', jsonb_build_object('username', v_name, 'terms_version','2026-12-21')),
           (google_id, '{"provider":"google"}', '{"name":"Nome do Google"}');
  assert not exists(select from public.profiles where user_id = google_id);
  assert not exists(select from public.terms_acceptances where user_id = google_id);
  begin
    perform public.complete_google_signup(google_id, v_name, '2026-12-21');
    raise exception 'nome duplicado aceito';
  exception when unique_violation then null; end;
  assert not exists(select from public.terms_acceptances where user_id = google_id);
  begin
    perform public.complete_google_signup(google_id, v_name || '_', null);
    raise exception 'aceite ausente não foi rejeitado';
  exception when raise_exception then if sqlerrm <> 'invalid terms' then raise; end if; end;
  perform public.complete_google_signup(google_id, v_name || '_', '2026-12-21');
  perform public.complete_google_signup(google_id, v_name, '2026-12-21');
  assert exists(select from public.profiles where user_id = google_id and profiles.username = v_name || '_');
  assert (select count(*) from public.terms_acceptances where user_id = google_id) = 1;
  assert not has_function_privilege('authenticated', 'public.complete_google_signup(uuid,text,text)', 'EXECUTE');
end;
$$;
rollback;
