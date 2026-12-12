/* 12 Dec 2026 (Mark: "can it have a massive upgrade that makes the whole thing easier to run, modern, efficient, the best possible
   standard" ... "yes do it"). The executive meeting as a meeting room with three modes:
   - Prepare: who's ready, the AI brief, the numbers at a glance, everyone's updates (your own first).
   - Run: agenda on the left (time budget per section, amber then red when over), one section at a time in the middle, decisions and
     actions captured on the right. Keys: arrows move, A adds an action, D jumps to decisions.
   - Follow up: Summary AI to notes, the actions board by owner, decisions log and search.
   It reorganises the sections exec.js draws (data and saving unchanged), so notes and actions carry straight over. Mark and Tate first. */
(function(){
  var MODE = 'prepare', CUR = '', WOW = null, WOWM = '', busy = false;
  try { MODE = localStorage.getItem('amaosRoomMode') || 'prepare'; } catch (e) { }
  function P(b){ return window.AMA_HUB_POST(b); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function me(){ return String((window.AMA_HUB_USER || {}).name || '').toLowerCase().split(' ')[0]; }
  function on(){ return ['mark', 'tate'].indexOf(me()) > -1; }
  function E(){ return window.AMA_EXEC_STATE ? window.AMA_EXEC_STATE() : null; }
  function mk(){ var e = E(); return e ? e.meeting : ''; }
  function run(){ try { return JSON.parse(localStorage.getItem('amaosMeet:run:' + mk()) || 'null'); } catch (e) { return null; } }
  function mmss(s){ s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), x = s % 60; return m + ':' + (x < 10 ? '0' : '') + x; }
  var BUDGET = { exA: 8, exD: 0, ex1: 6, ex2: 4, ex3: 3, ex4: 3, ex5: 3, exG: 3, exR: 3, exO: 5, exS: 3 }; // minutes; each person 5
  function budget(k){ return BUDGET[k] != null ? BUDGET[k] : /^exP/.test(k) ? 5 : 3; }
  function group(k){ return k === 'exD' ? 'dec' : k === 'exA' ? 'act' : /^exP/.test(k) ? 'people' : k === 'exO' || k === 'exS' ? 'close' : 'numbers'; }
  var GROUPS = [['act', "Last week's actions"], ['numbers', 'Numbers'], ['people', 'Updates'], ['close', 'Wrap up']];

  function css(){
    if (document.getElementById('rmCss')) return; var s = document.createElement('style'); s.id = 'rmCss';
    s.textContent = [
      '#tabExec.rm .ex-nav{display:none}#tabExec.rm .ex-page .ex-box>h2.sec{display:none}',
      '#rmBar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px}#rmBar h2{margin:0;font-size:22px;letter-spacing:-.01em}#rmBar .rm-sub{color:#566a5e;font-size:13px}',
      '#rmBar .rm-tabs{margin-left:auto;display:inline-flex;background:#e9eeeb;border-radius:999px;padding:4px;gap:2px}#rmBar .rm-tabs button{border:none;background:transparent;font:inherit;font-weight:600;font-size:14px;padding:8px 16px;border-radius:999px;cursor:pointer;color:#3b4c41}#rmBar .rm-tabs button.on{background:#fff;color:#15241b;box-shadow:0 1px 3px rgba(16,40,25,.15)}',
      '#tabExec.rm .rm-sec{background:#fff;border:1px solid #e1e7e3;border-radius:16px;padding:16px 18px;margin:0 0 12px}#tabExec.rm .rm-sec>h3:first-child{margin:0 0 10px;font-size:18px;color:#15241b}',
      '#tabExec.rm .ex-card{background:#f7f9f8;border:1px solid #eef2ef;border-radius:12px}#tabExec.rm .ex-box textarea{background:#fff}',
      '#tabExec.rm #mtPanel.run{position:static;box-shadow:none}#tabExec.rm #mtPanel .mt-agenda{display:none}#tabExec.rm #mtPanel > .mt-row:first-child > span.ex-mini:not([id]){display:none}',
      '#tabExec.rm #mtMore table,#tabExec.rm #mtMore .mm-k:first-of-type{display:none}#tabExec.rm .rm-sec [data-exid] select[data-exstatus]{display:none}#tabExec.rm #rmBoard select[data-exstatus]{display:block}#tabExec.rm .rm-sec [data-exid]{padding:10px 0 10px 10px!important}#tabExec.rm .rm-sec [data-exid] .ex-gh{padding:4px 10px;font-size:12px}#rmHead{display:flex;gap:8px;align-items:center;font-size:13px}#rmHead select{padding:4px 8px}',
      '#rmHead{margin:0 0 10px}#tabExec.rm .rm-hide{display:none!important}',
      '#rmGlance{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 12px}.rm-tile{background:#fff;border:1px solid #e1e7e3;border-radius:14px;padding:12px 14px}.rm-tile .l{font-size:12px;color:#566a5e;font-weight:600}.rm-tile .v{font-size:26px;font-weight:800;line-height:1.1;margin:4px 0 2px;font-variant-numeric:tabular-nums}.rm-tile .d{font-size:12px}.rm-tile .d.good{color:#1B7A3D}.rm-tile .d.bad{color:#c0392b}.rm-tile .d.flat{color:#566a5e}.rm-tile svg{display:block;margin-top:6px}',
      /* run mode */
      '#tabExec.rm-run .rm-grid{display:grid;grid-template-columns:240px minmax(0,1fr) 340px;gap:14px;align-items:start}#rmAgenda,#rmSide{position:sticky;top:10px;max-height:calc(100vh - 20px);overflow:auto}',
      '#rmAgenda{background:#fff;border:1px solid #e1e7e3;border-radius:16px;padding:10px}#rmAgenda .g{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#566a5e;margin:10px 6px 4px}#rmAgenda .g:first-child{margin-top:2px}',
      '#rmAgenda button{display:flex;width:100%;align-items:center;gap:8px;border:none;background:none;font:inherit;font-size:14px;text-align:left;padding:7px 8px;border-radius:10px;cursor:pointer;color:#15241b}#rmAgenda button:hover{background:#f3f5f4}#rmAgenda button.on{background:#fff4c2;font-weight:700}#rmAgenda button .t{margin-left:auto;font-size:12px;color:#566a5e;font-variant-numeric:tabular-nums}#rmAgenda button .t.amber{color:#a66b00;font-weight:700}#rmAgenda button .t.red{color:#c0392b;font-weight:700}#rmAgenda button.done{color:#77897e}',
      '#rmSide .rm-sec{padding:12px 14px}#rmSide h3{font-size:15px!important}#rmMain .rm-step{display:flex;gap:8px;justify-content:space-between;margin:4px 0 0}#rmMain .rm-sec{min-height:200px}#rmMain .rm-sec>h3:first-child{font-size:22px}',
      '@media(max-width:1100px){#tabExec.rm-run .rm-grid{grid-template-columns:1fr}#rmAgenda,#rmSide{position:static;max-height:none}#rmAgenda{display:flex;flex-wrap:wrap;gap:4px}#rmAgenda .g{display:none}#rmAgenda button{width:auto}}',
      /* follow up: actions board */
      '#rmBoard{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}#rmBoard .col{background:#f3f5f4;border-radius:14px;padding:10px}#rmBoard .col h4{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#566a5e}#rmBoard .it{background:#fff;border:1px solid #e1e7e3;border-radius:12px;padding:9px 10px;margin:0 0 8px;font-size:14px}#rmBoard .it.late{border-left:4px solid #c0392b}#rmBoard .it .m{font-size:12px;color:#566a5e;margin-top:3px}#rmBoard .it select{margin:6px 0 0!important;width:100%;max-width:100%;box-sizing:border-box;font-size:13px;padding:4px 6px}#rmBoard .it b{font-weight:600;font-size:13px;display:block}#rmBoard .col{min-width:0;max-height:70vh;overflow:auto}',
      '@media(max-width:900px){#rmGlance{grid-template-columns:repeat(2,minmax(0,1fr))}#rmBoard{grid-template-columns:1fr 1fr}}@media(max-width:560px){#rmBoard{grid-template-columns:1fr}}'
    ].join('');
    document.head.appendChild(s);
  }
  /* wrap exec.js's flat page into one block per section */
  function wrap(body){
    if (body.__rmWrapped === body.childElementCount && body.querySelector(':scope > .rm-grid, :scope > .rm-sec')) return;
    var kids = [].slice.call(body.children), cur = null, head = document.createElement('div'); head.id = 'rmHead';
    var secs = [];
    kids.forEach(function(n){
      if (n.id === 'rmHead' || n.classList.contains('rm-grid') || n.id === 'rmGlance') return;
      if (n.tagName === 'H3' && n.id) { cur = document.createElement('section'); cur.className = 'rm-sec'; cur.setAttribute('data-k', n.id); secs.push(cur); body.insertBefore(cur, n); cur.appendChild(n); return; }
      if (cur) cur.appendChild(n); else head.appendChild(n);
    });
    if (head.childNodes.length) body.insertBefore(head, body.firstChild);
    body.__rmWrapped = body.childElementCount;
  }
  function sections(){ return [].slice.call(document.querySelectorAll('#tabExec .rm-sec[data-k]')); }
  function title(sec){ var h = sec.querySelector('h3'); if (!h) return sec.getAttribute('data-k'); var t = '';
    [].forEach.call(h.childNodes, function(n){ if (n.nodeType === 3 || !(n.classList && n.classList.contains('ex-mini'))) t += n.textContent; });
    return t.replace(/\s+/g, ' ').replace(/^\d+\.\s*/, '').replace(/\s*\(.*\)\s*$/, '').replace(/ for the week$/, '').replace(/^Weekly overview by school$/, 'Overview').replace(/^Retention: attendance and absentees$/, 'Retention').trim(); }
  function agendaKeys(){ var S = sections().map(function(s){ return s.getAttribute('data-k'); }); var order = [];
    GROUPS.forEach(function(g){ S.forEach(function(k){ if (group(k) === g[0]) order.push(k); }); }); return order; }
  function spent(k){ var r = run(); if (!r) return 0; var t = (r.times && r.times[k]) || 0; if (r.agenda && r.agenda[r.i] && r.agenda[r.i].k === k) t += (Date.now() - r.secStart) / 1000; return t; }
  function spark(series, good){ if (!series || series.length < 3) return ''; var w = 140, h = 30, mx = Math.max.apply(null, series), mn = Math.min.apply(null, series), rg = mx - mn || 1;
    var pts = series.map(function(v, i){ return (i * w / (series.length - 1)).toFixed(1) + ',' + (h - 3 - (v - mn) / rg * (h - 6)).toFixed(1); }).join(' ');
    return '<svg width="100%" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="' + (good ? '#1B7A3D' : '#8a9a90') + '" stroke-width="2" vector-effect="non-scaling-stroke" points="' + pts + '"/></svg>'; }
  function glance(){
    var W = WOW || []; if (!W.length) return '';
    return W.map(function(r){ var up = r.now > r.prev, dn = r.now < r.prev, good = (up && r.up !== false) || (dn && r.up === false), d = r.now - r.prev, money = /\$/.test(r.label);
      var f = function(v){ return money ? '$' + Math.round(v).toLocaleString('en-AU') : v; };
      return '<div class="rm-tile"><div class="l">' + esc(r.label.replace(' $ a week', ' $/wk')) + '</div><div class="v">' + f(r.now) + '</div><div class="d ' + (!d ? 'flat' : good ? 'good' : 'bad') + '">' + (!d ? 'Same as last week' : (d > 0 ? '▲ ' : '▼ ') + f(Math.abs(d)) + ' on last week') + '</div><div class="d flat">4-week avg ' + f(r.avg4) + '</div>' + spark(r.series, good) + '</div>'; }).join('');
  }
  function loadWow(){ var m = mk(); if (!m || WOWM === m || busy) return; busy = true; WOWM = m;
    P({ kind: 'meetbrief', meeting: m, wowOnly: true }).then(function(j){ busy = false; if (j && j.ok) { WOW = j.wow; layout(); } }).catch(function(){ busy = false; }); }

  function bar(){
    var b = document.getElementById('rmBar'), box = document.querySelector('#tabExec .ex-box'); if (!box) return;
    if (!b) { b = document.createElement('div'); b.id = 'rmBar'; box.insertBefore(b, box.firstChild); }
    var e = E(), p = (mk() || '').split('-'), d = p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    var html = '<h2>Executive meeting</h2><span class="rm-sub">' + esc(d) + (e && e.meeting === e.current ? ' · 12pm' : '') + '</span><div class="rm-tabs" role="tablist">' +
      [['prepare', 'Prepare'], ['run', 'Run'], ['follow', 'Follow up']].map(function(t){ return '<button type="button" role="tab" data-rm="' + t[0] + '" class="' + (MODE === t[0] ? 'on' : '') + '" aria-selected="' + (MODE === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (b.__h !== html) { b.innerHTML = html; b.__h = html; }
  }
  function board(){
    var e = E(); if (!e) return ''; var A = (e.actions || []), today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    var cols = [['open', 'Open'], ['in progress', 'In progress'], ['waiting', 'Waiting'], ['done', 'Done']];
    return '<section class="rm-sec" id="rmBoardSec"><h3>Actions board</h3><div class="ex-mini" style="margin:-4px 0 10px">Every open action by status. Change a status here and it saves straight away.</div><div id="rmBoard">' + cols.map(function(c){
      var L = A.filter(function(a){ return (a.status || 'open') === c[0]; }).sort(function(x, y){ return String(x.owner).localeCompare(String(y.owner)); });
      return '<div class="col"><h4>' + c[1] + ' (' + L.length + ')</h4>' + L.map(function(a){ var late = c[0] !== 'done' && a.due && a.due < today;
        return '<div class="it' + (late ? ' late' : '') + '" data-exid="' + esc(a.id) + '"><b>' + esc(a.action) + '</b><div class="m">' + esc(a.owner || 'No owner') + (a.due ? ' · due ' + esc(new Date(a.due + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) : '') + (late ? ' · <span style="color:#c0392b;font-weight:700">overdue</span>' : '') + '</div><select data-exstatus="1">' + ['open', 'in progress', 'waiting', 'done', 'dropped'].map(function(s){ return '<option value="' + s + '"' + (s === (a.status || 'open') ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>'; }).join('') + '</select></div>'; }).join('') + '</div>'; }).join('') + '</div></section>';
  }
  function layout(){
    var pg = document.getElementById('tabExec'), body = document.querySelector('#tabExec .ex-body'); if (!pg || pg.hidden || !body || !E() || !on()) return;
    css(); pg.classList.add('rm'); pg.classList.toggle('rm-run', MODE === 'run'); bar(); wrap(body); loadWow();
    var S = sections(), keys = agendaKeys(); if (!S.length) return;
    var more = document.getElementById('mtMore'), panel = document.getElementById('mtPanel');
    var grid = body.querySelector(':scope > .rm-grid'); if (!grid) { grid = document.createElement('div'); grid.className = 'rm-grid'; grid.innerHTML = '<nav id="rmAgenda" aria-label="Agenda"></nav><div id="rmMain"></div><aside id="rmSide"></aside>'; body.appendChild(grid); }
    var main = grid.querySelector('#rmMain'), side = grid.querySelector('#rmSide'), ag = grid.querySelector('#rmAgenda');
    var gl = document.getElementById('rmGlance'); if (!gl) { gl = document.createElement('div'); gl.id = 'rmGlance'; } var gh = glance(); if (gl.__h !== gh) { gl.innerHTML = gh; gl.__h = gh; }
    var byK = {}; S.forEach(function(s){ byK[s.getAttribute('data-k')] = s; });
    if (MODE === 'run') {
      ag.classList.remove('rm-hide'); side.classList.remove('rm-hide');
      var r = run(); if (r && r.agenda && r.agenda[r.i] && byK[r.agenda[r.i].k] && run.__last !== r.i + ':' + r.start) { CUR = r.agenda[r.i].k; run.__last = r.i + ':' + r.start; }
      if (!CUR || !byK[CUR] || CUR === 'exD') CUR = keys.filter(function(k){ return k !== 'exD'; })[0];
      var ah = GROUPS.map(function(g){ var ks = keys.filter(function(k){ return group(k) === g[0]; }); if (!ks.length) return '';
        return '<div class="g">' + g[1] + '</div>' + ks.map(function(k){ var sp = spent(k), b = budget(k) * 60, cls = sp > b && b ? 'red' : sp > b * 0.8 && b ? 'amber' : '';
          return '<button type="button" data-rmgo="' + k + '" class="' + (k === CUR ? 'on' : '') + (sp && k !== CUR ? ' done' : '') + '"><span>' + esc(title(byK[k])) + '</span><span class="t ' + cls + '">' + (sp ? mmss(sp) + ' / ' : '') + budget(k) + 'm</span></button>'; }).join(''); }).join('');
      if (ag.__h !== ah) { ag.innerHTML = ah; ag.__h = ah; }
      S.forEach(function(s){ var k = s.getAttribute('data-k');
        if (k === 'exD' || k === 'exA') { if (s.parentNode !== side) side.appendChild(s); s.classList.remove('rm-hide'); if (k === 'exA' && CUR === 'exA') { if (s.parentNode !== main) main.appendChild(s); } return; }
        if (s.parentNode !== main) main.appendChild(s); s.classList.toggle('rm-hide', k !== CUR); });
      if (byK.exD && byK.exD.parentNode !== side) side.insertBefore(byK.exD, side.firstChild);
      if (CUR !== 'exA' && byK.exA && byK.exA.parentNode !== side) side.appendChild(byK.exA);
      if (group(CUR) === 'numbers') { if (gl.parentNode !== main || main.firstChild !== gl) main.insertBefore(gl, main.firstChild); gl.classList.remove('rm-hide'); } else gl.classList.add('rm-hide');
      var i = keys.indexOf(CUR), stp = main.querySelector('.rm-step'); if (!stp) { stp = document.createElement('div'); stp.className = 'rm-step'; }
      var sh = '<button type="button" class="ex-gh" data-rmstep="-1"' + (i <= 0 ? ' disabled' : '') + '>← ' + (i > 0 ? esc(title(byK[keys[i - 1]])) : 'Back') + '</button><button type="button" class="ex-go" data-rmstep="1"' + (i >= keys.length - 1 ? ' disabled' : '') + '>' + (i < keys.length - 1 ? esc(title(byK[keys[i + 1]])) + ' →' : 'End') + '</button>';
      if (stp.__h !== sh) { stp.innerHTML = sh; stp.__h = sh; } main.appendChild(stp);
      if (more) more.classList.add('rm-hide');
      var bd = document.getElementById('rmBoardSec'); if (bd) bd.remove();
    } else {
      ag.classList.add('rm-hide'); side.classList.add('rm-hide');
      var stp2 = main.querySelector('.rm-step'); if (stp2) stp2.remove();
      var mine = me(), order = MODE === 'prepare' ? ['people', 'numbers', 'dec', 'act', 'close'] : ['dec', 'act', 'close', 'people', 'numbers'];
      var ks2 = keys.slice().concat(byK.exD ? ['exD'] : []).filter(function(k, j, a){ return a.indexOf(k) === j; }).sort(function(a, b){ var ga = order.indexOf(group(a)), gb = order.indexOf(group(b)); if (ga !== gb) return ga - gb;
        if (a === 'exP' + mine) return -1; if (b === 'exP' + mine) return 1; return keys.indexOf(a) - keys.indexOf(b); });
      ks2.forEach(function(k){ var s = byK[k]; if (!s) return; main.appendChild(s); s.classList.toggle('rm-hide', MODE === 'follow' && group(k) !== 'dec' && group(k) !== 'close'); });
      if (MODE === 'prepare') { if (more) more.classList.remove('rm-hide'); main.insertBefore(gl, main.firstChild); gl.classList.remove('rm-hide'); var bd2 = document.getElementById('rmBoardSec'); if (bd2) bd2.remove(); }
      else { if (more) more.classList.add('rm-hide'); gl.classList.add('rm-hide');
        var bh = board(), bd3 = document.getElementById('rmBoardSec'); if (!bd3 || bd3.__h !== bh) { var t = document.createElement('div'); t.innerHTML = bh; var nb = t.firstChild; nb.__h = bh; if (bd3) bd3.replaceWith(nb); else main.insertBefore(nb, main.firstChild); }
        if (panel && !document.getElementById('mtText')) { var tg = document.getElementById('mtToggle'); if (tg && /Summary AI/.test(tg.textContent)) tg.click(); } }
    }
  }
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var m = t.closest('[data-rm]'); if (m && t.closest('#rmBar')) { MODE = m.getAttribute('data-rm'); try { localStorage.setItem('amaosRoomMode', MODE); } catch (x) { } layout(); window.scrollTo(0, 0); return; }
    var g = t.closest('[data-rmgo]'); if (g) { CUR = g.getAttribute('data-rmgo'); layout(); var mn = document.getElementById('rmMain'); if (mn) mn.scrollIntoView({ block: 'start' }); return; }
    var st = t.closest('[data-rmstep]'); if (st && !st.disabled) { step(+st.getAttribute('data-rmstep')); return; }
  });
  function step(d){ var keys = agendaKeys(), i = keys.indexOf(CUR); if (i < 0) i = 0; var n = keys[Math.max(0, Math.min(keys.length - 1, i + d))]; if (n === 'exD') n = keys[Math.max(0, Math.min(keys.length - 1, i + 2 * d))]; CUR = n; layout(); }
  document.addEventListener('keydown', function(e){
    if (MODE !== 'run' || document.getElementById('mtShow')) return; var pg = document.getElementById('tabExec'); if (!pg || pg.hidden) return;
    var tg = e.target && e.target.tagName; if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'a' || e.key === 'A') { var a = document.getElementById('exAT'); if (a) { e.preventDefault(); a.scrollIntoView({ block: 'center' }); a.focus(); } }
    else if (e.key === 'd' || e.key === 'D') { var d = document.querySelector('#tabExec textarea[data-exsec="meeting:decisions"]'); if (d) { e.preventDefault(); d.scrollIntoView({ block: 'center' }); d.focus(); } }
  });
  /* exec.js redraws its page after every load and save; put the room back each time */
  var t = null; function soon(){ clearTimeout(t); t = setTimeout(layout, 30); }
  var obs = new MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) { var x = ms[i].target; if (x.closest && x.closest('#rmAgenda, #rmBar, .rm-step, #rmGlance')) continue; soon(); return; } });
  setInterval(function(){ var b = document.querySelector('#tabExec .ex-body'); if (b && !b.__rmObs && on()) { b.__rmObs = 1; obs.observe(b, { childList: true }); layout(); } if (MODE === 'run') layout(); }, 1000);
})();
