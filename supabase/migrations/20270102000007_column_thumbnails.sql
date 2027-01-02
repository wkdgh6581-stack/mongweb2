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
