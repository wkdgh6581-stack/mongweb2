# 몽웹(mongweb2) 현재 프로젝트 분석

작성: 2026-12-27 · 기준 커밋: `58929a0` (main)

## 1. 배포 구조

| 항목 | 현재 상태 |
|---|---|
| 저장소 | `wkdgh6581-stack/mongweb2` — **공개(public) 저장소** |
| 배포 | GitHub Pages, `main` 브랜치 루트를 그대로 서비스 (빌드 단계 없음) |
| 주소 | https://wkdgh6581-stack.github.io/mongweb2/ (하위 경로 `/mongweb2/` 아래에서 동작) |
| 서버 | 없음. 정적 HTML·CSS·JS만 존재 → 서버 코드·DB·비밀키를 둘 곳이 없음 |
| 검색 노출 | `robots.txt` 가 `Disallow: /`, 모든 페이지 `noindex, nofollow` → 아직 비공개 운영 단계 |

**의미:** 저장소가 공개이고 Pages가 저장소 전체를 서비스하므로, 커밋하는 모든 파일은 누구나 읽을 수 있다.
비밀키·개인정보·내부 문서는 절대 커밋하지 않는다. 관리자 기능의 보안은 전부 Supabase(DB 권한·RLS·Edge Function)에서 이뤄져야 한다.

## 2. 디렉터리 구조

```
mongweb2/
├─ index.html + 서브 38쪽 (*.html, 루트에 평면 배치)
├─ assets/
│  ├─ css/  main.css(공통) · sub.css(서브) · mongweb.css(브랜드) · mw2.css(2026-12 리뉴얼 디자인 시스템)
│  ├─ js/   nav.js · sub.js · mongweb-config.js · mongweb.js · mw2.js  (사용 중)
│  │        anim.js · main.js · marquee.js · wrows.js  (리뉴얼 후 어느 페이지도 불러오지 않음)
│  └─ img/  15MB (hero-main.jpg, biz/, subhero/, wordmark/, work/, 로고·파비콘)
├─ _qa, _qa_indigo, _qa_orange, _qa_pf, _qa_white   검수 스크린샷 약 450장 (공개 저장소에 포함됨)
├─ MONGWEB_*_보고서.md  과거 작업 보고서 5개
├─ robots.txt, favicon.ico
└─ (없음) .gitignore, package.json, 빌드 설정, 서버 코드
```

## 3. 페이지와 메뉴 (39쪽)

| 메뉴 | 페이지 |
|---|---|
| 메인 | index |
| AI 가시성 홈페이지 제작 | website, company, hospital, franchise, shop, lawyer, landing, content-production, process, plan, price-guide |
| AI 가시성 홈페이지 리뉴얼 | renewal, diagnosis |
| 무료서비스 | included, free-proposal |
| 포트폴리오 (현재 숨김) | portfolio, interview |
| AI 콘텐츠 | ai-content, search-ai, seo, aeo, geo, columns + 칼럼 9쪽(column-*) |
| 유지보수 | maintenance, content-operation |
| 고객지원 | inquiry, faq, notice, about |

- 메뉴는 39쪽 각각의 HTML에 **복사되어 들어 있음** (공통 include 없음). 메뉴를 바꾸려면 39개 파일을 같이 고쳐야 한다.
- 포트폴리오는 `mongweb-config.js` 의 `portfolioEnabled:false` → `html:not(.mw-portfolio-on) [data-mw-portfolio]{display:none}` 로 숨김.
- 회사 정보(상호·대표·주소·사업자번호·전화·이메일)는 전부 비어 있어 화면에 「확인 필요」로 표시됨 (`data-mw="tel"` 등 119곳).

## 4. 디자인·폰트·모션

