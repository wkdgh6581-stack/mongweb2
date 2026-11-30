# 몽웹 홈페이지 디자인 정밀 검수 및 원본 디자인 복원 보고서

작성일: 2026-11-30 · 대상: https://wkdgh6581-stack.github.io/mongweb2/

---

## A. 디자인이 달라진 원인

**근본 원인: 몽웹 v1 이 디자인 기준 사이트와 다른 코드베이스에서 만들어졌습니다.**

| 구분 | 디자인 기준 원본 | 몽웹 v1 이 쓴 소스 (첨부 zip / `하오웹_몽웹`) |
|---|---|---|
| 저장소 | `seyeong1403/haoweb-panasia-preview` | `tjsgh3377-sys/haoweb-fivepro-preview` (zip 안 `.git` 기록) |
| 구조 | 정적 HTML 48장 + `assets/css/main.css`·`sub.css` 2개 | FIVEPro 솔루션 위젯 구조, 페이지당 CSS 41~51개 |
| 폰트 | Pretendard **Variable** (CDN) + Poppins(워드마크) + Space Grotesk(숫자) | Pretendard 정적 파일 + 솔루션 폰트 스택, 루트 절대경로(`/font/…`) — GitHub Pages 하위 경로에서 일부 미로딩 |
| 히어로 | `.subhero--full` 전체 화면(900px) 사진 히어로 | 별도 디자인의 흰 배경 히어로(430px) |

v1 은 zip 소스를 그대로 유지하면서 리브랜딩했기 때문에 "zip 의 디자인"과는 같았지만, 기준 사이트와는 처음부터 달랐습니다. 아래 C 의 실측처럼 서브페이지 H1 이 28px → 79.92px, 섹션 제목 50px → 44px, 헤더 80px → 85px, 히어로 900px → 430px 등 폰트·크기·여백·히어로가 모두 다른 값이었습니다.

**조치(방식 B, 승인받아 진행)**: 기준 원본 저장소를 그대로 복제하고, 최초 요청에서 지정한 몽웹 변경사항만 텍스트·이미지·링크 단위로 다시 적용했습니다. 원본의 HTML 구조·클래스·인라인 스타일·CSS·JS·폰트 로딩은 바꾸지 않았습니다.

### 원본 코드에 손댄 범위 (전부)
1. `main.css :root` 브랜드 변수 4개 값: `--brand #e83817→#0000FA`(로고 심볼 실측), `--brand-hover`, `--brand-tint`, `--brand-tint2`
2. 하드코딩된 같은 브랜드 계열 색: 레드 계열 6개, 단색 먹색 `#17150f`(웜 블랙, 글자·버튼·바) → `#0b1026`(딥 네이비, 같은 명도대), 밝은 서브 히어로 그라데이션(`subhero--grad`) 웜 → 쿨 톤, 아이콘 SVG·data URI 의 `#E83817`. **사진 위 스크림·내비 띠 등 반투명 오버레이 `rgba(23,21,15,…)` 는 원본 그대로** 두어 사진 분위기를 유지
3. 로고 2종·파비콘·OG 이미지 파일 교체 (CSS 의 로고 높이 30px 그대로)
4. 새 파일 3개: `assets/css/mongweb.css`(아래 5개 규칙만), `assets/js/mongweb-config.js`(운영 정보 설정값), `assets/js/mongweb.js`(설정값 표시·문의 폼 미전송 안내)
   - 푸터 사업자 정보 자리표시 span 이 원본 `.ftList li *{display:block}` 에 걸리지 않게 하는 규칙 1개 (원본과 같은 한 줄 표시용)
   - 어두운 배경 위 블루 텍스트 대비 보정 3개 (`.invert .pi-no`, `.invert .dgr__badge--warn`, `.navpanel__link` 현재/호버) — 원본 레드는 검정 위에서 읽혔지만 로고 블루는 묻히므로 같은 자리만 `#8f97ff`
   - 운영 정보 미확정 표시·문의 폼 안내 스타일
5. 서브페이지 `<head>` 에 OG 메타·파비콘 링크 추가 (화면 영향 없음)

## B. 페이지별 수정 내역 (39페이지 전체)

