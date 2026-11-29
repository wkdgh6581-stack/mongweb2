// 기기 목업 타이핑 모션 — 기존 몽웹(mongweb-base) sub.js initSvisMotion 그대로 이식
// (2026-09-03 세영 지시). 검색형: 검색어 타이핑 후 결과 순차 등장(AI 스니펫 답변은 이어서 타이핑) /
// 채팅형: 말풍선 순차 + AI 답변 타이핑. IntersectionObserver 0.45, 1회, reduced-motion 존중.
// ⚠ 파나시아는 body 끝 로드 전제(가드 없는 즉시 IIFE) — 여기서는 본문 중간 주입도 견디게
//   DOMContentLoaded 가드로 감싼다(hw-motion.js 와 같은 패턴). 내부는 원문 그대로.
(function () {
  'use strict';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  function boot() {
  var phones = [].slice.call(document.querySelectorAll('.svis__phone'));
  if (!phones.length) return;
  var reduced = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !('IntersectionObserver' in window)) return;

  function textNodes(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var out = [], n;
    while ((n = w.nextNode())) if (n.nodeValue.trim()) out.push(n);
    return out;
  }

  function play(phone) {
    var timers = [];
    function T(fn, ms) { timers.push(setTimeout(fn, ms)); }
    var caret = document.createElement('i');
    caret.className = 'svis-caret';

    /* holder 의 텍스트 노드들을 이어서 타이핑 — 캐럿은 holder 끝(검색 필은 마이크 앞) */
    function type(holder, nodes, speed, done) {
      var mic = holder.querySelector('.svis__pill i, i.svis__pill');
      if (holder.classList.contains('svis__pill') && holder.lastElementChild &&
          holder.lastElementChild.tagName === 'I') {
        holder.insertBefore(caret, holder.lastElementChild);
      } else holder.appendChild(caret);
      holder.classList.add('typing-live');
      var si = 0;
      (function next() {
        if (si >= nodes.length) {
          holder.classList.remove('typing-live');
          if (caret.parentNode) caret.parentNode.removeChild(caret);
          done && done(); return;
        }
        var node = nodes[si], full = node.__svisFull, i = 0;
        (function tick() {
          if (i <= full.length) { node.nodeValue = full.slice(0, i); i++; T(tick, speed); }
          else { si++; next(); }
        })();
      })();
    }

    var pill = phone.querySelector('.svis__pill');
    var pbody = phone.querySelector('.svis__pbody');
    var pchat = phone.querySelector('.svis__pchat');

    if (pill && pbody) {
      /* 검색형: 검색어 타이핑 → 결과 블록 순차 등장(스니펫 안 답변은 이어서 타이핑) */
      var steps = [].slice.call(pbody.children).filter(function (e) { return e !== pill; });
      var pillNodes = textNodes(pill).filter(function (n) { return !n.parentNode.closest('i'); });
      pillNodes.forEach(function (n) { n.__svisFull = n.nodeValue; n.nodeValue = ''; });
      steps.forEach(function (e) { e.classList.add('svis-step'); });
      requestAnimationFrame(function () {
        T(function () {
          type(pill, pillNodes, 65, function () {
            var delay = 160;
            (function run(i) {
              if (i >= steps.length) return;
              var e = steps[i];
              T(function () {
                e.classList.add('in');
                var snip = e.classList.contains('svis__snip') ? e :
                           e.querySelector && e.querySelector('.svis__snip');
                if (snip) {
                  var a = snip.querySelector('.svis__snip-a');
                  var ns = a ? textNodes(a) : [];
                  ns.forEach(function (n) { n.__svisFull = n.nodeValue; n.nodeValue = ''; });
                  T(function () { type(a, ns, 22, function () { run(i + 1); }); }, 200);
                } else run(i + 1);
              }, delay);
              delay = 240;
            })(0);
          });
        }, 350);
      });
    } else if (pchat) {
      /* 채팅형: 내 말풍선 → AI 답변 타이핑 → 다음 말풍선 … 순차 */
      var items = [].slice.call(pchat.children);
      items.forEach(function (e) { e.classList.add('svis-step'); });
      var ansN = [];
      items.forEach(function (e) {
        if (e.classList.contains('svis__ai')) {
          var ans = e.querySelector('.svis__ans');
          var ns = ans ? textNodes(ans) : [];
          ns.forEach(function (n) { n.__svisFull = n.nodeValue; n.nodeValue = ''; });
          ansN.push({ ans: ans, nodes: ns });
        } else ansN.push(null);
      });
      requestAnimationFrame(function () {
        (function run(i) {
          if (i >= items.length) return;
          var e = items[i];
          T(function () {
            e.classList.add('in');
            if (ansN[i] && ansN[i].ans) {
              T(function () { type(ansN[i].ans, ansN[i].nodes, 22, function () { run(i + 1); }); }, 250);
            } else T(function () { run(i + 1); }, 420);
          }, i === 0 ? 350 : 300);
        })(0);
      });
    }
  }

  var seen = new WeakSet();
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting || seen.has(en.target)) return;
      seen.add(en.target);
      io.unobserve(en.target);
      play(en.target);
    });
  }, { threshold: 0.45 });
  phones.forEach(function (p) { io.observe(p); });
  }
})();
