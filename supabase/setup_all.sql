-- =====================================================================
-- 몽웹 DB 전체 설정 (migrations 0001~0006 을 순서대로 합친 파일)
-- Supabase Dashboard → SQL Editor 에 통째로 붙여넣고 Run.
-- 여러 번 실행해도 안전합니다. 원본은 supabase/migrations/ 입니다.
-- =====================================================================


-- ▼▼▼ migrations\20261227000001_base_admin.sql ▼▼▼
-- =====================================================================
-- 0001 기본 구조 · 관리자 권한
-- 관리자 판별은 이 파일의 is_admin()/is_owner() 하나로 통일한다.
-- 두 함수는 Supabase 가 서명을 검증한 JWT 의 auth.uid() 로만 판단한다.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- 외부(API)에 노출되지 않는 내부 전용 스키마
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  key   text primary key,
  value text not null
);
revoke all on private.app_secrets from public, anon, authenticated;

-- IP 해시용 솔트(브라우저에 절대 노출되지 않음)
insert into private.app_secrets (key, value)
values ('inquiry_ip_salt', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 공용 트리거: updated_at 자동 갱신
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 안전한 링크만 허용: https:// 주소, 사이트 내부 *.html(앵커 포함), 빈 값
create or replace function public.is_safe_url(u text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select u is null
      or u = ''
      or u ~* '^https://[a-z0-9.-]+(:[0-9]+)?(/[^\s<>"]*)?$'
      or u ~* '^[a-z0-9_-]+\.html(#[a-z0-9_-]*)?$';
$$;

-- ---------------------------------------------------------------------
-- 관리자 목록
-- 등록·권한 변경은 API 로 불가(정책·권한 없음). Supabase Dashboard SQL 편집기에서만 한다.
-- ---------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  role         text not null default 'admin' check (role in ('owner', 'admin')),
  display_name text check (char_length(display_name) <= 50),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists trg_admin_users_updated on public.admin_users;
create trigger trg_admin_users_updated
  before update on public.admin_users
  for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;

revoke all on public.admin_users from public, anon, authenticated;
grant select on public.admin_users to authenticated;

-- ---------------------------------------------------------------------
-- 권한 판별 함수
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users a
    where a.user_id = (select auth.uid())
      and a.is_active
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users a
    where a.user_id = (select auth.uid())
      and a.is_active
      and a.role = 'owner'
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_owner() from public;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_owner() to anon, authenticated;

-- 관리자 화면이 '내 권한'을 확인할 때 쓰는 함수 (관리자가 아니면 null)
create or replace function public.my_admin_profile()
returns table (role text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.role, a.display_name
  from public.admin_users a
  where a.user_id = (select auth.uid())
    and a.is_active;
$$;
revoke all on function public.my_admin_profile() from public;
grant execute on function public.my_admin_profile() to authenticated;

drop policy if exists admin_users_select on public.admin_users;
create policy admin_users_select on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()));
-- insert / update / delete 정책 없음 → API 로는 누구도 변경할 수 없다.


-- ▼▼▼ migrations\20261227000002_admin_logs.sql ▼▼▼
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


-- ▼▼▼ migrations\20261227000003_content.sql ▼▼▼
-- =====================================================================
-- 0003 홈페이지 콘텐츠 (메인·회사소개·연혁·회사정보·서비스·포트폴리오·공지)
-- 공개(anon) : 공개 상태이고 삭제되지 않은 행만 읽기
-- 관리자     : 전체 읽기·쓰기 (is_admin())
-- 본문은 HTML 없이 일반 텍스트로 저장하고, 화면에서는 textContent 로만 넣는다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 사이트 설정 (회사 정보 등 key-value)
-- ---------------------------------------------------------------------
create table if not exists public.site_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value      jsonb not null default '{}'::jsonb check (pg_column_size(value) <= 16384),
  is_public  boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 메인 배너
-- ---------------------------------------------------------------------
create table if not exists public.banners (
  id           uuid primary key default gen_random_uuid(),
  slot         text not null check (slot ~ '^[a-z][a-z0-9_]{1,40}$'),
  label        text check (char_length(label) <= 80),
  title        text not null check (char_length(title) between 1 and 120),
  subtitle     text check (char_length(subtitle) <= 400),
  image_path   text check (char_length(image_path) <= 300),
  image_alt    text check (char_length(image_alt) <= 120),
  btn1_text    text check (char_length(btn1_text) <= 40),
  btn1_url     text check (char_length(btn1_url) <= 300 and public.is_safe_url(btn1_url)),
  btn2_text    text check (char_length(btn2_text) <= 40),
  btn2_url     text check (char_length(btn2_url) <= 300 and public.is_safe_url(btn2_url)),
  sort_order   integer not null default 0,
  is_published boolean not null default true,
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists banners_slot_idx on public.banners (slot, sort_order) where deleted_at is null;

-- ---------------------------------------------------------------------
-- 회사소개 블록 · 연혁
-- ---------------------------------------------------------------------
create table if not exists public.company_contents (
  id           uuid primary key default gen_random_uuid(),
  section      text not null unique check (section ~ '^[a-z][a-z0-9_]{1,40}$'),
  title        text check (char_length(title) <= 150),
  body         text check (char_length(body) <= 10000),
  image_path   text check (char_length(image_path) <= 300),
  image_alt    text check (char_length(image_alt) <= 120),
  is_published boolean not null default true,
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create table if not exists public.company_history (
  id           uuid primary key default gen_random_uuid(),
  year_label   text not null check (char_length(year_label) between 1 and 30),
  title        text not null check (char_length(title) between 1 and 100),
  description  text check (char_length(description) <= 1000),
  sort_order   integer not null default 0,
  is_published boolean not null default true,
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists company_history_order_idx on public.company_history (sort_order) where deleted_at is null;

-- ---------------------------------------------------------------------
-- 서비스
-- ---------------------------------------------------------------------
create table if not exists public.services (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  title        text not null check (char_length(title) between 1 and 100),
  summary      text check (char_length(summary) <= 300),
  description  text check (char_length(description) <= 5000),
  image_path   text check (char_length(image_path) <= 300),
  image_alt    text check (char_length(image_alt) <= 120),
  page_url     text check (char_length(page_url) <= 300 and public.is_safe_url(page_url)),
  sort_order   integer not null default 0,
  is_published boolean not null default true,
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists services_order_idx on public.services (is_published, sort_order) where deleted_at is null;

-- ---------------------------------------------------------------------
-- 포트폴리오
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (char_length(name) between 1 and 40),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 40),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portfolios (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title          text not null check (char_length(title) between 1 and 120),
  category_id    uuid references public.categories (id) on delete restrict,
  client_name    text check (char_length(client_name) <= 100),
  summary        text check (char_length(summary) <= 300),
  description    text check (char_length(description) <= 10000),
  site_url       text check (char_length(site_url) <= 300 and public.is_safe_url(site_url)),
  thumbnail_path text check (char_length(thumbnail_path) <= 300),
  project_date   date,
  sort_order     integer not null default 0,
  is_published   boolean not null default false,
  updated_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists portfolios_list_idx on public.portfolios (is_published, sort_order, project_date desc) where deleted_at is null;
create index if not exists portfolios_category_idx on public.portfolios (category_id);

create table if not exists public.portfolio_images (
  id           uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios (id) on delete cascade,
  image_path   text not null check (char_length(image_path) <= 300),
  alt          text check (char_length(alt) <= 120),
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (portfolio_id, image_path)
);
create index if not exists portfolio_images_parent_idx on public.portfolio_images (portfolio_id, sort_order);

-- ---------------------------------------------------------------------
-- 공지사항
-- ---------------------------------------------------------------------
create table if not exists public.notices (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 150),
  body         text not null default '' check (char_length(body) <= 20000),
  image_path   text check (char_length(image_path) <= 300),
  image_alt    text check (char_length(image_alt) <= 120),
  is_pinned    boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz not null default now(),
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists notices_list_idx on public.notices (is_published, is_pinned desc, published_at desc) where deleted_at is null;

-- =====================================================================
-- 공통 트리거·권한·RLS
-- =====================================================================

-- 관리자가 저장하면 updated_by 를 서버에서 채운다 (클라이언트 값 무시)
create or replace function public.stamp_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

do $$
declare
  t   text;
  key text;
begin
  foreach t in array array['site_settings', 'banners', 'company_contents', 'company_history',
                           'services', 'categories', 'portfolios', 'portfolio_images', 'notices']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);

    execute format('drop trigger if exists trg_%s_updated on public.%I', t, t);
    execute format('create trigger trg_%s_updated before update on public.%I
                    for each row execute function public.set_updated_at()', t, t);

    key := case when t = 'site_settings' then 'key' else 'id' end;
    execute format('drop trigger if exists trg_%s_audit on public.%I', t, t);
    execute format('create trigger trg_%s_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_row(%L)', t, t, key);

    if t not in ('categories', 'portfolio_images') then
      execute format('drop trigger if exists trg_%s_stamp on public.%I', t, t);
      execute format('create trigger trg_%s_stamp before insert or update on public.%I
                      for each row execute function public.stamp_updated_by()', t, t);
    end if;
  end loop;
end;
$$;

-- 읽기 권한: 공개 사용자도 select 는 가능하되, 아래 RLS 가 공개 행으로 제한한다
grant select on public.banners, public.company_contents, public.company_history,
                public.services, public.categories, public.portfolios,
                public.portfolio_images, public.notices, public.site_settings
  to anon, authenticated;

-- 쓰기 권한: 로그인 사용자에게만 주고, RLS 가 관리자로 제한한다
grant insert, update on public.banners, public.company_contents, public.company_history,
                        public.services, public.categories, public.portfolios,
                        public.portfolio_images, public.notices, public.site_settings
  to authenticated;
-- 실제 삭제는 하위 데이터(연혁 항목·상세 이미지·분류)만. 나머지는 deleted_at 소프트 삭제.
grant delete on public.company_history, public.portfolio_images, public.categories to authenticated;

-- ---- 공개 읽기 정책 ----
drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings for select to anon, authenticated
  using (is_public or (select public.is_admin()));

drop policy if exists banners_read on public.banners;
create policy banners_read on public.banners for select to anon, authenticated
  using ((is_published and deleted_at is null) or (select public.is_admin()));

drop policy if exists company_contents_read on public.company_contents;
create policy company_contents_read on public.company_contents for select to anon, authenticated
  using ((is_published and deleted_at is null) or (select public.is_admin()));

drop policy if exists company_history_read on public.company_history;
create policy company_history_read on public.company_history for select to anon, authenticated
  using ((is_published and deleted_at is null) or (select public.is_admin()));

drop policy if exists services_read on public.services;
create policy services_read on public.services for select to anon, authenticated
  using ((is_published and deleted_at is null) or (select public.is_admin()));

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to anon, authenticated
  using (true);

drop policy if exists portfolios_read on public.portfolios;
create policy portfolios_read on public.portfolios for select to anon, authenticated
  using ((is_published and deleted_at is null) or (select public.is_admin()));

drop policy if exists portfolio_images_read on public.portfolio_images;
create policy portfolio_images_read on public.portfolio_images for select to anon, authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.portfolios p
                where p.id = portfolio_id and p.is_published and p.deleted_at is null)
  );

drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for select to anon, authenticated
  using ((is_published and deleted_at is null and published_at <= now()) or (select public.is_admin()));

-- ---- 관리자 쓰기 정책 ----
do $$
declare
  t text;
begin
  foreach t in array array['site_settings', 'banners', 'company_contents', 'company_history',
                           'services', 'categories', 'portfolios', 'portfolio_images', 'notices']
  loop
    execute format('drop policy if exists %s_admin_insert on public.%I', t, t);
    execute format('create policy %s_admin_insert on public.%I for insert to authenticated
                    with check ((select public.is_admin()))', t, t);
    execute format('drop policy if exists %s_admin_update on public.%I', t, t);
    execute format('create policy %s_admin_update on public.%I for update to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t, t);
  end loop;

  foreach t in array array['company_history', 'portfolio_images', 'categories']
  loop
    execute format('drop policy if exists %s_admin_delete on public.%I', t, t);
    execute format('create policy %s_admin_delete on public.%I for delete to authenticated
                    using ((select public.is_admin()))', t, t);
  end loop;
end;
$$;


-- ▼▼▼ migrations\20261227000004_inquiries.sql ▼▼▼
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


-- ▼▼▼ migrations\20261227000005_storage.sql ▼▼▼
-- =====================================================================
-- 0005 Storage (이미지)
--   site-media    : 홈페이지에 쓰는 공개 이미지. 누구나 파일 주소로 열람, 목록 조회는 관리자만.
--   private-files : 비공개 파일. 관리자만 접근, 서명 URL 로만 열람.
-- 형식·크기는 버킷 설정으로 서버에서 강제한다 (JPG/PNG/WebP, 5MB).
-- 파일 이름은 '폴더/uuid.확장자' 형식만 허용한다 (원본 파일명·경로 조작 차단).
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('site-media',    'site-media',    true,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('private-files', 'private-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_valid_media_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name ~ '^(banners|company|services|portfolios|notices)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$';
$$;
grant execute on function public.is_valid_media_name(text) to authenticated;

-- 관리자: 목록 조회
drop policy if exists media_admin_select on storage.objects;
create policy media_admin_select on storage.objects
  for select to authenticated
  using (bucket_id in ('site-media', 'private-files') and (select public.is_admin()));

-- 관리자: 업로드 (정해진 폴더·이름 형식만)
drop policy if exists media_admin_insert on storage.objects;
create policy media_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('site-media', 'private-files')
    and (select public.is_admin())
    and public.is_valid_media_name(name)
  );

-- 관리자: 삭제 (덮어쓰기 update 는 허용하지 않음 — 새 파일로 올리고 경로를 바꾼다)
drop policy if exists media_admin_delete on storage.objects;
create policy media_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id in ('site-media', 'private-files') and (select public.is_admin()));


-- ▼▼▼ migrations\20261227000006_settings_seed_retention.sql ▼▼▼
-- =====================================================================
-- 0006 기본 설정값 · 보유기간 자동 삭제
-- 회사 정보는 지금 mongweb-config.js 와 같이 비어 있는 상태로 시작한다.
-- (값이 비어 있으면 화면은 지금처럼 「확인 필요」를 표시한다)
-- =====================================================================

insert into public.site_settings (key, value, is_public) values
  ('company', jsonb_build_object(
      'companyName', '', 'ceo', '', 'address', '', 'bizNo', '', 'tel', '', 'email', ''), true),
  ('privacy', jsonb_build_object('retention_years', 3), true),
  ('portfolio', jsonb_build_object('enabled', false), true)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 매일 03:30(KST) 보유기간이 지난 문의 삭제
-- pg_cron 은 Supabase Dashboard → Database → Extensions 에서 켤 수 있다.
-- 켜져 있지 않으면 이 블록은 건너뛰고 안내만 남긴다(나머지 마이그레이션은 정상 적용).
-- ---------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron 을 켤 수 없습니다. Dashboard 에서 켠 뒤 이 파일의 cron.schedule 부분을 다시 실행하세요.';
    return;
  end;

  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-expired-inquiries';
  perform cron.schedule('purge-expired-inquiries', '30 18 * * *',
                        'select public.purge_expired_inquiries()');
end;
$$;

-- ▼▼▼ migrations\20270102000007_column_thumbnails.sql ▼▼▼
-- 칼럼 썸네일 (2027-01-02)
-- 관리자 화면 「칼럼 썸네일」에서 올리는 사진을 site-media 버킷의 columns/ 폴더에 둘 수 있게 한다.
-- · 사진 경로 목록은 site_settings 의 column_thumbs(공개 설정)에 저장한다 — 새 테이블은 만들지 않는다.
-- · 업로드·삭제는 기존 규칙 그대로 관리자만 가능하고, 파일 이름은 「폴더/무작위이름.확장자」 형식만 허용한다.
-- 여러 번 실행해도 안전하다.

create or replace function public.is_valid_media_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name ~ '^(banners|company|services|portfolios|notices|columns)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$';
$$;
grant execute on function public.is_valid_media_name(text) to authenticated;
