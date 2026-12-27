-- =====================================================================
-- 0004 고객 문의 (개인정보)
-- 공개 사용자는 테이블에 직접 접근할 수 없다. 접수는 submit_inquiry() 로만.
-- 관리자는 조회와 상태·메모 변경만 가능하다 (삭제 불가, 보유기간 정리 작업만 삭제).
-- =====================================================================

create table if not exists public.inquiries (
  id                uuid primary key default gen_random_uuid(),
  source            text not null check (source in ('inquiry', 'diagnosis', 'free_proposal')),
  inquiry_type      text check (char_length(inquiry_type) <= 50),
  name              text check (char_length(name) <= 50),
  company           text check (char_length(company) <= 100),
  phone             text check (phone ~ '^[0-9+() -]{8,20}$'),
  email             text check (char_length(email) <= 254 and email ~* '^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$'),
  subject           text check (char_length(subject) <= 150),
  message           text check (char_length(message) <= 5000),
  extra             jsonb not null default '{}'::jsonb check (pg_column_size(extra) <= 4096),
  privacy_agreed_at timestamptz not null,
  status            text not null default 'new' check (status in ('new', 'checked', 'in_progress', 'done')),
  admin_memo        text check (char_length(admin_memo) <= 5000),
  ip_hash           text,
  content_hash      text not null,
  retention_until   date not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint inquiries_contact_required check (phone is not null or email is not null),
  constraint inquiries_who_required     check (name is not null or company is not null)
);

create index if not exists inquiries_status_idx    on public.inquiries (status, created_at desc) where deleted_at is null;
create index if not exists inquiries_created_idx   on public.inquiries (created_at desc);
create index if not exists inquiries_source_idx    on public.inquiries (source, created_at desc);
create index if not exists inquiries_dup_idx       on public.inquiries (content_hash, created_at);
create index if not exists inquiries_ip_idx        on public.inquiries (ip_hash, created_at);
create index if not exists inquiries_retention_idx on public.inquiries (retention_until);

drop trigger if exists trg_inquiries_updated on public.inquiries;
create trigger trg_inquiries_updated
  before update on public.inquiries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_inquiries_audit on public.inquiries;
create trigger trg_inquiries_audit
  after update on public.inquiries
  for each row execute function public.audit_row('id');

alter table public.inquiries enable row level security;

revoke all on public.inquiries from public, anon, authenticated;
grant select on public.inquiries to authenticated;
-- 관리자가 바꿀 수 있는 컬럼은 상태와 메모뿐
grant update (status, admin_memo) on public.inquiries to authenticated;