재검수: 원본과 수정본을 같은 조건(Chrome, DPR 1, 같은 폰트 파일)에서 **1920·1440·1280·1024·768·430·390·375·360px 9개 해상도**로으로 띄워 페이지마다 약 60개 요소의 `getComputedStyle()` 값과 모든 섹션의 padding·배경색을 비교했습니다. **39페이지 × 9해상도 모두 글꼴·크기·굵기·행간·자간·정렬·여백·섹션 패딩·배경 차이 0건.** 가로 스크롤 발생 0건, 원본에 없는 JS 오류 0건. (예외: 포트폴리오 목록 항목은 콘텐츠를 비웠으므로 없음 / 내비 그리드의 계산된 칸 폭 — 메뉴가 7개로 줄어든 결과이며 선언된 CSS 는 원본과 동일) 남은 차이는 문구 길이에 따른 줄 수·폭(예: "하오웹"→"몽웹" 한 글자 감소)과 아래 '예외'뿐입니다.

| 페이지 | 발견된 디자인 오류 | 원본 기준 | 수정 내용 | 수정 파일 | 재검수 결과 |
|---|---|---|---|---|---|
| about.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/about.html | 히어로 설명, 브랜드 이야기, 메인 카피(밴드), 센터 구성 → 핵심 가치 5개, 회사 정보 | about.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| aeo.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/aeo.html | 브랜드명·공통 헤더/푸터만 | aeo.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| ai-content.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/ai-content.html | 브랜드명·공통 헤더/푸터만 | ai-content.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-after.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-after.html | 브랜드명·공통 헤더/푸터만 | column-after.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-company.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-company.html | 브랜드명·공통 헤더/푸터만 | column-company.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-franchise.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-franchise.html | 브랜드명·공통 헤더/푸터만 | column-franchise.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-hospital.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-hospital.html | 브랜드명·공통 헤더/푸터만 | column-hospital.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-lawyer.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-lawyer.html | 브랜드명·공통 헤더/푸터만 | column-lawyer.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-prepare.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-prepare.html | 촬영 계획 문구 | column-prepare.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-renewal.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-renewal.html | 브랜드명·공통 헤더/푸터만 | column-renewal.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-search.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-search.html | 브랜드명·공통 헤더/푸터만 | column-search.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| column-shop.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/column-shop.html | 사진·영상 촬영 링크 → 콘텐츠 제작 | column-shop.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| columns.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/columns.html | 브랜드명·공통 헤더/푸터만 | columns.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| company.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/company.html | 마케터·상위노출 문구, 해외 바이어(현지 사무실) 블록 삭제, 제작 이후 → 준비할 것·기획할 것, 다국어·촬영 FAQ | company.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| content-operation.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/content-operation.html | 브랜드명·공통 헤더/푸터만 | content-operation.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| content-production.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/content-production.html | 편집디자인·촬영 항목, 고객사 편집물 이미지 교체 | content-production.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| diagnosis.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/diagnosis.html | 브랜드명·공통 헤더/푸터만 | diagnosis.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| faq.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/faq.html | 촬영 FAQ, 촬영 관련 비용·기간 문구 | faq.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| franchise.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/franchise.html | 마케터·상위노출 문구, 촬영 FAQ, 제작 이후 → 준비할 것·기획할 것 | franchise.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| free-proposal.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/free-proposal.html | 해외 시장 소개 옵션 삭제 | free-proposal.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| geo.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/geo.html | 브랜드명·공통 헤더/푸터만 | geo.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| hospital.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/hospital.html | 마케터·상위노출 문구, 촬영 지원 항목, 제작 이후 → 준비할 것·기획할 것 | hospital.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| included.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/included.html | 브랜드명·공통 헤더/푸터만 | included.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| index.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/index.html | 메인 카피·서브카피, 01~09, 핵심 메시지(con1), 서비스 탭 9→7, 제작 프로세스 4단계·고객이 할 일 4가지(hw-after), 고객이 준비할 것(실적 자리), 원스톱 비교(Work 목록 보기 자리), 플랜 촬영 항목 | index.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) · 영문 보조 카피 → 흐르는 문구로, CTA 2개 → 핵심 메시지 섹션 버튼 자리로 재배치(원본 히어로 틀 유지) |
| inquiry.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/inquiry.html | 글로벌 문의 유형 삭제 | inquiry.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| interview.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/interview.html | 포트폴리오 안내 문구 | interview.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| landing.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/landing.html | 광고 소재 제작 문구, 촬영 범위, 광고 집행 FAQ, 제작 이후 블록 | landing.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| lawyer.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/lawyer.html | 마케터·상위노출 문구, 제작 이후 → 준비할 것·기획할 것 | lawyer.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| maintenance.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/maintenance.html | 브랜드명·공통 헤더/푸터만 | maintenance.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| notice.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/notice.html | 연락처 → 설정값 | notice.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| plan.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/plan.html | 촬영 관련 플랜 항목 | plan.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| portfolio.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/portfolio.html | 고객사 23건 카드·목록 비움, 등록 형식 주석 보존 | portfolio.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) · 콘텐츠가 비어 섹션 높이가 짧아짐(요청사항) |
| price-guide.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/price-guide.html | 촬영·그래픽 범위 문구 | price-guide.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| process.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/process.html | 8단계 → 요청서 6단계(같은 프로세스 스파이 컴포넌트), 고객이 할 일 4가지 | process.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) · 단계 수가 줄어 섹션 높이가 짧아짐(요청사항) |
| renewal.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/renewal.html | 상위노출·촬영 범위 문구 | renewal.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| search-ai.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/search-ai.html | 브랜드명·공통 헤더/푸터만 | search-ai.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| seo.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/seo.html | 브랜드명·공통 헤더/푸터만 | seo.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |
| shop.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/shop.html | 마케터·상위노출, 스튜디오 4카드 → 몽웹 기획 범위, 시딩 → 고객 제공 자료, 촬영 비교 → 원스톱 비교, 제작 이후 블록 | shop.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) · 스튜디오 사진 4장 → 원본 사이트의 중립 이미지 |
| website.html | 공통: 원본과 다른 코드베이스(FIVEPro 이식본) 사용 | haoweb-panasia-preview/website.html | 전담 센터·마케터 문구 | website.html | 계산 스타일 일치 (글꼴·크기·굵기·행간·자간·섹션 패딩·배경) |

