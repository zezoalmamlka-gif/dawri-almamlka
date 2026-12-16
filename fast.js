/* fast.js — شاشة العرض تقرا النقط من الجسر على طول، مش من ملف الترتيب اللي بيتأخر.
   لو الجسر مش واصل، الصفحة ترجع تقرا الملف العادي زي الأول (مفيش أي حاجة بتقف). */
(function () {
  'use strict';

  var BRIDGE = 'https://script.google.com/macros/s/AKfycbyghHTkuQNbF8zvvsMuxWC9RDUQcL67ggMyOdWF3qXolCh9YuZMzweZepa9aPmzEmA35Q/exec';
  var VIEW_KEY = 'vw-5Qm2nR8tZ1yL7cK4bX9aD3hJ';
  var POLL_MS = 3000;
  var FRESH_MS = 15000;   /* لو آخر قراءة ناجحة أقدم من كده، نرجع للملف العادي */
  var FAST_REFRESH_MS = 3000;

  var csv = null;
  var csvAt = 0;

  function q(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

  function buildCsv(players) {
    var out = ['"المركز","اسم اللاعب","النقاط","الفريق"'];
    for (var i = 0; i < players.length; i++) {
      var p = players[i] || {};
      out.push([q(i + 1), q(p.name), q(p.total), q(p.team)].join(','));
    }
    return out.join('\n') + '\n';
  }

  function poll() {
    var url = BRIDGE + '?key=' + encodeURIComponent(VIEW_KEY)
      + '&action=board&_t=' + Date.now();
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 10000;
    xhr.onload = function () {
      try {
        var res = JSON.parse(xhr.responseText);
        if (!res || res.ok !== true || !res.players) return;
        csv = buildCsv(res.players);
        csvAt = Date.now();
      } catch (err) { /* نسيب القديم زي ما هو */ }
    };
    xhr.onerror = xhr.ontimeout = function () { };
    xhr.send();
  }

  /* الترتيب: بدل ما نستنى ملف ranking.csv، نرجّع اللي الجسر قاله حالًا */
  var origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      var u = (typeof input === 'string') ? input : ((input && input.url) || '');
      if (csv && (Date.now() - csvAt) < FRESH_MS
          && /ranking\.csv(\?|#|$)/.test(u) && !/ranking-week/.test(u)) {
        return Promise.resolve(new Response(csv, {
          status: 200,
          headers: { 'Content-Type': 'text/csv; charset=utf-8' }
        }));
      }
      return origFetch.apply(this, arguments);
    };
  }

  /* الصفحة بتحاول تحدّث نفسها كل ١٥-٢٠ ثانية؛ نخلّيها كل ٣ ثواني عشان الأرقام تلحق اللعب */
  var origTimeout = window.setTimeout;
  window.setTimeout = function (fn, delay) {
    var rest = Array.prototype.slice.call(arguments, 2);
    if (typeof delay === 'number' && delay >= 10000 && delay <= 60000) delay = FAST_REFRESH_MS;
    return origTimeout.apply(window, [fn, delay].concat(rest));
  };

  poll();
  setInterval(poll, POLL_MS);
})();
