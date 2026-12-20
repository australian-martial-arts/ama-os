/* 15 Dec 2026 (Tate): Promotions as its own AMA OS page (was the hub's pop-up, run through hubscreens.js).
   Same server calls (kind 'promo': read by AMA OS, changes through the hub as the signed-in person), same tabs:
   Today & tomorrow (tick in, hand-outs, joined), People, Promotions, Follow-ups, Add/Edit, Texts.
   Book a session opens AMA OS's Book screen filled in from the family (the pop-up's #book/c/ link went nowhere). */
(function () {
  var S = { tab: 'today', d: null, ppl: null, chk: null, edit: null, msg: '', info: {}, wins: null, winsAt: 0, el: null };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var P = function (b) { b.kind = 'promo'; return window.AMAOS_HUBACT ? window.AMAOS_HUBACT(b) : Promise.resolve({ ok: false, error: 'Sign in again.' }); };
  // 20 Dec 2026 (Tate: "add joined from EFC"): a promotion family who is already a member in EFC (enrolled since the promotion), even if nobody pressed They joined
  var efcTag = function (x) { return x && !x.joined && x.efcJoin ? '<span class="pr-tag g" title="' + esc(x.efcJoin.kids) + '">Joined in EFC · enrolled ' + esc(fmt(x.efcJoin.d)) + '</span>' : ''; };
  var fmt = function (d) { if (!d) return ''; var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? String(d) : x.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }); };
  var $q = function (s) { return S.el ? S.el.querySelector(s) : null; };

  function css() {
    if (document.getElementById('prCss')) return;
    var st = document.createElement('style'); st.id = 'prCss';
    // 15 Dec 2026 (Tate): redone in AMA OS's own colours (works in dark mode), calmer cards, proper form fields
    st.textContent = [
      '.pr2{max-width:980px}',
      '.pr2 .pr-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px}',
      '.pr2 .pr-top h2{margin:0 0 2px}.pr2 .pr-top p{margin:0;color:var(--ink-3);font-size:13.5px}',
      '.pr2 a{color:var(--green);font-weight:600;text-decoration:none}.pr2 a:hover{text-decoration:underline}:root[data-theme="dark"] .pr2 a{color:var(--ok)}',
      '.pr2 .pr-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 6px}',
      '.pr2 .pr-st{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;min-width:0}',
      '.pr2 .pr-st b{display:block;font-size:26px;line-height:1.1;font-weight:800;font-variant-numeric:tabular-nums}.pr2 .pr-st span{font-size:12.5px;color:var(--ink-3)}',
      '.pr2 .pr-st.hot{border-color:var(--warn-line);background:var(--warn-bg)}.pr2 .pr-st.win b{color:var(--green)}:root[data-theme="dark"] .pr2 .pr-st.win b{color:var(--ok)}',
      '.pr2 .pr-wl{font-size:13px;color:var(--ink-2);margin:2px 0 16px}.pr2 .pr-wl b{color:var(--ink)}',
      '@media(max-width:700px){.pr2 .pr-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}',
      '.pr2 .pr-tabs{display:flex;gap:2px;overflow-x:auto;border-bottom:1px solid var(--line);margin:0 0 16px;scrollbar-width:none}.pr2 .pr-tabs::-webkit-scrollbar{display:none}',
      '.pr2 .pr-tabs button{flex:none;font:inherit;font-size:14px;font-weight:600;color:var(--ink-3);background:none;border:0;border-bottom:2px solid transparent;padding:10px 12px;margin-bottom:-1px;cursor:pointer}',
      '.pr2 .pr-tabs button:hover{color:var(--ink)}.pr2 .pr-tabs button[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--green)}',
      '.pr2 .pr-tabs i{font-style:normal;font-size:11.5px;font-weight:700;background:var(--icon);color:var(--ink-2);border-radius:999px;padding:1px 7px;margin-left:6px}',
      '.pr2 .pr-sec{display:flex;align-items:center;gap:8px;margin:20px 0 8px;font-size:15px;font-weight:800}.pr2 .pr-sec:first-child{margin-top:0}',
      '.pr2 .pr-sec small{font-size:12px;font-weight:700;background:var(--icon);color:var(--ink-2);border-radius:999px;padding:1px 8px}',
      '.pr2 .pr-sch{display:flex;align-items:center;gap:10px;font-size:12.5px;font-weight:700;color:var(--ink-3);margin:14px 0 6px}.pr2 .pr-sch:after{content:"";flex:1;height:1px;background:var(--line)}',
      '.pr2 .pr-card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:0 0 8px;box-shadow:0 1px 2px rgba(20,60,35,.04)}',
      '.pr2 .pr-card.todo{box-shadow:inset 3px 0 0 var(--gold)}.pr2 .pr-card.done{box-shadow:inset 3px 0 0 var(--ok)}',
      '.pr2 .pr-h{display:flex;justify-content:space-between;align-items:flex-start;gap:8px 12px;flex-wrap:wrap}.pr2 .pr-n{font-weight:700;font-size:15.5px}.pr2 .pr-n small{font-weight:500;color:var(--ink-3);font-size:13px}',
      '.pr2 .pr-m{font-size:13px;color:var(--ink-3);margin-top:2px}.pr2 .pr-say{margin-top:8px;font-size:14px;padding:8px 10px;border-radius:10px;background:var(--panel-2);border-left:3px solid var(--gold)}',
      '.pr2 .pr-tags{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
      '.pr2 .pr-tag{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:var(--icon);color:var(--ink-2);white-space:nowrap}',
      '.pr2 .pr-tag.y{background:color-mix(in srgb,var(--gold) 24%,transparent);color:var(--gold-ink)}',
      '.pr2 .pr-tag.g{background:color-mix(in srgb,var(--ok) 16%,transparent);color:var(--ok)}.pr2 .pr-tag.r{background:color-mix(in srgb,var(--err) 12%,transparent);color:var(--err)}',
      '.pr2 .pr-day{display:grid;grid-template-columns:78px minmax(0,1fr);gap:4px 14px}.pr2 .pr-time{font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;padding-top:1px}.pr2 .pr-time small{display:block;font-weight:500;font-size:12px;color:var(--ink-3)}',
      '@media(max-width:560px){.pr2 .pr-day{grid-template-columns:1fr}.pr2 .pr-time{display:flex;gap:6px;align-items:baseline}}',
      '.pr2 .pr-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px}',
      '.pr2 .pb{font:inherit;font-size:13.5px;font-weight:700;padding:7px 13px;border-radius:10px;border:1px solid var(--line-2);background:var(--panel);color:var(--ink);cursor:pointer;white-space:nowrap}',
      '.pr2 .pb:hover{border-color:var(--ink-3)}.pr2 .pb:disabled{opacity:.55;cursor:default}',
      '.pr2 .pb.go{background:var(--gold);border-color:var(--gold);color:#111}.pr2 .pb.go:hover{filter:brightness(.96)}',
      '.pr2 .pb.on{background:color-mix(in srgb,var(--ok) 14%,var(--panel));border-color:color-mix(in srgb,var(--ok) 45%,transparent);color:var(--ok)}',
      '.pr2 .pr-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 14px;margin-top:10px;font-size:13.5px}.pr2 .pr-dl dt{color:var(--ink-3)}.pr2 .pr-dl dd{margin:0}',
      '.pr2 .pr-bar{height:6px;border-radius:999px;background:var(--icon);overflow:hidden;margin-top:8px;max-width:260px}.pr2 .pr-bar i{display:block;height:100%;background:var(--green);border-radius:999px}',
      '.pr2 .pr-empty{padding:18px;text-align:center;color:var(--ink-3);font-size:13.5px;border:1px dashed var(--line-2);border-radius:14px}',
      '.pr2 .pr-f label{display:block;font-size:12.5px;font-weight:700;color:var(--ink-2);margin:12px 0 5px}',
      '.pr2 input:not([type=checkbox]),.pr2 select,.pr2 textarea{font:inherit;font-size:14px;width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid var(--line-2);background:var(--panel-2);color:var(--ink)}',
      '.pr2 input:focus,.pr2 select:focus,.pr2 textarea:focus{outline:2px solid var(--gold);outline-offset:0;border-color:transparent}',
      '.pr2 textarea{min-height:70px;resize:vertical}.pr2 input[type=checkbox]{accent-color:var(--green);width:16px;height:16px}',
      '.pr2 .pr-2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:640px){.pr2 .pr-2{grid-template-columns:1fr}}',
      '.pr2 .pr-chk{display:inline-flex!important;gap:7px;align-items:center;font-weight:500!important;color:var(--ink)!important;margin:0 14px 0 0!important;font-size:14px!important}',
      '.pr2 .pr-pre{white-space:pre-wrap;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:13px;margin-top:8px}',
      '.pr2 .pr-bd{display:inline-block;width:11px;height:11px;border-radius:3px;border:1px solid rgba(0,0,0,.25);vertical-align:-1px;margin-right:5px}',
      '.pr2 .pr-nbf{display:grid;grid-template-columns:minmax(0,1fr) 160px;gap:8px;margin:12px 0 10px}@media(max-width:560px){.pr2 .pr-nbf{grid-template-columns:1fr}}',
      '.pr2 .pr-nbt{display:flex;gap:4px 12px;flex-wrap:wrap;font-size:12.5px;color:var(--ink-3);margin-top:4px}',
      '.pr2 .pr-nbl{list-style:none;margin:10px 0 4px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:0 18px}',
      '.pr2 .pr-nbl li{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line);font-size:14px}.pr2 .pr-nbl li b{font-weight:600;flex:1;min-width:120px}',
      '.pr2 .pr-nbb{font-size:13px;color:var(--ink-3);white-space:nowrap}.pr2 .pr-nbb em{font-style:normal;margin:0 3px}.pr2 .pr-nbb strong{color:var(--ink);font-weight:700}',
      '.pr2 .pr-foot{font-size:12px;color:var(--ink-3);margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}',
      '.prp-b{position:fixed;left:50%;top:22%;transform:translate(-50%,0) scale(.6);opacity:0;z-index:99999;background:#111;color:#fff;border:3px solid #ffd200;border-radius:18px;padding:22px 26px;text-align:center;min-width:260px;max-width:88vw;box-shadow:0 18px 50px rgba(0,0,0,.45);animation:prpPop .45s cubic-bezier(.2,1.4,.4,1) forwards;cursor:pointer}',
      '@keyframes prpPop{to{transform:translate(-50%,0) scale(1);opacity:1}}.prp-b .t{font-size:32px;font-weight:800;color:#ffd200}.prp-b .n{font-size:21px;font-weight:700;margin-top:4px}.prp-b .s{font-size:13px;opacity:.85;margin-top:8px}',
      '.prp-c{position:fixed;top:-12px;width:9px;height:14px;z-index:99998;pointer-events:none;border-radius:2px;animation:prpFall linear forwards}@keyframes prpFall{to{transform:translate3d(var(--dx),110vh,0) rotate(var(--r));opacity:.9}}'
    ].join('');
    document.head.appendChild(st);
  }
  function party(nm, startText, W) {
    if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var cols = ['#ffd200', '#ffffff', '#111111', '#0B6A35', '#e53935'];
      for (var i = 0; i < 80; i++) { var c = document.createElement('div'); c.className = 'prp-c'; c.style.left = (Math.random() * 100) + 'vw'; c.style.background = cols[i % cols.length];
        c.style.setProperty('--dx', ((Math.random() - .5) * 240) + 'px'); c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg'); c.style.animationDuration = (1.8 + Math.random() * 1.6) + 's';
        document.body.appendChild(c); (function (e) { setTimeout(function () { e.remove(); }, 4200); })(c); }
    }
    var n = W && W.today ? W.today : 0, b = document.createElement('div'); b.className = 'prp-b';
    b.innerHTML = '<div class="t">Joined!</div><div class="n">' + esc(nm || '') + '</div><div class="s">Membership starts ' + esc(startText || 'at the end of the offer') + '. Please set that start date in EFC.</div>' +
      (n ? '<div class="s">' + n + ' joined today' + (W.month ? ' · ' + W.month + ' this month' : '') + '</div>' : '') + '<div class="s" style="opacity:.6">Tap to close</div>';
    var close = function () { b.remove(); }; b.addEventListener('click', close); document.body.appendChild(b); setTimeout(close, 5000);
    if (W) { S.wins = W; S.winsAt = Date.now(); }
  }
  function winsHtml() {
    if (!S.wins || Date.now() - S.winsAt > 60000) { if (!S.winsLoading) { S.winsLoading = 1; P({ act: 'wins' }).then(function (j) { S.winsLoading = 0; if (j && j.ok && j.wins) { S.wins = j.wins; S.winsAt = Date.now(); var w = $q('#prWins'); if (w) w.innerHTML = winsHtml(); } }, function () { S.winsLoading = 0; }); } }
    var W = S.wins || {}, d = S.d || {}, T = d.today || [], here = T.filter(function (a) { return a.here; }).length, tb = (d.toBook || []).filter(function (x) { return !x.efcJoin; }).length;
    var tile = function (n, l, c) { return '<div class="pr-st' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
    return '<div class="pr-stats">' + tile(T.length ? here + '<small style="font-size:15px;color:var(--ink-3);font-weight:700"> / ' + T.length + '</small>' : '0', 'In today, ticked in', T.length && here < T.length ? 'hot' : '') +
      tile(tb, 'Paid, nothing booked', tb ? 'hot' : '') + tile(W.today != null ? W.today : '–', 'Joined today', 'win') + tile(W.month != null ? W.month : '–', 'Joined this month', 'win') + '</div>' +
      '<p class="pr-wl">' + (W.list && W.list.length ? 'Joined today: ' + W.list.map(function (x) { return '<b>' + esc(x.name) + '</b>' + (x.by || x.at ? ' (' + esc([x.by, x.at].filter(Boolean).join(', ')) + ')' : ''); }).join(' · ') : (S.wins ? 'The first join of the day is up for grabs.' : '&nbsp;')) + '</p>';
  }
  /* 19 Dec 2026 (Tate): New belts, from the Toolkit's grading passes (ama_os.grading_new_belts, one row per pass) */
  var BC = [['black', '#1b1b1b'], ['brown', '#7a4a24'], ['red', '#d32f2f'], ['purple', '#7b3fb5'], ['blue', '#1e63d0'], ['green', '#2e9a4b'], ['orange', '#f07c16'], ['yellow', '#f4c20d'], ['white', '#ffffff'], ['master', '#c9a227']];
  function beltDot(b) { var l = String(b || '').toLowerCase(), c = '';
    if (/cho dan|red\/black|poom/.test(l)) return '<i class="pr-bd" style="background:linear-gradient(90deg,#d32f2f 50%,#1b1b1b 50%)"></i>'; for (var i = 0; i < BC.length; i++) if (l.indexOf(BC[i][0]) >= 0) { c = BC[i][1]; break; }
    return '<i class="pr-bd" style="background:' + (c || 'var(--icon)') + '"></i>'; }
  var bShort = function (b) { return String(b || '').replace(/\s*belt$/i, ''); };
  function loadBelts() {
    var C = window.AMAOS_HUBACT ? window.AMAOS_HUBACT({ kind: 'newbelts', days: S.nbDays || 28 }) : Promise.resolve({ ok: false, error: 'Sign in again.' });
    C.then(function (j) { S.nb = j || { ok: false }; if (S.tab === 'belts') draw(); else if (S.d && $q('#prTabs')) tabs(); }, function () { S.nb = { ok: false, error: 'Could not reach AMA OS. Please try again.' }; if (S.tab === 'belts') draw(); });
  }
  function beltsHtml() {
    var j = S.nb; if (!j.ok) return '<p class="msg err">' + esc(j.error || 'Could not load the new belts.') + '</p>';
    var all = j.passes || [], sch = {}; all.forEach(function (x) { sch[x.school || 'Other'] = (sch[x.school || 'Other'] || 0) + 1; });
    var q = (S.nbQ || '').toLowerCase(), list = all.filter(function (x) { return (!S.nbSch || (x.school || 'Other') === S.nbSch) && (!q || (x.name + ' ' + x.belt + ' ' + x.programme).toLowerCase().indexOf(q) >= 0); });
    var tile = function (n, l, c) { return '<div class="pr-st' + (c ? ' ' + c : '') + '"><b>' + n + '</b><span>' + l + '</span></div>'; };
    var h = '<div class="pr-stats">' + tile(j.week, 'New belts this week', 'win') + tile(j.month, 'This month', 'win') + tile(j.total, 'Last ' + j.days + ' days') + tile(Object.keys(sch).length, 'Schools') + '</div>';
    h += '<div class="pr-nbf"><input type="search" id="prNbQ" placeholder="Find a student or belt" value="' + esc(S.nbQ || '') + '">' +
      '<select id="prNbD">' + [14, 28, 60, 120].map(function (d) { return '<option value="' + d + '"' + (d === j.days ? ' selected' : '') + '>Last ' + d + ' days</option>'; }).join('') + '</select></div>';
    h += '<div class="pr-row" style="margin:0 0 12px"><button type="button" class="pb' + (!S.nbSch ? ' on' : '') + '" data-prnbs="">All (' + all.length + ')</button>' +
      Object.keys(sch).sort().map(function (s) { return '<button type="button" class="pb' + (S.nbSch === s ? ' on' : '') + '" data-prnbs="' + esc(s) + '">' + esc(s) + ' (' + sch[s] + ')</button>'; }).join('') + '</div>';
    if (!list.length) return h + '<div class="pr-empty">' + (all.length ? 'No new belts match.' : 'No grading passes in the last ' + j.days + ' days.') + '</div>';
    var groups = [], by = {}; list.forEach(function (x) { var k = x.date + '|' + (x.school || 'Other'); if (!by[k]) { by[k] = { date: x.date, school: x.school || 'Other', rows: [] }; groups.push(by[k]); } by[k].rows.push(x); });
    S.nbOpen = S.nbOpen || {};
    h += groups.map(function (g) { var k = g.date + '|' + g.school, open = S.nbOpen[k] || q, rows = open ? g.rows : g.rows.slice(0, 12), tally = {};
      g.rows.forEach(function (x) { var b = bShort(x.belt); tally[b] = (tally[b] || 0) + 1; });
      return '<div class="pr-card pr-nbg"><div class="pr-h"><div><div class="pr-n">' + esc(fmt(g.date)) + ' <small>' + esc(g.school) + '</small></div>' +
        '<div class="pr-nbt">' + Object.keys(tally).map(function (b) { return '<span>' + beltDot(b) + esc(b) + ' ' + tally[b] + '</span>'; }).join('') + '</div></div>' +
        '<span class="pr-tag g">' + g.rows.length + ' new belt' + (g.rows.length === 1 ? '' : 's') + '</span></div>' +
        '<ul class="pr-nbl">' + rows.map(function (x) { return '<li><b>' + esc(x.name) + '</b><span class="pr-nbb">' + (x.from ? beltDot(x.from) + esc(bShort(x.from)) + ' <em>→</em> ' : '') + beltDot(x.belt) + '<strong>' + esc(bShort(x.belt)) + '</strong></span>' +
          (x.programme && x.programme !== 'Taekwondo' ? '<span class="pr-tag">' + esc(x.programme) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
        (rows.length < g.rows.length ? '<button type="button" class="pb" data-prnbo="' + esc(k) + '">Show all ' + g.rows.length + '</button>' : '') + '</div>'; }).join('');
    return h + '<p class="pr-foot">From the Toolkit\'s grading results. Each pass is kept even if the grading entry changes later.</p>';
  }
  function shell() {
    S.el.innerHTML = '<div class="pr2"><div class="pr-top"><div><h2 class="sec">Promotions</h2><p>Who is coming in on an offer, what to hand out, their sessions and joining.</p></div></div>' +
      '<div id="prWins"></div><div class="pr-tabs" id="prTabs" role="tablist"></div><div id="prBody"><p class="note">Loading…</p></div></div>';
  }
  function tabs() {
    var d = S.d || {}, nT = (d.today || []).length + (d.tomorrow || []).length + (d.toBook || []).filter(function (x) { return !x.efcJoin; }).length;
    var t = [['today', 'Today & tomorrow', nT], ['people', 'People', S.ppl && S.ppl.people ? S.ppl.people.length : 0], ['promos', 'Promotions', (d.promos || []).length]];
    t.push(['belts', 'New belts', S.nb && S.nb.ok ? S.nb.week : 0]);
    if (d.head) t.push(['fu', 'Follow-ups', 0]);
    if (d.can) t.push(['add', S.edit && S.edit.id ? 'Edit promotion' : 'Add a promotion', 0]);
    if (d.head) t.push(['log', 'Texts', 0]);
    $q('#prTabs').innerHTML = t.map(function (x) { return '<button type="button" role="tab" data-prtab="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + esc(x[1]) + (x[2] ? '<i>' + x[2] + '</i>' : '') + '</button>'; }).join('');
  }
  function load() {
    var b = $q('#prBody'); if (b && !S.d) b.innerHTML = '<p class="note">Loading…</p>';
    P({ act: 'list' }).then(function (j) { if (!S.el || !$q('#prBody')) return; if (!j || !j.ok) { $q('#prBody').innerHTML = '<p class="msg err">' + esc((j && j.error) || 'Could not load.') + '</p>'; return; } S.d = j; draw(); },
      function () { if ($q('#prBody')) $q('#prBody').innerHTML = '<p class="msg err">Could not reach AMA OS. Please try again.</p>'; });
  }
  function draw() {
    if (!S.d) return; tabs(); var w = $q('#prWins'); if (w) w.innerHTML = winsHtml(); var b = $q('#prBody');
    if (S.tab === 'today') b.innerHTML = toBookHtml() + dayHtml(S.d.today, 'Today') + dayHtml(S.d.tomorrow, 'Tomorrow (' + fmt(S.d.tmr) + ')', true);
    else if (S.tab === 'promos') b.innerHTML = promosHtml();
    else if (S.tab === 'people') {
      if (!S.ppl) { b.innerHTML = '<p class="note">Loading…</p>'; P({ act: 'people' }).then(function (j) { S.ppl = j || {}; if (S.tab === 'people') draw();
        var need = ((j && j.people) || []).map(function (x) { return x.cid; }).filter(function (c) { return !S.info[c]; });
        if (need.length) P({ act: 'pinfo', cids: need }).then(function (k) { if (k && k.info) { Object.keys(k.info).forEach(function (c) { S.info[c] = k.info[c]; }); if (S.tab === 'people') draw(); } }); }); }
      else b.innerHTML = peopleHtml();
    }
    else if (S.tab === 'fu') { if (!S.chk) { b.innerHTML = '<p class="note">Loading… (this checks every booking, give it a moment)</p>'; P({ act: 'checks' }).then(function (j) { S.chk = j || {}; if (S.tab === 'fu') draw(); }); } else b.innerHTML = fuHtml(); }
    else if (S.tab === 'belts') { if (!S.nb) { b.innerHTML = '<p class="note">Loading…</p>'; loadBelts(); } else b.innerHTML = beltsHtml(); }
    else if (S.tab === 'add') b.innerHTML = formHtml();
    else if (S.tab === 'log') { b.innerHTML = '<p class="note">Loading…</p>'; P({ act: 'log' }).then(function (j) { if (S.tab === 'log') b.innerHTML = logHtml(j); }); }
  }
  var sec = function (t, n) { return '<h3 class="pr-sec">' + t + (n != null ? '<small>' + n + '</small>' : '') + '</h3>'; };
  var empty = function (t) { return '<div class="pr-empty">' + t + '</div>'; };
  var tel = function (p) { return p ? '<a href="tel:' + esc(String(p).replace(/\s/g, '')) + '">' + esc(p) + '</a>' : ''; };
  var bar = function (label) { var m = /(\d+)\s*of\s*(\d+)/.exec(String(label || '')); if (!m || !+m[2]) return ''; return '<div class="pr-bar" title="' + esc(label) + '"><i style="width:' + Math.min(100, Math.round(100 * m[1] / m[2])) + '%"></i></div>'; };
  function bookBtn(cid, done) { return '<button type="button" class="pb go" data-prbook="' + esc(cid) + '">' + (done ? 'Book next session' : 'Book first session') + '</button>'; }
  function toBookHtml() {
    var L = (S.d.toBook || []).filter(function (x) { return !x.efcJoin; }); if (!L.length) return '';
    return sec('Paid, nothing booked', L.length) + L.map(function (x) {
      return '<div class="pr-card todo"><div class="pr-h"><div><div class="pr-n">' + esc(x.name) + (x.kids && x.kids.length ? ' <small>for ' + esc(x.kids.join(', ')) + '</small>' : '') + '</div>' +
        '<div class="pr-m">' + esc(x.done ? x.label : 'Not started yet') + (x.phone ? ' · ' + tel(x.phone) : '') + '</div></div><span class="pr-tag y">' + esc(x.promo) + '</span></div>' +
        (x.done ? bar(x.label) : '') + '<div class="pr-row">' + bookBtn(x.cid, x.done) + '</div></div>';
    }).join('');
  }
  function dayHtml(list, title, later) {
    list = list || [];
    var h = sec(title, list.length);
    if (!list.length) return h + empty(later ? 'Nobody on a promotion is booked in tomorrow.' : 'Nobody on a promotion is booked in today.');
    var by = {}; list.forEach(function (a) { (by[a.school] = by[a.school] || []).push(a); });
    Object.keys(by).forEach(function (s) {
      h += '<div class="pr-sch">' + esc(s) + '</div>';
      by[s].forEach(function (a) {
        var due = (a.items || []).filter(function (i) { return i.due; }), open = !a.here || due.some(function (i) { return !i.given; });
        var at = ' data-pid="' + esc(a.pid) + '" data-name="' + esc(a.who) + '" data-school="' + esc(a.school) + '"';
        var tm = String(a.time || '').split(' '), t2 = a.time2 ? 'to ' + a.time2 : (tm[1] || '');
        h += '<div class="pr-card' + (later ? '' : open ? ' todo' : ' done') + '"><div class="pr-day"><div class="pr-time">' + esc(tm[0]) + '<small>' + esc(t2) + '</small></div><div>' +
          '<div class="pr-h"><div><div class="pr-n">' + esc(a.who) + '</div><div class="pr-m">' + esc([a.prog, a.collect].filter(Boolean).join(' · ')) + '</div></div>' +
          '<div class="pr-tags">' + (a.joined ? '<span class="pr-tag g">Joined · starts ' + esc(a.joined.start ? fmt(a.joined.start) : 'end of offer') + '</span>' : efcTag(a)) + (!later && !open ? '<span class="pr-tag g">All done</span>' : '') + '<span class="pr-tag y">' + esc(a.promo) + '</span></div></div>' +
          (a.near && !a.joined && !a.efcJoin ? '<div class="pr-say">Talk to them about joining. Membership would start <b>' + esc(a.startText) + '</b>.</div>' : '') +
          (a.notes ? '<div class="pr-m" style="margin-top:6px">Note: ' + esc(a.notes) + '</div>' : '') +
          '<div class="pr-row">' + (later ? due.map(function (i) { return '<span class="pr-tag">Have ready: ' + esc(i.item) + (i.given ? ' (given ' + esc(fmt(i.given)) + ')' : '') + '</span>'; }).join('') :
            '<button type="button" class="pb' + (a.here ? ' on' : ' go') + '" data-prhere="' + esc(a.cid) + '" data-ev="' + esc(a.ev) + '"' + at + ' data-on="' + (a.here ? 1 : 0) + '">' + (a.here ? '✓ Here' : 'Tick in') + '</button>' +
            due.map(function (i) { return '<button type="button" class="pb' + (i.given ? ' on' : '') + '" data-prgive="' + esc(a.cid) + '" data-item="' + esc(i.item) + '"' + at + ' data-on="' + (i.given ? 1 : 0) + '">' + (i.given ? '✓ ' + esc(i.item) + ' given' : 'Give ' + esc(i.item)) + '</button>'; }).join('') +
            (!a.joined ? '<button type="button" class="pb" data-prjoin="' + esc(a.cid) + '" data-name="' + esc(a.who) + '" data-start="' + esc(a.startText) + '">They joined</button>' : '')) + '</div></div></div></div>';
      });
    });
    return h;
  }
  function promosHtml() {
    var c = S.d.counts || {}, L = S.d.promos || [];
    var tag = function (s) { return '<span class="pr-tag ' + (s === 'Live' ? 'g' : s === 'Draft' ? 'y' : '') + '">' + esc(s) + '</span>'; };
    return (S.d.can ? '<div class="pr-row" style="margin:0 0 12px"><button type="button" class="pb go" data-pradd>+ Add a promotion</button></div>' : '') + (L.map(function (p) {
      var hand = (p.hand || []).map(function (h) { return h.item + (h.when === 'first' ? ' (first class)' : h.when ? ' (' + h.when + ')' : ''); }).join(', ');
      var dl = [['Who for', p.forWho], ['Includes', p.included], ['Hand out', hand], ['At the desk', p.collect || 'Nothing to collect']].filter(function (r) { return r[1]; });
      return '<div class="pr-card' + (p.status === 'Live' ? ' done' : '') + '"><div class="pr-h"><div><div class="pr-n">' + esc(p.name) + '</div>' +
        '<div class="pr-m">' + [p.start ? fmt(p.start) + (p.end ? ' to ' + fmt(p.end) : ' onwards') : '', p.lenText ? esc(p.lenText) + ' each' : '', (p.schools || []).join(', '), c[p.id] != null ? c[p.id] + ' people' : ''].filter(Boolean).map(esc).join(' · ') + '</div></div>' + tag(p.status) + '</div>' +
        '<dl class="pr-dl">' + dl.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
        (p.notes ? '<div class="pr-say" style="border-left-color:var(--line-2)">' + esc(p.notes) + '</div>' : '') +
        (S.d.can ? '<div class="pr-foot">GHL tag: ' + esc((p.tags || []).join(', ') || 'none') + ' · ' + (p.skip ? 'skips the trial texts and calls' : 'treated as a trial') + (p.briefing ? ' · Staff briefing: ' + esc(p.briefing) : '') + '</div>' : '') +
        (S.d.can || S.d.head ? '<div class="pr-row">' + (S.d.can ? '<button type="button" class="pb" data-predit="' + esc(p.id) + '">Edit</button>' : '') +
        (S.d.head ? '<button type="button" class="pb" data-prbrief="' + esc(p.id) + '">Staff briefing</button>' : '') + '</div>' : '') + '<div data-briefbox="' + esc(p.id) + '"></div></div>';
    }).join('') || empty('No promotions yet.'));
  }
  function infoHtml(x) {
    var i = S.info[x.cid]; if (!i) return '<div class="pr-m" style="margin-top:8px">Loading details…</div>'; if (i.err) return '';
    var bk = function (b) { return fmt(b.d) + ', ' + b.t + (b.school ? ' at ' + b.school : '') + (b.cls ? ' (' + b.cls + ')' : ''); };
    var r = [];
    if (i.kids && i.kids.length) r.push(['Student' + (i.kids.length > 1 ? 's' : ''), esc(i.kids.join(', '))]);
    r.push(['Contact', esc(i.first || '') + (i.phone ? ' · ' + tel(i.phone) : '') + (i.email ? ' · ' + esc(i.email) : '')]);
    if (i.school) r.push(['School', esc(i.school)]);
    r.push(['Next class', i.next ? esc(bk(i.next)) : '<span class="pr-tag r">Nothing booked</span>']);
    if (i.upcoming && i.upcoming.length > 1) r.push(['Also booked', esc(i.upcoming.slice(1).map(bk).join('; '))]);
    if (i.past && i.past.length) r.push(['Been', i.past.map(function (b) { return esc(fmt(b.d)) + (b.here ? ' ✓' : ' (not ticked in)'); }).join(', ')]);
    if (i.added) r.push(['Signed up', esc(fmt(i.added))]);
    return '<dl class="pr-dl">' + r.map(function (z) { return '<dt>' + z[0] + '</dt><dd>' + z[1] + '</dd>'; }).join('') + '</dl>';
  }
  function peopleHtml() {
    var L = (S.ppl && S.ppl.people) || [], fu = (S.ppl && S.ppl.fu) || {};
    if (!L.length) return empty('Nobody on a promotion right now.');
    var h = '', last = '';
    L.forEach(function (x) {
      if (x.promo !== last) { h += '<div class="pr-sch">' + esc(x.promo) + '</div>'; last = x.promo; }
      var st = x.joined ? '<span class="pr-tag g">Joined · starts ' + esc(x.joined.start ? fmt(x.joined.start) : 'end of offer') + '</span>' + (x.joined.efc ? '<span class="pr-tag g">EFC checked (' + esc(x.joined.efc) + ')</span>' : '')
        : x.efcJoin ? efcTag(x) : x.finished ? '<span class="pr-tag r">Finished, not joined</span>' : x.near ? '<span class="pr-tag y">Nearly finished</span>' : '';
      var m = [x.done ? x.label + ' · ' + x.done + ' attended' + (x.first ? ', first ' + fmt(x.first) : '') : 'Not started yet'];
      if (!x.joined && x.efcJoin) m.push('in EFC: ' + x.efcJoin.kids + (x.efcJoin.school ? ' at ' + x.efcJoin.school : '') + '. Press They joined to record when their membership starts');
      else if (!x.joined && x.startText) m.push('membership would start ' + x.startText);
      if (fu[x.cid]) m.push('last call ' + fmt(fu[x.cid].d) + ': ' + fu[x.cid].outcome);
      h += '<div class="pr-card' + (x.joined || x.efcJoin ? ' done' : x.finished || x.near ? ' todo' : '') + '"><div class="pr-h"><div><div class="pr-n">' + esc(x.name) + '</div><div class="pr-m">' + esc(m.join(' · ')) + '</div></div><div class="pr-tags">' + st + '</div></div>' +
        (x.done ? bar(x.label) : '') + infoHtml(x) + '<div class="pr-row">' + (x.joined || x.finished || x.efcJoin ? '' : bookBtn(x.cid, x.done)) +
        (x.joined ? (x.joined.efc ? '' : '<button type="button" class="pb go" data-prefc="' + esc(x.cid) + '">EFC start date is set</button>') : '<button type="button" class="pb" data-prjoin="' + esc(x.cid) + '" data-name="' + esc(x.name) + '" data-start="' + esc(x.startText) + '" data-iso="' + esc(x.start || '') + '">They joined</button>') + '</div></div>';
    });
    return '<p class="note">Sessions count when the front desk ticks them in. Older ones came from past bookings, so check them if a number looks wrong. They can join any time, and their membership starts at the end of the offer.</p>' + h;
  }
  function fuRow(x, why) {
    return '<div class="pr-card todo"><div class="pr-h"><div><div class="pr-n">' + esc(x.name || x.who) + '</div><div class="pr-m">' + esc(why) + '</div></div><span class="pr-tag y">' + esc(x.promo) + '</span></div>' +
      '<div class="pr-row"><select data-fuout style="width:auto;flex:none"><option value="">What happened?</option><option>Booked in</option><option>Will join</option><option>Joined</option><option>Left a message</option><option>No answer</option><option>Not interested</option><option>Wrong number</option></select>' +
      '<input data-funote placeholder="Note (optional)" style="flex:1;min-width:140px;width:auto">' +
      '<button type="button" class="pb go" data-pruse="' + esc(x.cid) + '" data-name="' + esc(x.name || x.who) + '" data-why="' + esc(why) + '">Save call</button>' + '<button type="button" class="pb" data-prbook="' + esc(x.cid) + '">Book a session</button></div></div>';
  }
  function fuHtml() {
    var c = S.chk || {}, fu = c.fu || {}, h = '<p class="note">Calls for Bianca or Mady (whoever is working). Anything still open 2 days after it shows up here gets texted to Mark.</p>';
    var last = function (cid) { var f = fu[cid]; return f ? ' Last call ' + fmt(f.d) + ': ' + f.outcome + (f.by ? ' (' + f.by + ')' : '') + '.' : ''; };
    var part = function (t, L, f) { return sec(t, L.length) + (L.map(f).join('') || empty('None.')); };
    h += part('Paid, not booked into a class', c.unbooked || [], function (u) { return fuRow(u, 'Paid ' + u.days + ' days ago, no class booked.' + last(u.cid)); });
    h += part('Finished, not joined', (c.finishedNotJoined || []).filter(function (x) { return !x.efcJoin; }), function (x) { return fuRow(x, x.label + '. Membership would start ' + x.startText + '.' + last(x.cid)); });
    h += part('Booked but not ticked in, last 14 days', c.notHere || [], function (a) { return fuRow({ cid: a.cid, name: a.who, promo: a.promo }, fmt(a.day) + ' ' + a.time + ' at ' + a.school + '. Did they come? If so, tick them in on that day. If not, rebook.' + last(a.cid)); });
    h += part('Hand-outs not ticked', c.notGiven || [], function (a) { return '<div class="pr-card todo"><div class="pr-n">' + esc(a.who) + ' <small>' + esc(a.promo) + '</small></div><div class="pr-m">' + esc(fmt(a.day)) + ' at ' + esc(a.school) + ': ' + esc((a.items || []).filter(function (i) { return i.due && !i.given; }).map(function (i) { return i.item; }).join(', ')) + '</div></div>'; });
    return h;
  }
  function handRow(h) { return '<div class="pr-row" data-prhandrow style="margin-top:6px"><input data-hi value="' + esc(h.item || '') + '" placeholder="Item, e.g. Uniform" style="flex:2;width:auto;min-width:140px"><select data-hw style="flex:1;width:auto;min-width:150px">' +
    [['first', 'At their first class'], ['session 2', 'Session 2'], ['session 3', 'Session 3'], ['week 2', 'Week 2'], ['week 3', 'Week 3'], ['week 4', 'Week 4'], ['last', 'At the end']].map(function (o) { return '<option value="' + o[0] + '"' + (h.when === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'; }
  function formHtml() {
    var p = S.edit || { status: 'Draft', skip: true, schools: (S.d.schools || []).slice(), hand: [], lenText: '' }, hand = p.hand && p.hand.length ? p.hand : [{ item: '', when: 'first' }];
    return '<div class="pr-card pr-f" style="padding:16px 18px">' + (S.msg ? '<p class="msg err">' + esc(S.msg) + '</p>' : '') +
      '<div class="pr-n" style="font-size:17px">' + (S.edit && S.edit.id ? 'Edit ' + esc(S.edit.name) : 'New promotion') + '</div>' +
      '<div class="pr-2"><div><label>Name</label><input id="prName" value="' + esc(p.name || '') + '" placeholder="e.g. Black Friday 2026"></div>' +
      '<div><label>GHL tag(s) that mark people on it (comma separated)</label><input id="prTags" value="' + esc((p.tags || []).join(', ')) + '" placeholder="e.g. bf2026-paid"></div></div>' +
      '<div class="pr-2"><div><label>Sign-ups from</label><input type="date" id="prStart" value="' + esc(p.start || '') + '"></div><div><label>Sign-ups until (blank = still running)</label><input type="date" id="prEnd" value="' + esc(p.end || '') + '"></div></div>' +
      '<div class="pr-2"><div><label>How long each person\'s offer lasts</label><input id="prLen" value="' + esc(p.lenText || '') + '" placeholder="e.g. 4 weeks, or 6 sessions"></div>' +
      '<div><label>Status</label><select id="prStatus">' + ['Draft', 'Live', 'Ended'].map(function (s) { return '<option' + (p.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div></div>' +
      '<label>Schools</label><div>' + (S.d.schools || []).map(function (s) { return '<label class="pr-chk"><input type="checkbox" data-prsch value="' + esc(s) + '"' + ((p.schools || []).indexOf(s) > -1 ? ' checked' : '') + '> ' + esc(s) + '</label>'; }).join('') + '</div>' +
      '<label>Who it is for</label><input id="prFor" value="' + esc(p.forWho || '') + '" placeholder="e.g. New families, kids and adults">' +
      '<label>What is included</label><textarea id="prInc" placeholder="e.g. First month of classes, uniform and belt">' + esc(p.included || '') + '</textarea>' +
      '<label>Things to hand out, and when</label><div id="prHand">' + hand.map(handRow).join('') + '</div><button type="button" class="pb" style="margin-top:6px" data-praddhand>+ Another item</button>' +
      '<label>What the front desk collects (staff never see dollar amounts)</label><input id="prCol" value="' + esc(p.collect || '') + '" placeholder="e.g. Nothing. Already paid.">' +
      '<label>Notes for staff</label><textarea id="prNotes" placeholder="e.g. Ask their size before class so the right uniform is ready.">' + esc(p.notes || '') + '</textarea>' +
      '<label class="pr-chk" style="margin-top:14px!important"><input type="checkbox" id="prSkip"' + (p.skip ? ' checked' : '') + '> They have paid: no trial texts, trial calls or trial counting</label>' +
      '<div class="pr-row" style="margin-top:16px"><button type="button" class="pb go" data-prsave>Save</button><button type="button" class="pb" data-prcancel>Cancel</button></div>' +
      '<div class="pr-foot">When a promotion goes Live, Mark checks the staff briefing text before it goes to the team.</div></div>';
  }
  function logHtml(j) {
    var L = (j && j.log) || []; if (!L.length) return empty('No promotion texts yet.');
    return '<p class="note">' + (S.d.sendOn ? 'Texts are on.' : 'Texts are off until Mark approves the wording. These are previews of what would have gone out.') + '</p>' + L.map(function (x) {
      return '<div class="pr-card"><div class="pr-h"><div class="pr-n">' + esc(x.what) + ' <small>to ' + esc(x.to) + '</small></div><span class="pr-m">' + esc(x.at) + ' · ' + esc(x.sent) + '</span></div><div class="pr-pre">' + esc(x.text) + '</div></div>'; }).join('');
  }
  function busy(btn, on) { if (btn) btn.disabled = on; }
  function book(cid) { // AMA OS's Book screen, filled in from the family
    var i = S.info[cid], go2 = function (x) { if (window.AMAOS_BOOKFOR) window.AMAOS_BOOKFOR({ first: x.first || '', phone: x.phone || '', email: x.email || '', kid: (x.kids || [])[0] || '', kid2: (x.kids || [])[1] || '', loc: x.school || '' }); };
    if (i && !i.err) return go2(i);
    P({ act: 'pinfo', cids: [cid] }).then(function (k) { var x = k && k.info && k.info[cid]; if (x && !x.err) { S.info[cid] = x; go2(x); } else if (window.AMAOS_BOOKFOR) window.AMAOS_BOOKFOR({}); });
  }
  function click(e) {
    var nb = e.target.closest && (e.target.closest('[data-prnbs]') || e.target.closest('[data-prnbo]'));
    if (nb) { if (nb.hasAttribute('data-prnbs')) S.nbSch = nb.getAttribute('data-prnbs'); else { S.nbOpen = S.nbOpen || {}; S.nbOpen[nb.getAttribute('data-prnbo')] = 1; } draw(); return; }
    var t = e.target, x; if (!t.closest) return;
    if ((x = t.closest('[data-prtab]'))) { S.tab = x.getAttribute('data-prtab'); if (S.tab === 'fu') S.chk = null; if (S.tab === 'people') S.ppl = null; if (S.tab !== 'add') { S.edit = null; S.msg = ''; } draw(); return; }
    if (t.closest('[data-pradd]')) { S.edit = null; S.msg = ''; S.tab = 'add'; draw(); return; }
    if ((x = t.closest('[data-predit]'))) { var id = x.getAttribute('data-predit'); S.edit = (S.d.promos || []).filter(function (p) { return p.id === id; })[0] || null; S.msg = ''; S.tab = 'add'; draw(); return; }
    if (t.closest('[data-prcancel]')) { S.edit = null; S.msg = ''; S.tab = 'promos'; draw(); return; }
    if (t.closest('[data-praddhand]')) { $q('#prHand').insertAdjacentHTML('beforeend', handRow({ item: '', when: 'first' })); return; }
    if ((x = t.closest('[data-prhere]')) || (x = t.closest('[data-prgive]'))) {
      var here = x.hasAttribute('data-prhere'), on = x.getAttribute('data-on') === '1';
      if (on && !confirm(here ? 'Untick this person?' : 'Untick this item?')) return;
      busy(x, true);
      P({ act: here ? 'here' : 'give', cid: x.getAttribute(here ? 'data-prhere' : 'data-prgive'), ev: x.getAttribute('data-ev') || '', item: x.getAttribute('data-item') || '', pid: x.getAttribute('data-pid'), name: x.getAttribute('data-name'), school: x.getAttribute('data-school'), undo: on })
        .then(function (j) { if (!j || !j.ok) { alert((j && j.error) || 'Could not save.'); busy(x, false); return; } load(); }, function () { alert('No connection. Try again.'); busy(x, false); });
      return;
    }
    if ((x = t.closest('[data-prjoin]'))) {
      var nm = x.getAttribute('data-name'), st = x.getAttribute('data-start') || 'the end of their offer';
      if (!confirm(nm + ' has joined?\n\nTheir membership should start ' + st + '. Set that start date in EFC. Bianca or Mady will be asked to check it.')) return;
      busy(x, true);
      P({ act: 'join', cid: x.getAttribute('data-prjoin'), name: nm, start: x.getAttribute('data-iso') || '' }).then(function (j) { if (!j || !j.ok) { alert((j && j.error) || 'Could not save.'); busy(x, false); return; }
        S.ppl = null; party(nm, j.startText || st, j.wins); if (S.tab === 'people') draw(); else load(); }, function () { alert('No connection. Try again.'); busy(x, false); });
      return;
    }
    if ((x = t.closest('[data-prbook]'))) { book(x.getAttribute('data-prbook')); return; }
    if ((x = t.closest('[data-prefc]'))) { if (!confirm('The membership in EFC starts on the right date?')) return; busy(x, true);
      P({ act: 'efcok', cid: x.getAttribute('data-prefc') }).then(function (j) { if (!j || !j.ok) { alert((j && j.error) || 'Could not save.'); busy(x, false); return; } S.ppl = null; draw(); }); return; }
    if ((x = t.closest('[data-pruse]'))) {
      var card = x.closest('.pr-card'), out = card.querySelector('[data-fuout]').value, note = card.querySelector('[data-funote]').value;
      if (!out) { alert('Pick what happened.'); return; } busy(x, true);
      P({ act: 'fu', cid: x.getAttribute('data-pruse'), name: x.getAttribute('data-name'), why: x.getAttribute('data-why').slice(0, 40), outcome: out, note: note })
        .then(function (j) { if (!j || !j.ok) { alert((j && j.error) || 'Could not save.'); busy(x, false); return; } x.textContent = 'Saved'; }); return;
    }
    if ((x = t.closest('[data-prbrief]'))) {
      var pid = x.getAttribute('data-prbrief'), box = $q('[data-briefbox="' + pid + '"]'); box.innerHTML = '<p class="note">Loading…</p>';
      P({ act: 'briefing', id: pid }).then(function (j) {
        if (!j || !j.ok) { box.innerHTML = '<p class="msg err">' + esc((j && j.error) || 'Could not load.') + '</p>'; return; }
        box.innerHTML = '<p class="note" style="margin-top:8px">Goes to ' + j.to.length + ' staff rostered at these schools in the next 2 weeks: ' + esc(j.to.join(', ')) + '. Each text starts "Hi [name],".</p>' +
          '<textarea data-brtext style="min-height:150px;margin-top:6px">' + esc(j.text) + '</textarea>' +
          (S.d.approver ? '<div class="pr-row"><button type="button" class="pb go" data-brsend="' + esc(pid) + '">Send to ' + j.to.length + ' staff</button></div>' : '<p class="note">Mark checks and sends this.</p>');
      }); return;
    }
    if ((x = t.closest('[data-brsend]'))) {
      var pid2 = x.getAttribute('data-brsend'), txt = x.closest('.pr-card').querySelector('[data-brtext]').value;
      if (!confirm('Send this briefing to the staff listed?')) return; busy(x, true);
      P({ act: 'briefing', id: pid2, text: txt, send: true }).then(function (j) { if (!j || !j.ok) { alert((j && j.error) || 'Could not send.'); busy(x, false); return; } alert('Sent to ' + j.sent + ' staff.'); load(); }); return;
    }
    if ((x = t.closest('[data-prsave]'))) {
      var hand = [].map.call(S.el.querySelectorAll('#prHand [data-prhandrow]'), function (r) { return { item: r.querySelector('[data-hi]').value, when: r.querySelector('[data-hw]').value }; });
      var v = function (id) { return $q('#' + id).value; };
      var p = { id: S.edit ? S.edit.id : '', name: v('prName'), tags: v('prTags'), start: v('prStart'), end: v('prEnd'), lenText: v('prLen'), status: v('prStatus'),
        schools: [].filter.call(S.el.querySelectorAll('[data-prsch]'), function (c) { return c.checked; }).map(function (c) { return c.value; }),
        forWho: v('prFor'), included: v('prInc'), hand: hand, collect: v('prCol'), notes: v('prNotes'), skip: $q('#prSkip').checked };
      busy(x, true);
      P({ act: 'save', promo: p }).then(function (j) { if (!j || !j.ok) { S.msg = (j && j.error) || 'Could not save.'; draw(); return; } S.edit = null; S.msg = ''; S.tab = 'promos'; load(); }); return;
    }
  }
  window.AMA_PROMOS = { open: function (el) {
    css(); if (S.el !== el) { S.el = el; el.addEventListener('click', click);
      el.addEventListener('input', function (e) { if (e.target.id !== 'prNbQ') return; S.nbQ = e.target.value; clearTimeout(S.nbT); S.nbT = setTimeout(function () { var p = e.target.selectionStart; draw(); var i = $q('#prNbQ'); if (i) { i.focus(); try { i.setSelectionRange(p, p); } catch (x) {} } }, 200); });
      el.addEventListener('change', function (e) { if (e.target.id !== 'prNbD') return; S.nbDays = Number(e.target.value) || 28; S.nb = null; draw(); }); }
    S.tab = S.tab === 'add' ? 'promos' : S.tab; S.ppl = null; S.nb = null; loadBelts(); S.chk = null; S.edit = null; S.msg = '';
    shell(); if (S.d) draw(); load();
  } };
})();