drop policy if exists inquiries_admin_select on public.inquiries;
create policy inquiries_admin_select on public.inquiries
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists inquiries_admin_update on public.inquiries;
create policy inquiries_admin_update on public.inquiries
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- 처리 이력 (상태 변경·메모 수정). 메모 내용은 남기지 않는다.
-- ---------------------------------------------------------------------
create table if not exists public.inquiry_events (
  id          bigint generated always as identity primary key,
  inquiry_id  uuid not null references public.inquiries (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  event       text not null check (event in ('received', 'status_changed', 'memo_updated')),
  from_status text,
  to_status   text,
  created_at  timestamptz not null default now()
);
create index if not exists inquiry_events_parent_idx on public.inquiry_events (inquiry_id, created_at);

alter table public.inquiry_events enable row level security;
revoke all on public.inquiry_events from public, anon, authenticated;
grant select on public.inquiry_events to authenticated;

drop policy if exists inquiry_events_admin_select on public.inquiry_events;
create policy inquiry_events_admin_select on public.inquiry_events
  for select to authenticated
  using ((select public.is_admin()));

create or replace function public.track_inquiry_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.inquiry_events (inquiry_id, actor_id, event, to_status)
    values (new.id, null, 'received', new.status);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.inquiry_events (inquiry_id, actor_id, event, from_status, to_status)
    values (new.id, (select auth.uid()), 'status_changed', old.status, new.status);
  end if;
  if new.admin_memo is distinct from old.admin_memo then
    insert into public.inquiry_events (inquiry_id, actor_id, event)
    values (new.id, (select auth.uid()), 'memo_updated');
  end if;
  return new;
end;
$$;
revoke all on function public.track_inquiry_events() from public, anon, authenticated;

drop trigger if exists trg_inquiries_events on public.inquiries;
create trigger trg_inquiries_events
  after insert or update on public.inquiries
  for each row execute function public.track_inquiry_events();

-- ---------------------------------------------------------------------
-- 문의 접수 (공개 사용자가 호출하는 유일한 쓰기 통로)
--   검증·honeypot·속도 제한·중복 차단·허용 항목만 저장
--   실패하면 아래 코드 중 하나를 메시지로 돌려준다:
--     invalid_input, privacy_required, too_fast, rate_limited, duplicate, busy
-- ---------------------------------------------------------------------
create or replace function public.submit_inquiry(payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_source   text := payload ->> 'source';
  v_type     text := nullif(btrim(coalesce(payload ->> 'inquiry_type', '')), '');
  v_name     text := nullif(btrim(coalesce(payload ->> 'name', '')), '');
  v_company  text := nullif(btrim(coalesce(payload ->> 'company', '')), '');
  v_phone    text := nullif(btrim(coalesce(payload ->> 'phone', '')), '');
  v_email    text := nullif(lower(btrim(coalesce(payload ->> 'email', ''))), '');
  v_contact  text := nullif(btrim(coalesce(payload ->> 'contact', '')), '');
  v_subject  text := nullif(btrim(coalesce(payload ->> 'subject', '')), '');
  v_message  text := nullif(btrim(coalesce(payload ->> 'message', '')), '');
  v_extra    jsonb := '{}'::jsonb;
  v_goals    jsonb;
  v_ip       text;
  v_ip_hash  text;
  v_hash     text;
  v_years    integer;
  v_headers  json;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' or pg_column_size(payload) > 20000 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  -- 1) honeypot: 사람에게는 보이지 않는 칸에 값이 있으면 저장하지 않고 성공처럼 응답
  if coalesce(payload ->> 'hp', '') <> '' then
    return jsonb_build_object('ok', true);
  end if;

  -- 2) 폼을 연 뒤 3초 안에 보낸 요청 차단
  if coalesce((payload ->> 'elapsed_ms')::bigint, 0) < 3000 then
    raise exception 'too_fast' using errcode = '22023';
  end if;

  -- 3) 동의 필수
  if coalesce((payload ->> 'privacy_agreed')::boolean, false) is not true then
    raise exception 'privacy_required' using errcode = '22023';
  end if;

  -- 4) '연락처 또는 이메일' 한 칸으로 받은 값 나누기
  if v_contact is not null and v_phone is null and v_email is null then
    if position('@' in v_contact) > 0 then
      v_email := lower(v_contact);
    else
      v_phone := v_contact;
    end if;
  end if;

  -- 5) 형식·길이 검증
  if v_source is null or v_source not in ('inquiry', 'diagnosis', 'free_proposal')
     or (v_name is null and v_company is null)
     or (v_phone is null and v_email is null)
     or char_length(coalesce(v_type, '')) > 50
     or char_length(coalesce(v_name, '')) > 50
     or char_length(coalesce(v_company, '')) > 100
     or char_length(coalesce(v_subject, '')) > 150
     or char_length(coalesce(v_message, '')) > 5000
     or (v_phone is not null and (v_phone !~ '^[0-9+() -]{8,20}$'
                                  or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 8))
     or (v_email is not null and (char_length(v_email) > 254
                                  or v_email !~* '^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$'))
  then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  -- 6) 폼별 추가 항목은 정해진 키만 저장
  if nullif(btrim(coalesce(payload -> 'extra' ->> 'industry', '')), '') is not null then
    v_extra := v_extra || jsonb_build_object('industry', left(btrim(payload -> 'extra' ->> 'industry'), 60));
  end if;
  if nullif(btrim(coalesce(payload -> 'extra' ->> 'site', '')), '') is not null then
    if char_length(payload -> 'extra' ->> 'site') > 300 then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    v_extra := v_extra || jsonb_build_object('site', btrim(payload -> 'extra' ->> 'site'));
  end if;
  if jsonb_typeof(payload -> 'extra' -> 'goals') = 'array' then
    select coalesce(jsonb_agg(left(g, 50)), '[]'::jsonb)
      into v_goals
      from (select jsonb_array_elements_text(payload -> 'extra' -> 'goals') as g limit 10) s
     where btrim(g) <> '';
    v_extra := v_extra || jsonb_build_object('goals', v_goals);
  end if;

  -- 7) 요청 IP → 솔트 해시 (원문 IP 는 저장하지 않음)
  v_headers := nullif(current_setting('request.headers', true), '')::json;
  v_ip := btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'x-real-ip', ''), ',', 1));
  if v_ip <> '' then
    select encode(extensions.digest(s.value || '|' || v_ip, 'sha256'), 'hex')
      into v_ip_hash
      from private.app_secrets s
     where s.key = 'inquiry_ip_salt';
  end if;

  -- 8) 속도 제한: 같은 IP 10분 3건 / 하루 20건, 전체 1분 30건
  if v_ip_hash is not null then
    if (select count(*) from public.inquiries i
         where i.ip_hash = v_ip_hash and i.created_at > now() - interval '10 minutes') >= 3
       or (select count(*) from public.inquiries i
         where i.ip_hash = v_ip_hash and i.created_at > now() - interval '1 day') >= 20 then
      raise exception 'rate_limited' using errcode = '22023';
    end if;
  end if;
  if (select count(*) from public.inquiries i where i.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'busy' using errcode = '22023';
  end if;

  -- 9) 같은 내용 24시간 내 중복 차단
  v_hash := encode(extensions.digest(
              concat_ws('|', v_source, lower(coalesce(v_name, '')), lower(coalesce(v_company, '')),
                        coalesce(v_phone, ''), coalesce(v_email, ''), coalesce(v_message, '')),
              'sha256'), 'hex');
  if exists (select 1 from public.inquiries i
              where i.content_hash = v_hash and i.created_at > now() - interval '24 hours') then
    raise exception 'duplicate' using errcode = '22023';
  end if;

  -- 10) 보유기간 (site_settings.privacy → retention_years, 기본 3년)
  select coalesce((s.value ->> 'retention_years')::integer, 3)
    into v_years
    from public.site_settings s
   where s.key = 'privacy';
  v_years := least(greatest(coalesce(v_years, 3), 1), 10);

  insert into public.inquiries
    (source, inquiry_type, name, company, phone, email, subject, message, extra,
     privacy_agreed_at, ip_hash, content_hash, retention_until)
  values
    (v_source, v_type, v_name, v_company, v_phone, v_email, v_subject, v_message, v_extra,
     now(), v_ip_hash, v_hash, (current_date + make_interval(years => v_years))::date);

  return jsonb_build_object('ok', true);
