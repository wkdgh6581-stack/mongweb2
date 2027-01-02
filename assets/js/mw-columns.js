/* 몽웹 칼럼 목록 — 분류 탭·검색, 관리자가 등록한 썸네일 적용
   · 스크립트가 없거나 실패해도 카드 9개와 링크는 그대로 보인다(탭·검색 막대만 숨은 채로 남는다).
   · 썸네일: site_settings 의 column_thumbs(공개 설정)에서 「columns/무작위이름.확장자」 형식의 경로만 받아
     공개 이미지 주소로 바꾼다. 사진을 다 받은 뒤에 바꿔 깜빡임이 없고, 실패하면 기본 사진이 남는다. */
(function () {
  'use strict';
  var hub = document.querySelector('.colhub');
  if (!hub) return;

  // ── 분류 탭·검색 ──
  try {
    var bar = hub.querySelector('[data-colbar]');
    var tabs = [].slice.call(hub.querySelectorAll('[data-colcat]'));
    var secs = [].slice.call(hub.querySelectorAll('[data-colsec]'));
    var input = hub.querySelector('[data-colsearch]');
    var empty = hub.querySelector('[data-colempty]');
    var cat = 'all';
    var norm = function (t) { return (t || '').toLowerCase().replace(/\s+/g, ''); };
    var apply = function () {
      var q = norm(input && input.value), shown = 0;
      secs.forEach(function (sec) {
        var inCat = cat === 'all' || sec.getAttribute('data-colsec') === cat, n = 0;
        [].forEach.call(sec.querySelectorAll('.colcard'), function (c) {
          var hit = inCat && (!q || norm(c.getAttribute('data-coltext')).indexOf(q) > -1);
          c.hidden = !hit; if (hit) n++;
        });
        sec.hidden = n === 0; shown += n;
        var all = sec.querySelector('[data-colgo]');
        if (all) all.hidden = cat !== 'all';
      });
      if (empty) empty.hidden = shown > 0;
    };
    var setCat = function (c) {
      cat = c;
      tabs.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-colcat') === c ? 'true' : 'false'); });
      apply();
    };
    tabs.forEach(function (b) { b.addEventListener('click', function () { setCat(b.getAttribute('data-colcat')); }); });
    [].forEach.call(hub.querySelectorAll('[data-colgo]'), function (b) {
      b.addEventListener('click', function () {
        setCat(b.getAttribute('data-colgo'));
        if (bar) bar.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
    });
    if (input) input.addEventListener('input', apply);
    if (bar) bar.hidden = false;
  } catch (e) { /* 탭·검색 없이 전체 목록 그대로 */ }

  // ── 관리자가 등록한 썸네일 ──
  var CFG = window.MONGWEB_SUPABASE || {};
  var imgs = [].slice.call(hub.querySelectorAll('img[data-col-thumb]'));
  if (!imgs.length || !CFG.url || !CFG.publishableKey || !window.fetch) return;
  var base = String(CFG.url).replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)) return;
  var SAFE = /^columns\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i;
  fetch(base + '/rest/v1/site_settings?key=eq.column_thumbs&select=value', {
    headers: { apikey: CFG.publishableKey, Accept: 'application/json' }
  }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
    var map = rows && rows[0] && rows[0].value;
    if (!map || typeof map !== 'object') return;
    imgs.forEach(function (img) {
      var path = map[img.getAttribute('data-col-thumb')];
      if (typeof path !== 'string' || !SAFE.test(path)) return;
      var url = base + '/storage/v1/object/public/site-media/' + path;
      var pre = new Image();
      pre.onload = function () { img.src = url; };
      pre.src = url;
    });
  }).catch(function () { /* 연결 실패 — 기본 사진 유지 */ });
})();
