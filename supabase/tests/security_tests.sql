-- =====================================================================
-- 권한·보안 테스트 (Supabase SQL Editor 또는 psql 에서 통째로 실행)
-- 전체가 하나의 트랜잭션이고 마지막에 ROLLBACK 하므로 운영 데이터를 남기지 않는다.
-- 실패하면 'FAIL: ...' 예외로 멈추고, 끝까지 가면 'ALL SECURITY TESTS PASSED' 가 표시된다.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 준비: 테스트용 계정 2개 (관리자 1, 일반 로그인 사용자 1)
-- ---------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'test-admin@example.invalid'),
       ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'test-user@example.invalid');
insert into public.admin_users (user_id, role, display_name)
values ('00000000-0000-4000-8000-0000000000a1', 'admin', 'TEST ADMIN');

insert into public.notices (title, body, is_published) values ('비공개 공지 테스트', '내용', false);
insert into public.notices (title, body, is_published) values ('공개 공지 테스트', '내용', true);

-- 0) 모든 public 테이블에 RLS 가 켜져 있는지
do $$
declare t text;
begin
  select string_agg(c.relname, ', ') into t
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if t is not null then raise exception 'FAIL 0: RLS 꺼진 테이블: %', t; end if;
end $$;

-- =====================================================================
-- 비로그인(anon)
-- =====================================================================
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
set local request.headers = '{"x-forwarded-for":"203.0.113.10"}';

do $$
declare n int;
begin
  -- 1) 문의 조회 차단
  begin
    perform 1 from public.inquiries limit 1;
    raise exception 'FAIL 1: 비로그인 사용자가 문의를 조회함';
  exception when insufficient_privilege then null;
  end;

  -- 2) 문의 직접 저장 차단 (함수 우회 시도)
  begin
    insert into public.inquiries (source, name, phone, privacy_agreed_at, content_hash, retention_until)
    values ('inquiry', 'x', '01000000000', now(), 'x', current_date);
    raise exception 'FAIL 2: 비로그인 사용자가 문의 테이블에 직접 저장함';
  exception when insufficient_privilege then null;
  end;

  -- 3) 콘텐츠 수정 차단
  begin
    update public.notices set title = 'hacked';
    raise exception 'FAIL 3: 비로그인 사용자가 공지를 수정함';
  exception when insufficient_privilege then null;
  end;

  -- 4) 비공개 공지는 보이지 않음
  select count(*) into n from public.notices where title = '비공개 공지 테스트';
  if n <> 0 then raise exception 'FAIL 4: 비공개 공지가 공개 사용자에게 보임'; end if;
  select count(*) into n from public.notices where title = '공개 공지 테스트';
  if n <> 1 then raise exception 'FAIL 4b: 공개 공지가 보이지 않음'; end if;

  -- 5) 관리자 목록·로그 조회 차단
  begin
    perform 1 from public.admin_users limit 1;
    raise exception 'FAIL 5: 비로그인 사용자가 관리자 목록을 조회함';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.admin_logs limit 1;
    raise exception 'FAIL 5b: 비로그인 사용자가 작업 로그를 조회함';
  exception when insufficient_privilege then null;
  end;

  -- 6) 관리자 판별 함수는 false
  if public.is_admin() then raise exception 'FAIL 6: anon 이 관리자로 판별됨'; end if;

  -- 7) 정상 문의 접수
  perform public.submit_inquiry(jsonb_build_object(
    'source', 'inquiry', 'name', '홍길동', 'contact', '010-1234-5678',
    'message', '<script>alert(1)</script> 문의합니다', 'privacy_agreed', true, 'elapsed_ms', 5000));

  -- 8) 입력 검증
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'inquiry', 'name', '홍길동', 'contact', '010-1234-5678', 'privacy_agreed', false, 'elapsed_ms', 5000));
    raise exception 'FAIL 8a: 동의 없이 접수됨';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'inquiry', 'name', '홍길동', 'email', 'not-an-email', 'privacy_agreed', true, 'elapsed_ms', 5000));
    raise exception 'FAIL 8b: 잘못된 이메일이 접수됨';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'inquiry', 'name', repeat('가', 51), 'contact', '010-1234-5678', 'privacy_agreed', true, 'elapsed_ms', 5000));
    raise exception 'FAIL 8c: 길이 초과 이름이 접수됨';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'admin''; drop table public.inquiries; --', 'name', 'x', 'contact', '010-1234-5678',
      'privacy_agreed', true, 'elapsed_ms', 5000));
    raise exception 'FAIL 8d: 허용되지 않은 source 가 접수됨';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'inquiry', 'name', 'x', 'contact', '010-1234-5678', 'privacy_agreed', true, 'elapsed_ms', 500));
    raise exception 'FAIL 8e: 3초 안에 보낸 요청이 접수됨';
  exception when invalid_parameter_value then null;
  end;

  -- 9) 중복 문의 차단
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'inquiry', 'name', '홍길동', 'contact', '010-1234-5678',
      'message', '<script>alert(1)</script> 문의합니다', 'privacy_agreed', true, 'elapsed_ms', 5000));
    raise exception 'FAIL 9: 같은 문의가 중복 접수됨';
  exception when invalid_parameter_value then null;
  end;

  -- 10) 같은 IP 10분 3건 제한 (이미 1건 접수됨 → 2건 더 성공, 4번째 차단)
  perform public.submit_inquiry(jsonb_build_object(
    'source', 'diagnosis', 'company', 'A사', 'contact', 'a@example.com', 'privacy_agreed', true, 'elapsed_ms', 5000));
  perform public.submit_inquiry(jsonb_build_object(
    'source', 'diagnosis', 'company', 'B사', 'contact', 'b@example.com', 'privacy_agreed', true, 'elapsed_ms', 5000));
  begin
    perform public.submit_inquiry(jsonb_build_object(
      'source', 'diagnosis', 'company', 'C사', 'contact', 'c@example.com', 'privacy_agreed', true, 'elapsed_ms', 5000));
    raise exception 'FAIL 10: 속도 제한이 동작하지 않음';
  exception when invalid_parameter_value then null;
  end;

  -- 11) honeypot 은 성공처럼 응답하지만 저장하지 않음 (아래 관리자 블록에서 건수 확인)
  perform public.submit_inquiry(jsonb_build_object(
    'source', 'inquiry', 'name', 'bot', 'contact', 'bot@example.com', 'hp', 'http://spam',
    'privacy_agreed', true, 'elapsed_ms', 5000));

  -- 12) 내부 함수 직접 호출 차단
  begin
    perform public.purge_expired_inquiries();
    raise exception 'FAIL 12: 공개 사용자가 삭제 작업을 실행함';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.log_admin_event('login');
    raise exception 'FAIL 12b: 공개 사용자가 관리자 로그를 남김';
  exception when insufficient_privilege then null;
  end;

  -- 13) 비공개 스키마(솔트) 접근 차단
  begin
    perform 1 from private.app_secrets;
    raise exception 'FAIL 13: 공개 사용자가 내부 비밀값을 조회함';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- =====================================================================
