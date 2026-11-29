/* 홈 잔여 섹션 2차 — SEO·AEO·GEO pill 탭 + How We Build 타임라인.
   파나시아 main.js 이식(2026-09-07). 셀렉터만 좁혔고 수치·동작은 원문 그대로. */
(function () {
  'use strict';

  /* ---------- SEO·AEO·GEO 상세 pill 탭 ---------- */
  function initViz() {
    var sec = document.querySelector('.hw-viz');
    if (!sec) return;
    var tabs = [].slice.call(sec.querySelectorAll('[data-viz-tab]'));
    var panels = [].slice.call(sec.querySelectorAll('[data-viz-panel]'));
    if (!tabs.length) return;
    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        tabs.forEach(function (b) { b.classList.toggle('active', b === btn); });
        panels.forEach(function (p) {
          p.classList.toggle('active', p.dataset.vizPanel === btn.dataset.vizTab);
        });
      });
    });
  }

  /* ---------- How We Build 타임라인 ----------
     화면에 들어오면 단계가 차례로 켜지고(스태거 420ms) 선이 그 점 중심까지 차오른다.
     화면 밖으로 나가면 되감는다. */
  function initTimeline() {
    var tls = [].slice.call(document.querySelectorAll('.hw2 [data-timeline]'));
    if (!tls.length) return;
    var reduce = window.matchMedia &&
                 window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var make = function (tl) {
      var steps = [].slice.call(tl.querySelectorAll('.tstep'));
      var fill = tl.querySelector('.timeline__line i');
      var at = -1, timers = [], playing = false;

      /* 원본은 마지막 단계에서 선을 100% 까지 채우는데 점은 각 칸 왼쪽에 있어 오른쪽으로
         빈 선이 남는다. 채움을 «그 단계 점의 중심»까지로 맞춘다.
         ⚠ 선이 24px 지점에서 시작하고 점 중심은 offsetLeft+30 이다 → 채움 폭은 그 차이. */
      var paint = function () {
        if (!fill || at < 0) return;
        fill.style.width = (steps[at].offsetLeft + 6) + 'px';
      };
      var tip = function (s) {
        steps.forEach(function (o) { o.classList.remove('is-tip'); });
        s.classList.add('is-tip');
      };
      /* 재생 중 화면 밖으로 나가면 남은 타이머가 다음 재생과 겹친다 — 반드시 끊는다 */
      var stop = function () {
        for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
        timers = [];
      };
      var reset = function () {
        if (reduce || !playing) return;
        stop(); playing = false; at = -1;
        steps.forEach(function (s) { s.classList.remove('is-on'); s.classList.remove('is-tip'); });
        if (fill) fill.style.width = '0px';
      };
      var play = function () {
        if (playing) return;               /* 스크롤 중 콜백이 여러 번 와도 한 번만 */
        playing = true;
        if (reduce) {
          steps.forEach(function (s) { s.classList.add('is-on'); });
          at = steps.length - 1; tip(steps[at]); paint(); return;
        }
        stop();
        steps.forEach(function (s, i) {
          timers.push(setTimeout(function () {
            s.classList.add('is-on'); tip(s); at = i; paint();
          }, 250 + i * 420));
        });
      };
      /* 리스너는 타임라인당 한 번만 붙인다(재생마다 붙이면 쌓인다) */
      window.addEventListener('resize', paint);
      return { el: tl, play: play, reset: reset };
    };

    var list = tls.map(make);
    if (!('IntersectionObserver' in window)) { list.forEach(function (o) { o.play(); }); return; }
    /* 0 = 완전히 벗어남(초기화), .15 = 발동 — 두 지점 모두에서 콜백을 받아야 한다 */
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var o = null;
        for (var i = 0; i < list.length; i++) if (list[i].el === e.target) { o = list[i]; break; }
        if (!o) return;
        if (e.intersectionRatio >= .15) o.play();
        else if (e.intersectionRatio === 0) o.reset();
      });
    }, { threshold: [0, .15] });
    list.forEach(function (o) { io.observe(o.el); });
  }

  function init() { initViz(); initTimeline(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* ---------- 몽웹 칼럼 흐름 ----------
   원문(main.js news-swiper)은 자체 rAF 마퀴 + 드래그 손잡이인데, 손잡이는 CSS 에서
   display:none 이라 실제로 쓰이지 않는다 — 흐름만 공용 엔진(hw-marquee.js)으로 돌린다. */
(function () {
  function initCols() {
    var sec = document.querySelector('.hw-cols');
    if (!sec || !window.HAO_makeMarquee) return;
    var view = sec.querySelector('.news-swiper');
    var track = view && view.querySelector('.swiper-wrapper');
    if (!track) return;
    var m = window.HAO_makeMarquee(view, track, { speed: 60 });
    if (!m) return;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { m.remeasure(); m.start(); } else m.stop(); });
      }, { threshold: 0 }).observe(sec);
    } else m.start();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCols);
  else initCols();
})();
