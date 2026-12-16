/* fast.js — شاشة العرض تقرا النقط من الجسر على طول، مش من ملف الترتيب اللي بيتأخر.
   لو الجسر مش واصل: مفيش أرقام قديمة بتتعرض — بنقوله «بيحدّث…» ونفضل نحاول. */
(function () {
  'use strict';

  var BRIDGE = 'https://script.google.com/macros/s/AKfycbyghHTkuQNbF8zvvsMuxWC9RDUQcL67ggMyOdWF3qXolCh9YuZMzweZepa9aPmzEmA35Q/exec';
  var VIEW_KEY = 'vw-5Qm2nR8tZ1yL7cK4bX9aD3hJ';
  var HOT_MS = 5000;        /* أول دقيقتين بعد أي تغيير */
  var WARM_MS = 30000;      /* بعد كده */
  var IDLE_MS = 600000;     /* لو مفيش أي تغيير ١٠ دقايق */
  var HOT_WINDOW_MS = 120000;
  var WARM_WINDOW_MS = 600000;
  var STALE_MS = 25000;     /* من غير أي قراءة ناجحة المدة دي = الجسر مش واصل */
  var FIRST_WAIT_MS = 6000;
  var RELOAD_GAP_MS = 12000;

  var csv = null;
  var csvAt = 0;
  var shown = null;
  var lastReload = 0;
  var waiters = [];
  var stale = true;

  function q(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }

  function buildCsv(players) {
    var out = ['"المركز","اسم اللاعب","النقاط","الفريق"'];
    for (var i = 0; i < players.length; i++) {
      var p = players[i] || {};
      out.push([q(i + 1), q(p.name), q(p.total), q(p.team)].join(','));
    }
    return out.join('\n') + '\n';
  }

  var HEADER_ONLY = '"المركز","اسم اللاعب","النقاط","الفريق"\n';

  /* ---------- شريط «بيحدّث…» ---------- */
  var bannerEl = null;

  function paintBanner() {
    try {
      if (!bannerEl) {
        bannerEl = document.createElement('div');
        bannerEl.id = 'dawri-stale';
        bannerEl.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147482001;'
          + 'background:rgba(12,18,32,.94);color:#ffd35c;font:600 18px/1.6 system-ui,"Noto Kufi Arabic",Tahoma,sans-serif;'
          + 'text-align:center;padding:10px 16px;direction:rtl;border-bottom:1px solid rgba(255,211,92,.35);'
          + 'display:none';
        bannerEl.textContent = 'بيحدّث… بنحاول نوصل للشيت تاني';
        document.body.appendChild(bannerEl);
      }
      bannerEl.style.display = stale ? 'block' : 'none';
    } catch (e) { }
  }

  function setStale(v) {
    if (stale === v) return;
    stale = v;
    paintBanner();
  }

  /* ---------- عدّاد النداءات ---------- */
  var callDay = '';
  var callCount = 0;

  function dayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function loadCount() {
    callDay = dayKey();
    try { callCount = Number(localStorage.getItem('dawri_calls_' + callDay) || 0) || 0; } catch (e) { callCount = 0; }
  }

  function paintCount() {
    try {
      var el = document.getElementById('dawri-calls');
      if (!el) {
        el = document.createElement('div');
        el.id = 'dawri-calls';
        el.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:2147482000;font:12px/1.4 system-ui,sans-serif;'
          + 'color:rgba(160,175,200,.55);direction:rtl;pointer-events:none';
        document.body.appendChild(el);
      }
      el.textContent = 'نداءات الجسر النهاردة: ' + callCount;
    } catch (e) { }
  }

  function bumpCount() {
    if (callDay !== dayKey()) { loadCount(); callCount = 0; }
    callCount++;
    try { localStorage.setItem('dawri_calls_' + callDay, String(callCount)); } catch (e) { }
    paintCount();
  }

  /* ---------- البيانات ---------- */
  function onData(text) {
    csv = text;
    csvAt = Date.now();
    setStale(false);
    if (shown === null) { shown = text; return; }
    if (text === shown) return;
    if (Date.now() - lastReload < RELOAD_GAP_MS) return; /* نسيب shown زي ما هو عشان نحاول تاني */
    lastReload = Date.now();
    shown = text;
    try { location.reload(); } catch (err) { }
  }

  function flush() {
    var w = waiters; waiters = [];
    for (var i = 0; i < w.length; i++) { try { w[i](); } catch (e) { } }
  }

  function poll() {
    if (document.visibilityState === 'hidden') { return; }
    var url = BRIDGE + '?key=' + encodeURIComponent(VIEW_KEY)
      + '&action=board&_t=' + Date.now();
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.timeout = 12000;
    bumpCount();
    xhr.onload = function () {
      var ok = false;
      try {
        var res = JSON.parse(xhr.responseText);
        if (res && res.ok === true && res.players) {
          onData(buildCsv(res.players));
          ok = true;
        }
      } catch (err) { }
      if (!ok && (Date.now() - csvAt) > STALE_MS) setStale(true);
      flush();
    };
    xhr.onerror = xhr.ontimeout = function () {
      if ((Date.now() - csvAt) > STALE_MS) setStale(true);
      flush();
    };
    xhr.send();
  }

  function firstData() {
    if (csv && (Date.now() - csvAt) < STALE_MS) return Promise.resolve(csv);
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, FIRST_WAIT_MS);
      waiters.push(function () {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve((Date.now() - csvAt) < STALE_MS ? csv : null);
      });
    });
  }

  /* الترتيب: بدل ما نستنى ملف ranking.csv، نرجّع اللي الجسر قاله حالًا.
     ولو الجسر مش واصل، منعرضش الملف القديم خالص — بنرجع جدول فاضي + شريط «بيحدّث…» */
  var origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      var u = (typeof input === 'string') ? input : ((input && input.url) || '');
      var isRank = /ranking\.csv(\?|#|$)/.test(u) && !/ranking-week/.test(u);
      if (!isRank) return origFetch.apply(this, arguments);
      var args = arguments, self = this;
      return firstData().then(function (text) {
        if (text) {
          return new Response(text, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
        }
        setStale(true);
        return new Response(HEADER_ONLY, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
      });
    };
  }

  /* ---------- الجدولة ---------- */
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

  loadCount();
  paintCount();
  paintBanner();
  poll();
  schedule();
})();
