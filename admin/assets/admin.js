/*
 * 몽웹 관리자 (/admin/)
 * ─────────────────────────────────────────────
 * 보안 원칙
 *  - 화면에서 하는 권한 확인은 "안내용"이다. 실제 차단은 DB 권한 규칙(RLS)과 DB 함수가 한다.
 *    (관리자가 아닌 계정은 화면을 우회해도 데이터를 읽거나 쓸 수 없다)
 *  - 사용자·고객이 입력한 글자는 모두 textContent 로 넣는다. innerHTML 은 쓰지 않는다.
 *  - 비밀키는 이 파일에 없다. 공개용 Publishable key 만 supabase-config.js 에서 읽는다.
 *  - 비밀번호·토큰·개인정보는 콘솔이나 로그에 남기지 않는다.
 */
(function () {
  'use strict';

  var CFG = window.MONGWEB_SUPABASE || {};
  var app = document.getElementById('app');
  var IDLE_LIMIT_MS = 30 * 60 * 1000;          // 30분 동안 조작이 없으면 자동 로그아웃
  var PAGE_SIZE = 20;
  var MAX_UPLOAD = 5 * 1024 * 1024;             // 5MB
  var BUCKET = 'site-media';

  var SOURCE = { inquiry: '제작 문의', diagnosis: '무료 진단', free_proposal: '무료 제안' };
  var STATUS = { new: '신규', checked: '확인', in_progress: '진행 중', done: '완료' };
  var ACTION = { login: '로그인', logout: '로그아웃', create: '등록', update: '수정', delete: '삭제',
                 status_change: '상태 변경', export: '내보내기', role_change: '권한 변경' };
  var TABLE = { inquiries: '고객 문의', banners: '메인 화면', company_contents: '회사소개', company_history: '연혁',
                site_settings: '사이트 설정', services: '서비스', portfolios: '포트폴리오', portfolio_images: '포트폴리오 이미지',
                categories: '포트폴리오 분류', notices: '공지사항', admin_users: '관리자', storage: '이미지' };

  var sb = null;          // Supabase client
  var me = null;          // { email, role, display_name }
  var idleTimer = null;
  var recovering = /[?&]reset=1\b/.test(location.search);   // 비밀번호 재설정 메일 링크로 들어온 경우

  // ───────────────────────── 공통 도구 ─────────────────────────

  /** 요소 만들기. 문자열 자식은 텍스트 노드로만 들어간다. */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  /** 자식 붙이기 (여러 개·배열 가능) */
  function add(el) {
    for (var i = 1; i < arguments.length; i++) {
      var kid = arguments[i];
      if (kid == null || kid === false) continue;
      if (Array.isArray(kid)) { kid.forEach(function (k) { add(el, k); }); continue; }
      el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
    }
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  var fmtDT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  var fmtD = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  function dt(v) { return v ? fmtDT.format(new Date(v)) : '-'; }
  function d(v) { return v ? fmtD.format(new Date(v)) : '-'; }
  function toLocalInput(iso) {
    if (!iso) return '';
    var x = new Date(iso); var p = function (n) { return String(n).padStart(2, '0'); };
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + 'T' + p(x.getHours()) + ':' + p(x.getMinutes());
  }
  function isUuid(s) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || ''); }
  function safeHttp(u) { return /^https?:\/\/[^\s<>"]+$/i.test(u || '') ? u : null; }
  function mediaUrl(path) {
    if (!path || !/^(banners|company|services|portfolios|notices|columns)\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/i.test(path)) return null;
    return CFG.url.replace(/\/+$/, '') + '/storage/v1/object/public/' + BUCKET + '/' + path;
  }

  var toastTimer = null;
  function toast(msg, isErr) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.toggle('is-err', !!isErr);
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, isErr ? 5000 : 2600);
  }

  /** 삭제 등 되돌리기 어려운 작업 전 확인창 */
  function confirmBox(title, desc, okText) {
    var dlg = document.getElementById('confirm');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc || '';
    document.getElementById('confirm-ok').textContent = okText || '삭제';
    return new Promise(function (resolve) {
      dlg.addEventListener('close', function once() {
        dlg.removeEventListener('close', once);
        resolve(dlg.returnValue === 'ok');
      });
      dlg.returnValue = '';
      dlg.showModal();
    });
  }

  /** DB 오류를 사람이 읽을 수 있는 말로 (원문·개인정보는 콘솔에 찍지 않는다) */
  function errText(e) {
    var code = (e && (e.code || e.status)) || '';
    var msg = (e && e.message) || '';
    if (code === '42501' || /permission denied|not_authorized|row-level security/i.test(msg)) return '권한이 없습니다. 관리자 계정인지 확인해 주세요.';
    if (code === '23514') return '입력값 형식이나 길이를 확인해 주세요. (링크는 https:// 로 시작하거나 페이지 이름.html 이어야 합니다)';
    if (code === '23505') return '이미 같은 값이 있습니다. 주소 이름(slug) 등을 다르게 입력해 주세요.';
    if (code === '23503') return '다른 항목에서 쓰고 있어 처리할 수 없습니다.';
    if (code === 'PGRST301' || /jwt|expired/i.test(msg)) return '로그인이 만료되었습니다. 다시 로그인해 주세요.';
    if (/fetch|network/i.test(msg)) return '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.';
    return '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
  function fail(e) { toast(errText(e), true); }
  function must(res) { if (res.error) throw res.error; return res.data; }

  // ───────────────────────── 로그인 유지 설정 ─────────────────────────
  // 「로그인 상태 유지」를 끄면 세션을 탭을 닫으면 사라지는 sessionStorage 에 둔다.
  var REMEMBER_KEY = 'mw_admin_remember';
  function remember() { try { return localStorage.getItem(REMEMBER_KEY) !== 'no'; } catch (e) { return true; } }
  var authStorage = {
    getItem: function (k) { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) {
      try {
        if (remember()) { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
        else { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
      } catch (e) { /* 저장 불가 브라우저 */ }
    },
    removeItem: function (k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* noop */ } }
  };

  // 반복 로그인 실패 시 대기 (서버의 Supabase Auth 속도 제한과 별도로 화면에서도 막는다)
  var LOCK_KEY = 'mw_admin_lock';
  function lockState() { try { return JSON.parse(localStorage.getItem(LOCK_KEY) || '{}'); } catch (e) { return {}; } }
  function lockedFor() { var s = lockState(); return s.until && s.until > Date.now() ? Math.ceil((s.until - Date.now()) / 1000) : 0; }
  function noteFailure() {
    var s = lockState(); s.n = (s.n || 0) + 1;
    if (s.n >= 5) { s.until = Date.now() + Math.min(15 * 60, 30 * Math.pow(2, s.n - 5)) * 1000; }
    try { localStorage.setItem(LOCK_KEY, JSON.stringify(s)); } catch (e) { /* noop */ }
  }
  function clearFailures() { try { localStorage.removeItem(LOCK_KEY); } catch (e) { /* noop */ } }

  // ───────────────────────── 시작 ─────────────────────────

  function boot() {
    if (!CFG.url || !CFG.publishableKey || !window.supabase || !window.supabase.createClient) {
      return renderSetup();
    }
    sb = window.supabase.createClient(CFG.url, CFG.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: authStorage }
    });
    sb.auth.onAuthStateChange(function (event) {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; me = null; stopIdle(); setTimeout(renderNewPassword, 0); }
      // 로그인해 있던 세션이 끝난 경우(만료·다른 탭에서 로그아웃)에만 여기서 로그인 화면으로 보낸다
      else if (event === 'SIGNED_OUT' && me) { me = null; stopIdle(); renderLogin({ ok: false, text: '로그인이 끝났습니다. 다시 로그인해 주세요.' }); }
    });
    window.addEventListener('hashchange', route);
    start();
  }

  function start() {
    sb.auth.getSession().then(function (r) {
      if (recovering) {
        // 재설정 링크: PASSWORD_RECOVERY 이벤트가 새 비밀번호 화면을 띄운다. 오지 않으면 링크가 만료된 것.
        setTimeout(function () {
          if (document.getElementById('np1')) return;
          recovering = false;
          history.replaceState(null, '', location.pathname);
          sb.auth.signOut().then(function () { renderLogin('재설정 링크가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.'); });
        }, 6000);
        return;
      }
      if (!r.data.session) return renderLogin();
      return loadProfile(r.data.session.user).then(function (ok) { if (ok && !recovering) route(); });
    }, function () { renderLogin('서버에 연결하지 못했습니다.'); });
  }

  /** DB 에서 관리자 여부를 확인한다. 관리자가 아니면 즉시 로그아웃. */
  function loadProfile(user) {
    return sb.rpc('my_admin_profile').then(function (r) {
      var row = r.data && r.data[0];
      if (r.error || !row) {
        return sb.auth.signOut().then(function () {
          renderLogin(r.error ? errText(r.error) : '이 계정에는 관리자 권한이 없습니다.');
          return false;
        });
      }
      me = { email: user.email || '', role: row.role, display_name: row.display_name || '' };
      startIdle();
      return true;
    });
  }

  function startIdle() {
    stopIdle();
    var reset = function () {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        logout('30분 동안 사용하지 않아 자동으로 로그아웃되었습니다.');
      }, IDLE_LIMIT_MS);
    };
    ['click', 'keydown', 'pointermove', 'scroll', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, reset, { passive: true });
    });
    startIdle.reset = reset;
    reset();
  }
  function stopIdle() {
    clearTimeout(idleTimer);
    if (startIdle.reset) {
      ['click', 'keydown', 'pointermove', 'scroll', 'touchstart'].forEach(function (ev) {
        window.removeEventListener(ev, startIdle.reset);
      });
      startIdle.reset = null;
    }
  }

  function logout(reason) {
    var done = function () { stopIdle(); renderLogin(reason ? { ok: false, text: reason } : null); };
    sb.rpc('log_admin_event', { p_action: 'logout' }).then(function () {
      me = null;                       // 아래 SIGNED_OUT 이벤트가 화면을 한 번 더 그리지 않도록
      return sb.auth.signOut();
    }).then(done, function () { me = null; done(); });
  }

  // ───────────────────────── 설정 안 됨 ─────────────────────────

  function renderSetup() {
    clear(app).appendChild(h('div', { class: 'auth' },
      h('div', { class: 'auth__box' },
        h('p', { class: 'auth__logo', text: 'MONGWEB ADMIN' }),
        h('h1', { class: 'auth__t', text: '연결 설정이 필요합니다' }),
        h('p', { class: 'auth__d', text: 'Supabase 프로젝트를 연결해야 관리자 화면을 쓸 수 있습니다.' }),
        h('p', { class: 'msg msg--warn', text: 'assets/js/supabase-config.js 에 Project URL 과 Publishable key 를 입력한 뒤 다시 배포해 주세요. 자세한 방법은 docs/DEPLOYMENT_GUIDE.md 에 있습니다.' }),
        h('a', { class: 'btn btn--block', href: '../index.html', text: '홈페이지로 돌아가기' }))));
  }

  // ───────────────────────── 로그인·비밀번호 ─────────────────────────

  function authShell(title, desc, body) {
    return h('div', { class: 'auth' }, h('div', { class: 'auth__box' },
      h('p', { class: 'auth__logo', text: 'MONGWEB ADMIN' }),
      h('h1', { class: 'auth__t', text: title }),
      h('p', { class: 'auth__d', text: desc }), body));
  }

  function renderLogin(notice) {
    document.title = '로그인 — 몽웹 관리자';
    if (location.hash || location.search) history.replaceState(null, '', location.pathname);
    var msg = h('p', { class: 'msg msg--err', role: 'alert' });
    if (notice) {
      if (typeof notice === 'string') msg.textContent = notice;
      else { msg.textContent = notice.text; msg.className = 'msg ' + (notice.ok ? 'msg--ok' : 'msg--warn'); }
    }
    var email = h('input', { type: 'email', id: 'lg-email', autocomplete: 'username', required: true, maxlength: 254 });
    var pw = h('input', { type: 'password', id: 'lg-pw', autocomplete: 'current-password', required: true, maxlength: 128 });
    var keep = h('input', { type: 'checkbox', checked: remember() });
    var btn = h('button', { class: 'btn btn--brand btn--block', type: 'submit', text: '로그인' });
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      msg.className = 'msg msg--err';
      var wait = lockedFor();
      if (wait) { msg.textContent = '로그인 실패가 반복되어 ' + wait + '초 뒤에 다시 시도할 수 있습니다.'; return; }
      if (!email.value.trim() || !pw.value) { msg.textContent = '이메일과 비밀번호를 입력해 주세요.'; return; }
      try { localStorage.setItem(REMEMBER_KEY, keep.checked ? 'yes' : 'no'); } catch (x) { /* noop */ }
      btn.disabled = true; btn.textContent = '확인 중…';
      sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value }).then(function (r) {
        pw.value = '';
        if (r.error) {
          noteFailure();
          btn.disabled = false; btn.textContent = '로그인';
          msg.textContent = /rate|too many/i.test(r.error.message || '') ? '시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.'
            : '이메일 또는 비밀번호가 올바르지 않습니다.';
          return;
        }
        clearFailures();
        return loadProfile(r.data.user).then(function (ok) {
          if (!ok) return;
          sb.rpc('log_admin_event', { p_action: 'login' });
          location.hash = '#/dashboard';
          route();
        });
      }, function () { btn.disabled = false; btn.textContent = '로그인'; msg.textContent = '서버에 연결하지 못했습니다.'; });
    } },
      msg,
      h('div', { class: 'field' }, h('label', { for: 'lg-email', text: '이메일' }), email),
      h('div', { class: 'field' }, h('label', { for: 'lg-pw', text: '비밀번호' }), pw),
      h('label', { class: 'check mb18' }, keep, '로그인 상태 유지'),
      btn,
      h('div', { class: 'auth__links' }, h('button', { type: 'button', text: '비밀번호를 잊으셨나요?', onclick: renderForgot })));
    clear(app).appendChild(authShell('관리자 로그인', '등록된 관리자 계정으로만 로그인할 수 있습니다. 공개 회원가입은 없습니다.', form));
    email.focus();
  }

  function renderForgot() {
    var msg = h('p', { class: 'msg msg--err', role: 'alert' });
    var email = h('input', { type: 'email', id: 'fg-email', autocomplete: 'username', required: true, maxlength: 254 });
    var btn = h('button', { class: 'btn btn--brand btn--block', type: 'submit', text: '재설정 메일 보내기' });
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.value.trim())) { msg.textContent = '이메일 형식을 확인해 주세요.'; return; }
      btn.disabled = true;
      var back = location.origin + location.pathname + '?reset=1';
      sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: back }).then(function () {
        // 계정 존재 여부를 알려주지 않도록 결과와 관계없이 같은 문구를 보여준다
        msg.className = 'msg msg--ok';
        msg.textContent = '등록된 관리자 이메일이라면 재설정 링크를 보냈습니다. 메일의 링크는 이 브라우저에서 열어 주세요.';
        btn.disabled = false;
      });
    } },
      msg,
      h('div', { class: 'field' }, h('label', { for: 'fg-email', text: '관리자 이메일' }), email),
      btn,
      h('div', { class: 'auth__links' }, h('button', { type: 'button', text: '로그인으로 돌아가기', onclick: function () { renderLogin(); } })));
    clear(app).appendChild(authShell('비밀번호 재설정', '관리자 이메일로 재설정 링크를 보내 드립니다.', form));
    email.focus();
  }

  function pwRule(v) {
    if (v.length < 10) return '비밀번호는 10자 이상이어야 합니다.';
    if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) return '영문과 숫자를 함께 써 주세요.';
    return '';
  }

  function renderNewPassword() {
    var msg = h('p', { class: 'msg msg--err', role: 'alert' });
    var pw1 = h('input', { type: 'password', id: 'np1', autocomplete: 'new-password', maxlength: 128 });
    var pw2 = h('input', { type: 'password', id: 'np2', autocomplete: 'new-password', maxlength: 128 });
    var btn = h('button', { class: 'btn btn--brand btn--block', type: 'submit', text: '새 비밀번호 저장' });
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var bad = pwRule(pw1.value) || (pw1.value !== pw2.value ? '두 비밀번호가 같지 않습니다.' : '');
      if (bad) { msg.textContent = bad; return; }
      btn.disabled = true;
      sb.auth.updateUser({ password: pw1.value }).then(function (r) {
        pw1.value = pw2.value = '';
        btn.disabled = false;
        if (r.error) { msg.textContent = '저장하지 못했습니다. 링크가 만료되었으면 재설정 메일을 다시 받아 주세요.'; return; }
        recovering = false;
        sb.auth.signOut().then(function () { renderLogin({ ok: true, text: '비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.' }); });
      });
    } },
      msg,
      h('div', { class: 'field' }, h('label', { for: 'np1', text: '새 비밀번호' }), pw1, h('span', { class: 'hint', text: '10자 이상, 영문과 숫자를 함께' })),
      h('div', { class: 'field' }, h('label', { for: 'np2', text: '새 비밀번호 확인' }), pw2),
      btn);
    clear(app).appendChild(authShell('새 비밀번호 설정', '사용할 새 비밀번호를 입력해 주세요.', form));
    pw1.focus();
  }

  // ───────────────────────── 화면 틀 ─────────────────────────

  var MENU = [
    ['dashboard', '대시보드'], ['inquiries', '고객 문의 관리'], ['home', '메인 화면 관리'], ['company', '회사소개 관리'],
    ['services', '서비스 관리'], ['portfolios', '포트폴리오 관리'], ['notices', '공지사항 관리'], ['columns', '칼럼 썸네일'], ['settings', '관리자 설정']
  ];

  function shell(key, title, body) {
    document.title = title + ' — 몽웹 관리자';
    var root = h('div', { class: 'shell' });
    var nav = h('nav', { 'aria-label': '관리자 메뉴' }, MENU.map(function (m) {
      return h('a', { href: '#/' + m[0], 'aria-current': m[0] === key ? 'page' : null, onclick: function () { root.classList.remove('is-menu'); } },
        h('i', { 'aria-hidden': 'true' }), m[1]);
    }));
    var side = h('aside', { class: 'side' },
      h('div', { class: 'side__brand' }, h('span', { text: 'ADMIN' }), h('b', { text: '몽웹 관리자' })),
      nav,
      h('div', { class: 'side__foot' }, h('a', { href: '../index.html', target: '_blank', rel: 'noopener', text: '홈페이지 보기 ↗' })));
    var top = h('header', { class: 'top' },
      h('button', { class: 'btn btn--sm top__menu', type: 'button', 'aria-label': '메뉴 열기', text: '메뉴',
        onclick: function () { root.classList.toggle('is-menu'); } }),
      h('h1', { class: 'top__t', text: title }),
      h('div', { class: 'top__me' },
        h('span', { class: 'top__role', text: me.role === 'owner' ? '최고 관리자' : '관리자' }),
        h('b', { class: 'name', text: me.display_name || me.email }),
        h('button', { class: 'btn btn--sm', type: 'button', text: '로그아웃', onclick: function () { logout(); } })));
    var content = h('div', { class: 'content' }, body);
    root.appendChild(side);
    root.appendChild(h('div', { class: 'main' }, top, content));
    side.addEventListener('click', function (e) { if (e.target === side) root.classList.remove('is-menu'); });
    clear(app).appendChild(root);
    window.scrollTo(0, 0);
    return content;
  }

  function loading() { return h('p', { class: 'empty', text: '불러오는 중…' }); }

  function route() {
    if (!me || recovering) return;
    var parts = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
    var key = parts[0], arg = parts[1];
    var fn = {
      dashboard: viewDashboard, inquiries: arg ? function () { viewInquiry(arg); } : viewInquiries,
      home: viewHome, company: viewCompany, settings: viewSettings, columns: viewColumns,
      services: arg ? function () { viewItem('services', arg); } : function () { viewList('services'); },
      portfolios: arg ? function () { viewItem('portfolios', arg); } : function () { viewList('portfolios'); },
      notices: arg ? function () { viewItem('notices', arg); } : function () { viewList('notices'); }
    }[key];
    if (!fn) { location.hash = '#/dashboard'; return; }
    fn();
  }

  // ───────────────────────── 대시보드 ─────────────────────────

  function badge(status) { return h('span', { class: 'badge badge--' + status, text: STATUS[status] || status }); }

  function viewDashboard() {
    var stats = h('div', { class: 'stats' });
    var recent = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '최근 문의' }), h('a', { class: 'btn btn--sm', href: '#/inquiries', text: '전체 보기' })), loading());
    var notices = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '최근 공지사항' }), h('a', { class: 'btn btn--sm', href: '#/notices', text: '관리' })), loading());
    var logs = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '최근 수정 내역' }), h('a', { class: 'btn btn--sm', href: '#/settings', text: '작업 기록' })), loading());
    shell('dashboard', '대시보드', [stats, h('div', { class: 'cols2' }, recent, h('div', {}, notices, logs))]);

    sb.rpc('inquiry_stats').then(function (r) {
      var s = (r.data && r.data[0]) || { total: 0, new_count: 0, checked: 0, in_progress: 0, done: 0 };
      if (r.error) fail(r.error);
      [['전체 문의', s.total, ''], ['신규', s.new_count, 'stat--new'], ['확인', s.checked, ''], ['진행 중', s.in_progress, ''], ['완료', s.done, '']]
        .forEach(function (x) { stats.appendChild(h('div', { class: 'stat ' + x[2] }, h('span', { text: x[0] }), h('b', { text: Number(x[1] || 0).toLocaleString('ko-KR') }))); });
    });
    sb.from('inquiries').select('id, created_at, source, inquiry_type, name, company, status')
      .is('deleted_at', null).order('created_at', { ascending: false }).limit(6).then(function (r) {
        recent.removeChild(recent.lastChild);
        if (r.error) return add(recent, h('p', { class: 'empty', text: errText(r.error) }));
        if (!r.data.length) return add(recent, h('p', { class: 'empty', text: '아직 접수된 문의가 없습니다.' }));
        add(recent, h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
          h('thead', {}, h('tr', {}, h('th', { text: '접수일' }), h('th', { text: '구분' }), h('th', { text: '회사·이름' }), h('th', { text: '상태' }))),
          h('tbody', {}, r.data.map(function (q) {
            return h('tr', { class: 'is-link', tabindex: '0', onclick: function () { location.hash = '#/inquiries/' + q.id; },
              onkeydown: function (e) { if (e.key === 'Enter') location.hash = '#/inquiries/' + q.id; } },
              h('td', { class: 'muted', text: dt(q.created_at) }), h('td', { class: 'nw', text: SOURCE[q.source] || q.source }),
              h('td', { text: [q.company, q.name].filter(Boolean).join(' · ') || '-' }), h('td', {}, badge(q.status)));
          })))));
      });
    sb.from('notices').select('id, title, published_at, is_published').is('deleted_at', null)
      .order('created_at', { ascending: false }).limit(5).then(function (r) {
        notices.removeChild(notices.lastChild);
        if (r.error) return add(notices, h('p', { class: 'empty', text: errText(r.error) }));
        if (!r.data.length) return add(notices, h('p', { class: 'empty', text: '등록된 공지가 없습니다.' }));
        add(notices, h('ul', { class: 'list' }, r.data.map(function (n) {
          return h('li', {}, h('a', { href: '#/notices/' + n.id, text: n.title }), h('span', { text: (n.is_published ? '' : '비공개 · ') + d(n.published_at) }));
        })));
      });
    sb.from('admin_logs').select('action, target_table, created_at').order('created_at', { ascending: false }).limit(8).then(function (r) {
      logs.removeChild(logs.lastChild);
      if (r.error) return add(logs, h('p', { class: 'empty', text: errText(r.error) }));
      if (!r.data.length) return add(logs, h('p', { class: 'empty', text: '기록이 없습니다.' }));
      add(logs, h('ul', { class: 'list' }, r.data.map(function (l) {
        return h('li', {}, h('b', { text: (TABLE[l.target_table] || l.target_table || '계정') + ' ' + (ACTION[l.action] || l.action) }), h('span', { text: dt(l.created_at) }));
      })));
    });
  }

  // ───────────────────────── 고객 문의 ─────────────────────────

  var qState = { page: 0, q: '', from: '', to: '', source: '', type: '', status: '' };

  /** 검색어에서 PostgREST 필터 문법에 쓰이는 기호를 걷어낸다 (DB 쿼리는 서버가 파라미터로 처리) */
  function cleanKeyword(s) { return String(s || '').replace(/[,()*%\\:"'.]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }

  function inquiryQuery(cols, withCount) {
    var q = sb.from('inquiries').select(cols, withCount ? { count: 'exact' } : undefined).is('deleted_at', null);
    var kw = cleanKeyword(qState.q);
    if (kw) q = q.or(['name', 'company', 'email', 'phone', 'message', 'inquiry_type'].map(function (c) { return c + '.ilike.*' + kw + '*'; }).join(','));
    if (qState.from) q = q.gte('created_at', new Date(qState.from + 'T00:00:00+09:00').toISOString());
    if (qState.to) q = q.lt('created_at', new Date(new Date(qState.to + 'T00:00:00+09:00').getTime() + 864e5).toISOString());
    if (qState.source) q = q.eq('source', qState.source);
    if (qState.status) q = q.eq('status', qState.status);
    if (qState.type) q = q.eq('inquiry_type', qState.type);
    return q.order('created_at', { ascending: false });
  }

  function viewInquiries() {
    var kw = h('input', { type: 'search', id: 'f-q', value: qState.q, maxlength: 60, placeholder: '이름·회사·연락처·내용' });
    var from = h('input', { type: 'date', id: 'f-from', value: qState.from });
    var to = h('input', { type: 'date', id: 'f-to', value: qState.to });
    var source = h('select', { id: 'f-src' }, h('option', { value: '', text: '전체' }),
      Object.keys(SOURCE).map(function (k) { return h('option', { value: k, text: SOURCE[k] }); }));
    source.value = qState.source;
    var status = h('select', { id: 'f-st' }, h('option', { value: '', text: '전체' }),
      Object.keys(STATUS).map(function (k) { return h('option', { value: k, text: STATUS[k] }); }));
    status.value = qState.status;
    var tbody = h('tbody', {});
    var pager = h('div', { class: 'pager' });
    var apply = function (e) {
      if (e) e.preventDefault();
      qState = { page: 0, q: kw.value, from: from.value, to: to.value, source: source.value, type: '', status: status.value };
      load();
    };
    var filters = h('form', { class: 'filters', onsubmit: apply },
      h('div', { class: 'field' }, h('label', { for: 'f-q', text: '검색' }), kw),
      h('div', { class: 'field' }, h('label', { for: 'f-from', text: '시작일' }), from),
      h('div', { class: 'field' }, h('label', { for: 'f-to', text: '종료일' }), to),
      h('div', { class: 'field' }, h('label', { for: 'f-src', text: '문의 구분' }), source),
      h('div', { class: 'field' }, h('label', { for: 'f-st', text: '처리 상태' }), status),
      h('button', { class: 'btn btn--brand', type: 'submit', text: '검색' }));
    var csvBtn = h('button', { class: 'btn btn--sm', type: 'button', text: 'CSV 다운로드', onclick: exportCsv });
    shell('inquiries', '고객 문의 관리', h('div', { class: 'card' },
      h('div', { class: 'card__h' }, h('h2', { text: '문의 목록' }), csvBtn),
      filters,
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, h('th', { text: '접수일' }), h('th', { text: '구분' }), h('th', { class: 'hide-m', text: '문의 유형' }),
          h('th', { text: '회사·이름' }), h('th', { class: 'hide-m', text: '연락처' }), h('th', { text: '상태' }))),
        tbody)),
      pager));

    function load() {
      clear(tbody).appendChild(h('tr', {}, h('td', { colspan: '6' }, loading())));
      var a = qState.page * PAGE_SIZE;
      inquiryQuery('id, created_at, source, inquiry_type, name, company, phone, email, status', true)
        .range(a, a + PAGE_SIZE - 1).then(function (r) {
          clear(tbody); clear(pager);
          if (r.error) return tbody.appendChild(h('tr', {}, h('td', { colspan: '6', class: 'empty', text: errText(r.error) })));
          if (!r.data.length) return tbody.appendChild(h('tr', {}, h('td', { colspan: '6', class: 'empty', text: '조건에 맞는 문의가 없습니다.' })));
          r.data.forEach(function (q) {
            var go = function () { location.hash = '#/inquiries/' + q.id; };
            tbody.appendChild(h('tr', { class: 'is-link', tabindex: '0', onclick: go, onkeydown: function (e) { if (e.key === 'Enter') go(); } },
              h('td', { class: 'muted', text: dt(q.created_at) }), h('td', { class: 'nw', text: SOURCE[q.source] || q.source }),
              h('td', { class: 'hide-m', text: q.inquiry_type || '-' }),
              h('td', { text: [q.company, q.name].filter(Boolean).join(' · ') || '-' }),
              h('td', { class: 'hide-m muted', text: q.phone || q.email || '-' }), h('td', {}, badge(q.status))));
          });
          var total = r.count || 0, pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
          add(pager, h('span', { text: '총 ' + total.toLocaleString('ko-KR') + '건 · ' + (qState.page + 1) + ' / ' + pages + '쪽' }),
            h('div', {},
              h('button', { class: 'btn btn--sm', type: 'button', text: '이전', disabled: qState.page === 0, onclick: function () { qState.page--; load(); } }),
              h('button', { class: 'btn btn--sm', type: 'button', text: '다음', disabled: qState.page >= pages - 1, onclick: function () { qState.page++; load(); } })));
        });
    }
    load();
  }

  /** CSV 셀: 엑셀 수식 실행(CSV 인젝션)을 막고 따옴표를 처리한다 */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    confirmBox('CSV 로 내려받을까요?', '지금 검색 조건에 맞는 문의(최대 5,000건)를 개인정보와 함께 내려받습니다.\n내려받은 파일은 안전하게 보관하고, 쓰고 나면 지워 주세요.\n내려받은 기록은 작업 기록에 남습니다.', '내려받기')
      .then(function (ok) {
        if (!ok) return;
        inquiryQuery('created_at, source, inquiry_type, company, name, phone, email, subject, message, extra, status, admin_memo, retention_until')
          .limit(5000).then(function (r) {
            if (r.error) return fail(r.error);
            var head = ['접수일', '구분', '문의 유형', '회사명', '이름', '전화', '이메일', '제목', '내용', '업종', '홈페이지', '목표', '상태', '관리자 메모', '보관 기한'];
            var rows = r.data.map(function (q) {
              var x = q.extra || {};
              return [dt(q.created_at), SOURCE[q.source] || q.source, q.inquiry_type, q.company, q.name, q.phone, q.email, q.subject, q.message,
                x.industry, x.site, Array.isArray(x.goals) ? x.goals.join(', ') : '', STATUS[q.status] || q.status, q.admin_memo, q.retention_until];
            });
            var csv = '﻿' + [head].concat(rows).map(function (row) { return row.map(csvCell).join(','); }).join('\r\n');
            var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            var a = h('a', { href: url, download: 'mongweb-inquiries-' + new Date().toISOString().slice(0, 10) + '.csv' });
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            sb.rpc('log_admin_event', { p_action: 'export', p_target_table: 'inquiries', p_detail: { count: rows.length } });
            toast(rows.length + '건을 내려받았습니다.');
          });
      });
  }

  function viewInquiry(id) {
    if (!isUuid(id)) { location.hash = '#/inquiries'; return; }
    var body = h('div', {}, loading());
    shell('inquiries', '문의 상세', body);
    Promise.all([
      sb.from('inquiries').select('id, created_at, source, inquiry_type, name, company, phone, email, subject, message, extra, status, admin_memo, retention_until, privacy_agreed_at')
        .eq('id', id).is('deleted_at', null).maybeSingle(),
      sb.from('inquiry_events').select('event, from_status, to_status, created_at').eq('inquiry_id', id).order('created_at', { ascending: true })
    ]).then(function (res) {
      clear(body);
      if (res[0].error) return add(body, h('p', { class: 'empty', text: errText(res[0].error) }));
      var q = res[0].data;
      if (!q) return add(body, h('div', { class: 'card' }, h('p', { class: 'empty', text: '문의를 찾을 수 없습니다.' }), h('a', { class: 'btn', href: '#/inquiries', text: '목록으로' })));
      var x = q.extra || {};
      var rows = [
        ['접수일', dt(q.created_at)], ['구분', SOURCE[q.source] || q.source], ['문의 유형', q.inquiry_type],
        ['회사명', q.company], ['이름', q.name], ['전화', q.phone], ['이메일', q.email], ['업종', x.industry],
        ['홈페이지', x.site], ['목표', Array.isArray(x.goals) ? x.goals.join(', ') : ''], ['제목', q.subject], ['내용', q.message],
        ['개인정보 동의', dt(q.privacy_agreed_at)], ['보관 기한', d(q.retention_until) + ' 이후 자동 삭제']
      ];
      var dl = h('dl', { class: 'dl' });
      rows.forEach(function (r) { if (r[1]) { dl.appendChild(h('dt', { text: r[0] })); dl.appendChild(h('dd', { text: r[1] })); } });

      var st = h('select', { id: 'q-status' }, Object.keys(STATUS).map(function (k) { return h('option', { value: k, text: STATUS[k] }); }));
      st.value = q.status;
      var memo = h('textarea', { id: 'q-memo', maxlength: 5000, value: q.admin_memo || '' });
      var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
      var form = h('form', { onsubmit: function (e) {
        e.preventDefault();
        save.disabled = true;
        sb.from('inquiries').update({ status: st.value, admin_memo: memo.value.trim() || null }).eq('id', q.id).select('id').then(function (r) {
          save.disabled = false;
          if (r.error) return fail(r.error);
          if (!r.data || !r.data.length) return toast('저장 권한이 없습니다.', true);
          toast('저장했습니다.');
          viewInquiry(q.id);
        });
      } },
        h('div', { class: 'field' }, h('label', { for: 'q-status', text: '처리 상태' }), st),
        h('div', { class: 'field' }, h('label', { for: 'q-memo', text: '관리자 메모' }), memo, h('span', { class: 'hint', text: '고객에게는 보이지 않습니다. 메모 내용은 작업 기록에 남지 않습니다.' })),
        h('div', { class: 'form-actions' }, h('a', { class: 'btn', href: '#/inquiries', text: '목록으로' }), save));

      var ev = res[1].data || [];
      var EV = { received: '접수', status_changed: '상태 변경', memo_updated: '메모 수정' };
      var tl = h('ul', { class: 'timeline' }, ev.map(function (e) {
        var t = EV[e.event] || e.event;
        if (e.event === 'status_changed') t += ' : ' + (STATUS[e.from_status] || e.from_status) + ' → ' + (STATUS[e.to_status] || e.to_status);
        return h('li', {}, t, h('span', { text: dt(e.created_at) }));
      }));
      add(body, h('div', { class: 'cols2' },
        h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '문의 내용' }), badge(q.status)), dl),
        h('div', {}, h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '처리' })), form),
          h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '처리 이력' })), ev.length ? tl : h('p', { class: 'empty', text: '기록이 없습니다.' })))));
    }, fail);
  }

  // ───────────────────────── 이미지 업로드 ─────────────────────────

  var MIME_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

  /** 확장자·MIME·크기·파일 시그니처·실제 이미지 여부를 모두 확인한다 */
  function checkImage(file) {
    if (!file) return Promise.reject(new Error('파일을 선택해 주세요.'));
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) return Promise.reject(new Error('JPG, PNG, WebP 파일만 올릴 수 있습니다.'));
    if (!MIME_EXT[file.type]) return Promise.reject(new Error('JPG, PNG, WebP 파일만 올릴 수 있습니다.'));
    if (file.size > MAX_UPLOAD) return Promise.reject(new Error('파일 크기는 5MB 이하여야 합니다.'));
    if (file.size < 100) return Promise.reject(new Error('올바른 이미지 파일이 아닙니다.'));
    return file.slice(0, 12).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      var sig = file.type === 'image/jpeg' ? (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF)
        : file.type === 'image/png' ? (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47)
        : (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50);
      if (!sig) throw new Error('파일 내용이 확장자와 맞지 않습니다.');
      return createImageBitmap(file).then(function (bmp) {
        var ok = bmp.width > 0 && bmp.height > 0 && bmp.width <= 10000 && bmp.height <= 10000;
        if (bmp.close) bmp.close();
        if (!ok) throw new Error('이미지 크기(가로·세로)가 너무 큽니다.');
        return MIME_EXT[file.type];
      }, function () { throw new Error('이미지를 읽을 수 없습니다. 손상된 파일일 수 있습니다.'); });
    });
  }

  /** 무작위 파일명으로 올린다 (원래 파일명은 쓰지 않아 경로 조작이 불가능) */
  function uploadImage(folder, file) {
    return checkImage(file).then(function (ext) {
      var path = folder + '/' + crypto.randomUUID() + '.' + ext;
      return sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' })
        .then(function (r) { if (r.error) throw r.error; return path; });
    });
  }

  function removeImage(path) {
    if (!mediaUrl(path)) return Promise.resolve();
    return sb.storage.from(BUCKET).remove([path]).then(function () { /* 실패해도 화면 작업은 계속 */ });
  }

  /** 이미지 입력칸: 미리보기 + 선택 + 삭제. 저장 버튼을 누를 때 실제로 올린다. */
  function imageField(label, folder, path) {
    var state = { path: path || null, file: null, removed: false };
    var prev = h('div', { class: 'img-prev' });
    var input = h('input', { type: 'file', accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', class: 'sr', id: 'img-' + folder + Math.random().toString(36).slice(2, 7) });
    var err = h('span', { class: 'err' });
    var objUrl = null;
    function paint() {
      clear(prev);
      var src = state.file ? objUrl : (!state.removed && mediaUrl(state.path));
      if (src) prev.appendChild(h('img', { src: src, alt: '' }));
      else prev.appendChild(document.createTextNode('이미지 없음'));
    }
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      err.textContent = '';
      if (!f) return;
      checkImage(f).then(function () {
        if (objUrl) URL.revokeObjectURL(objUrl);
        objUrl = URL.createObjectURL(f);
        state.file = f; state.removed = false; paint();
      }, function (e) { err.textContent = e.message; input.value = ''; });
    });
    var el = h('div', { class: 'field' }, h('span', { class: 'lbl', text: label }),
      h('div', { class: 'img-field' }, prev,
        h('div', {},
          h('div', { class: 'img-actions' },
            h('label', { class: 'btn btn--sm', for: input.id, text: '이미지 선택' }), input,
            h('button', { class: 'btn btn--sm btn--ghost', type: 'button', text: '이미지 빼기', onclick: function () {
              state.file = null; state.removed = true; input.value = ''; paint();
            } })),
          h('p', { class: 'hint', text: 'JPG·PNG·WebP, 5MB 이하. 가로 1600px 이상을 권장합니다.' }), err)));
    paint();
    return {
      el: el,
      /** 저장 직전에 호출: 새 경로(또는 null)를 돌려준다 */
      commit: function () {
        if (state.file) return uploadImage(folder, state.file);
        return Promise.resolve(state.removed ? null : state.path);
      },
      original: function () { return path || null; }
    };
  }

  // ───────────────────────── 범용 편집 폼 ─────────────────────────

  /*
   * 필드 정의: { k: 컬럼, l: 이름, t: text|textarea|url|slug|int|bool|date|datetime|select|image, max, req, hint, opts }
   */
  function buildForm(fields, row, folder) {
    var ctl = {}, imgs = {};
    var nodes = fields.map(function (f) {
      var id = 'fd-' + f.k;
      var v = row ? row[f.k] : f.def;
      if (f.t === 'image') {
        imgs[f.k] = imageField(f.l, folder, v);
        return imgs[f.k].el;
      }
      var inp;
      if (f.t === 'textarea') inp = h('textarea', { id: id, maxlength: f.max, rows: f.rows || 6, value: v || '' });
      else if (f.t === 'bool') {
        inp = h('input', { type: 'checkbox', id: id, checked: v == null ? !!f.def : !!v });
        ctl[f.k] = inp;
        return h('div', { class: 'field' }, h('label', { class: 'check' }, inp, f.l), f.hint ? h('span', { class: 'hint', text: f.hint }) : null);
      }
      else if (f.t === 'select') {
        inp = h('select', { id: id }, f.blank ? h('option', { value: '', text: f.blank }) : null,
          (f.opts || []).map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
        inp.value = v || '';
      }
      else if (f.t === 'int') inp = h('input', { type: 'number', id: id, step: '1', min: '-9999', max: '9999', value: v == null ? 0 : v });
      else if (f.t === 'date') inp = h('input', { type: 'date', id: id, value: v || '' });
      else if (f.t === 'datetime') inp = h('input', { type: 'datetime-local', id: id, value: toLocalInput(v || new Date().toISOString()) });
      else inp = h('input', { type: 'text', id: id, maxlength: f.max, value: v || '', placeholder: f.ph || null,
        inputmode: f.t === 'url' ? 'url' : null, spellcheck: f.t === 'slug' || f.t === 'url' ? 'false' : null });
      ctl[f.k] = inp;
      var count = f.max && (f.t === 'textarea' || f.t === 'text') ? h('span', { class: 'count' }) : null;
      if (count) { var upd = function () { count.textContent = inp.value.length + ' / ' + f.max; }; inp.addEventListener('input', upd); upd(); }
      return h('div', { class: 'field', 'data-k': f.k }, h('label', { for: id, text: f.l + (f.req ? ' *' : '') }), inp,
        f.hint ? h('span', { class: 'hint', text: f.hint }) : null, count, h('span', { class: 'err' }));
    });

    function read() {
      var out = {}, errs = [];
      fields.forEach(function (f) {
        if (f.t === 'image') return;
        var el = ctl[f.k], v;
        if (f.t === 'bool') v = el.checked;
        else if (f.t === 'int') v = parseInt(el.value, 10) || 0;
        else if (f.t === 'datetime') v = el.value ? new Date(el.value).toISOString() : new Date().toISOString();
        else { v = el.value.trim(); if (v === '') v = null; }
        if (f.req && (v == null || v === '')) errs.push([f.k, '필수 항목입니다.']);
        if (v && f.t === 'slug' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) errs.push([f.k, '영문 소문자·숫자·하이픈(-)만 쓸 수 있습니다.']);
        if (v && f.t === 'url' && !(/^https:\/\/[^\s<>"]+$/i.test(v) || /^[a-z0-9_-]+\.html(#[a-z0-9_-]+)?$/i.test(v))) errs.push([f.k, 'https:// 로 시작하는 주소나 페이지 이름(예: inquiry.html)을 입력해 주세요.']);
        out[f.k] = v;
      });
      nodes.forEach(function (n) {
        var k = n.getAttribute && n.getAttribute('data-k');
        if (!k) return;
        var e = errs.filter(function (x) { return x[0] === k; })[0];
        n.classList.toggle('is-err', !!e);
        var es = n.querySelector('.err'); if (es) es.textContent = e ? e[1] : '';
      });
      return { values: out, ok: !errs.length };
    }

    /** 이미지 올리기까지 마친 저장용 값 */
    function collect() {
      var r = read();
      if (!r.ok) return Promise.reject(new Error('입력값을 확인해 주세요.'));
      var keys = Object.keys(imgs);
      return Promise.all(keys.map(function (k) { return imgs[k].commit(); })).then(function (paths) {
        keys.forEach(function (k, i) { r.values[k] = paths[i]; });
        return r.values;
      });
    }
    /** 저장이 끝난 뒤, 바뀐 옛 이미지는 지운다 */
    function cleanup(saved) {
      Object.keys(imgs).forEach(function (k) {
        var old = imgs[k].original();
        if (old && old !== saved[k]) removeImage(old);
      });
    }
    return { nodes: nodes, collect: collect, cleanup: cleanup };
  }

  function formError(e) {
    if (e && e.message && !e.code && !e.status) toast(e.message, true);
    else fail(e);
  }

  // ───────────────────────── 콘텐츠 목록·편집 (서비스·포트폴리오·공지) ─────────────────────────

  var COLL = {
    services: {
      title: '서비스 관리', one: '서비스', folder: 'services',
      cols: 'id, slug, title, summary, description, image_path, image_alt, page_url, sort_order, is_published, updated_at',
      order: [['sort_order', true], ['created_at', true]],
      list: function (r) { return [r.title, r.slug, String(r.sort_order)]; }, head: ['서비스명', '주소 이름', '순서'],
      fields: [
        { k: 'title', l: '서비스명', t: 'text', max: 100, req: true },
        { k: 'slug', l: '주소 이름(영문)', t: 'slug', max: 60, req: true, hint: '예: homepage-renewal — 화면 연결에 쓰는 고유 이름입니다.' },
        { k: 'summary', l: '한 줄 설명', t: 'text', max: 300 },
        { k: 'description', l: '상세 설명', t: 'textarea', max: 5000, rows: 8 },
        { k: 'image_path', l: '서비스 이미지', t: 'image' },
        { k: 'image_alt', l: '이미지 설명(대체 텍스트)', t: 'text', max: 120 },
        { k: 'page_url', l: '연결 페이지', t: 'url', max: 300, ph: 'renewal.html', hint: '자세히 보기 버튼이 이동할 페이지' },
        { k: 'sort_order', l: '노출 순서', t: 'int', hint: '작은 숫자가 먼저 보입니다.' },
        { k: 'is_published', l: '홈페이지에 공개', t: 'bool', def: true }
      ]
    },
    portfolios: {
      title: '포트폴리오 관리', one: '프로젝트', folder: 'portfolios',
      cols: 'id, slug, title, category_id, client_name, summary, description, site_url, thumbnail_path, project_date, sort_order, is_published, created_at, updated_at',
      order: [['sort_order', true], ['project_date', false]],
      list: function (r, cats) { return [r.title, (cats[r.category_id] || '-'), r.project_date ? d(r.project_date) : '-']; }, head: ['프로젝트명', '분류', '날짜'],
      fields: function (cats) { return [
        { k: 'title', l: '프로젝트명', t: 'text', max: 120, req: true },
        { k: 'slug', l: '주소 이름(영문)', t: 'slug', max: 80, req: true, hint: '예: hanbit-clinic-2026' },
        { k: 'category_id', l: '카테고리', t: 'select', blank: '선택 안 함', opts: cats.map(function (c) { return [c.id, c.name]; }) },
        { k: 'client_name', l: '고객사', t: 'text', max: 100 },
        { k: 'project_date', l: '프로젝트 날짜', t: 'date' },
        { k: 'thumbnail_path', l: '대표 이미지', t: 'image' },
        { k: 'summary', l: '한 줄 소개', t: 'text', max: 300 },
        { k: 'description', l: '프로젝트 설명', t: 'textarea', max: 10000, rows: 10 },
        { k: 'site_url', l: '사이트 주소', t: 'url', max: 300, ph: 'https://' },
        { k: 'sort_order', l: '노출 순서', t: 'int' },
        { k: 'is_published', l: '홈페이지에 공개', t: 'bool', def: false }
      ]; }
    },
    notices: {
      title: '공지사항 관리', one: '공지', folder: 'notices',
      cols: 'id, title, body, image_path, image_alt, is_pinned, is_published, published_at, updated_at',
      order: [['is_pinned', false], ['published_at', false]],
      list: function (r) { return [(r.is_pinned ? '[고정] ' : '') + r.title, dt(r.published_at)]; }, head: ['제목', '게시일'],
      fields: [
        { k: 'title', l: '제목', t: 'text', max: 150, req: true },
        { k: 'body', l: '본문', t: 'textarea', max: 20000, rows: 14, hint: '글자만 입력됩니다(HTML 태그는 글자 그대로 보입니다). 줄바꿈은 그대로 반영됩니다.' },
        { k: 'image_path', l: '첨부 이미지', t: 'image' },
        { k: 'image_alt', l: '이미지 설명(대체 텍스트)', t: 'text', max: 120 },
        { k: 'published_at', l: '게시 날짜', t: 'datetime', hint: '이 시각부터 홈페이지에 보입니다.' },
        { k: 'is_pinned', l: '목록 상단에 고정', t: 'bool', def: false },
        { k: 'is_published', l: '홈페이지에 공개', t: 'bool', def: false }
      ]
    }
  };

  function categories() {
    return sb.from('categories').select('id, name, slug, sort_order').order('sort_order').order('name').then(must);
  }

  function viewList(key) {
    var c = COLL[key];
    var tbody = h('tbody', {});
    var extra = key === 'portfolios' ? h('div', { class: 'card' }) : null;
    shell(key, c.title, [h('div', { class: 'card' },
      h('div', { class: 'card__h' }, h('h2', { text: c.one + ' 목록' }), h('a', { class: 'btn btn--brand btn--sm', href: '#/' + key + '/new', text: '+ ' + c.one + ' 등록' })),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, c.head.map(function (t, i) { return h('th', { class: i > 0 ? 'hide-m' : null, text: t }); }), h('th', { text: '공개' }), h('th', { class: 'hide-m', text: '수정일' }))),
        tbody))), extra]);
    tbody.appendChild(h('tr', {}, h('td', { colspan: '5' }, loading())));
    var catP = key === 'portfolios' ? categories() : Promise.resolve([]);
    catP.then(function (cats) {
      var cmap = {}; cats.forEach(function (x) { cmap[x.id] = x.name; });
      if (extra) renderCategories(extra, cats);
      var q = sb.from(key).select(c.cols).is('deleted_at', null);
      c.order.forEach(function (o) { q = q.order(o[0], { ascending: o[1] }); });
      return q.limit(500).then(function (r) {
        clear(tbody);
        if (r.error) throw r.error;
        if (!r.data.length) return tbody.appendChild(h('tr', {}, h('td', { colspan: '5', class: 'empty', text: '아직 등록한 항목이 없습니다.' })));
        r.data.forEach(function (row) {
          var go = function () { location.hash = '#/' + key + '/' + row.id; };
          var cells = c.list(row, cmap);
          tbody.appendChild(h('tr', { class: 'is-link', tabindex: '0', onclick: go, onkeydown: function (e) { if (e.key === 'Enter') go(); } },
            cells.map(function (t, i) { return h('td', { class: i > 0 ? 'hide-m muted' : null, text: t }); }),
            h('td', {}, h('span', { class: 'badge ' + (row.is_published ? 'badge--on' : 'badge--off'), text: row.is_published ? '공개' : '비공개' })),
            h('td', { class: 'hide-m muted', text: d(row.updated_at) })));
        });
      });
    }).catch(function (e) { clear(tbody).appendChild(h('tr', {}, h('td', { colspan: '5', class: 'empty', text: errText(e) }))); });
  }

  function renderCategories(box, cats) {
    var name = h('input', { type: 'text', id: 'cat-name', maxlength: 40, placeholder: '예: 병원·의료' });
    var slug = h('input', { type: 'text', id: 'cat-slug', maxlength: 40, placeholder: '예: medical', spellcheck: 'false' });
    clear(box);
    add(box, h('div', { class: 'card__h' }, h('h2', { text: '포트폴리오 카테고리' })),
      cats.length ? h('ul', { class: 'list' }, cats.map(function (c) {
        return h('li', {}, h('b', { text: c.name + ' (' + c.slug + ')' }),
          h('button', { class: 'btn btn--sm btn--danger', type: 'button', text: '삭제', onclick: function () {
            confirmBox('카테고리를 삭제할까요?', '「' + c.name + '」 — 이 카테고리를 쓰는 프로젝트가 있으면 삭제되지 않습니다.').then(function (ok) {
              if (!ok) return;
              sb.from('categories').delete().eq('id', c.id).then(function (r) {
                if (r.error) return fail(r.error);
                toast('삭제했습니다.'); viewList('portfolios');
              });
            });
          } }));
      })) : h('p', { class: 'help', text: '아직 카테고리가 없습니다.' }),
      h('form', { class: 'grid2 mt14', onsubmit: function (e) {
        e.preventDefault();
        var n = name.value.trim(), s = slug.value.trim();
        if (!n || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) return toast('이름과 영문 주소 이름(소문자·숫자·하이픈)을 입력해 주세요.', true);
        sb.from('categories').insert({ name: n, slug: s, sort_order: cats.length }).then(function (r) {
          if (r.error) return fail(r.error);
          toast('카테고리를 추가했습니다.'); viewList('portfolios');
        });
      } },
        h('div', { class: 'field' }, h('label', { for: 'cat-name', text: '카테고리 이름' }), name),
        h('div', { class: 'field' }, h('label', { for: 'cat-slug', text: '영문 주소 이름' }), slug),
        h('div', {}, h('button', { class: 'btn btn--sm', type: 'submit', text: '카테고리 추가' }))));
  }

  function viewItem(key, id) {
    var c = COLL[key];
    var isNew = id === 'new';
    if (!isNew && !isUuid(id)) { location.hash = '#/' + key; return; }
    var body = h('div', {}, loading());
    shell(key, isNew ? c.one + ' 등록' : c.one + ' 수정', body);
    var catP = key === 'portfolios' ? categories() : Promise.resolve([]);
    var rowP = isNew ? Promise.resolve(null) : sb.from(key).select(c.cols).eq('id', id).is('deleted_at', null).maybeSingle().then(must);
    Promise.all([catP, rowP]).then(function (res) {
      var cats = res[0], row = res[1];
      clear(body);
      if (!isNew && !row) return add(body, h('div', { class: 'card' }, h('p', { class: 'empty', text: '항목을 찾을 수 없습니다.' })));
      var fields = typeof c.fields === 'function' ? c.fields(cats) : c.fields;
      var f = buildForm(fields, row, c.folder);
      var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
      var del = isNew ? null : h('button', { class: 'btn btn--danger', type: 'button', text: '삭제', onclick: function () {
        confirmBox('이 ' + c.one + ' 항목을 삭제할까요?', '「' + (row.title || '') + '」\n홈페이지에서 바로 사라집니다. 데이터는 바로 지우지 않고 삭제 표시만 하므로, 실수로 지운 경우 Supabase 에서 되살릴 수 있습니다.').then(function (ok) {
          if (!ok) return;
          sb.from(key).update({ deleted_at: new Date().toISOString() }).eq('id', row.id).select('id').then(function (r) {
            if (r.error) return fail(r.error);
            toast('삭제했습니다.'); location.hash = '#/' + key;
          });
        });
      } });
      var form = h('form', { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        save.disabled = true; save.textContent = '저장 중…';
        f.collect().then(function (vals) {
          var q = isNew ? sb.from(key).insert(vals).select('id').single() : sb.from(key).update(vals).eq('id', row.id).select('id').single();
          return q.then(function (r) {
            if (r.error) throw r.error;
            if (!isNew) f.cleanup(vals);
            toast('저장했습니다.');
            if (isNew) location.hash = '#/' + key + '/' + r.data.id; else viewItem(key, row.id);
          });
        }).catch(formError).then(function () { save.disabled = false; save.textContent = '저장'; });
      } }, f.nodes, h('div', { class: 'form-actions' }, del, h('a', { class: 'btn', href: '#/' + key, text: '취소' }), save));
      add(body, h('div', { class: 'card' }, form));
      if (key === 'portfolios' && row) add(body, portfolioImages(row));
    }).catch(function (e) { clear(body); add(body, h('p', { class: 'empty', text: errText(e) })); });
  }

  /** 포트폴리오 상세 이미지 (여러 장) */
  function portfolioImages(row) {
    var box = h('div', { class: 'card' });
    var grid = h('div', { class: 'thumbs' });
    var input = h('input', { type: 'file', multiple: true, accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', class: 'sr', id: 'pf-imgs' });
    add(box, h('div', { class: 'card__h' }, h('h2', { text: '상세 이미지' }), h('label', { class: 'btn btn--sm', for: 'pf-imgs', text: '+ 이미지 추가' })), input,
      h('p', { class: 'help', text: 'JPG·PNG·WebP, 장당 5MB 이하. 한 번에 여러 장을 고를 수 있습니다.' }), grid);
    function load() {
      sb.from('portfolio_images').select('id, image_path, alt, sort_order').eq('portfolio_id', row.id).order('sort_order').then(function (r) {
        clear(grid);
        if (r.error) return add(grid, h('p', { class: 'empty', text: errText(r.error) }));
        if (!r.data.length) return add(grid, h('p', { class: 'empty', text: '상세 이미지가 없습니다.' }));
        r.data.forEach(function (im) {
          var src = mediaUrl(im.image_path);
          grid.appendChild(h('div', { class: 'thumb' }, src ? h('img', { src: src, alt: im.alt || '' }) : null,
            h('div', {}, h('span', { text: String(im.sort_order + 1) + '번' }),
              h('button', { class: 'btn btn--sm btn--danger', type: 'button', text: '삭제', onclick: function () {
                confirmBox('이미지를 삭제할까요?', '삭제한 이미지는 되돌릴 수 없습니다.').then(function (ok) {
                  if (!ok) return;
                  sb.from('portfolio_images').delete().eq('id', im.id).then(function (x) {
                    if (x.error) return fail(x.error);
                    removeImage(im.image_path); toast('삭제했습니다.'); load();
                  });
                });
              } }))));
        });
      });
    }
    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || []).slice(0, 20);
      input.value = '';
      if (!files.length) return;
      toast('올리는 중… (' + files.length + '장)');
      var base = grid.querySelectorAll('.thumb').length;
      files.reduce(function (p, file, i) {
        return p.then(function () {
          return uploadImage('portfolios', file).then(function (path) {
            return sb.from('portfolio_images').insert({ portfolio_id: row.id, image_path: path, sort_order: base + i }).then(must);
          }).catch(function (e) { toast(file.name + ' : ' + (e.code ? errText(e) : e.message), true); });
        });
      }, Promise.resolve()).then(function () { toast('이미지를 추가했습니다.'); load(); });
    });
    load();
    return box;
  }

  // ───────────────────────── 메인 화면 (배너 1개) ─────────────────────────

  var HERO_SLOT = 'home_hero';
  function viewHome() {
    var body = h('div', {}, loading());
    shell('home', '메인 화면 관리', body);
    sb.from('banners').select('id, slot, label, title, subtitle, image_path, image_alt, btn1_text, btn1_url, btn2_text, btn2_url, is_published, updated_at')
      .eq('slot', HERO_SLOT).is('deleted_at', null).order('sort_order').limit(1).then(function (r) {
        clear(body);
        if (r.error) return add(body, h('p', { class: 'empty', text: errText(r.error) }));
        var row = r.data[0] || null;
        var f = buildForm([
          { k: 'label', l: '작은 영문 라벨', t: 'text', max: 80, ph: 'MONGWEB — WEBSITE STUDIO' },
          { k: 'title', l: '메인 제목', t: 'textarea', max: 120, rows: 2, req: true, hint: '줄을 바꾸면 홈페이지에서도 줄이 바뀝니다.' },
          { k: 'subtitle', l: '부제목', t: 'textarea', max: 400, rows: 3 },
          { k: 'image_path', l: '메인 이미지', t: 'image' },
          { k: 'image_alt', l: '이미지 설명(대체 텍스트)', t: 'text', max: 120 },
          { k: 'btn1_text', l: '첫 번째 버튼 문구', t: 'text', max: 40 },
          { k: 'btn1_url', l: '첫 번째 버튼 링크', t: 'url', max: 300, ph: 'inquiry.html' },
          { k: 'btn2_text', l: '두 번째 버튼 문구', t: 'text', max: 40 },
          { k: 'btn2_url', l: '두 번째 버튼 링크', t: 'url', max: 300, ph: 'homepage.html' },
          { k: 'is_published', l: '이 내용을 홈페이지에 적용', t: 'bool', def: true, hint: '끄면 홈페이지는 원래(파일에 있는) 메인 화면을 보여줍니다.' }
        ], row, 'banners');
        var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
        var form = h('form', { novalidate: true, onsubmit: function (e) {
          e.preventDefault();
          save.disabled = true;
          f.collect().then(function (vals) {
            vals.slot = HERO_SLOT;
            var q = row ? sb.from('banners').update(vals).eq('id', row.id).select('id').single() : sb.from('banners').insert(vals).select('id').single();
            return q.then(function (x) {
              if (x.error) throw x.error;
              if (row) f.cleanup(vals);
              toast('저장했습니다.'); viewHome();
            });
          }).catch(formError).then(function () { save.disabled = false; });
        } }, f.nodes, h('div', { class: 'form-actions' }, h('a', { class: 'btn', href: '../index.html', target: '_blank', rel: 'noopener', text: '홈페이지에서 보기' }), save));
        add(body, h('div', { class: 'card' },
          h('p', { class: 'help', text: row ? '마지막 수정 : ' + dt(row.updated_at) : '아직 저장한 내용이 없어 홈페이지는 원래 메인 화면을 보여주고 있습니다.' }), form));
      });
  }

  // ───────────────────────── 회사소개 ─────────────────────────

  var COMPANY_SECTIONS = [['intro', '회사소개 (소개글)'], ['vision', '비전·핵심 메시지']];
  var COMPANY_INFO = [['companyName', '상호(법인명)', 60], ['ceo', '대표자명', 30], ['bizNo', '사업자등록번호', 20],
                      ['tel', '대표 전화', 20], ['email', '대표 이메일', 254], ['address', '사업장 주소', 200]];

  function viewCompany() {
    var tabsBox = h('div', { class: 'tabs', role: 'tablist' });
    var pane = h('div', {});
    var tabs = [['content', '회사소개 글'], ['history', '회사 연혁'], ['info', '회사 정보']];
    var cur = (sessionStorage.getItem('mw_company_tab') || 'content');
    shell('company', '회사소개 관리', [tabsBox, pane]);
    function paint() {
      clear(tabsBox);
      tabs.forEach(function (t) {
        tabsBox.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': t[0] === cur ? 'true' : 'false', text: t[1],
          onclick: function () { cur = t[0]; sessionStorage.setItem('mw_company_tab', cur); paint(); } }));
      });
      clear(pane).appendChild(loading());
      ({ content: companyContent, history: companyHistory, info: companyInfo })[cur](pane);
    }
    paint();
  }

  function companyContent(pane) {
    sb.from('company_contents').select('id, section, title, body, image_path, image_alt, is_published, updated_at').is('deleted_at', null).then(function (r) {
      clear(pane);
      if (r.error) return add(pane, h('p', { class: 'empty', text: errText(r.error) }));
      COMPANY_SECTIONS.forEach(function (s) {
        var row = r.data.filter(function (x) { return x.section === s[0]; })[0] || null;
        var f = buildForm([
          { k: 'title', l: '제목', t: 'text', max: 150 },
          { k: 'body', l: '본문', t: 'textarea', max: 10000, rows: 8, hint: '줄바꿈은 그대로 반영됩니다.' },
          { k: 'image_path', l: '회사 이미지', t: 'image' },
          { k: 'image_alt', l: '이미지 설명(대체 텍스트)', t: 'text', max: 120 },
          { k: 'is_published', l: '이 내용을 홈페이지에 적용', t: 'bool', def: true }
        ], row, 'company');
        var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
        add(pane, h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: s[1] }), row ? h('span', { class: 'help m0', text: '수정 ' + dt(row.updated_at) }) : null),
          h('form', { novalidate: true, onsubmit: function (e) {
            e.preventDefault(); save.disabled = true;
            f.collect().then(function (vals) {
              vals.section = s[0];
              var q = row ? sb.from('company_contents').update(vals).eq('id', row.id).select('id').single() : sb.from('company_contents').insert(vals).select('id').single();
              return q.then(function (x) { if (x.error) throw x.error; if (row) f.cleanup(vals); toast('저장했습니다.'); viewCompany(); });
            }).catch(formError).then(function () { save.disabled = false; });
          } }, f.nodes, h('div', { class: 'form-actions' }, save))));
      });
    });
  }

  function companyHistory(pane) {
    sb.from('company_history').select('id, year_label, title, description, sort_order, is_published').is('deleted_at', null).order('sort_order').then(function (r) {
      clear(pane);
      if (r.error) return add(pane, h('p', { class: 'empty', text: errText(r.error) }));
      var list = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '연혁' })));
      if (!r.data.length) add(list, h('p', { class: 'help', text: '아직 등록한 연혁이 없어 홈페이지는 원래 연혁을 보여줍니다.' }));
      r.data.concat([null]).forEach(function (row) {
        var f = buildForm([
          { k: 'year_label', l: '시기', t: 'text', max: 30, req: true, ph: '2026' },
          { k: 'title', l: '제목', t: 'text', max: 100, req: true },
          { k: 'description', l: '설명', t: 'textarea', max: 1000, rows: 3 },
          { k: 'sort_order', l: '순서', t: 'int' },
          { k: 'is_published', l: '공개', t: 'bool', def: true }
        ], row || { sort_order: r.data.length, is_published: true }, 'company');
        var save = h('button', { class: 'btn btn--brand btn--sm', type: 'submit', text: row ? '저장' : '+ 연혁 추가' });
        var del = row ? h('button', { class: 'btn btn--danger btn--sm', type: 'button', text: '삭제', onclick: function () {
          confirmBox('연혁을 삭제할까요?', '「' + row.year_label + ' ' + row.title + '」').then(function (ok) {
            if (!ok) return;
            sb.from('company_history').update({ deleted_at: new Date().toISOString() }).eq('id', row.id).select('id').then(function (x) {
              if (x.error) return fail(x.error); toast('삭제했습니다.'); viewCompany();
            });
          });
        } }) : null;
        add(list, h('form', { novalidate: true, class: 'row-form', onsubmit: function (e) {
          e.preventDefault(); save.disabled = true;
          f.collect().then(function (vals) {
            var q = row ? sb.from('company_history').update(vals).eq('id', row.id).select('id').single() : sb.from('company_history').insert(vals).select('id').single();
            return q.then(function (x) { if (x.error) throw x.error; toast('저장했습니다.'); viewCompany(); });
          }).catch(formError).then(function () { save.disabled = false; });
        } }, h('div', { class: 'grid2' }, f.nodes), h('div', { class: 'form-actions' }, del, save)));
      });
      add(pane, list);
    });
  }

  function companyInfo(pane) {
    sb.from('site_settings').select('key, value, updated_at').eq('key', 'company').maybeSingle().then(function (r) {
      clear(pane);
      if (r.error) return add(pane, h('p', { class: 'empty', text: errText(r.error) }));
      var v = (r.data && r.data.value) || {};
      var inputs = {};
      var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
      add(pane, h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '회사 정보' })),
        h('p', { class: 'help', text: '홈페이지 머리말·바닥글·문의 페이지·개인정보처리방침의 「확인 필요」 자리에 표시됩니다. 비워 두면 「확인 필요」로 보입니다.' }),
        h('form', { novalidate: true, onsubmit: function (e) {
          e.preventDefault();
          var out = {};
          COMPANY_INFO.forEach(function (c) { out[c[0]] = inputs[c[0]].value.trim().slice(0, c[2]); });
          if (out.email && !/^[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}$/i.test(out.email)) return toast('이메일 형식을 확인해 주세요.', true);
          if (out.tel && !/^[0-9+() -]{8,20}$/.test(out.tel)) return toast('전화번호 형식을 확인해 주세요.', true);
          save.disabled = true;
          sb.from('site_settings').upsert({ key: 'company', value: out, is_public: true }).select('key').then(function (x) {
            save.disabled = false;
            if (x.error) return fail(x.error); toast('저장했습니다.');
          });
        } }, h('div', { class: 'grid2' }, COMPANY_INFO.map(function (c) {
          inputs[c[0]] = h('input', { type: 'text', id: 'ci-' + c[0], maxlength: c[2], value: v[c[0]] || '' });
          return h('div', { class: 'field' }, h('label', { for: 'ci-' + c[0], text: c[1] }), inputs[c[0]]);
        })), h('div', { class: 'form-actions' }, save))));
    });
  }

  // ───────────────────────── 칼럼 썸네일 ─────────────────────────

  /* 칼럼 글은 페이지 파일(column-*.html)로 만들어져 있다. 여기서는 목록 카드의 썸네일 사진만 바꾼다.
     사진 경로는 site_settings 의 column_thumbs(공개)에 { 글주소: 'columns/무작위이름.확장자' } 로 저장하고,
     비워 둔 글은 홈페이지 파일에 들어 있는 기본 사진이 보인다. */
  var COLUMNS = [
    ['column-prepare', '기업 홈페이지 제작 전에 준비할 자료'], ['column-renewal', '홈페이지 리뉴얼이 필요한 신호'],
    ['column-search', '검색과 AI가 이해하기 쉬운 홈페이지 구조'], ['column-after', '홈페이지 오픈 후 관리해야 할 콘텐츠'],
    ['column-hospital', '환자는 무엇을 보고 병원을 고르는가'], ['column-franchise', '가맹 문의가 오지 않는 홈페이지의 공통점'],
    ['column-company', '거래처는 홈페이지에서 무엇을 확인하는가'], ['column-shop', '상세페이지를 고쳐도 안 팔리는 이유'],
    ['column-lawyer', '의뢰인이 전화 대신 나가버리는 지점']
  ];

  function viewColumns() {
    var body = h('div', {}, loading());
    shell('columns', '칼럼 썸네일', body);
    sb.from('site_settings').select('key, value').eq('key', 'column_thumbs').maybeSingle().then(function (r) {
      clear(body);
      if (r.error) return add(body, h('p', { class: 'empty', text: errText(r.error) }));
      var cur = (r.data && r.data.value) || {};
      var fields = {};
      var save = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
      var items = COLUMNS.map(function (c, i) {
        var path = typeof cur[c[0]] === 'string' && mediaUrl(cur[c[0]]) && /^columns\//.test(cur[c[0]]) ? cur[c[0]] : null;
        fields[c[0]] = imageField('No.' + String(i + 1).padStart(2, '0') + ' ' + c[1], 'columns', path);
        return h('div', { class: 'card' },
          h('div', { class: 'card__h' }, h('h2', { text: c[1] }),
            h('a', { class: 'btn btn--sm btn--ghost', href: '../' + c[0] + '.html', target: '_blank', rel: 'noopener', text: '글 보기 ↗' })),
          fields[c[0]].el,
          h('p', { class: 'hint', text: '비워 두면 기본 사진이 보입니다. 목록에서는 가로:세로 16:10 비율로 잘려 보입니다.' }));
      });
      add(body, h('form', { novalidate: true, onsubmit: function (e) {
        e.preventDefault();
        save.disabled = true;
        var keys = COLUMNS.map(function (c) { return c[0]; });
        Promise.all(keys.map(function (k) { return fields[k].commit(); })).then(function (paths) {
          var out = {};
          keys.forEach(function (k, i) { if (paths[i]) out[k] = paths[i]; });
          return sb.from('site_settings').upsert({ key: 'column_thumbs', value: out, is_public: true }).select('key').then(function (x) {
            if (x.error) throw x.error;
            /* 바뀌거나 뺀 예전 사진은 저장이 끝난 뒤 지운다 */
            keys.forEach(function (k, i) { var old = fields[k].original(); if (old && old !== paths[i]) removeImage(old); });
            toast('저장했습니다. 칼럼 목록에 바로 반영됩니다.');
            viewColumns();
          });
        }).catch(formError).then(function () { save.disabled = false; });
      } },
        h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '칼럼 목록 썸네일' })),
          h('p', { class: 'help', text: '홈페이지 「몽웹 칼럼」 목록 카드에 보이는 사진입니다. 사진을 고른 뒤 맨 아래 저장을 눌러야 반영됩니다.' })),
        items,
        h('div', { class: 'form-actions' }, save)));
    });
  }

  // ───────────────────────── 관리자 설정 ─────────────────────────

  function viewSettings() {
    var body = h('div', {});
    shell('settings', '관리자 설정', body);

    // 내 계정
    var pw1 = h('input', { type: 'password', id: 'cp1', autocomplete: 'new-password', maxlength: 128 });
    var pw2 = h('input', { type: 'password', id: 'cp2', autocomplete: 'new-password', maxlength: 128 });
    var pwBtn = h('button', { class: 'btn btn--brand', type: 'submit', text: '비밀번호 변경' });
    add(body, h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '내 계정' })),
      h('dl', { class: 'dl' }, h('dt', { text: '이메일' }), h('dd', { text: me.email }), h('dt', { text: '권한' }), h('dd', { text: me.role === 'owner' ? '최고 관리자' : '관리자' }),
        h('dt', { text: '자동 로그아웃' }), h('dd', { text: '30분 동안 사용하지 않으면 로그아웃됩니다.' })),
      h('form', { novalidate: true, class: 'mt18', onsubmit: function (e) {
        e.preventDefault();
        var bad = pwRule(pw1.value) || (pw1.value !== pw2.value ? '두 비밀번호가 같지 않습니다.' : '');
        if (bad) return toast(bad, true);
        pwBtn.disabled = true;
        sb.auth.updateUser({ password: pw1.value }).then(function (r) {
          pw1.value = pw2.value = ''; pwBtn.disabled = false;
          if (r.error) return toast(/reauth|recent/i.test(r.error.message || '') ? '보안을 위해 다시 로그인한 뒤 변경해 주세요.' : '변경하지 못했습니다.', true);
          toast('비밀번호를 바꿨습니다.');
        });
      } }, h('div', { class: 'grid2' },
        h('div', { class: 'field' }, h('label', { for: 'cp1', text: '새 비밀번호' }), pw1, h('span', { class: 'hint', text: '10자 이상, 영문과 숫자를 함께' })),
        h('div', { class: 'field' }, h('label', { for: 'cp2', text: '새 비밀번호 확인' }), pw2)),
        h('div', { class: 'form-actions' }, pwBtn))));

    // 사이트 설정
    var setBox = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '사이트 설정' })), loading());
    add(body, setBox);
    sb.from('site_settings').select('key, value').in('key', ['privacy', 'portfolio']).then(function (r) {
      setBox.removeChild(setBox.lastChild);
      if (r.error) return add(setBox, h('p', { class: 'empty', text: errText(r.error) }));
      var m = {}; r.data.forEach(function (x) { m[x.key] = x.value || {}; });
      var years = h('select', { id: 'set-years' }, [1, 2, 3, 5].map(function (y) { return h('option', { value: String(y), text: y + '년' }); }));
      years.value = String((m.privacy && m.privacy.retention_years) || 3);
      var pf = h('input', { type: 'checkbox', checked: !!(m.portfolio && m.portfolio.enabled) });
      var btn = h('button', { class: 'btn btn--brand', type: 'submit', text: '저장' });
      add(setBox, h('form', { onsubmit: function (e) {
        e.preventDefault(); btn.disabled = true;
        sb.from('site_settings').upsert([
          { key: 'privacy', value: { retention_years: parseInt(years.value, 10) }, is_public: true },
          { key: 'portfolio', value: { enabled: pf.checked }, is_public: true }
        ]).select('key').then(function (x) { btn.disabled = false; if (x.error) return fail(x.error); toast('저장했습니다.'); });
      } },
        h('div', { class: 'field' }, h('label', { for: 'set-years', text: '고객 문의 보관 기간' }), years,
          h('span', { class: 'hint', text: '새로 접수되는 문의부터 적용됩니다. 바꾸면 개인정보처리방침의 보유기간 문구도 함께 고쳐야 합니다.' })),
        h('div', { class: 'field' }, h('label', { class: 'check' }, pf, '포트폴리오 메뉴를 홈페이지에 표시'),
          h('span', { class: 'hint', text: '공개한 프로젝트가 있을 때 켜 주세요.' })),
        h('div', { class: 'form-actions' }, btn)));
    });

    // 관리자 목록 (조회만 — 등록·권한 변경은 Supabase Dashboard 에서만)
    var admBox = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '관리자 계정' })),
      h('p', { class: 'help', text: '보안을 위해 관리자 추가·삭제·권한 변경은 이 화면에서 할 수 없습니다. Supabase Dashboard 에서 최고 관리자가 직접 합니다. (docs/ADMIN_MANUAL.md 참고)' }), loading());
    add(body, admBox);
    sb.from('admin_users').select('user_id, role, display_name, is_active, created_at').order('created_at').then(function (r) {
      admBox.removeChild(admBox.lastChild);
      if (r.error) return add(admBox, h('p', { class: 'empty', text: errText(r.error) }));
      add(admBox, h('ul', { class: 'list' }, r.data.map(function (a) {
        return h('li', {}, h('b', { text: (a.display_name || '이름 없음') + ' · ' + (a.role === 'owner' ? '최고 관리자' : '관리자') + (a.is_active ? '' : ' (비활성)') }),
          h('span', { text: '등록 ' + d(a.created_at) }));
      })));
    });

    // 작업 기록
    var logBox = h('div', { class: 'card' }, h('div', { class: 'card__h' }, h('h2', { text: '작업 기록' })),
      h('p', { class: 'help', text: me.role === 'owner' ? '모든 관리자의 최근 작업 100건입니다. 기록은 누구도 고치거나 지울 수 없습니다.' : '내 최근 작업 100건입니다. 기록은 고치거나 지울 수 없습니다.' }), loading());
    add(body, logBox);
    sb.from('admin_logs').select('action, target_table, target_id, summary, created_at').order('created_at', { ascending: false }).limit(100).then(function (r) {
      logBox.removeChild(logBox.lastChild);
      if (r.error) return add(logBox, h('p', { class: 'empty', text: errText(r.error) }));
      if (!r.data.length) return add(logBox, h('p', { class: 'empty', text: '기록이 없습니다.' }));
      add(logBox, h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, h('th', { text: '일시' }), h('th', { text: '작업' }), h('th', { text: '대상' }), h('th', { class: 'hide-m', text: '바뀐 항목' }))),
        h('tbody', {}, r.data.map(function (l) {
          var s = l.summary || {};
          var changed = Array.isArray(s.changed) ? s.changed.join(', ') : (s.count != null ? s.count + '건' : '');
          return h('tr', {}, h('td', { class: 'muted', text: dt(l.created_at) }), h('td', { text: ACTION[l.action] || l.action }),
            h('td', { text: TABLE[l.target_table] || l.target_table || '-' }), h('td', { class: 'hide-m muted', text: changed || '-' }));
        })))));
    });
  }

  boot();
})();
