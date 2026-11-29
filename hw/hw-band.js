/* 워드마크 밴드 + 「자료가 없어도」 와이프 — 파나시아 main.js 이식(2026-09-07). */
(function () {
  'use strict';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initWordband() {
    var sec = document.querySelector('.txtsec');
    if (!sec) return;
    var lines = [].slice.call(sec.querySelectorAll('[data-wb]'));
    if (!lines.length) return;
    var SPEED = 87.2;                    /* 실측 px/s */
    var apply = function () {
      var w = window.innerWidth || 1440;
      var dur = (w / SPEED).toFixed(2) + 's';
      lines.forEach(function (el) { el.style.animationDuration = dur; });
    };
    apply();
    window.addEventListener('resize', apply);

    /* 로드부터 돌리면 스크롤해 내려왔을 때 글자가 이미 멀리 가 있어 화면이 휭하다.
       섹션이 화면 하단에 접근하면(아래 15% 여유) 흐르기 시작하고, 벗어나면 리셋한다. */
    if (!reduced && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { sec.classList.add('is-run'); return; }
          sec.classList.remove('is-run');
          lines.forEach(function (el) {
            el.style.animation = 'none';
            void el.offsetWidth;         /* 리플로 강제 — 진행도를 0 으로 */
            el.style.animation = '';
          });
          apply();                       /* 인라인 duration 이 지워졌으니 재적용 */
        });
      }, { threshold: 0, rootMargin: '0px 0px 15% 0px' }).observe(sec);
    } else {
      sec.classList.add('is-run');
    }

    /* 배경을 한 장씩 넘긴다. ⚠ 두 줄은 같은 사진을 공유한다 — 배경은 섹션에 하나뿐이다. */
    var bgs = [].slice.call(sec.querySelectorAll('.txtsec__bg'));
    if (bgs.length > 1 && !reduced) {
      var i = 0;
      setInterval(function () {
        var r = sec.getBoundingClientRect();
        if (r.bottom < 0 || r.top > (window.innerHeight || 900)) return;  /* 화면 밖이면 쉰다 */
        bgs[i].classList.remove('is-on');
        i = (i + 1) % bgs.length;
        var n = bgs[i];
        n.style.animation = 'none';
        void n.offsetWidth;              /* 리플로 한 번 강제해야 애니메이션이 리셋된다 */
        n.style.animation = '';
        n.classList.add('is-on');
      }, 4200);
    }
  }

  /* 자료가 없어도 — 풀폭 이미지 와이프(GSAP ScrollTrigger. con3 가 이미 싣는다) */
  function initReveal() {
    if (!document.querySelector('.hw-reveal .photo img')) return;
    if (!window.gsap || !window.ScrollTrigger) return;
    window.gsap.fromTo('.hw-reveal .photo img',
      { clipPath: 'inset(0 100% 0 0)' },
      { clipPath: 'inset(0 0% 0 0)', ease: 'none',
        scrollTrigger: { trigger: '.hw-reveal .photo', start: 'top bottom',
                         end: 'center bottom', scrub: 2 } });
  }

  function init() { initWordband(); initReveal(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  /* GSAP 이 늦게 붙는 경우 대비 — load 후 한 번 더 */
  window.addEventListener('load', initReveal);
})();
