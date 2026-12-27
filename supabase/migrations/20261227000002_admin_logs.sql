-- =====================================================================
-- 0002 관리자 작업 이력
-- 기록은 트리거(audit_row)와 log_admin_event() 만 할 수 있다.
-- UPDATE/DELETE 권한·정책이 없어 관리자도 로그를 고치거나 지울 수 없다.
-- 값(문의 내용·연락처·비밀번호·토큰)은 저장하지 않고 '바뀐 컬럼 이름'만 남긴다.
-- =====================================================================

create table if not exists public.admin_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references auth.users (id) on delete set null,
  action       text not null check (action in
                 ('login', 'logout', 'create', 'update', 'delete',
                  'status_change', 'export', 'role_change')),
  target_table text check (char_length(target_table) <= 64),
  target_id    text check (char_length(target_id) <= 128),
  summary      jsonb not null default '{}'::jsonb
                 check (pg_column_size(summary) <= 4096),
  created_at   timestamptz not null default now()
);

create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);
create index if not exists admin_logs_actor_idx   on public.admin_logs (actor_id, created_at desc);
create index if not exists admin_logs_target_idx  on public.admin_logs (target_table, target_id);

alter table public.admin_logs enable row level security;

revoke all on public.admin_logs from public, anon, authenticated;
grant select on public.admin_logs to authenticated;

drop policy if exists admin_logs_select on public.admin_logs;
create policy admin_logs_select on public.admin_logs
  for select to authenticated
  using ((select public.is_owner())
         or ((select public.is_admin()) and actor_id = (select auth.uid())));

-- ---------------------------------------------------------------------
-- 공용 감사 트리거
--   TG_ARGV[0] : 대상 행의 식별 컬럼 이름 (기본 'id')
-- ---------------------------------------------------------------------
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key     text := coalesce(tg_argv[0], 'id');
  v_action  text;
  v_target  text;
  v_changed text[];
begin
  if tg_op = 'INSERT' then
    v_action := 'create';
    v_target := to_jsonb(new) ->> v_key;
  elsif tg_op = 'DELETE' then
    v_action := 'delete';
    v_target := to_jsonb(old) ->> v_key;
  else
    v_target := to_jsonb(new) ->> v_key;
    select coalesce(array_agg(n.key order by n.key), '{}')
      into v_changed
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value
       and n.key not in ('updated_at');
    if coalesce(array_length(v_changed, 1), 0) = 0 then
      return new;
    end if;
    v_action := case
      when tg_table_name = 'admin_users' then 'role_change'
      when tg_table_name = 'inquiries' and 'status' = any (v_changed) then 'status_change'
      when 'deleted_at' = any (v_changed) and (to_jsonb(new) ->> 'deleted_at') is not null then 'delete'
      else 'update'
    end;
  end if;

  if tg_table_name = 'admin_users' and tg_op <> 'UPDATE' then
    v_action := 'role_change';
  end if;

  insert into public.admin_logs (actor_id, action, target_table, target_id, summary)
  values (
    (select auth.uid()),
    v_action,
    tg_table_name,
    v_target,
    case when v_changed is null then '{}'::jsonb
         else jsonb_build_object('changed', to_jsonb(v_changed)) end
  );

  return coalesce(new, old);
end;
$$;
revoke all on function public.audit_row() from public, anon, authenticated;

drop trigger if exists trg_admin_users_audit on public.admin_users;
create trigger trg_admin_users_audit
  after insert or update or delete on public.admin_users
  for each row execute function public.audit_row('user_id');

-- ---------------------------------------------------------------------
-- 화면에서 직접 남기는 이벤트 (로그인·로그아웃·CSV 내보내기)
-- ---------------------------------------------------------------------
create or replace function public.log_admin_event(
  p_action       text,
  p_target_table text default null,
  p_detail       jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_action not in ('login', 'logout', 'export') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if p_target_table is not null and char_length(p_target_table) > 64 then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  -- 숫자형 요약(건수 등)만 허용, 개인정보가 섞일 수 있는 문자열 값은 버린다
  insert into public.admin_logs (actor_id, action, target_table, summary)
  values (
    auth.uid(),
    p_action,
    p_target_table,
    coalesce((
      select jsonb_object_agg(e.key, e.value)
        from jsonb_each(coalesce(p_detail, '{}'::jsonb)) e
       where jsonb_typeof(e.value) in ('number', 'boolean')
         and char_length(e.key) <= 40
    ), '{}'::jsonb)
  );
end;
$$;
revoke all on function public.log_admin_event(text, text, jsonb) from public;
grant execute on function public.log_admin_event(text, text, jsonb) to authenticated;
