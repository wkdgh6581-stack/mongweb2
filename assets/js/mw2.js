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
/* 업종별 카드 — Full Grid Expansion
   마우스를 한 카드에 180ms 올려 두면 그 카드가 그리드 전체(6칸+간격)로 넓어지고,
   나머지 5장은 선택한 카드 반대쪽 바깥으로 밀려나며 흐려진다. 그리드를 벗어나면 제자리로 돌아온다.
   PC·마우스 환경에서만 켜고, 동작 줄이기·터치·오류 시에는 평범한 3열×2행 카드(링크 그대로)로 남는다. */
(function () {
  var grid = document.querySelector('.hm-biz__grid');
  if (!grid || !window.matchMedia) return;
  var tiles = [].slice.call(grid.children).filter(function (el) { return el.classList.contains('hm-tile'); });
  if (tiles.length !== 6) return;
  var mq = window.matchMedia('(hover:hover) and (pointer:fine) and (min-width:901px)');
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DUR = 800, WAIT = 180, COLS = 3, ROWS = 2;
  var on = false, state = 'idle', cur = null, home = null, armT = 0, doneT = 0, inside = false, lx = -1, ly = -1;

  function sign(n) { return n > 0 ? 1 : n < 0 ? -1 : 0; }
  function box(el, b) {
    el.style.left = b.l + 'px'; el.style.top = b.t + 'px';
    el.style.width = b.w + 'px'; el.style.height = b.h + 'px';
  }
  function unbox(el) { el.style.left = el.style.top = el.style.width = el.style.height = ''; }
  /* 카드 한 칸의 자리 — 변형(transform)과 무관하게 그리드 크기와 간격으로 계산 */
  function cell(i) {
    var cs = getComputedStyle(grid);
    var gx = parseFloat(cs.columnGap) || 0, gy = parseFloat(cs.rowGap) || 0;
    var w = (grid.clientWidth - gx * (COLS - 1)) / COLS, h = (grid.clientHeight - gy * (ROWS - 1)) / ROWS;
    var c = i % COLS, r = Math.floor(i / COLS);
    return { c: c, r: r, l: c * (w + gx), t: r * (h + gy), w: w, h: h };
  }
  function clearArm() { clearTimeout(armT); armT = 0; }

  function expand(t) {
    if (!on) return;
    if (state === 'collapsing' && t !== cur) return;   /* 다른 카드가 돌아오는 중이면 끝난 뒤에 이어받는다 */
    if (state === 'open') return;
    clearTimeout(doneT);
    var gw = grid.clientWidth, gh = grid.clientHeight, idx = tiles.indexOf(t), me = cell(idx);
    if (state === 'idle') {
      cur = t; home = { l: me.l, t: me.t, w: me.w, h: me.h };
      t.classList.add('is-full');
      box(t, home);
      void t.offsetWidth;   /* 제자리 크기를 먼저 확정한 뒤 넓힌다 */
    }
    state = 'open';
    t.classList.add('is-open');
    box(t, { l: 0, t: 0, w: gw, h: gh });
    tiles.forEach(function (o, i) {
      if (o === t) return;
      var q = cell(i), dx = sign(q.c - me.c), dy = sign(q.r - me.r);
      var tx = dx > 0 ? gw - q.l : dx < 0 ? -(q.l + q.w) : 0;
      var ty = dy > 0 ? gh - q.t : dy < 0 ? -(q.t + q.h) : 0;
      o.classList.add('is-out', 'is-pushed');
      o.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
      o.style.opacity = '0';
    });
  }

  function collapse() {
    clearArm();
    if (state !== 'open' || !cur) return;
    state = 'collapsing';
    cur.classList.remove('is-open');
    box(cur, home);
    tiles.forEach(function (o) { if (o !== cur) { o.classList.remove('is-pushed'); o.style.transform = ''; o.style.opacity = ''; } });
    doneT = setTimeout(finish, DUR + 40);
  }

  function finish() {
    clearTimeout(doneT);
    if (cur) { cur.classList.remove('is-full', 'is-open'); unbox(cur); }
    tiles.forEach(function (o) { o.classList.remove('is-out', 'is-pushed'); o.style.transform = ''; o.style.opacity = ''; });
    cur = null; home = null; state = 'idle';
    /* 복귀하는 동안 커서가 다른 카드 위에 와 있었다면 이어서 그 카드를 연다 */
    if (on && inside && lx >= 0) {
      var el = document.elementFromPoint(lx, ly);
      var h = el && el.closest ? el.closest('.hm-tile') : null;
      if (h && h.parentNode === grid) arm(h);
    }
  }

  function arm(t) {
    clearArm();
    if (!on || state === 'open') return;              /* 열려 있는 동안에는 그리드 안에서 그대로 유지 */
    if (state === 'collapsing' && t !== cur) return;
    armT = setTimeout(function () { armT = 0; if (inside) expand(t); }, WAIT);
  }

  function reset() {
    clearArm(); clearTimeout(doneT);
    if (cur) { cur.classList.remove('is-full', 'is-open'); unbox(cur); }
    tiles.forEach(function (o) { o.classList.remove('is-out', 'is-pushed'); o.style.transform = ''; o.style.opacity = ''; });
    cur = null; home = null; state = 'idle';
  }

  function sync() {
    var want = mq.matches && !rm.matches;
    if (want === on) return;
    reset();
    on = want;
    grid.classList.toggle('is-xg', on);
  }

  try {
    tiles.forEach(function (t) {
      t.addEventListener('mouseenter', function () { arm(t); });
    });
    grid.addEventListener('mouseenter', function (e) { inside = true; lx = e.clientX; ly = e.clientY; });
    grid.addEventListener('mousemove', function (e) { inside = true; lx = e.clientX; ly = e.clientY; });
    grid.addEventListener('mouseleave', function () { inside = false; clearArm(); collapse(); });
    /* 키보드로 다른 카드에 초점이 가면 펼친 카드를 접어 가려진 카드가 없게 한다 */
    grid.addEventListener('focusin', function (e) { if (state === 'open' && e.target !== cur) collapse(); });
    window.addEventListener('resize', function () { if (state !== 'idle') reset(); });
    if (mq.addEventListener) { mq.addEventListener('change', sync); rm.addEventListener('change', sync); }
    else if (mq.addListener) { mq.addListener(sync); rm.addListener(sync); }
    sync();
  } catch (err) {
    try { reset(); } catch (e2) {}
    grid.classList.remove('is-xg');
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

  // 안전장치(QA): 아주 빠르게 스크롤해 관찰 시점을 건너뛰어도, 이미 지나간 요소가 투명하게 남지 않게 한다
  var pending = els.filter(function (el) { return !el.classList.contains('is-in'); });
  var ticking = false;
  function sweep() {
    ticking = false;
    var h = window.innerHeight;
    pending = pending.filter(function (el) {
      if (el.getBoundingClientRect().top < h * 0.92) { el.classList.add('is-in'); io.unobserve(el); return false; }
      return true;
    });
    if (!pending.length) window.removeEventListener('scroll', onScroll);
  }
  function onScroll() { if (!ticking) { ticking = true; window.requestAnimationFrame(sweep); } }
  if (pending.length) window.addEventListener('scroll', onScroll, { passive: true });
})();
