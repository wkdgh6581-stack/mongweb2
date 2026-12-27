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