exception
  when invalid_text_representation then
    raise exception 'invalid_input' using errcode = '22023';
end;
$$;

revoke all on function public.submit_inquiry(jsonb) from public;
grant execute on function public.submit_inquiry(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 대시보드 집계 (관리자만)
-- ---------------------------------------------------------------------
create or replace function public.inquiry_stats()
returns table (total bigint, new_count bigint, checked bigint, in_progress bigint, done bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return query
    select count(*),
           count(*) filter (where i.status = 'new'),
           count(*) filter (where i.status = 'checked'),
           count(*) filter (where i.status = 'in_progress'),
           count(*) filter (where i.status = 'done')
      from public.inquiries i
     where i.deleted_at is null;
end;
$$;
revoke all on function public.inquiry_stats() from public;
grant execute on function public.inquiry_stats() to authenticated;

-- ---------------------------------------------------------------------
-- 보유기간이 지난 문의 삭제 (예약 작업 전용, API 호출 불가)
-- ---------------------------------------------------------------------
create or replace function public.purge_expired_inquiries()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.inquiries where retention_until < current_date;
  get diagnostics n = row_count;
  insert into public.admin_logs (actor_id, action, target_table, summary)
  values (null, 'delete', 'inquiries', jsonb_build_object('purged', n, 'reason', 'retention'));
  return n;
end;
$$;
revoke all on function public.purge_expired_inquiries() from public, anon, authenticated;
