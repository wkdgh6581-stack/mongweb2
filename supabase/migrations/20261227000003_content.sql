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
