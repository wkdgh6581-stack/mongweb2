# 개발 계획

작성: 2026-12-27

## 1. 구조

```
[방문자 브라우저]  GitHub Pages 정적 HTML (지금 디자인 그대로)
   │  ① 공개 콘텐츠 읽기 (공개 행만, RLS)      ② 문의 접수 submit_inquiry()
   ▼
[Supabase]  Postgres(RLS·함수·트리거) · Auth · Storage · Edge Function(Turnstile·메일)
   ▲
   │  ③ 로그인한 관리자만 (is_admin() 검증)
[관리자 브라우저]  /admin/ 정적 페이지 (같은 Pages에 배포)
```

- 공개 페이지: 지금 HTML을 기본값으로 두고, `data-cms="banner.title"` 같은 표시가 붙은 요소만 DB 값으로 `textContent` 교체. DB 장애 시 지금 내용이 그대로 보인다.
- 공지·포트폴리오 목록은 DB에서 불러와 그린다. 실패 시 지금의 「등록된 공지가 없습니다」 안내를 유지.
- 추가 라이브러리: `@supabase/supabase-js` v2 하나 (jsDelivr, 버전 고정·SRI).

## 2. 파일 계획

```
admin/            index.html(로그인) · dashboard.html · inquiries.html · inquiry.html
                  home.html · company.html · services.html · portfolio.html · notices.html
                  settings.html · reset.html · assets/admin.css · assets/admin.js · assets/*.js
assets/js/supabase-config.js   공개용 URL·Publishable key
assets/js/cms.js               공개 페이지 콘텐츠 연동 + 문의 전송
privacy.html                   개인정보처리방침 (초안)
supabase/migrations/*.sql      테이블·RLS·함수·Storage 정책
supabase/functions/            submit-inquiry(Turnstile 검증), notify-inquiry(메일)
supabase/tests/                RLS·보안 테스트 SQL
docs/                          분석·설계·배포·사용설명·보안테스트 문서
.gitignore · .env.example
```

## 3. 단계 (각 단계 끝에 동작 확인)

| 단계 | 내용 | 기존 사이트 영향 |
|---|---|---|
| 0 | `.gitignore`, `.env.example`, 백업 태그(`backup/before-admin`) | 없음 |
| 1 | Supabase 프로젝트 연결, 마이그레이션 작성·적용 (테이블·RLS·함수·Storage) | 없음 |
| 2 | 관리자 로그인·세션·권한 확인·비밀번호 재설정·로그아웃 | 없음 (/admin/ 신규) |
| 3 | 대시보드 (문의 수·최근 문의·최근 공지·최근 수정 내역) | 없음 |
| 4 | 문의 관리 (목록·검색·기간·유형 필터·상세·상태·메모·이력·CSV) | 없음 |
| 5 | 문의 폼 3개 연결 (`submit_inquiry`), 라디오 값·honeypot 추가, privacy.html | **있음** — 폼 동작이 바뀜 (디자인 유지) |
| 6 | 콘텐츠 관리 화면 (메인·회사소개·연혁·회사정보·서비스·포트폴리오·공지) + 이미지 업로드 | 없음 |
| 7 | 공개 페이지 데이터 연동 (`cms.js`), 초기 데이터는 지금 HTML 문구를 그대로 DB에 입력 | **있음** — 화면은 같아야 함 |
| 8 | Edge Function: Turnstile 검증, 관리자 메일 알림 | 있음 (폼에 Turnstile 위젯) |
| 9 | 보안 테스트(14개 항목) → `SECURITY_TEST_REPORT.md` | — |
| 10 | PC·모바일 테스트, 문서(README·DEPLOYMENT_GUIDE·ADMIN_MANUAL·백업/복구) | — |
| 11 | 운영 배포 (main 푸시) — 보안 테스트 통과 후, 승인 받고 | 있음 |

## 4. 사용자 결정·준비가 필요한 것

| # | 항목 | 이유 |
|---|---|---|
| 1 | **Supabase 프로젝트 생성** (무료 플랜 가능, 지역 Seoul 권장) | DB가 있어야 구현·테스트 가능 |
| 2 | **DB 작업 방식**: 노트북 터미널에서 `npx supabase login` (브라우저 로그인) → 제가 마이그레이션 적용 / 또는 제가 만든 SQL을 SQL 편집기에 직접 붙여넣기 | 비밀번호·키를 채팅에 쓰지 않기 위해 |
| 3 | 문의 폼 항목: 지금 「연락처 또는 이메일」 한 칸 유지 vs 지시서처럼 연락처·이메일·제목 분리 | 분리하면 폼 모양이 조금 바뀜 |
| 4 | 개인정보 보유기간 (기본안 3년) 과 처리방침 문구 확정 | 법적 문구는 임의 확정 불가 |
| 5 | Turnstile(Cloudflare 계정), 메일 알림 서비스(예: Resend) 사용 여부 | 외부 계정·비밀키 필요 |
| 6 | `_qa*` 스크린샷·내부 보고서를 공개 저장소에서 정리할지 | 공개 주소로 열림 |
| 7 | 운영/개발 환경 분리: Supabase 프로젝트 2개(dev·prod) 사용 여부 | 무료 플랜은 2개까지 |

## 5. 알려진 한계

- GitHub Pages는 응답 헤더를 바꿀 수 없어 CSP는 `<meta>` 로만 적용된다 (일부 지시어 미지원).
- JS로 바꾼 콘텐츠는 검색엔진 반영이 늦을 수 있다. 공개 전환 시 정적 생성(GitHub Actions) 검토.
- Supabase 무료 플랜은 자동 백업(PITR)이 없다 → 주기적 `pg_dump`(supabase db dump) 절차를 문서화한다.
