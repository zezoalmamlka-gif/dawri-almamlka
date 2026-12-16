/* fast.js — شاشة العرض تقرا النقط من الجسر على طول، مش من ملف الترتيب اللي بيتأخر.
   لو الجسر مش واصل، الصفحة ترجع تقرا الملف العادي زي الأول (مفيش أي حاجة بتقف). */
(function () {
  'use strict';

  var BRIDGE = 'https://script.google.com/macros/s/AKfycbyghHTkuQNbF8zvvsMuxWC9RDUQcL67ggMyOdWF3qXolCh9YuZMzweZepa9aPmzEmA35Q/exec';
  var VIEW_KEY = 'vw-5Qm2nR8tZ1yL7cK4bX9aD3hJ';
  var HOT_MS = 3000;
  var WARM_MS = 15000;
  var IDLE_MS = 60000;
  var HOT_WINDOW_MS = 120000;
  var WARM_WINDOW_MS = 600000;
  var FRESH_MS = 20000;
  var FIRST_WAIT_MS = 5000;
  var RELOAD_GAP_MS = 12000;

  var csv = null;
  var csvAt = 0;
  var shown = null;          /* اللي الشاشة عارضاه دلوقتي */
  var lastReload = 0;
  var firstWaiters = [];

  function q(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

  function buildCsv(players) {
    var out = ['"المركز","اسم اللاعب","النقاط","الفريق"'];
    for (var i = 0; i < players.length; i++) {
      var p = players[i] || {};
      out.push([q(i + 1), q(p.name), q(p.total), q(p.team)].join(','));
    }
    return out.join('\n') + '\n';
  }

  var onData = function (text) {
    csv = text;
    csvAt = Date.now();
    if (shown === null) { shown = text; return; }
    if (text === shown) return;
    if (Date.now() - lastReload < RELOAD_GAP_MS) return; /* نسيب shown زي ما هو عشان نحاول تاني */
    lastReload = Date.now();
    shown = text;
    /* الصفحة مش بتحدّث نفسها بسرعة كفاية — نعمل تحديث كامل بعد ما الأرقام الجديدة بقت جاهزة */
    try { location.reload(); } catch (err) { }
  };

  function poll() {
    var url = BRIDGE + '?key=' + encodeURIComponent(VIEW_KEY)
      + '&action=board&_t=' + Date.now();
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 12000;
    xhr.onload = function () {
      try {
        var res = JSON.parse(xhr.responseText);
        if (!res || res.ok !== true || !res.players) return;
        onData(buildCsv(res.players));
      } catch (err) { /* نسيب القديم زي ما هو */ }
      flushWaiters();
    };
    xhr.onerror = xhr.ontimeout = function () { flushWaiters(); };
    xhr.send();
  }

  function flushWaiters() {
    var w = firstWaiters;
    firstWaiters = [];
    for (var i = 0; i < w.length; i++) { try { w[i](); } catch (e) { } }
  }

  function firstData() {
    if (csv) return Promise.resolve(csv);
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, FIRST_WAIT_MS);
      firstWaiters.push(function () {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(csv);
      });
    });
  }

  /* الترتيب: بدل ما نستنى ملف ranking.csv، نرجّع اللي الجسر قاله حالًا */
  var origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      var u = (typeof input === 'string') ? input : ((input && input.url) || '');
      var isRank = /ranking\.csv(\?|#|$)/.test(u) && !/ranking-week/.test(u);
      if (!isRank) return origFetch.apply(this, arguments);
      var args = arguments;
      var self = this;
      return firstData().then(function (text) {
        if (text && (Date.now() - csvAt) < FRESH_MS) {
          return new Response(text, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
        }
        return origFetch.apply(self, args);
      });
    };
  }

  /* لو الصفحة بتحاول تحدّث نفسها ببطء، نخلّي المحاولة أقرب — مش شرط، بس بتساعد */
  var origTimeout = window.setTimeout;
  window.setTimeout = function (fn, delay) {
    var rest = Array.prototype.slice.call(arguments, 2);
    if (typeof delay === 'number' && delay >= 10000 && delay <= 60000) delay = 4000;
    return origTimeout.apply(window, [fn, delay].concat(rest));
  };

  var lastChangeAt = Date.now();
  var startedAt = Date.now();
  var timer = null;

  function nextDelay() {
    var now = Date.now();
    if (now - lastChangeAt < HOT_WINDOW_MS) return HOT_MS;
    if (now - startedAt < WARM_WINDOW_MS) return WARM_MS;
    return IDLE_MS;
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    if (document.visibilityState === 'hidden') { timer = null; return; }
    timer = origTimeout(function () { poll(); schedule(); }, nextDelay());
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { startedAt = Date.now(); poll(); schedule(); }
  });

  var origOnData = onData;
  onData = function (text) {
    if (shown !== null && text !== shown) { lastChangeAt = Date.now(); startedAt = Date.now(); }
    origOnData(text);
  };

  poll();
  schedule();
})();
