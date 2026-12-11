/* 12 Dec 2026 (Tate): motion for AMA OS and the Member Hub. Small, quick feedback so the app feels alive and answers every tap:
   buttons give a little when pressed, numbers count up, lists arrive one after another, a saved message draws its own tick,
   a mistake gives a short shake, "Loading..." shimmers, sent/booked gets a small confetti burst, checkboxes pop, tabs slide.
   Only on pages whose <html> has data-motion (AMA OS: Mark and Tate first). Nothing moves for anyone who has asked their phone
   or computer for reduced motion. Nothing here changes what a page does: it only adds classes and draws on top. */
(function () {
  if (window.AMA_MOTION) return; window.AMA_MOTION = 1;
  var root = document.documentElement, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var on = function () { return root.hasAttribute('data-motion') && !reduce; };
  var M = 'html[data-motion]';
  var css = [
    '@media (prefers-reduced-motion: no-preference) {',
    // press feedback (squash) and a quick ease out
    M + ' button:not(:disabled), ' + M + ' .btn, ' + M + ' .chip, ' + M + ' a.fv-btn, ' + M + ' a.mw-go, ' + M + ' a.mw-more { transition: transform .14s cubic-bezier(.2,.8,.2,1), box-shadow .2s, background-color .2s, border-color .2s, color .2s; }',
    M + ' button:not(:disabled):active, ' + M + ' .btn:active, ' + M + ' .chip:active, ' + M + ' a.fv-btn:active, ' + M + ' a.mw-go:active, ' + M + ' a.mw-more:active { transform: scale(.96); }',
    // cards lift a touch under the pointer (mouse only)
    '@media (hover: hover) { ' + M + ' .fr-i, ' + M + ' .fv-tile, ' + M + ' .fv-kid, ' + M + ' .tile { transition: transform .18s cubic-bezier(.2,.8,.2,1), box-shadow .18s; } ' +
      M + ' .fr-i:hover, ' + M + ' .fv-kid:hover, ' + M + ' .tile:hover { transform: translateY(-2px); box-shadow: 0 6px 18px rgba(0,0,0,.08); } }',
    // lists arrive one after another
    '@keyframes moIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }',
    M + ' .mo-in { animation: moIn .32s cubic-bezier(.2,.8,.2,1) both; }',
    // number pop
    '@keyframes moPop { 0% { transform: scale(.85); opacity: .4; } 60% { transform: scale(1.06); opacity: 1; } 100% { transform: none; } }',
    M + ' .mo-pop { display: inline-block; animation: moPop .38s cubic-bezier(.2,.8,.2,1); }',
    // a mistake shakes
    '@keyframes moShake { 0%,100% { transform: none; } 20% { transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }',
    M + ' .mo-shake { animation: moShake .36s ease-in-out; }',
    // success: the tick draws itself
    M + ' .mo-ok { display: inline-flex; align-items: center; gap: 7px; animation: moIn .25s ease-out both; }',
    M + ' .mo-tick { width: 18px; height: 18px; flex: none; } ' + M + ' .mo-tick circle { fill: currentColor; opacity: .14; transform-origin: center; animation: moPop .35s ease-out; }',
    M + ' .mo-tick path { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 16; stroke-dashoffset: 16; animation: moDraw .38s .12s cubic-bezier(.65,0,.35,1) forwards; }',
    '@keyframes moDraw { to { stroke-dashoffset: 0; } }',
    // loading text shimmers
    '@keyframes moShim { from { background-position: 150% 0; } to { background-position: -50% 0; } }',
    M + ' .mo-shim { background: linear-gradient(90deg, currentColor 35%, rgba(150,150,150,.25) 50%, currentColor 65%) 0 0 / 250% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; animation: moShim 1.4s linear infinite; }',
    // checkboxes pop when ticked
    '@keyframes moChk { 0% { transform: scale(.7); } 60% { transform: scale(1.18); } 100% { transform: none; } }',
    M + ' input[type=checkbox].mo-chk:checked { animation: moChk .3s cubic-bezier(.2,.8,.2,1); }',
    // tab underline slides in, panels fade in
    M + ' .fv-tabs button { transition: color .2s, border-color .25s; } ' + M + ' .fv-p:not([hidden]) { animation: moIn .25s ease-out both; }',
    // details open smoothly
    M + ' details[open] > :not(summary) { animation: moIn .22s ease-out both; }',
    // confetti
    '.mo-conf { position: fixed; left: 0; top: 0; width: 8px; height: 8px; border-radius: 2px; pointer-events: none; z-index: 99999; will-change: transform, opacity; }',
    '}'
  ].join('\n');
  var st = document.createElement('style'); st.id = 'amaMotion'; st.textContent = css; (document.head || root).appendChild(st);

  var seen = new Map(), now = function () { return Date.now(); };
  // 2. number pop-in: a count counts up the first time it shows, and again when it changes (not on every redraw)
  var NUM_SEL = '.fv-tile b, .tiles b, .tile b, .stats b, .kh-st b, .ls-n, .lst b, [data-count], .kpi b, .big';
  function keyOf(el) { var c = el.closest('[id]'); return (c ? c.id : '') + '|' + (el.parentElement ? el.parentElement.textContent.replace(/[\d,.$%]+/g, '#').slice(0, 80) : ''); }
  function countUp(el) {
    if (el.__mo) return; var t = (el.textContent || '').trim(), m = /^(\D{0,2})([\d,]+)(\D{0,12})$/.exec(t); if (!m) return;
    var to = +m[2].replace(/,/g, ''); if (!isFinite(to)) return; var k = keyOf(el), was = seen.get(k); seen.set(k, to);
    if (was === to) return; el.__mo = 1;
    if (to < 3 || to > 1e6) { el.classList.add('mo-pop'); return; }
    var from = was != null && was < to ? was : 0, t0 = performance.now(), dur = Math.min(900, 380 + Math.log10(to + 1) * 160), comma = /,/.test(m[2]);
    var fmt = function (v) { return m[1] + (comma ? v.toLocaleString('en-AU') : String(v)) + m[3]; };
    (function step(t1) { var p = Math.min(1, (t1 - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(Math.round(from + (to - from) * e)); if (p < 1) requestAnimationFrame(step); else el.textContent = t; })(t0);
  }
  // 3. staggering: card lists arrive one after another (once per list, not on every refresh)
  var CARD = '.card, .fr-i, .fv-card, .fw-card, .tile, .box, .mcc, .hb-fu, .fv-kid, .fv-tile, .kf, .kh, .inv-r, .fw-ev, .hf-r, .fd-i';
  function stagger(list) {
    var c = list.closest('[id]'), k = 'L' + (c ? c.id : '') + '|' + list.className, t = seen.get(k); if (t && now() - t < 20000) return; seen.set(k, now());
    var kids = Array.prototype.filter.call(list.children, function (x) { return x.matches && x.matches(CARD); }).slice(0, 14);
    kids.forEach(function (x, i) { x.style.animationDelay = (i * 35) + 'ms'; x.classList.add('mo-in'); setTimeout(function () { x.classList.remove('mo-in'); x.style.animationDelay = ''; }, 700 + i * 35); });
  }
  // 4. confetti burst (sent, booked)
  window.AMA_CONFETTI = function (x, y) {
    if (!on()) return; var C = ['#ffd200', '#1B7A3D', '#2563eb', '#e8473c', '#7d3cff', '#f08a24'];
    for (var i = 0; i < 22; i++) { (function (i) { var d = document.createElement('i'); d.className = 'mo-conf'; d.style.background = C[i % C.length]; document.body.appendChild(d);
      var a = (Math.PI * 2 * i) / 22 + Math.random() * .4, v = 70 + Math.random() * 90, dx = Math.cos(a) * v, dy = Math.sin(a) * v - 60, r = Math.random() * 540;
      var an = d.animate([{ transform: 'translate(' + x + 'px,' + y + 'px) rotate(0)', opacity: 1 }, { transform: 'translate(' + (x + dx) + 'px,' + (y + dy + 140) + 'px) rotate(' + r + 'deg)', opacity: 0 }],
        { duration: 800 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.4,1)' }); an.onfinish = function () { d.remove(); }; })(i); }
  };
  // 5. messages: success draws a tick, a mistake shakes
  var OK = /^(saved|sent|done|booked|logged|added|copied|approved|updated|removed|recorded|ticked|all done|thanks)\b/i;
  var TICK = '<svg class="mo-tick" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10"/><path d="M5.5 10.5l3 3 6-6.5"/></svg>';
  function msg(el) {
    var t = (el.textContent || '').trim(); if (!t || el.__moT === t) return; el.__moT = t;
    var bad = el.classList.contains('err') || /\berr(or)?\b/.test(el.className);
    if (bad) { el.classList.remove('mo-shake'); void el.offsetWidth; el.classList.add('mo-shake'); return; }
    if ((el.classList.contains('ok') || OK.test(t)) && !el.querySelector('.mo-tick') && OK.test(t)) {
      el.__moT = null; el.innerHTML = TICK + '<span>' + el.innerHTML + '</span>'; el.__moT = (el.textContent || '').trim(); el.classList.add('mo-ok');
      if (/^(sent|booked)\b/i.test(t)) { var r = el.getBoundingClientRect(); window.AMA_CONFETTI(r.left + 12, r.top + r.height / 2); } }
  }
  function isMsg(el) { return el.nodeType === 1 && (el.classList.contains('msg') || /Msg$|-msg$/.test(el.id || '') || el.hasAttribute('data-hrmsg')); }
  function scan(n) {
    if (!n || n.nodeType !== 1) return;
    var LOAD = /^(loading|getting|searching|checking)\b/i;
    [n].concat(Array.prototype.slice.call(n.querySelectorAll('.mo-shim'))).forEach(function (x) { if (x.classList.contains('mo-shim') && !LOAD.test((x.textContent || '').trim())) x.classList.remove('mo-shim'); });
    var up = n.closest && n.closest('.mo-shim'); if (up && !LOAD.test((up.textContent || '').trim())) up.classList.remove('mo-shim');
    if (n.matches(NUM_SEL)) countUp(n); Array.prototype.forEach.call(n.querySelectorAll(NUM_SEL), countUp);
    if (n.matches('p.note, .hb-empty, .fw-m, p') && /^(loading|getting|searching|checking)\b/i.test((n.textContent || '').trim())) n.classList.add('mo-shim');
    Array.prototype.forEach.call(n.querySelectorAll('p.note, .hb-empty, p'), function (p) { if (/^(loading|getting|searching|checking)\b/i.test((p.textContent || '').trim()) && p.children.length < 2) p.classList.add('mo-shim'); });
    if (isMsg(n)) msg(n); Array.prototype.forEach.call(n.querySelectorAll('.msg, [id$="Msg"], [data-hrmsg]'), msg);
    Array.prototype.forEach.call(n.querySelectorAll('input[type=checkbox]:not(.mo-chk)'), function (c) { c.classList.add('mo-chk'); });
    var lists = []; if (n.children && n.children.length > 1) lists.push(n); Array.prototype.forEach.call(n.querySelectorAll('div, section, ul'), function (d) { if (d.children.length > 1 && d.children.length < 200 && d.firstElementChild && d.firstElementChild.matches(CARD)) lists.push(d); });
    lists.slice(0, 12).forEach(function (l) { if (l.firstElementChild && l.firstElementChild.matches && l.firstElementChild.matches(CARD)) stagger(l); });
  }
  var q = [], tq = 0;
  function flush() { tq = 0; if (!on()) { q = []; return; } var a = q; q = []; var done = new Set(); a.forEach(function (n) { if (n.isConnected && !done.has(n)) { done.add(n); try { scan(n); } catch (e) {} } }); }
  new MutationObserver(function (ms) {
    if (!on()) return;
    for (var i = 0; i < ms.length; i++) { var m = ms[i], t = m.target;
      if (m.type === 'childList') { if (t.nodeType === 1 && t.closest && t.closest('.mo-conf')) continue; for (var j = 0; j < m.addedNodes.length; j++) { var a = m.addedNodes[j]; if (a.nodeType === 1 && a.className !== 'mo-conf') q.push(a); else if (a.nodeType === 3 && t.nodeType === 1) q.push(t); } }
      else if (m.type === 'characterData' && t.parentElement) q.push(t.parentElement);
      else if (m.type === 'attributes' && t.nodeType === 1 && isMsg(t)) q.push(t); }
    if (q.length && !tq) tq = requestAnimationFrame(flush);
  }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  // the elements already on the page when motion is switched on
  window.AMA_MOTION_SCAN = function () { if (on() && document.body) scan(document.body); };
})();