-- 로그인했지만 관리자가 아닌 사용자 (권한 위조 시도 포함)
-- =====================================================================
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated","app_metadata":{"role":"admin"},"user_role":"owner","is_admin":true}';

do $$
declare n int;
begin
  -- 14) 클레임에 'admin' 을 넣어도 관리자가 아님
  if public.is_admin() then raise exception 'FAIL 14: 위조한 클레임으로 관리자 판별됨'; end if;

  -- 15) 문의 0건으로 보임
  select count(*) into n from public.inquiries;
  if n <> 0 then raise exception 'FAIL 15: 일반 사용자가 문의 %건을 조회함', n; end if;

  -- 16) 콘텐츠 수정이 반영되지 않음
  update public.notices set title = 'hacked' where title = '공개 공지 테스트';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 16: 일반 사용자가 공지를 수정함'; end if;
  begin
    insert into public.notices (title, body, is_published) values ('침입', 'x', true);
    raise exception 'FAIL 16b: 일반 사용자가 공지를 등록함';
  exception when insufficient_privilege then null;
  end;

  -- 17) 스스로 관리자 등록 시도
  begin
    insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000000b2', 'owner');
    raise exception 'FAIL 17: 일반 사용자가 스스로 관리자로 등록함';
  exception when insufficient_privilege then null;
  end;

  -- 18) 문의 상태 변경이 반영되지 않음
  update public.inquiries set status = 'done';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 18: 일반 사용자가 문의 상태를 바꿈'; end if;

  -- 19) 이미지 업로드 권한 없음
  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('site-media', 'notices/11111111-1111-4111-8111-111111111111.png', auth.uid());
    raise exception 'FAIL 19: 일반 사용자가 이미지를 업로드함';
  exception when insufficient_privilege or check_violation then null;
  end;
end $$;
reset role;

-- =====================================================================
-- 관리자
-- =====================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';

