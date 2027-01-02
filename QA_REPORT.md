# 몽웹 홈페이지 최종 QA 보고서

- 점검일: 2027-01-02
- 작업 브랜치: `qa/final-review` (백업 태그 `backup/before-final-qa` = 046f9c0)
- 점검 대상: 로컬 미리보기(http://localhost:8081, 저장소 파일 그대로), 비교용으로 실제 사이트(https://wkdgh6581-stack.github.io/mongweb2/)
- 점검 방식: Playwright 로 실제 브라우저에 띄워 끝까지 스크롤한 뒤 화면 기준으로 측정 + 전체 화면 캡처를 눈으로 비교

## 1. 요약

| 항목 | 결과 |
|---|---|
| 점검 페이지 | 34개 (공개 페이지 전체, `price-guide.html` 은 `plan.html` 로 이동하는 안내 페이지라 제외) |
| 점검 해상도 | 14가지 + 경계 폭 6가지 |
| 자동 측정 | 수정 전 476건 · 수정 후 476건 · 경계 폭 204건 |
| 발견된 문제 | 6건 (P0 0 · P1 4 · P2 2) |
| 수정 완료 | 6건 |
| 수정 못 한 문제 | 0건 (사용자 확인 필요 사항은 7번 참고) |
| 수정 후 재점검 | 476건 모두 문제 없음 |

## 2. 점검 환경

- 브라우저: Chrome(설치본, Playwright `channel: chrome`). 실제 사이트 비교도 Chrome.
- Edge 는 설치되어 있으나 Chrome 과 같은 엔진이라 별도 점검하지 않음 → **NOT TESTED**
- Firefox · Safari(WebKit) → **NOT TESTED** (이 컴퓨터에 없음. 실제 아이폰·맥에서 한 번 확인 권장)
- 해상도(가로 px): 320 · 360 · 375 · 390 · 430 · 768 · 820 · 1024 · 1280 · 1366 · 1440 · 1728 · 1920 · 2560
- 경계 폭(배치가 바뀌는 지점 앞뒤): 767 · 769 · 899 · 901 · 1023 · 1025

자동 측정 항목(페이지 × 해상도마다):
가로 스크롤 발생 · 화면 밖으로 나간 요소 · 잘린 글자 · 스크롤 후에도 투명하게 남은 글자 · 좁은 칸에 갇혀 한두 글자씩 세로로 쪼개진 문구 · 깨진 이미지 · 대체 텍스트 없는 이미지 · H1 개수 · 콘솔 오류 · 404 등 실패한 요청

## 3. 점검한 URL (34)

메인 `index.html`
제작 `company.html` `hospital.html` `franchise.html` `shop.html` `lawyer.html` `landing.html` `plan.html`
리뉴얼 `renewal.html` `diagnosis.html`
AI 콘텐츠 `ai-content.html` `search-ai.html` `seo.html` `aeo.html` `geo.html`
몽웹 칼럼 `columns.html` `column-after.html` `column-company.html` `column-franchise.html` `column-hospital.html` `column-lawyer.html` `column-prepare.html` `column-renewal.html` `column-search.html` `column-shop.html`
유지보수 `maintenance.html` `content-operation.html`
고객지원·기타 `inquiry.html` `faq.html` `about.html` `notice.html` `interview.html` `portfolio.html` `privacy.html`

지시서 목록 중 `website.html`(홈페이지 제작센터) · `process.html`(제작 과정) · `included.html` · `free-proposal.html`(무료 홈페이지 제안) · `content-production.html`(홈페이지 콘텐츠 제작)은 이전 요청으로 **삭제된 페이지**라 점검 대상이 아닙니다. 가격 안내 `price-guide.html` 은 `plan.html` 로 이동하는 것만 확인했습니다.

## 4. 발견 및 수정 내역

| # | 우선순위 | 페이지 · 해상도 | 문제 | 원인 | 조치 | 상태 |
|---|---|---|---|---|---|---|
| 1 | P1 | company · hospital · franchise · shop · lawyer / 1024px 이하 | 검색어 예시 문구(“정밀 부품 가공 소량 제작” 등)가 한두 글자씩 세로로 쪼개짐 | `mw2.css` 의 업종 페이지 전용 3열 배치(`.cat-ind .biz-band`)가 모바일 1열 규칙보다 강해서 모바일에서도 3열 유지 | 3열 배치를 1025px 이상에서만 적용 | FIXED |
| 2 | P1 | search-ai / 320 · 360px | 폰 모형 카드가 화면 밖으로 20~40px 넘침 | 폰 모형 폭이 `80vw` 고정이라 카드 안쪽 폭보다 큼 | 폭을 `min(302px, 100%)` 로 | FIXED |
| 3 | P1 | about / 320px | 'Partnership' 띠의 문구가 화면 밖으로 넘침 | 본문 최소 폭 280px 이 띠 안쪽 폭보다 큼 | 최소 폭을 `min(280px, 100%)` 로 | FIXED |
| 4 | P1 | about / 1024px 이상 | 빠르게 스크롤하면 "How We Work" 등 제목이 투명한 채로 남을 수 있음 | 등장 모션이 화면 관찰 이벤트에만 의존 | 지나간 요소는 스크롤 시 반드시 보이게 하는 안전장치 추가(`mw2.js`) | FIXED |
| 5 | P1 | 전체 34페이지 | 회사명·대표·주소·사업자번호·전화·메일 자리에 "확인 필요" 표시(215곳) | 자바스크립트가 불러오기 전 기본 문구가 "확인 필요" | 설정 파일과 같은 실제 값으로 채움(전화·메일 링크 포함) | FIXED (배포 완료, 5a1b72d) |
| 6 | P2 | 전체 | 키보드 Tab 이동 시 포커스 테두리가 보이지 않음 | `main.css` 의 `*{ outline:none !important }` | 키보드 포커스에만 브랜드 색 테두리 표시 | FIXED (배포 완료, 5a1b72d) |

수정 전·후 비교 사진(수정 전 = 실제 사이트, 수정 후 = 로컬): `_qa/screenshots/`

- `company-390-bands-before.jpg` / `-after.jpg` — 1번
- `hospital-390-bands-before.jpg` / `-after.jpg` — 1번
- `search-ai-360-cols-before.jpg` / `-after.jpg` — 2번
- `about-320-partnership-before.jpg` / `-after.jpg` — 3번 (넘침이 수 px 라 사진으로는 차이가 작음. 측정값: 문구 오른쪽 끝 328px → 300px 이내)

## 5. 변경 파일

- `assets/css/mw2.css` — 위 1·2·3·6번 규칙. 모두 해당 클래스에만 적용되도록 범위를 좁혔고 공통 규칙은 건드리지 않음
- `assets/js/mw2.js` — 4번 안전장치. 기존 등장 모션은 그대로이고, 보여야 할 요소가 남아 있을 때만 스크롤을 지켜보다가 다 보이면 스스로 해제
- HTML 34개 — CSS·JS 캐시 버전 번호만 변경(`mw2.css?v=20270102y`, `mw2.js?v=20270102e`)
- (이미 배포됨, 5a1b72d) HTML 35개의 사업자 정보 기본값, `mw2.css` 포커스 규칙

내용 · 가격 · 제공 범위 · 사업자 정보 · 메뉴 활성화 상태(포트폴리오 숨김)는 바꾸지 않았습니다.

## 6. 그 밖의 점검 결과

**링크·구조 (PASS)**
- 내부 링크 · 이미지 · 스크립트 · 페이지 안 앵커: 깨진 것 0
- 페이지마다 title · description 이 모두 다름, H1 은 페이지당 1개
- 헤더 메뉴 · 푸터가 34페이지 모두 같음, 현재 메뉴 표시(aria-current) 정상
- JSON-LD 구조화 데이터 전 페이지 문법 정상
- 검색 제외(noindex): `interview` · `portfolio`(숨김 메뉴) · `privacy`(초안) · `price-guide`(이동 안내) 만. robots.txt 정상, sitemap.xml 31개 주소
- 예전 주황색 브랜드 색 남은 곳 없음

**기능 (PASS)**
- 모바일 메뉴 열고 닫기, FAQ 42개 열림
- 칼럼 목록: 분류 탭(9 → 5건), 검색("병원" → 1건), 결과 없을 때 안내 문구, 카드 높이 일정
- 자바스크립트를 끈 상태(10페이지): 숨겨진 채 남는 글자 없음
- 제작 문의 접수: 실제 고객 데이터·운영 메일로 보내지 않는다는 원칙에 따라 **실제 전송은 하지 않음 → NOT TESTED**. 입력 칸·필수 항목·문의 유형 선택까지만 확인

**명도 대비 (참고)**
- 서브 배너 흰 글자: 가장 밝은 오른쪽 끝 3.78:1 (큰 제목 기준 AA 통과), 가운데 7.6:1
- 메인 '꿈' 그라데이션: 끝 색 3.92:1 (큰 제목 기준 AA 통과), 가운데 5.95:1

**성능 (실험실 측정, 로컬 서버 기준 — 실제 사용자 데이터 아님)**

| | LCP | CLS |
|---|---|---|
| PC (제한 없음), 8페이지 | 0.28 ~ 1.36초 | 0 ~ 0.016 |
| 모바일 (CPU 4배 느리게 + 느린 통신), 8페이지 | 1.60 ~ 2.16초 | 0 |

- 메인 페이지 전송량 약 4MB: 대부분 히어로 오로라 영상. 영상·모션은 핵심 디자인이라 줄이지 않음(7번 참고)

## 7. 사용자 확인이 필요한 사항

1. **서브 배너 한 줄 문구**: 병원 · 프랜차이즈 · 쇼핑몰 · 법률 · 랜딩 배너의 짧은 문구는 제가 기존 설명을 줄여 쓴 것입니다(기업은 지시서 문구). 표현 확인 부탁드립니다.
2. **메인 히어로 영상 용량(약 4MB)**: 느린 모바일에서 첫 화면이 늦을 수 있습니다. 원하시면 모바일용 저용량 영상을 따로 두는 방법이 있습니다.
3. **개인정보처리방침 페이지**: 아직 초안이라 검색 제외로 두었습니다. 내용 확정 후 검색 허용으로 바꾸면 됩니다.
4. **제작 문의 실제 접수**: 운영 중인 관리자 화면에서 테스트 문의 1건을 직접 보내 보시고 관리자 화면에 들어오는지 확인해 주세요.
5. **칼럼 썸네일 DB 설정**: `supabase/migrations/20270102000007_column_thumbnails.sql` 을 Supabase SQL Editor 에서 실행해야 관리자 화면의 썸네일 업로드가 동작합니다.
6. **카페24(mongweb.co.kr)**: GitHub 에 올린 뒤 카페24에도 파일을 다시 올려야 반영됩니다. 삭제한 5개 페이지 파일은 카페24에서 직접 지워 주세요.
7. **Firefox · 아이폰 Safari**: 이 컴퓨터에서 확인하지 못했습니다.

## 8. 페이지별 결과

PASS = 문제 없음 · FIXED = 문제를 고쳤고 재점검 통과 · FAIL = 남은 문제 · NOT TESTED = 점검 못 함

| 페이지 | 결과 | 비고 |
|---|---|---|
| index | PASS | |
| company | FIXED | 1번 |
| hospital | FIXED | 1번 |
| franchise | FIXED | 1번 |
| shop | FIXED | 1번 |
| lawyer | FIXED | 1번 |
| landing | PASS | |
| plan | PASS | |
| renewal | PASS | |
| diagnosis | PASS | |
| ai-content | PASS | |
| search-ai | FIXED | 2번 |
| seo | PASS | |
| aeo | PASS | |
| geo | PASS | |
| columns | PASS | 탭·검색 동작 확인 |
| column-after · column-company · column-franchise · column-hospital · column-lawyer · column-prepare · column-renewal · column-search · column-shop | PASS | 9개 |
| maintenance | PASS | |
| content-operation | PASS | |
| inquiry | PASS (전송 NOT TESTED) | |
| faq | PASS | |
| about | FIXED | 3·4번 |
| notice | PASS | |
| interview | PASS | |
| portfolio | PASS | 메뉴 숨김 유지 |
| privacy | PASS | 초안, 검색 제외 |
| price-guide | PASS | plan 으로 이동 |

5·6번(사업자 정보, 포커스 표시)은 34페이지 전체에 적용되어 이미 배포되었습니다.

## 9. 최종 재점검

- 수정 후 34페이지 × 14해상도 = 476건: 가로 스크롤 · 넘침 · 잘림 · 투명하게 남은 글자 · 세로로 쪼개진 문구 · 깨진 이미지 · 대체 텍스트 · H1 · 콘솔 오류 · 실패한 요청 **모두 0건**
- 경계 폭 6가지 × 34페이지 = 204건: 같은 항목 **모두 0건**