- 폰트: Pretendard Variable(jsDelivr CDN), Poppins·Space Grotesk(Google Fonts, `main.css` @import). 숫자 서체는 리뉴얼에서 Pretendard 로 대체.
- 디자인 시스템: `mw2.css` 의 토큰(`--mw-ink`, `--mw-night`, `--brand`(인디고 #484c98) 등)과 `.hm-*`(메인), `.mph`(서브 타이틀) 컴포넌트.
- 모션: `mw2.js` — 페이지 유형별 한 번만 재생되는 등장 효과, `prefers-reduced-motion` 지원. 외부 애니메이션 라이브러리 없음.
- 관리자 페이지는 이 토큰(색·폰트·버튼 모양)을 재사용해 같은 브랜드로 만든다.

## 5. 기존 문의 양식 (3개)

| 페이지 | 필드 | 현재 동작 |
|---|---|---|
| inquiry.html | 문의 목적(라디오 4: 신규 제작/리뉴얼/AI 가시성 개선/콘텐츠 제작·운영), 회사명*, 업종*, 담당자 이름*, 연락처 또는 이메일*, 목표, 개인정보 동의* | **미작동** |
| diagnosis.html | 현재 홈페이지 주소*, 회사명*, 연락처 또는 이메일*, 확인하고 싶은 부분 | **미작동** |
| free-proposal.html | 제작 유형(라디오 3), 목표(체크박스 6), 회사명*, 담당자 이름*, 연락처 또는 이메일*, 현재 주소, 사업 내용, 개인정보 동의* | **미작동** |

발견한 문제:
1. 세 폼 모두 `<form data-form novalidate>` 인데, 이를 처리하는 스크립트가 **어디에도 없다**. `mongweb.js` 는 `data-eform` 만 처리한다. → 전송을 누르면 입력값이 주소창(GET 쿼리)에 붙은 채 같은 페이지가 다시 열린다. **개인정보가 주소창·방문 기록·서버 접속 로그에 남을 수 있는 상태.**
2. 라디오·체크박스에 `value` 가 없어 값이 전부 `on` 으로 전송된다 (어떤 항목을 골랐는지 알 수 없음).
3. 「개인정보처리방침에서 확인」 문구는 있으나 **개인정보처리방침 페이지가 없다**.
4. 「연락처 또는 이메일」이 한 칸이라 형식 검증이 어렵다. 지시서의 「이름·연락처·이메일·문의 유형·제목·내용」 구성과 다르다.

## 6. 콘텐츠 관리 대상이 있는 위치

| 관리 메뉴 | 현재 위치 | 비고 |
|---|---|---|
| 메인 화면 | index.html `.hm-hero` (라벨·제목·설명·버튼 2개·배경 이미지) | 정적 HTML |
| 회사소개 | about.html (제목·본문·연혁 타임라인 4단계 `.tstep`·이미지) | 정적 HTML |
| 회사 정보 | mongweb-config.js → `data-mw` 바인딩 119곳 | 이미 한곳에서 관리되는 구조 → DB로 옮기기 쉬움 |
| 서비스 | website.html 등 11쪽 + 메인 서비스 색인 | 페이지마다 고유 구성 |
| 포트폴리오 | portfolio.html — 예시 1건(`work__item`), 메뉴 숨김 상태 | 목록형 → DB 연동에 적합 |
| 공지사항 | notice.html — 「등록된 공지가 없습니다」 빈 목록 | 목록형 → DB 연동에 적합 |

## 7. 외부 의존성

| 종류 | 대상 | 위험 |
|---|---|---|
| CSS @import | jsDelivr(Pretendard), Google Fonts(Poppins, Space Grotesk) | 낮음 (폰트만) |
| JS | 없음 (리뉴얼 때 AOS·GSAP·Swiper 제거) | — |
| 추가 예정 | `@supabase/supabase-js` v2 (버전 고정 + SRI 해시) | 관리자·데이터 연동에 필수 |

## 8. 보안 점검 결과 (현재 코드)

| # | 항목 | 결과 |
|---|---|---|
| 1 | 비밀키·토큰 하드코딩 | 없음 |
| 2 | `.gitignore` | **없음** → `.env` 를 실수로 커밋할 위험 |
| 3 | 폼 개인정보 GET 노출 | **있음** (5절 1번) |
| 4 | innerHTML 로 사용자 입력 삽입 | 없음 (`mongweb.js` 는 textContent 사용) |
| 5 | 인라인 이벤트 핸들러(`onclick=` 등) | 없음 |
| 6 | 외부 링크 `target=_blank` noopener 누락 | 없음 |
| 7 | CSP(Content-Security-Policy) | 없음 — Pages 는 헤더 설정 불가 → 관리자 페이지에 `<meta>` CSP 적용 예정 |
| 8 | 공개 저장소에 내부 자료 | `_qa*` 스크린샷 약 450장, 내부 보고서 5개가 공개 주소로 열림 (민감정보는 확인되지 않음, 정리 여부 결정 필요) |
| 9 | 잘못된 링크 | `href="https://고객사주소"` 2곳 (예시 문구) |

## 9. 제약과 결론

1. **서버가 없다** → 관리자 권한·입력 검증·속도 제한·이메일 발송은 Supabase(Postgres 함수 + RLS + Edge Function)에서 처리한다. 브라우저 코드는 누구나 볼 수 있으므로 보안 판단 근거로 쓰지 않는다.
2. **정적 HTML을 유지**하고, DB 내용은 JS로 덮어쓴다. DB 연결이 실패하면 지금 HTML 내용이 그대로 보인다(장애 시 기본 화면 유지).
3. **검색엔진 한계:** JS로 바꾼 내용은 검색엔진이 늦게 반영하거나 반영하지 않을 수 있다. 현재는 noindex 단계라 영향이 없지만, 공개 전환 시 「관리자 저장 → 정적 HTML 재생성(GitHub Actions)」 방식을 추가 검토한다.
