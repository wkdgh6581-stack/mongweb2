/* 홈 9탭 사이트맵 — 파나시아 marquee.js(공용 마퀴 엔진) + main.js 비즈니스 탭 블록 이식.
   2026-09-07 홈 정합. 셀렉터만 .hw-sitemap 스코프로 좁혔고 동작·수치는 원문 그대로다.
   마퀴 엔진은 hw/hw-marquee.js 로 분리했다(flowtxt 와 공용).
   ⚠ 이 슬라이더는 Swiper 로 돌리지 않는다 — 파나시아 실측에서 autoplay 가 `animating`
     true 로 굳어 1px 도 움직이지 않았다(«멈춰 있다가 탭을 누르면 그제야 움직인다»).
     배치(flex)와 카드 폭은 CSS 가 쥐고 있어 Swiper 없이도 그대로 선다. */
(function () {
  'use strict';

  var makeMarquee = window.HAO_makeMarquee;   /* hw-marquee.js (공용) */

  /* ---------- 비즈니스 탭 + 카드 마퀴(파나시아 main.js) ---------- */
  function init() {
    var sec = document.querySelector('.hw-sitemap');
    if (!sec) return;
    var $ = function (s) { return sec.querySelector(s); };
    var $$ = function (s) { return [].slice.call(sec.querySelectorAll(s)); };

    var menuItems = $$('.btn-area li');
    var bgLayer = $('.business-bg');
    var bgImages = menuItems.map(function (li) { return li.getAttribute('data-bg'); });
    if (bgLayer && bgImages[0]) bgLayer.style.backgroundImage = 'url(' + bgImages[0] + ')';

    /* ⚠ 배경 교체는 새 레이어를 위에 얹어 불투명도만 올린다 — background-image 를 그대로
       갈면 비율이 다른 두 사진의 cover 가 충돌해 늘어나 보인다. */
    function setBizBg(url) {
      if (!bgLayer) return;
      var img = new Image();
      img.onload = function () {
        var f = document.createElement('div');
        f.className = 'business-bg__fade';
        f.style.backgroundImage = 'url(' + url + ')';
        bgLayer.appendChild(f);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          f.style.opacity = '1';
        }); });
        f.addEventListener('transitionend', function () {
          bgLayer.style.backgroundImage = 'url(' + url + ')';
          if (f.parentNode) f.parentNode.removeChild(f);
        });
      };
      img.src = url;
    }

    var marquees = {};
    $$('.business-swiper').forEach(function (el) {
      var track = el.querySelector('.swiper-wrapper');
      var sb = el.querySelector('.swiper-scrollbar');
      var drag = null;
      if (sb) {
        drag = sb.querySelector('.swiper-scrollbar-drag');
        if (!drag) {
          drag = document.createElement('span');
          drag.className = 'swiper-scrollbar-drag';
          sb.appendChild(drag);
        }
      }
      marquees[el.dataset.swiper] = makeMarquee(el, track, {
        speed: 90,
        paint: function (r, unit) {
          if (!drag) return;
          var w = Math.min(1, Math.max(.08, el.clientWidth / unit));
          drag.style.width = (w * 100) + '%';
          /* translateX 는 자기 폭 기준 — 움직일 수 있는 거리를 손잡이 폭으로 나눈다. */
          drag.style.transform = 'translateX(' + (((1 - w) / w) * r * 100) + '%)';
        }
      });
    });

    /* ⚠ 첫 탭은 들어가자마자 흘러야 한다. 화면 밖에서는 세워 둔다. */
    function bizPlay(on) {
      Object.keys(marquees).forEach(function (k) {
        var m = marquees[k];
        if (!m) return;
        var el = sec.querySelector('[data-swiper="' + k + '"]');
        var live = el && el.classList.contains('active');
        if (on && live) { m.remeasure(); m.start(); } else m.stop();
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { bizPlay(e.isIntersecting); });
      }, { threshold: .05 }).observe(sec);
    } else {
      bizPlay(true);
    }

    menuItems.forEach(function (li, idx) {
      li.addEventListener('click', function () {
        var act = $('.btn-area li.active');
        if (act) act.classList.remove('active');
        li.classList.add('active');
        $$('.business-swiper').forEach(function (wrap, i) {
          wrap.classList.toggle('active', i === idx);
          wrap.style.display = i === idx ? 'block' : 'none';
        });
        /* ⚠ display:none 인 동안에는 폭이 0 이라 한 벌 폭을 잴 수 없다 — 보이게 한 뒤에
           다시 재고 시작해야 흐름이 이어진다. */
        bizPlay(true);
        if (bgImages[idx]) setBizBg(bgImages[idx]);
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