## C. 디자인 속성 비교표 (실측, 1440px)

값: 글꼴 / 크기 / 굵기 / 행간 / 자간 / 높이 / 페이지 상단 기준 위치(px). 히어로·컨테이너 행은 높이 / 폭 / 위치 / padding-top / padding-bottom.

| 항목 | 하오웹 원본 | 몽웹 수정 전(v1) | 몽웹 수정 후(v2) |
|---|---|---|---|
| index.html · 메인 타이틀 | Pretendard Variable / 60px / 900 / 68px / normal / 136 / 294 | Pretendard / 60px / 700 / 77px / normal / 154 / 266 | Pretendard Variable / 60px / 900 / 68px / normal / 136 / 294 |
| index.html · 메인 서브카피 | Pretendard Variable / 20px / 300 / 26px / normal / 52 / 452 | Pretendard / 20px / 400 / 32px / normal / 160 / 450 | Pretendard Variable / 20px / 300 / 26px / normal / 52 / 452 |
| index.html · 01~09 제목 | Pretendard Variable / 30px / 800 / 37.5px / -0.9px / 75 / 1409 | Pretendard / 30px / 800 / 37.5px / -0.9px / 75 / 2008 | Pretendard Variable / 30px / 800 / 37.5px / -0.9px / 75 / 1455 |
| index.html · 헤더 높이 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 | Pretendard / 12px / 400 / 15.6px / normal / 85 / 0 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 |
| company.html · 히어로 영문 타이틀 | Pretendard Variable / 112.32px / 600 / 117.936px / -2.808px / 118 / 230 | 없음 | Pretendard Variable / 112.32px / 600 / 117.936px / -2.808px / 118 / 230 |
| company.html · 히어로 국문 제목(H1) | Pretendard Variable / 28px / 500 / 33.6px / -1.12px / 34 / 362 | Pretendard / 79.92px / 500 / 89.5104px / -3.83616px / 90 / 290 | Pretendard Variable / 28px / 500 / 33.6px / -1.12px / 34 / 362 |
| company.html · 히어로 설명 | Pretendard Variable / 16px / 400 / 28px / normal / 28 / 432 | Pretendard / 16px / 400 / 20.8px / normal / 21 / 404 | Pretendard Variable / 16px / 400 / 28px / normal / 28 / 432 |
| company.html · 섹션 제목 | Pretendard Variable / 50px / 800 / 65px / normal / 65 / 990 | Pretendard / 44px / 800 / 57.2px / -0.88px / 57 / 1836 | Pretendard Variable / 50px / 800 / 65px / normal / 65 / 990 |
| company.html · 헤더 높이 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 | Pretendard / 12px / 400 / 15.6px / normal / 85 / 0 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 |
| hospital.html · 히어로 국문 제목(H1) | Pretendard Variable / 28px / 500 / 33.6px / -1.12px / 34 / 385 | Pretendard / 79.92px / 500 / 89.5104px / -3.83616px / 90 / 290 | Pretendard Variable / 28px / 500 / 33.6px / -1.12px / 34 / 385 |
| hospital.html · 섹션 제목 | Pretendard Variable / 50px / 800 / 65px / normal / 65 / 990 | Pretendard / 44px / 800 / 57.2px / -0.88px / 57 / 1900 | Pretendard Variable / 50px / 800 / 65px / normal / 65 / 990 |
| hospital.html · 헤더 높이 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 | Pretendard / 12px / 400 / 15.6px / normal / 85 / 0 | Pretendard Variable / 16px / 400 / 23.52px / normal / 80 / 0 |
| index.html · 히어로 영역 | 900 / 1440 / 0 / 194px / 0px | 761 / 1440 / 85 / 0px / 0px | 900 / 1440 / 0 / 194px / 0px |
| index.html · 본문 컨테이너 | 705 / 1271 / 1050 / 0px / 0px | 16 / 1170 / 4191 / 0px / 0px | 705 / 1271 / 1050 / 0px / 0px |
| company.html · 히어로 영역 | 900 / 1440 / 0 / 0px / 0px | 430 / 1440 / 85 / 160px / 90px | 900 / 1440 / 0 / 0px / 0px |
| company.html · 본문 컨테이너 | 2875 / 1271 / 990 / 0px / 0px | 없음 | 2875 / 1271 / 990 / 0px / 0px |
| hospital.html · 히어로 영역 | 900 / 1440 / 0 / 0px / 0px | 430 / 1440 / 85 / 160px / 90px | 900 / 1440 / 0 / 0px / 0px |
| hospital.html · 본문 컨테이너 | 530 / 1271 / 990 / 0px / 0px | 없음 | 530 / 1271 / 990 / 0px / 0px |

