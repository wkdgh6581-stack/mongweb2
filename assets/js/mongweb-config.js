/*
 * MongWeb 사이트 운영 정보 설정 파일
 * ─────────────────────────────────────────────
 * 상호·대표자·주소·등록번호·전화는 사업자등록증 기준(2026-12-29 반영). 이메일은 2026-12-29 지정.
 * 값을 입력하면 헤더 메가메뉴·푸터·문의 페이지 등 전체 페이지에 자동으로 반영됩니다.
 * 비어 있는 항목은 화면에 「확인 필요」로 표시됩니다.
 */
window.MONGWEB_CONFIG = {
  companyName: '몽크리에이티브', // 상호(사업자등록증 기준)
  ceo: '정장호',        // 대표자명
  address: '대구광역시 달서구 달구벌대로 1657, 5018호(감삼동)', // 사업장 주소
  bizNo: '825-69-00823', // 사업자등록번호
  tel: '070-8098-6993', // 대표 전화번호(문의)
  email: 'jjh931023@naver.com', // 대표 이메일
  // 문의 폼 전송 주소(POST). 비워 두면 폼은 실제로 전송되지 않고 '준비 중' 안내만 표시합니다.
  // 예: Formspree·Google Apps Script·자체 API 등 실제 수신처를 연결한 뒤 입력하세요.
  inquiryEndpoint: '',

  /* ── 포트폴리오 메뉴 노출 설정 ───────────────────────────────
   * false : 포트폴리오 메뉴와 관련 링크를 모든 페이지에서 숨깁니다(현재 상태).
   *         숨기는 곳 — PC 상단 메뉴·메가메뉴(포트폴리오 / 고객 인터뷰), 햄버거 전체 메뉴,
   *         푸터 사이트맵, 메인 '서비스 탭'의 포트폴리오 탭, 본문의 '포트폴리오 보기' 버튼.
   * true  : 위 메뉴와 링크가 원래 순서·위치·디자인 그대로 다시 보입니다.
   *
   * ▶ 다시 켜는 방법: 아래 값을 true 로 바꾸고 저장 → 배포. (HTML 파일은 고칠 필요 없음)
   * ▶ 검색엔진 공개도 함께 하려면 portfolio.html · interview.html 의
   *   <meta name="robots" content="noindex, nofollow" data-mw-portfolio-robots> 를
   *   content="index, follow" 로 바꾸고, sitemap.xml 을 쓰는 경우 두 주소를 추가하세요.
   * ─────────────────────────────────────────────────────── */
  portfolioEnabled: false
};

// 포트폴리오 노출 스위치 — <head> 에서 바로 적용해 화면 깜빡임이 없도록 한다(수정 불필요)
document.documentElement.classList.toggle('mw-portfolio-on', window.MONGWEB_CONFIG.portfolioEnabled === true);
