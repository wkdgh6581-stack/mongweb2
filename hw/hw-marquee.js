/* 몽웹 공용 마퀴 엔진 — 파나시아 assets/js/marquee.js 원문(2026-09-07 분리).
   ⚠ 한 벌만 둔다. 파나시아에서 «한쪽에 복사해 두면 속도 조정이 반쪽만 적용되는 사고»가
     이미 있어 공용 파일로 뺐다 — 홈 사이트맵(카드 흐름)과 flowtxt(문구 흐름)가 함께 쓴다.
   ⚠ Swiper 로는 이 모양이 안 난다. 실측에서 autoplay 가 `animating` true 로 굳어
     slideNext() 를 손으로 불러도 1px 도 움직이지 않았다. */
(function () {
  'use strict';

/* ---------- 공용 마퀴(파나시아 assets/js/marquee.js 원문) ---------- */
window.HAO_makeMarquee = function (view, track, opts) {
  opts = opts || {};
  if (!view || !track) return null;
  var real = [].slice.call(track.children);
  var N = real.length;
  if (!N) return null;

  function clone(list, where) {
    list.forEach(function (el) {
      var c = el.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      c.setAttribute('inert', '');
      c.setAttribute('data-clone', '');
      c.classList.add('on');
      if (where === 'before') track.insertBefore(c, track.firstChild);
      else track.appendChild(c);
    });
  }
  clone(real.slice().reverse(), 'before');
  clone(real, 'after');

  /* ⚠ 매 프레임 transform 을 직접 준다. transition 이 남아 있으면 프레임마다 새 전환이
     시작돼 끈적하게 끌리고 진행바와 어긋난다. */
  track.style.transition = 'none';

  var SPEED = opts.speed || 85;
  var x = 0, unit = 0, raf = null, last = 0, pending = 0, running = false;

  /* 한 벌 폭 — 카드 폭을 곱하지 않고 좌표 차이로 잰다(반응형에서도 정확). */
  function measure() {
    var a = track.children[N], b = track.children[N * 2];
    unit = (a && b) ? (b.offsetLeft - a.offsetLeft) : 0;
    if (!unit) unit = 1;
  }
  function wrap() {
    while (x <= -2 * unit) x += unit;
    while (x > -unit) x -= unit;
  }
  function paint() {
    track.style.transform = 'translateX(' + x + 'px)';
    if (opts.paint) opts.paint(((-x - unit) / unit), unit);
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (!last) { last = t; return; }
    var dt = Math.min((t - last) / 1000, .05);
    last = t;
    if (!running) return;
    if (pending) {
      var take = pending * Math.min(1, dt * 5);
      x -= take; pending -= take;
      if (Math.abs(pending) < .5) { x -= pending; pending = 0; }
    }
    x -= SPEED * dt;
    wrap(); paint();
  }
  function start() { running = true; last = 0; if (!raf) raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) { cancelAnimationFrame(raf); raf = null; } }
  function remeasure() {
    var r = unit ? x / unit : -1;
    measure(); x = r * unit; wrap(); paint();
  }

  view.addEventListener('mouseenter', function () { running = false; });
  view.addEventListener('mouseleave', function () { if (raf) { last = 0; running = true; } });
  window.addEventListener('resize', remeasure);

  measure(); x = -unit; paint();

  var mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var frozen = !!(mq && mq.matches);
  return {
    start: function () { if (!frozen) start(); },
    stop: stop, remeasure: remeasure,
    nudge: function (px) { pending += px; },
    step: function () { return unit / N; }
  };
};

})();