전 페이지 비교 결과 원본(JSON)은 해상도별 `_qa/cmp_<폭>.json` (1920·1440·1280·1024·768·430·390·375·360) 에 있습니다.

## D. 비교 스크린샷

`_qa/` 폴더: 페이지별 `페이지명_1920_hero.jpg`, `페이지명_1440_hero.jpg`, `페이지명_390_hero.jpg` (39페이지 × 3해상도) — 왼쪽부터 **하오웹 원본 / 몽웹 수정 전(v1) / 몽웹 수정 후(v2)**, 같은 뷰포트·DPR·스크롤 위치·폰트 로딩 완료 후 캡처.

## E. 미검수 및 예외 항목

**원본과 다르게 유지한 부분 (요청사항에 따른 정상 변경)**
- 대메뉴 9 → 7: 원본 내비는 `1fr auto 1fr` 그리드로 메뉴를 가운데 정렬하므로, 메뉴가 줄면서 시작 위치가 x137 → x299 로 이동(원본 규칙 그대로).
- 로고: 원본 높이 30px 그대로, 몽웹 로고가 가로형이라 폭만 54 → 87px.
- 메인: Work(고객사 포트폴리오) 섹션은 같은 섹션의 '목록 보기' 컴포넌트로 원스톱 비교 5행을 표시. 실적 3칸은 고객이 준비할 것 3칸(숫자 자리에 01~03, 설명은 원본 `.txt3` 클래스).
- 제작 과정 8 → 6단계, 포트폴리오 콘텐츠 비움 → 해당 섹션 높이 감소.
- 메인 카피가 원본 문구보다 짧아 모바일(430px 이하)에서 타이틀이 4줄 → 2줄(글자 크기·굵기·행간은 원본과 동일).
- 회사소개 히어로 설명은 원본과 줄 수가 9개 해상도 모두 같도록 문구 길이를 맞췄습니다("Your dream, crafted into web value. — 가치를 설계하는 홈페이지 제작 전문기업, 몽웹의 일하는 방식을 소개합니다.").
- 서브 히어로 제목 위치가 해상도에 따라 ±3~16px 다르게 측정되는 페이지가 있는데, 같은 페이지를 다시 재면 부호가 바뀌는 값이라 등장 모션(data-anim-hero) 진행 시점 차이로 판단했습니다. 선언·계산 스타일과 히어로 높이는 같습니다.
- 단색 먹색(#17150f)을 쓰던 글자·버튼·진행 바 색이 딥 네이비(#0b1026)로 바뀜(같은 명도대). 사진 오버레이는 원본 색 그대로.

**확인 요청 (재배치한 추가 요소)**
- 메인 히어로의 영문 보조 카피 "Your Dream, Crafted into Web Value." 와 CTA 2개는 원본 히어로에 없던 요소라, 원본 히어로 틀을 지키기 위해 **영문 카피는 히어로 아래 흐르는 문구(flowtxt)로, CTA 2개는 바로 아래 핵심 메시지 섹션의 버튼 자리로** 옮겼습니다. 히어로 안에 두기를 원하시면 알려 주세요.

**실제로 확인하지 못한 부분**
- 작업 환경에서 GSAP·Space Grotesk(CDN)를 불러올 수 없어, 로컬 비교는 원본·수정본 모두 이 둘이 없는 같은 조건에서 했습니다. 대신 배포 후 실제 미리보기 두 곳을 같은 브라우저(1440×900)에서 열어 메인 페이지를 다시 측정했습니다: 로딩된 폰트(Pretendard Variable·Poppins·Space Grotesk)·GSAP 동일, 히어로 높이 900px·타이틀 60px/900/68px·위치 194px·아코디언 시작 1285px·워드마크 Poppins 440px 모두 동일. 핀 고정 구간·스크롤 모션의 체감은 육안 확인을 권장합니다.
- 계산 스타일 비교는 9개 해상도 전부 했지만, 나란히 놓은 스크린샷은 1920·1440·390 만 만들었습니다(1280·1024·768·430·375·360 은 수치 비교와 가로 스크롤 검사만).
- 메인 히어로 타이틀은 GSAP 로 등장하므로, GSAP 가 없는 로컬 캡처에서는 원본·수정본 모두 비어 보입니다(1920 캡처). 실제 브라우저 확인은 1440×900 에서만 했습니다.

**운영 정보 (확인 필요, 임의 작성하지 않음)**
- 상호·대표자·주소·사업자번호·전화·이메일 → `assets/js/mongweb-config.js` 에 입력하면 전 페이지 반영. 비어 있으면 「확인 필요」 표시.
- 문의 폼: 원본에도 전송 기능이 없습니다. `inquiryEndpoint` 를 입력하기 전에는 전송하지 않고 안내 문구만 표시합니다. 하오웹 연락처·전송 목적지는 모두 제거.
- 원본 문구를 유지한 확정 필요 항목: 제작비(250만원·600만원부터), 제작 기간, 기본 유지보수 12개월, 무료서비스 22가지 범위, 플랜 항목(다국어 구성 포함), 관리자·알림톡 등 기능 범위, 계약 조건.
- 외부 추적 설정: 원본에 분석·추적 스크립트 없음(확인). `robots noindex, nofollow` 는 원본 그대로 — 정식 오픈 시 제거 필요.
- 이미지 사용 권한: 원본 사이트의 사진(`assets/img/subhero`, `biz`, `wordmark`, `hero-main.jpg`, `reveal-work.jpg`)을 그대로 쓰고 있습니다. 몽웹에서의 사용 권한 확인이 필요합니다. 고객사 작업물·스튜디오·해외 이미지는 사용하지 않으며 파일도 제외했습니다.

## F. 최종 결과물
- 소스: 이 저장소 루트 (원본 구조 그대로) · 비교 자료: `_qa/`
- 백업: 수정 전 몽웹(v1)은 git 이전 커밋 `0a79b2a` 에 그대로 남아 있습니다.
