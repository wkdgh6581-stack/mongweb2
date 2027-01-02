/* MongWeb 2 — 절제된 모션 (2026-12 리뉴얼)
   - 기존 GSAP·AOS·글자 분해·마퀴·패럴랙스 대신 사용한다.
   - 페이지 유형마다 다른 요소에만, 화면에 처음 들어올 때 한 번 재생한다.
     about  : 이미지·인용의 절제된 페이드
     svc/ind: 좌우 콘텐츠의 순차 등장
     tech   : 이미지 중심의 가벼운 확대
     work   : 등장 없음(갤러리 호버만)
     help   : 모션 없음
   - prefers-reduced-motion 이면 아무것도 하지 않는다(CSS 에서도 강제로 꺼진다). */
/* 메인 히어로 배경 영상: '동작 줄이기' 설정이면 재생을 멈추고 정지 이미지만 보여 준다 */
(function () {
  var v = document.querySelector('.hm-hero__vid');
  if (!v || !window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  v.removeAttribute('autoplay'); v.pause(); v.preload = 'none'; v.hidden = true;
})();
/* HOW WE BUILD — Staggered Mask Reveal
   - 영역이 20% 이상 보이면 한 번만 실행(다시 스크롤해도 재실행하지 않음)
   - 단계마다 1,000ms 간격, 단계 안의 숫자→제목→설명→OUTPUT 은 90ms 간격, 각 850ms
   - 한 줄로 쌓이는 모바일에서는 각 단계가 실제로 화면에 들어올 때 시작하되, 앞 단계와 최소 1초 간격을 지킨다
   - '동작 줄이기' 설정이거나 IntersectionObserver 가 없으면 아무것도 하지 않는다(콘텐츠는 그대로 보임) */
(function () {
  try {
    var ol = document.querySelector('.hm-build__steps');
    if (!ol || !('IntersectionObserver' in window)) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var items = [].slice.call(ol.children);
    items.forEach(function (li) {
      [].slice.call(li.children).forEach(function (el, j) {
        var m = document.createElement('div');
        m.className = 'hm-mask';
        li.insertBefore(m, el);
        m.appendChild(el);
        el.style.setProperty('--mk-d', (j * 90) + 'ms');
      });
    });
    ol.classList.add('is-armed');
    var STEP = 1000, last = -Infinity;
    function play(li) {
      if (li.classList.contains('is-in') || li.hasAttribute('data-mk-q')) return;
      li.setAttribute('data-mk-q', '');
      var now = Date.now(), at = Math.max(now, last + STEP);
      last = at;
      setTimeout(function () { li.classList.add('is-in'); }, at - now);
    }
    var stacked = window.matchMedia('(max-width:900px)').matches;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        if (e.target === ol) items.forEach(play); else play(e.target);
      });
    }, { threshold: 0.2 });
    if (stacked) items.forEach(function (li) { io.observe(li); }); else io.observe(ol);
  } catch (err) {
    var o = document.querySelector('.hm-build__steps');
    if (o) o.classList.remove('is-armed');
  }
})();
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;

  doc.classList.add('js-mw'); // 서브 타이틀의 가벼운 페이드는 모든 페이지 공통
  var body = document.body;
  var cat = (body.className.match(/\bcat-([a-z]+)/) || [])[1] || '';

  function mark(sel, type, stagger) {
    [].forEach.call(document.querySelectorAll(sel), function (el, i) {
      if (el.hasAttribute('data-mwm') || el.closest('.mph')) return;
      el.setAttribute('data-mwm', typeof type === 'function' ? type(el, i) : type);
      if (stagger) el.setAttribute('data-mwm-d', String(i % 4));
    });
  }

  switch (cat) {
    case 'home':
      mark('[data-mwm-home]', function (el) { return el.getAttribute('data-mwm-home'); });
      break;
    case 'about':
      mark('.reveal__frame, .col__img, .about-abroad', 'fade');
      mark('.sechead__title, .bighead__title', 'fade');
      break;
    case 'svc':
    case 'ind':
      mark('.panels > .panel', function (el, i) { return i % 2 ? 'right' : 'left'; });
      mark('.biz-band', 'rise');
      mark('.reveal__frame', 'left');
      mark('.reveal__copy', 'right');
      break;
    case 'tech':
      mark('.col__img, .reveal__frame, .svis__phone', 'zoom');
      mark('.cols--card > .col', 'rise', true);
      break;
    case 'price':
      mark('.plan', 'rise', true);
      mark('.steps > .step', 'rise', true);
      break;
    case 'col':
      mark('.cardgrid > *', 'rise', true);
      break;
    case 'article':
      mark('.article__h', 'fade');
      break;
    default:
      return; // work · help — 모션 없음
  }

  var els = [].slice.call(document.querySelectorAll('[data-mwm]'));
  if (!els.length) return;

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  // 첫 화면에 이미 보이는 것은 바로 보여 준다 — 빈 화면이 남지 않게
  var vh = window.innerHeight;
  els.forEach(function (el) {
    if (el.getBoundingClientRect().top < vh * 0.9) el.classList.add('is-in');
    else io.observe(el);
  });
})();
