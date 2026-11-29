/* 홈 «차별화된 서비스» 아코디언 — 파나시아 main.js initAcc 이식(2026-09-07).
   soijeong.com 「Award Winner」 실측: 얹으면 그 카드가 펼쳐진다(자동 전환 없음).
   폭 전환은 CSS(flex-basis .4s)가 맡고 여기서는 is-open 만 옮긴다.
   ⚠ 첫 카드는 HTML 에 is-open 이 박혀 있다 — 이 스크립트가 죽어도 한 장은 펼쳐진 채로 보인다. */
(function () {
  'use strict';
  function init() {
    var list = document.querySelector('.hw-acc [data-acc]');
    if (!list) return;
    var items = [].slice.call(list.querySelectorAll('[data-acc-item]'));
    if (!items.length) return;

    function open(el) {
      items.forEach(function (o) { o.classList.toggle('is-open', o === el); });
    }
    items.forEach(function (el) {
      el.addEventListener('mouseenter', function () { open(el); });
      el.addEventListener('focusin', function () { open(el); });
      /* 터치 기기에는 hover 가 없다 — 두드리면 펼쳐지게 한다. */
      el.addEventListener('click', function () { open(el); });
    });
    /* 목록 밖으로 나가면 처음 카드로 돌아간다(레퍼런스와 같다). */
    list.addEventListener('mouseleave', function () { open(items[0]); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
