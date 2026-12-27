# 보안 정책

작성: 2026-12-27 · 적용 대상: 몽웹 홈페이지(GitHub Pages) + 관리자(/admin/) + Supabase

## 1. 신뢰 경계

- 브라우저(공개 페이지·관리자 페이지)의 코드와 데이터는 **모두 공개**되어 있다고 가정한다. 저장소도 공개다.
- 권한 판단은 Supabase가 검증한 JWT의 `auth.uid()` 와 DB의 `admin_users` 로만 한다 (RLS·SECURITY DEFINER 함수).
- 관리자 화면에서 JS로 로그인 여부를 확인하는 것은 **화면 표시용**일 뿐 보안 장치가 아니다. 화면을 우회해도 DB가 거절해야 한다.
- 관리자 주소(/admin/)를 숨기는 것은 보안 대책으로 보지 않는다.

## 2. 비밀값 관리

| 값 | 보관 위치 | 저장소 | 채팅 |
|---|---|---|---|
| Supabase Project URL, Publishable(anon) key | `assets/js/supabase-config.js` (공개 OK — RLS 전제) | 커밋 가능 | 가능 |
| Service Role key, DB 비밀번호 | Supabase 내부 / Edge Function 기본 환경변수 | **금지** | **금지** |
| Turnstile Secret, 이메일 API 키, IP 해시 솔트 | Supabase Secrets (`supabase secrets set`) | **금지** | **금지** |
| 관리자 비밀번호 | 관리자 본인만 | **금지** | **금지** |

- `.gitignore`: `.env`, `.env.local`, `.env.production`, `.env.*.local`, `supabase/.temp/`, `supabase/.branches/` (단 `.env.example` 은 커밋).
- 커밋 전 비밀키 패턴 검사(`service_role`, `sb_secret_`, `eyJ` 로 시작하는 긴 토큰 등).

## 3. 인증·권한

- Supabase Auth 이메일+비밀번호. **공개 회원가입 비활성화**(Dashboard → Auth → Sign In / Providers → "Allow new users to sign up" 끄기).
- 관리자 계정: Dashboard에서 사용자 초대 → SQL로 `admin_users` 등록. 화면에서 권한을 부여하는 기능은 만들지 않는다.
- 역할: `owner`(관리자 목록·로그 전체 조회), `admin`(콘텐츠·문의 관리).
- 세션: Supabase 기본(액세스 토큰 1시간, 자동 갱신). 관리자 화면은 30분 무활동 시 자동 로그아웃. 만료·로그아웃 시 화면 데이터 즉시 제거.
- 로그인 실패: Supabase Auth 자체 속도 제한 + 화면에서 5회 실패 시 1분 대기. 실패 사유는 구분하지 않고 같은 문구로 안내.
- 비밀번호 재설정: Supabase 재설정 메일 → `/admin/reset.html`. 비밀번호 정책 최소 10자(Dashboard 설정).
- 권장: owner 계정 MFA(TOTP) 사용.

## 4. 입력값 검증·XSS·SQL Injection

- 검증은 **DB 함수와 CHECK 제약에서 최종 수행**, 브라우저 검증은 안내용.
- 길이 제한: 이름 50, 연락처 20, 이메일 254, 제목 150, 내용 5000, 공지 본문 20000.
- 이메일·전화 형식은 정규식 CHECK. URL 컬럼은 `https://` 또는 사이트 내부 `*.html` 만 허용(`javascript:`·`data:` 차단).
- 화면 출력은 **`textContent` / `setAttribute`** 만 사용. 사용자·관리자 입력을 `innerHTML` 에 넣지 않는다. 공지 본문은 HTML 없이 일반 텍스트로 저장하고 줄바꿈만 문단으로 변환한다 (Sanitizer 라이브러리 불필요).
- SQL은 supabase-js(PostgREST)의 파라미터 방식과 함수 인자로만 전달. 문자열 이어 붙인 동적 SQL 금지.
- 관리자 페이지 CSP(`<meta http-equiv="Content-Security-Policy">`): 스크립트는 자기 사이트·jsDelivr(버전 고정 + SRI)만, 연결은 자기 Supabase 주소만.

## 5. 문의 스팸 방지

- Honeypot 숨김 필드(값이 있으면 조용히 성공 처리 후 폐기).
- 속도 제한: 같은 IP(해시) 10분에 3건, 하루 20건. 같은 내용 해시 24시간 내 중복 차단.
- 폼 표시 후 3초 이내 전송 차단.
- Cloudflare Turnstile: 2단계에서 Edge Function으로 서버 검증 (Secret은 Supabase Secrets).

## 6. 파일 업로드

- 허용: JPG/JPEG/PNG/WebP, 5MB 이하. **버킷 설정(allowed_mime_types, file_size_limit)으로 서버에서 강제**, 화면에서도 사전 검사.
- 화면에서 실제 이미지 디코딩 확인(`createImageBitmap`) 후 업로드. SVG·GIF·HTML 거부.
- 파일명은 `crypto.randomUUID()` 로 새로 생성, 원본 파일명 미사용. 경로는 고정 폴더 접두어만 허용(storage RLS에서 검사).

## 7. 개인정보 보호

- 수집 최소화: 상담 회신에 필요한 항목만. IP는 원문 저장 없이 솔트 해시만(속도 제한 목적).
- 동의: 동의 체크 없으면 DB 함수가 거절, 동의 시각 저장.
- 개인정보처리방침 페이지(`privacy.html`) 신설 — **법적 문구는 초안이며 운영자가 실제 정책에 맞게 확정해야 한다.**
- 보유기간: 기본 접수 후 3년(운영정책 확정 필요), 만료분은 매일 자동 삭제(pg_cron).
- 조회 권한: 관리자만. CSV 내보내기는 관리자만, 내보낼 때마다 admin_logs 기록.
- 로그·콘솔: 개인정보·토큰을 `console.log` 나 admin_logs 에 남기지 않는다.

## 8. 관리자 작업 로그

- 콘텐츠·문의·권한 변경은 DB 트리거로 자동 기록, 로그인/로그아웃/CSV는 함수로 기록.
- 로그 테이블은 UPDATE/DELETE 정책이 없어 관리자도 수정·삭제할 수 없다.
- 저장 금지: 비밀번호, 토큰, API 키, 문의 내용·연락처 값.

## 9. 배포 차단 조건

아래 중 하나라도 실패하면 운영 배포하지 않는다: RLS 비활성 테이블 존재 / 비로그인·비관리자 문의 조회 가능 / 비관리자 콘텐츠 수정 가능 / 비밀키 커밋 / XSS 입력이 스크립트로 실행됨 / 허용되지 않은 파일 업로드 성공.
