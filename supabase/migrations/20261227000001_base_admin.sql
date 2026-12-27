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
