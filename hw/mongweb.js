/* MongWeb 공통 스크립트 — 운영 정보 바인딩 + 문의 폼 처리 */
(function () {
  'use strict';
  var C = window.MONGWEB_CONFIG || {};
  var TBD_DEFAULT = '확인 필요';

  function bind() {
    var els = document.querySelectorAll('[data-mw]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], key = el.getAttribute('data-mw'), v = (C[key] || '').trim();
      var TBD = el.getAttribute('data-mw-tbd') || TBD_DEFAULT;
      if (v) {
        el.textContent = v;
        el.classList.remove('mw-tbd');
        if (el.tagName === 'A') {
          if (key === 'tel') el.setAttribute('href', 'tel:' + v.replace(/[^0-9+]/g, ''));
          if (key === 'email') el.setAttribute('href', 'mailto:' + v);
        }
      } else {
        el.textContent = TBD;
        el.classList.add('mw-tbd');
        if (el.tagName === 'A') el.removeAttribute('href');
      }
    }
  }

  function note(form, msg, ok) {
    var n = form.querySelector('.mw-form-note');
    if (!n) {
      n = document.createElement('p');
      n.className = 'mw-form-note';
      n.setAttribute('role', 'status');
      form.appendChild(n);
    }
    n.textContent = msg;
    n.classList.toggle('is-ok', !!ok);
  }

  // 문의 폼: 실제 수신처(inquiryEndpoint)가 설정되기 전에는 전송한 것처럼 보이지 않게 한다.
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.hasAttribute || !form.hasAttribute('data-eform')) return;
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity && form.reportValidity(); return; }
    var url = (C.inquiryEndpoint || '').trim();
    if (!url) {
      note(form, '온라인 문의 접수 기능은 현재 준비 중입니다. 입력하신 내용은 전송되지 않았습니다.', false);
      return;
    }
    var btn = form.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    fetch(url, { method: 'POST', body: new FormData(form), headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        note(form, '문의가 접수되었습니다. 확인 후 연락드리겠습니다.', true);
        form.reset();
      })
      .catch(function () { note(form, '전송 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.', false); })
      .then(function () { if (btn) btn.disabled = false; });
  }, true);

  // 어두운 배경 위 브랜드 블루 텍스트 대비 보정(안전망) — CSS 로 잡지 못한 경우만 클래스 부여
  function fixContrast() {
    var BLUE = 'rgb(0, 0, 250)';
    function darkBg(el) {
      while (el && el !== document.documentElement) {
        var cs = getComputedStyle(el), m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/);
        if (m) {
          var p = m[1].split(',').map(parseFloat);
          if ((p.length < 4 || p[3] > 0.5)) return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) < 60;
        }
        el = el.parentElement;
      }
      return false;
    }
    var all = document.querySelectorAll('p, span, b, i, em, strong, h2, h3, h4, small, a');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (getComputedStyle(el).color === BLUE && darkBg(el)) el.classList.add('mw-on-dark');
    }
  }

  function start() { bind(); fixContrast(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