do $$
declare n int; v_id uuid; v_msg text;
begin
  if not public.is_admin() then raise exception 'FAIL 20: 관리자가 관리자로 판별되지 않음'; end if;

  -- 21) 접수된 문의 3건 (honeypot·실패 건은 저장되지 않음)
  select count(*) into n from public.inquiries;
  if n <> 3 then raise exception 'FAIL 21: 문의 건수가 3이 아님 (%건)', n; end if;

  -- 22) XSS 문자열은 실행 코드가 아니라 글자 그대로 저장됨
  select id, message into v_id, v_msg from public.inquiries where source = 'inquiry';
  if v_msg <> '<script>alert(1)</script> 문의합니다' then raise exception 'FAIL 22: 입력 내용이 변형됨'; end if;

  -- 23) 상태·메모 변경 + 이력 기록
  update public.inquiries set status = 'in_progress', admin_memo = '전화 예정' where id = v_id;
  select count(*) into n from public.inquiry_events where inquiry_id = v_id;
  if n <> 3 then raise exception 'FAIL 23: 처리 이력이 3건이 아님 (%건)', n; end if;
  select count(*) into n from public.admin_logs where target_id = v_id::text and action = 'status_change';
  if n <> 1 then raise exception 'FAIL 23b: 상태 변경 로그가 없음'; end if;

  -- 24) 관리자도 문의 개인정보 컬럼은 수정 불가
  begin
    update public.inquiries set phone = '010-0000-0000' where id = v_id;
    raise exception 'FAIL 24: 관리자가 고객 연락처를 수정함';
  exception when insufficient_privilege then null;
  end;

  -- 25) 관리자도 문의 삭제 불가
  begin
    delete from public.inquiries where id = v_id;
    raise exception 'FAIL 25: 관리자가 문의를 삭제함';
  exception when insufficient_privilege then null;
  end;

  -- 26) 로그 수정·삭제 불가
  begin
    update public.admin_logs set action = 'login';
    raise exception 'FAIL 26: 로그가 수정됨';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.admin_logs;
    raise exception 'FAIL 26b: 로그가 삭제됨';
  exception when insufficient_privilege then null;
  end;

  -- 27) 콘텐츠 등록·수정 가능, javascript: 링크 차단
  insert into public.banners (slot, title, btn1_text, btn1_url) values ('test', '테스트', '버튼', 'inquiry.html');
  begin
    insert into public.banners (slot, title, btn1_text, btn1_url) values ('test', '테스트', '버튼', 'javascript:alert(1)');
    raise exception 'FAIL 27: javascript: 링크가 저장됨';
  exception when check_violation then null;
  end;

  -- 28) 관리자 권한 변경 불가 (화면·API 로는 권한 부여 불가)
  begin
    update public.admin_users set role = 'owner' where user_id = auth.uid();
    raise exception 'FAIL 28: 관리자가 스스로 owner 로 승격함';
  exception when insufficient_privilege then null;
  end;

  -- 29) 업로드 경로 검증 (경로 조작·허용되지 않은 확장자 차단)
  if public.is_valid_media_name('notices/../../etc/passwd.png')
     or public.is_valid_media_name('notices/11111111-1111-4111-8111-111111111111.svg')
     or public.is_valid_media_name('evil/11111111-1111-4111-8111-111111111111.png')
     or not public.is_valid_media_name('notices/11111111-1111-4111-8111-111111111111.webp')
     or not public.is_valid_media_name('columns/11111111-1111-4111-8111-111111111111.jpg')
     or public.is_valid_media_name('columns/../11111111-1111-4111-8111-111111111111.jpg')
     or public.is_valid_media_name('columns/11111111-1111-4111-8111-111111111111.svg') then
    raise exception 'FAIL 29: 업로드 파일명 검증 오류';
  end if;

  -- 30) 로그인 이벤트 기록 (문자열 값은 버려짐)
  perform public.log_admin_event('export', 'inquiries', '{"rows": 3, "email": "leak@example.com"}');
  select count(*) into n from public.admin_logs
   where action = 'export' and summary ? 'rows' and not summary ? 'email';
  if n <> 1 then raise exception 'FAIL 30: 내보내기 로그가 올바르지 않음'; end if;
end $$;
reset role;

-- 31) 보유기간 만료 삭제 (예약 작업 권한으로)
do $$
declare n int;
begin
  update public.inquiries set retention_until = current_date - 1 where source = 'diagnosis';
  n := public.purge_expired_inquiries();
  if n <> 2 then raise exception 'FAIL 31: 만료 문의 삭제 건수 오류 (%건)', n; end if;
end $$;

select 'ALL SECURITY TESTS PASSED' as result;
rollback;
