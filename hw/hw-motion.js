// 몽웹 모션 어휘 ② — 실적 카운트업 (바로웹 이식 확립값: 700ms / 50ms 틱)
// 파이브프로 원본 JS 무수정, 이 파일로만 추가. IntersectionObserver 발동, 1회.
(function () {
  'use strict';
  function animateCount(el) {
    var raw = el.textContent.trim();
    var m = raw.match(/^([\d,\.]+)(.*)$/);
    if (!m) return;
    var target = parseFloat(m[1].replace(/,/g, ''));
    if (!isFinite(target) || target <= 0) return;
    var suffix = m[2] || '';
    var hasComma = m[1].indexOf(',') !== -1;
    var DURATION = 700, TICK = 50;
    var steps = Math.max(1, Math.round(DURATION / TICK));
    var i = 0;
    var timer = setInterval(function () {
      i++;
      var v = Math.round(target * (i / steps));
      if (i >= steps) { v = target; clearInterval(timer); }
      var txt = hasComma ? v.toLocaleString('en-US') : String(v);
      el.textContent = txt + suffix;
    }, TICK);
  }
  function init() {
    var nums = document.querySelectorAll('.main_b1_8 .item_title h4, .main_b1_8 .item_title .widget_froala');
    if (!nums.length) return;
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          io.unobserve(en.target);
          animateCount(en.target);
        }
      });
    }, { threshold: 0.4 });
    nums.forEach(function (el) { io.observe(el); });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

// 홈 Work 섹션(기존 몽웹 mongweb-base 이식, 2026-09-03 세영 지시) —
// main.js 의 initWork / initWorkView / initMarquee 를 그대로 옮겼다.
// · initWork      화면에 들어오면 data-on=true → 카드가 아래에서 떠오른다
// · initWorkView  카드/목록 보기 전환(data-view)
// · initMarquee   목록 hover 시 올라오는 도메인 마퀴 텍스트를 8번 복제해 채운다
(function () {
  'use strict';
  function initWork() {
    var grids = [].slice.call(document.querySelectorAll('[data-work]'));
    if (!grids.length) return;
    var on = function (g) { g.setAttribute('data-on', 'true'); };
    if (!('IntersectionObserver' in window)) { grids.forEach(on); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        on(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: .15 });
    grids.forEach(function (g) { io.observe(g); });
  }
  function initWorkView() {
    [].slice.call(document.querySelectorAll('[data-workview]')).forEach(function (wrap) {
      var btns = [].slice.call(wrap.querySelectorAll('[data-view-btn]'));
      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          wrap.setAttribute('data-view', btn.getAttribute('data-view-btn'));
          btns.forEach(function (o) {
            o.setAttribute('aria-pressed', o === btn ? 'true' : 'false');
          });
        });
      });
    });
  }
  function initMarquee() {
    document.querySelectorAll('[data-marquee]').forEach(function (m) {
      var label = m.dataset.marquee;
      if (!label) return;
      var html = '';
      for (var i = 0; i < 8; i++) html += '<span>' + label + '</span>';
      m.innerHTML = html;
    });
  }
  function init() {
    initWork();
    initWorkView();
    initMarquee();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
