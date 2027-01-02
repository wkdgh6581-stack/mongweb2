/*
 * 문의 양식 전송 (inquiry · diagnosis · free-proposal)
 * ─────────────────────────────────────────────
 * - <form data-form="출처"> 를 가로채 Supabase 의 submit_inquiry() 함수로 보낸다.
 * - 입력값이 주소창(GET)에 붙지 않도록 기본 전송은 항상 막는다.
 * - 브라우저 검증은 안내용이고, 최종 검증·속도 제한·중복 차단은 DB 함수가 한다.
 * - 화면에 쓰는 글자는 모두 textContent 로 넣는다.
 */
(function () {
  'use strict';

  var CFG = window.MONGWEB_SUPABASE || {};
  var READY = !!(CFG.url && CFG.publishableKey);
  var opened = Date.now();

  var MSG = {
    notReady: '온라인 문의 접수 기능은 현재 준비 중입니다. 입력하신 내용은 전송되지 않았습니다.',
    sending: '보내는 중입니다…',
    ok: '문의가 접수되었습니다. 확인 후 연락드리겠습니다.',
    required: '필수 항목을 모두 입력해 주세요.',
    privacy: '개인정보 수집·이용에 동의해 주세요.',
    contact: '연락처는 숫자 8자리 이상, 이메일은 name@example.com 형식으로 입력해 주세요.',
    too_fast: '잠시 후 다시 보내 주세요.',
    rate_limited: '짧은 시간에 여러 번 보내셨습니다. 10분 뒤 다시 시도해 주세요.',
    duplicate: '같은 내용의 문의가 이미 접수되었습니다.',
    busy: '지금 문의가 많아 접수가 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
    invalid_input: '입력하신 내용을 다시 확인해 주세요.',
    privacy_required: '개인정보 수집·이용에 동의해 주세요.',
    network: '전송 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.'
  };

  var LIMIT = { name: 50, company: 100, industry: 60, contact: 254, site: 300, message: 5000 };

  function note(form, msg, ok) {
    var n = form.querySelector('.mw-form-note');
    if (!n) {
      n = document.createElement('p');
      n.className = 'mw-form-note';
      n.setAttribute('role', 'status');
      n.setAttribute('aria-live', 'polite');
      form.appendChild(n);
    }
    n.textContent = msg;
    n.classList.toggle('is-ok', !!ok);
  }

  function val(form, name) {
    var el = form.elements[name];
    if (!el) return '';
    if (typeof RadioNodeList !== 'undefined' && el instanceof RadioNodeList) return (el.value || '').trim();
    return (el.value || '').trim();
  }

  function checkedValues(form, name) {
    return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked'))
      .map(function (i) { return i.value; });
  }

  function splitContact(c) {
    if (!c) return {};
    if (c.indexOf('@') > -1) {
      return /^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(c) ? { email: c.toLowerCase() } : null;
    }
    var digits = c.replace(/[^0-9]/g, '');
    return /^[0-9+() -]{8,20}$/.test(c) && digits.length >= 8 ? { phone: c } : null;
  }

  function build(form) {
    var source = form.getAttribute('data-form');
    var p = { source: source, hp: val(form, 'hp'), elapsed_ms: Date.now() - opened,
              privacy_agreed: !!form.querySelector('input[name="privacy"]:checked'), extra: {} };
    p.company = val(form, 'company');
    p.name = val(form, 'name');
    p.contact = val(form, 'contact');
    if (source === 'inquiry') {
      p.inquiry_type = val(form, 'kind');
      p.extra.industry = val(form, 'industry');
      p.message = val(form, 'goal');
    } else if (source === 'diagnosis') {
      p.inquiry_type = '무료 진단';
      p.extra.site = val(form, 'site');
      p.message = val(form, 'memo');
    } else if (source === 'free_proposal') {
      p.inquiry_type = val(form, 'type');
      p.extra.goals = checkedValues(form, 'goal');
      p.extra.site = val(form, 'site');
      p.message = val(form, 'memo');
    }
    return p;
  }

  function validate(form, p) {
    // 필수 항목 (각 폼에 required 로 표시된 것)
    var missing = Array.prototype.slice.call(form.querySelectorAll('[required]')).filter(function (el) {
      if (el.type === 'radio') return !form.querySelector('input[name="' + el.name + '"]:checked');
      if (el.type === 'checkbox') return !el.checked && el.name !== 'privacy';
      return !el.value.trim();
    });
    if (missing.length) { (missing[0].focus || function () {}).call(missing[0]); return MSG.required; }
    if (!p.privacy_agreed) return MSG.privacy;
    if (!splitContact(p.contact)) { form.elements.contact && form.elements.contact.focus(); return MSG.contact; }
    if (p.name.length > LIMIT.name || p.company.length > LIMIT.company || p.contact.length > LIMIT.contact ||
        (p.message || '').length > LIMIT.message || (p.extra.site || '').length > LIMIT.site ||
        (p.extra.industry || '').length > LIMIT.industry) return MSG.invalid_input;
    if (p.extra.site && !/^https?:\/\/[^\s<>"]+$/i.test(p.extra.site) && !/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(p.extra.site)) {
      return '홈페이지 주소를 확인해 주세요. (예: https://example.com)';
    }
    return '';
  }

  function send(p) {
    return fetch(CFG.url.replace(/\/+$/, '') + '/rest/v1/rpc/submit_inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': CFG.publishableKey },
      body: JSON.stringify({ payload: p }),
      credentials: 'omit',
      referrerPolicy: 'strict-origin-when-cross-origin'
    }).then(function (r) {
      if (r.ok) return { ok: true };
      return r.json().catch(function () { return {}; }).then(function (j) {
        var code = (j && j.message) || '';
        return { ok: false, code: MSG[code] ? code : 'network' };
      });
    }, function () { return { ok: false, code: 'network' }; });
  }

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.matches || !form.matches('form[data-form]')) return;
    e.preventDefault();               // 어떤 경우에도 GET 전송(주소창 노출)을 하지 않는다
    e.stopImmediatePropagation();

    var p = build(form);
    var err = validate(form, p);
    if (err) { note(form, err, false); return; }
    if (!READY) { note(form, MSG.notReady, false); return; }

    var btn = form.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    note(form, MSG.sending, false);
    send(p).then(function (res) {
      if (res.ok) {
        note(form, MSG.ok, true);
        form.reset();
        opened = Date.now();
      } else {
        note(form, MSG[res.code] || MSG.network, false);
      }
    }).then(function () { if (btn) btn.disabled = false; });
  }, true);

  /* 제작 비용 안내(plan.html)의 버튼으로 들어오면 문의 유형과 목표 칸을 미리 채운다.
     정해 둔 값만 받고(주소에 적힌 임의 문구는 쓰지 않음), 이미 입력·선택된 값은 건드리지 않는다. */
  var PRESET = {
    basic: ['신규 홈페이지 제작', '희망 플랜: Basic (5~8페이지 · 250만원부터)'],
    premium: ['신규 홈페이지 제작', '희망 플랜: Premium (10~15페이지 · 600만원부터)'],
    enterprise: ['신규 홈페이지 제작', '희망 플랜: Enterprise (20페이지 이상 · 1,200만원부터)'],
    proposal: ['', '무료 홈페이지 제안을 받고 싶습니다.']
  };
  function preset() {
    var form = document.querySelector('form[data-form="inquiry"]');
    if (!form || !window.URLSearchParams) return;
    var key = new URLSearchParams(location.search).get('plan');
    var v = key && Object.prototype.hasOwnProperty.call(PRESET, key) ? PRESET[key] : null;
    if (!v) return;
    var kind = form.elements.kind, goal = form.elements.goal;
    if (v[0] && kind && kind.tagName === 'SELECT' && !kind.value) kind.value = v[0];
    if (goal && !goal.value.trim()) goal.value = v[1] + '\n';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preset); else preset();
})();
