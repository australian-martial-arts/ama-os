/* 9 Dec 2026 (Mark): the instructor courses in AMA OS: the AMA kids curriculum 2027 (Little Dragons, Dragons, Ninjas).
   This week's lesson first, then every month (month pack, lessons, family sheets), the Start Here guides and a search.
   The text is the course as exported from the GHL instructor courses; this screen tidies how it reads (pages, timings,
   scripts, goals) without changing a word. Preview: Mark and Tate first. */
(function () {
  var PROGS = ['Little Dragons', 'Dragons', 'Ninjas'], AGES = { 'Little Dragons': '3–5 · 30 min', 'Dragons': '6–8 · 40 min', 'Ninjas': '9–12 · 45 min', 'BJJ Kids': '5–12 · 45 min', 'BJJ Adults': '13+ · 60 min', 'Black Belt Club': 'Mixed ages · 40 min', 'Masters Club': '2nd Dan Lvl 1+ · 40 min' };
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WEEK1 = Date.UTC(2027, 0, 4); // Mon 4 Jan 2027 = week 1
  var S = { items: null, prog: null, el: null, open: {} };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var call = function (b) { return window.AMAOS_API({ act: 'course' }, b); };
  try { S.prog = localStorage.getItem('amaosCurProg'); } catch (e) {}
  if (PROGS.indexOf(S.prog) < 0 && !/^(BJJ |Black Belt Club$|Masters Club$)/.test(String(S.prog))) S.prog = 'Little Dragons';

  var css = document.createElement('style');
  css.textContent = [
    ':is(#tabCur,.cu-scope) .cu-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}',
    ':is(#tabCur,.cu-scope) .cu-tab{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:999px;padding:8px 14px;font:600 14px/1 inherit;cursor:pointer}',
    ':is(#tabCur,.cu-scope) .cu-tab.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}',
    ':is(#tabCur,.cu-scope) .cu-now{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:0 0 18px}',
    ':is(#tabCur,.cu-scope) .cu-card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px;cursor:pointer;text-align:left;color:var(--ink);font:inherit;width:100%}',
    ':is(#tabCur,.cu-scope) .cu-card:hover{border-color:var(--ink-3)}',
    ':is(#tabCur,.cu-scope) .cu-mine{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:0 0 16px}',
    ':is(#tabCur,.cu-scope) .cu-mine h3{margin:0 0 2px;font-size:16px}',
    ':is(#tabCur,.cu-scope) .cu-sh{display:grid;grid-template-columns:118px 1fr;gap:10px 14px;padding:12px 0;border-top:1px solid var(--line);align-items:start}',
    ':is(#tabCur,.cu-scope) .cu-sh:first-of-type{border-top:0}',
    ':is(#tabCur,.cu-scope) .cu-sh .d b{display:block;font-size:14px}:is(#tabCur,.cu-scope) .cu-sh .d span{font-size:12.5px;color:var(--ink-3)}',
    ':is(#tabCur,.cu-scope) .cu-ls{display:flex;flex-wrap:wrap;gap:8px}',
    ':is(#tabCur,.cu-scope) .cu-l{display:flex;gap:10px;align-items:center;text-align:left;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:8px 12px 8px 8px;cursor:pointer;color:var(--ink);font:inherit;max-width:100%}',
    ':is(#tabCur,.cu-scope) .cu-l:hover{border-color:var(--ink-3)}:is(#tabCur,.cu-scope) .cu-l img{width:64px;height:40px;object-fit:cover;border-radius:7px;flex:none}',
    ':is(#tabCur,.cu-scope) .cu-l small{display:block;font-size:11.5px;color:var(--ink-3);font-weight:600;text-transform:none}:is(#tabCur,.cu-scope) .cu-l b{font-size:13.5px}',
    ':is(#tabCur,.cu-scope) .cu-sh .x{font-size:12.5px;color:var(--ink-3);margin:6px 0 0}',
    '@media (max-width:560px){:is(#tabCur,.cu-scope) .cu-sh{grid-template-columns:1fr;gap:6px}}',
    ':is(#tabCur,.cu-scope) .cu-k{font:700 11px/1.2 inherit;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:0 0 6px}',
    ':is(#tabCur,.cu-scope) .cu-t{font:700 18px/1.25 inherit;margin:0 0 6px}',
    ':is(#tabCur,.cu-scope) .cu-m{font-size:14px;color:var(--ink-2);margin:4px 0 0}',
    ':is(#tabCur,.cu-scope) .cu-mission{font-style:italic}',
    ':is(#tabCur,.cu-scope) details.cu-mon{background:var(--panel);border:1px solid var(--line);border-radius:14px;margin:0 0 10px;overflow:hidden}',
    ':is(#tabCur,.cu-scope) details.cu-mon>summary{cursor:pointer;padding:14px 16px;font:700 16px/1.2 inherit;list-style:none;display:flex;justify-content:space-between;gap:10px}',
    ':is(#tabCur,.cu-scope) details.cu-mon>summary::-webkit-details-marker{display:none}',
    ':is(#tabCur,.cu-scope) .cu-row{display:flex;gap:12px;align-items:baseline;padding:10px 16px;border-top:1px solid var(--line);cursor:pointer}',
    ':is(#tabCur,.cu-scope) .cu-row:hover{background:var(--panel-2)}',
    ':is(#tabCur,.cu-scope) .cu-wk{flex:0 0 64px;font:700 13px/1.3 inherit;color:var(--ink-3)}',
    ':is(#tabCur,.cu-scope) .cu-row b{display:block;font-size:15px}',
    ':is(#tabCur,.cu-scope) .cu-row span{font-size:13px;color:var(--ink-2)}',
    ':is(#tabCur,.cu-scope) .cu-row.now{background:var(--warn-bg)}',
    ':is(#tabCur,.cu-scope) .cu-guides{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}',
    ':is(#tabCur,.cu-scope) .cu-g{border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:8px 12px;cursor:pointer;font:600 13px/1.2 inherit;color:var(--ink)}',
    ':is(#tabCur,.cu-scope) .cu-h3{font:700 13px/1.2 inherit;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:18px 0 10px}',
    ':is(#tabCur,.cu-scope) .cu-back{border:0;background:none;color:var(--ink-2);font:600 14px/1 inherit;cursor:pointer;padding:0;margin:0 0 12px}',
    ':is(#tabCur,.cu-scope) .cu-head{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px;margin:0 0 12px}',
    ':is(#tabCur,.cu-scope) .cu-head .cu-t{font-size:22px}',
    ':is(#tabCur,.cu-scope) .cu-quote{border-left:4px solid var(--gold);padding:6px 0 6px 12px;margin:12px 0;font:600 16px/1.4 inherit}',
    ':is(#tabCur,.cu-scope) .cu-pages{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}',
    ':is(#tabCur,.cu-scope) .cu-body{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px;line-height:1.55;font-size:15px}',
    ':is(#tabCur,.cu-scope) .cu-body p{margin:0 0 10px}',
    ':is(#tabCur,.cu-scope) .cu-body h4{font:700 16px/1.3 inherit;margin:18px 0 6px}',
    ':is(#tabCur,.cu-scope) .cu-time{display:inline-block;background:var(--ink);color:var(--bg);border-radius:8px;padding:3px 9px;font:700 12px/1.4 inherit;margin:16px 0 4px}',
    ':is(#tabCur,.cu-scope) .cu-say{background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:10px;padding:10px 12px;margin:0 0 10px}',
    ':is(#tabCur,.cu-scope) .cu-tag{display:inline-block;border:1px solid var(--line-2);border-radius:999px;padding:2px 9px;font:600 12px/1.5 inherit;color:var(--ink-2);margin:2px 4px 2px 0}',
    ':is(#tabCur,.cu-scope) .cu-goal{font-weight:700}',
    ':is(#tabCur,.cu-scope) .cu-nav{display:flex;justify-content:space-between;gap:10px;margin:12px 0 0}',
    ':is(#tabCur,.cu-scope) .cu-q{width:100%;box-sizing:border-box;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:12px;padding:11px 14px;font:inherit;margin:0 0 14px}',
    ':is(#tabCur,.cu-scope) .cu-hit{padding:10px 0;border-top:1px solid var(--line);cursor:pointer}',
    ':is(#tabCur,.cu-scope) .cu-hit small{display:block;color:var(--ink-2)}',
    ':is(#tabCur,.cu-scope) mark{background:#ffd60066;color:inherit}',
    ':is(#tabCur,.cu-scope) .cu-pgs{display:flex;flex-direction:column;gap:14px}',
    ':is(#tabCur,.cu-scope) .cu-pg{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.06)}',
    ':is(#tabCur,.cu-scope) .cu-pg img{display:block;width:100%;height:auto;-webkit-user-drag:none;user-select:none}',
    ':is(#tabCur,.cu-scope) .cu-wm{position:absolute;inset:0;pointer-events:none;opacity:.07;background-repeat:repeat}',
    ':is(#tabCur,.cu-scope) .cu-th{flex:0 0 96px;width:96px;height:54px;object-fit:cover;border-radius:8px;border:1px solid var(--line)}',
    ':is(#tabCur,.cu-scope) .cu-card img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;margin:0 0 10px;border:1px solid var(--line)}',
    ':is(#tabCur,.cu-scope) .cu-mode{margin-left:auto}'
  ].join('\n');
  document.head.appendChild(css);

  function weekNow() { var t = Date.now() + 11 * 3600e3, w = Math.floor((t - WEEK1) / (7 * 864e5)) + 1; return w; }
  function weekDate(w) { var d = new Date(WEEK1 + (w - 1) * 7 * 864e5); return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', ''); }
  function info(head) { // main skill and mission from the start of a lesson
    head = String(head || '');
    var ms = /Main skill:\s*([^\n·]+(?:·[^\n]+)?)/.exec(head), mi = /[“"]([^”"]{8,200})[”"]/.exec(head);
    return { skill: ms ? ms[1].replace(/\s*·\s*Equipment:.*$/, '').trim() : '', mission: mi ? mi[1] : '' };
  }

  function guideNo(x) { var g = (S.items || []).filter(function (y) { return y.programme === x.programme && y.kind === 'guide'; }); return g.indexOf(x) + 1; }
  function imgsFor(x) { var P = (S.pages || {})[x.programme] || {}, last = function (l) { return l && l.length ? [l[l.length - 1]] : null; };
    if (x.kind === 'sheet') { var w = P['w' + x.week] || [], m = P['m' + x.month] || []; return (x.week ? (w.length >= 5 ? [w[4]] : null) : (m.length >= 3 ? last(m) : null)) || []; } // take-home / family info = the lesson's page 5; send-home = the month's last page
    if (x.kind === 'month') { var mm = P['m' + x.month] || []; return x.programme === 'Ninjas' && mm.length >= 3 ? mm.slice(0, mm.length - 1) : mm; }
    return (x.kind === 'lesson' ? P['w' + x.week] : x.kind === 'guide' ? P['s' + guideNo(x)] : null) || []; }
  // 14 Dec 2026: BJJ courses draw their cover cards (bjjpages.js) instead of a picture
  function thImg(x, cls) { if (/^(BJJ |Black Belt Club$|Masters Club$)/.test(String(x && x.programme)) && window.AMA_BJJP) { var i0 = info(x.head || ''); return '<span class="' + (cls || '') + ' cu-bjjth" style="display:block;overflow:hidden">' + window.AMA_BJJP.cover(x, { sub: i0.skill || '' }) + '</span>'; }
    var th = thumbFor(x); return th ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + esc(th) + '" alt="" loading="lazy">' : ''; }
  function thumbFor(x) { var P = (S.pages || {})[x.programme] || {}; return x.kind === 'lesson' ? P['th:w' + x.week] || (P['w' + x.week] || [])[0] : x.kind === 'month' ? P['th:m' + x.month] || P['th:module' + x.month] || (P['m' + x.month] || [])[0] : x.kind === 'guide' ? P['th:s' + guideNo(x)] || (P['s' + guideNo(x)] || [])[0] : ''; }
  function wm() { var n = String((window.AMAOS_ME && window.AMAOS_ME().name) || 'AMA staff') + ' · AMA'; var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><text x="20" y="120" transform="rotate(-24 160 100)" font-family="Arial" font-size="20" font-weight="700" fill="#000">' + esc(n) + '</text></svg>'; return 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")'; }
  function pageImg(u) { return '<div class="cu-pg"><img src="' + esc(u) + '" alt="" loading="lazy" oncontextmenu="return false"><div class="cu-wm" style="background-image:' + wm().replace(/"/g, '&quot;') + '"></div></div>'; }
  /* ---------- reading view: tidy the exported text without changing it ---------- */
  function pages(body) {
    var lines = String(body).split('\n'), out = [], cur = [], name = '';
    lines.forEach(function (l) {
      var f = /^Week \d+ · page \d+ · (.+)$/.exec(l.trim());
      if (f) { out.push({ name: f[1], lines: cur }); cur = []; return; }
      if (/^Australian Martial Arts Academy · .*Curriculum/.test(l.trim())) return;
      cur.push(l);
    });
    if (cur.join('').trim()) out.push({ name: out.length ? 'More' : 'Read', lines: cur });
    return out;
  }
  function isTitle(s) { return s.length < 90 && / · /.test(s) && !/[.!?:”"]$/.test(s) && !/^(White|Green|Brown|Beginner)/.test(s) && /^[A-Z]/.test(s); }
  function tidy(lines, setup) {
    var blocks = [], b = [];
    lines.forEach(function (l) { if (!l.trim()) { if (b.length) blocks.push(b); b = []; } else b.push(l.replace(/\s+$/, '')); });
    if (b.length) blocks.push(b);
    var h = '', time = null, seen = {};
    blocks.forEach(function (bl) {
      if (setup) bl = bl.filter(function (l) { var k = l.trim(); if (!/[a-z]/.test(k) || k.split(/\s+/).length < 3 || seen[k]) return false; seen[k] = 1; return true; }); // room diagrams: keep the sentences once, drop the labels
      if (!bl.length) return;
      // a time slot: "0–2" then "2 MIN"
      if (bl.every(function (l) { return /^\d+–\d+$/.test(l.trim()) || /^\d+ MIN$/.test(l.trim()); })) {
        bl.forEach(function (l) { l = l.trim(); if (/–/.test(l)) time = l; else { h += '<div><span class="cu-time">' + esc((time ? time + ' min · ' : '') + l.replace(' MIN', ' min')) + '</span></div>'; time = null; } });
        return;
      }
      // join wrapped lines back into sentences
      var paras = [], p = '';
      var TAG = /^(Beginner|Intermediate|Advanced|Little Dragon Master|All class|Top rank)$/;
      bl.forEach(function (l) { var t = l.trim(), lead = /^(\d+[.)]|[•\-–]|Round \d|Say:|Goal:|Why|Script|Step \d)/.test(t);
        var wrap = p && !TAG.test(t) && !TAG.test(p) && !lead && ((p.length >= 70 && !/[.!?”]$/.test(p)) || (/^[a-z(]/.test(t) && !/[.!?:”]$/.test(p)));
        if (wrap) p += ' ' + t; else { if (p) paras.push(p); p = t; } });
      if (p) paras.push(p);
      paras.forEach(function (t) {
        if (/^(Beginner|Intermediate|Advanced|Little Dragon Master|All class|Top rank)$/.test(t) || /^(White|Green|Brown)( · [A-Za-z& 0-9]+)+$/.test(t)) { h += '<span class="cu-tag">' + esc(t) + '</span>'; return; }
        if (isTitle(t)) { h += '<h4>' + esc(t) + '</h4>'; return; }
        var e = esc(t).replace(/^(Goal:)/, '<span class="cu-goal">$1</span>').replace(/^(Why( this game)?:)/, '<b>$1</b>');
        if (/^Say:|^“/.test(t) || /^Script \d/.test(t)) h += '<div class="cu-say">' + e + '</div>';
        else h += '<p>' + e + '</p>';
      });
    });
    return h;
  }

  function mineHtml() { // 10 Dec 2026 (Tate): this week's lesson for each Matside shift, by the programme(s) they're rostered on
    var M = S.mine; if (!M) return '<div class="cu-mine"><h3>Your shifts this week</h3><p class="note" style="margin:4px 0 0">Checking your roster in Matside…</p></div>';
    if (M.error) return '';
    var sh = (M.shifts || []);
    var h = '<div class="cu-mine"><h3>Your shifts this week</h3><p class="note" style="margin:0 0 6px">From your Matside roster: the lesson for each class you’re on.' + (sh.some(function (x) { return x.early; }) ? ' The 2027 curriculum starts Mon 4 Jan, so you’re seeing week 1 for now.' : '') + '</p>';
    if (!sh.length) return h + '<p class="note" style="margin:6px 0 0">' + (M.linked === false ? 'AMA OS couldn’t find you in Matside.' : 'No shifts on your Matside roster in the next 7 days (or AMA OS couldn’t match your mobile to Matside).') + '</p></div>';
    sh.forEach(function (x) {
      h += '<div class="cu-sh"><div class="d"><b>' + esc(x.label) + '</b><span>' + esc(x.when) + '<br>' + esc(x.school) + (x.area ? ' · ' + esc(x.area) : '') + '</span></div><div>';
      if (!x.progs.length) h += '<p class="note" style="margin:8px 0 0">' + (/admin/i.test(x.area) ? 'Admin shift: no class to teach.' : 'No kids classes on the timetable during this shift.') + '</p>';
      else { h += '<div class="cu-ls">' + x.progs.map(function (p) {
          var l = (S.items || []).filter(function (y) { return y.programme === p && y.kind === 'lesson' && y.week === x.week; })[0]; if (!l) return '';
          return '<button class="cu-l" data-id="' + l.id + '">' + thImg(l, '') + '<span><small>' + esc(p) + ' · Week ' + x.week + '</small><b>' + esc(l.title) + '</b></span></button>'; }).join('') + '</div>';
        if (x.guess) h += '<p class="x">EFC’s timetable couldn’t be read, so all three programmes are shown.</p>';
        else if (x.classes && x.classes.length) h += '<p class="x">Classes: ' + esc(x.classes.join(' · ')) + '</p>'; }
      h += '</div></div>';
    });
    return h + '</div>';
  }
  /* 12 Dec 2026 (Tate): the Instructor Hub shows the curriculum for their shifts. Only shifts where they teach (an Admin shift, or one
     with no kids classes on, is left out); each class on the shift with its lesson for that week; a tap opens the lesson here. */
  function shiftHtml() {
    var M = S.mine, today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    if (!M) return '<p class="note">Checking your roster in Matside…</p>';
    var sh = (M.shifts || []).filter(function (x) { return !/admin/i.test(x.area || '') && (x.lessons || []).length && (!S.shift.today || x.day === today); });
    if (!sh.length) return S.shift.today ? '' : '<div class="box"><b>Nothing to teach on your shifts this week</b><p class="note" style="margin:4px 0 0">' +
      (M.error ? 'AMA OS couldn’t read your roster.' : M.linked === false ? 'AMA OS couldn’t find you in Matside.' : 'Your next 7 days in Matside have no shifts with a kids class on (Admin shifts are left out).') + '</p></div>';
    var h = '<div class="cu-mine cu-shift"><h3>' + (S.shift.today ? 'Teaching today' : 'Your lessons this week') + '</h3>' +
      (sh.some(function (x) { return x.early; }) ? '<p class="note" style="margin:0 0 6px">The 2027 curriculum starts Mon 4 Jan, so you’re seeing week 1 for now.</p>' : '');
    sh.forEach(function (x) {
      h += '<div class="cu-sh"><div class="d"><b>' + esc(x.day === today ? 'Today' : x.label) + '</b><span>' + esc(x.when) + '<br>' + esc(x.school) + (x.area ? ' · ' + esc(x.area) : '') + '</span></div><div>' +
        '<div class="cu-ls">' + x.lessons.map(function (l) { return '<button class="cu-l" data-id="' + l.id + '" data-prog="' + esc(l.programme) + '">' + (l.thumb ? '<img src="' + esc(l.thumb) + '" alt="" loading="lazy">' : '') +
          '<span><small>' + esc(l.programme) + ' · Week ' + l.week + '</small><b>' + esc(l.title) + '</b></span></button>'; }).join('') + '</div>' +
        '</div></div>'; // 12 Dec 2026 (Tate): no class list, they know their classes
    });
    return h + '</div>';
  }
  function drawShift() {
    var el = S.el; if (!el) return; el.innerHTML = shiftHtml();
    el.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () { S.prog = b.getAttribute('data-prog') || S.prog; openItem(Number(b.getAttribute('data-id'))); }; });
  }
  function draw() {
    var el = S.el; if (!el) return;
    if (S.shift) return drawShift();
    if (!S.items) { el.innerHTML = '<h2 class="sec">Curriculum</h2><p class="note">Loading the curriculum…</p>'; return; }
    var P = S.prog, all = S.items.filter(function (x) { return x.programme === P; }), wk = weekNow();
    var lessons = all.filter(function (x) { return x.kind === 'lesson'; }), byWeek = {}; lessons.forEach(function (x) { byWeek[x.week] = x; });
    var h = '<h2 class="sec">Curriculum</h2><p class="note" style="margin-top:-6px">AMA kids curriculum 2027.</p>';
    h += '<div class="cu-tabs">' + PROGS.map(function (p) { return '<button class="cu-tab' + (p === P ? ' on' : '') + '" data-prog="' + esc(p) + '">' + esc(p) + ' <span style="font-weight:400;opacity:.7">' + esc(AGES[p]) + '</span></button>'; }).join('') + '</div>';
    h += mineHtml();
    var cover = ((S.pages || {})[P] || {})['th:cover0'];
    if (cover) h += '<div class="cu-pg" style="margin:0 0 14px;max-height:240px"><img src="' + esc(cover) + '" alt="' + esc(P) + '" style="object-fit:cover;max-height:240px"></div>';
    h += '<input class="cu-q" id="cuQ" placeholder="Search the ' + esc(P) + ' curriculum (a kick, a game, a value…)">';
    h += '<div id="cuHits"></div>';
    var showW = wk < 1 ? 1 : wk > 52 ? 52 : wk, nextW = showW + 1 <= 52 ? showW + 1 : 0;
    var card = function (x, label) { if (!x) return ''; var i = info(x.head); return '<button class="cu-card" data-id="' + x.id + '">' + thImg(x, '') + '<p class="cu-k">' + esc(label) + '</p><p class="cu-t">Week ' + x.week + ': ' + esc(x.title) + '</p>' + (i.skill ? '<p class="cu-m">' + esc(i.skill) + '</p>' : '') + (i.mission ? '<p class="cu-m cu-mission">“' + esc(i.mission) + '”</p>' : '') + '</button>'; };
    h += '<div class="cu-now">' + card(byWeek[showW], wk < 1 ? 'First week · starts Mon 4 Jan 2027' : 'This week · from ' + weekDate(showW)) + (nextW ? card(byWeek[nextW], 'Next week · from ' + weekDate(nextW)) : '') + '</div>';
    var guides = all.filter(function (x) { return x.kind === 'guide'; });
    h += '<p class="cu-h3">Start here</p><div class="cu-guides">' + guides.map(function (g) { return '<button class="cu-g" data-id="' + g.id + '">' + esc(g.title) + '</button>'; }).join('') + '</div>';
    h += '<p class="cu-h3">The year, month by month</p>';
    for (var m = 1; m <= 12; m++) {
      var mi = all.filter(function (x) { return x.month === m; }); if (!mi.length) continue;
      var pack = mi.filter(function (x) { return x.kind === 'month'; })[0], ls = mi.filter(function (x) { return x.kind === 'lesson'; }), sh = mi.filter(function (x) { return x.kind === 'sheet'; });
      var value = (/·\s*Value:\s*([^·\n]+)/.exec((ls[0] || {}).head || '') || /^[A-Za-z]+ · ([^·\n]+)/m.exec(((ls[0] || {}).head || '').split('\n').slice(1).join('\n')) || [])[1] || '';
      var openNow = ls.some(function (x) { return x.week === showW; });
      h += '<details class="cu-mon"' + (openNow || S.open[P + m] ? ' open' : '') + ' data-m="' + m + '"><summary><span style="display:flex;gap:12px;align-items:center">' + ((((S.pages || {})[P] || {})['th:module' + m]) ? '<img class="cu-th" src="' + esc(((S.pages || {})[P] || {})['th:module' + m]) + '" alt="" loading="lazy">' : '') + '<span>' + MON[m - 1] + (value ? ' · ' + esc(value.trim()) : '') + '</span></span><span class="note" style="margin:0">' + ls.length + ' lessons</span></summary>';
      if (pack) h += '<div class="cu-row" data-id="' + pack.id + '">' + thImg(pack, 'cu-th') + '<span class="cu-wk">Month</span><div><b>Month pack</b><span>For parents: the value, the skills and how to help at home</span></div></div>';
      ls.forEach(function (x) { var i = info(x.head); h += '<div class="cu-row' + (x.week === showW ? ' now' : '') + '" data-id="' + x.id + '">' + thImg(x, 'cu-th') + '<span class="cu-wk">Week ' + x.week + '<br><span style="font-weight:400">' + weekDate(x.week) + '</span></span><div><b>' + esc(x.title) + '</b><span>' + esc(i.skill) + '</span></div></div>'; });
      sh.forEach(function (x) { var st = imgsFor(x)[0]; h += '<div class="cu-row" data-id="' + x.id + '">' + (st ? '<img class="cu-th" src="' + esc(st) + '" alt="" loading="lazy" style="object-position:top">' : '') + '<span class="cu-wk">' + (x.week ? 'Week ' + x.week : 'Sheet') + '</span><div><b>' + esc(x.title.replace(/^Week \d+ /, '').replace(/^\w/, function (c) { return c.toUpperCase(); })) + '</b><span>To send home</span></div></div>'; });
      h += '</details>';
    }
    el.innerHTML = h;
    wire();
  }
  function wire() {
    var el = S.el;
    el.querySelectorAll('[data-prog]').forEach(function (b) { b.onclick = function () { S.prog = b.getAttribute('data-prog'); S.picked = 1; try { localStorage.setItem('amaosCurProg', S.prog); } catch (e) {} draw(); }; });
    el.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () { openItem(Number(b.getAttribute('data-id'))); }; });
    el.querySelectorAll('details.cu-mon').forEach(function (d) { d.addEventListener('toggle', function () { S.open[S.prog + d.getAttribute('data-m')] = d.open; }); });
    var q = el.querySelector('#cuQ'), tm = null;
    if (q) q.oninput = function () { clearTimeout(tm); tm = setTimeout(function () { search(q.value); }, 350); };
  }
  function search(q) {
    var out = S.el.querySelector('#cuHits'); if (!out) return;
    if (q.trim().length < 3) { out.innerHTML = ''; return; }
    call({ op: 'search', q: q }).then(function (j) {
      var hits = ((j && j.hits) || []).filter(function (x) { return x.programme === S.prog; });
      var re = new RegExp('(' + q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      out.innerHTML = '<div class="box">' + (hits.length ? hits.map(function (x) { return '<div class="cu-hit" data-id="' + x.id + '"><b>' + (x.week ? 'Week ' + x.week + ': ' : '') + esc(x.title) + '</b><small>' + esc(String(x.snip || '').replace(/\s+/g, ' ')).replace(re, '<mark>$1</mark>') + '</small></div>'; }).join('') : '<p class="note" style="margin:0">Nothing in ' + esc(S.prog) + ' matches that.</p>') + '</div>';
      out.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () { openItem(Number(b.getAttribute('data-id'))); }; });
    });
  }
  function openItem(id) {
    var el = S.el, meta = (S.items || []).filter(function (x) { return x.id === id; })[0] || {};
    el.innerHTML = '<button class="cu-back">← ' + (S.shift ? 'Your lessons' : esc(S.prog) + ' curriculum') + '</button><p class="note">Opening…</p>';
    el.querySelector('.cu-back').onclick = draw; window.scrollTo(0, 0);
    call({ op: 'get', id: id }).then(function (j) {
      if (!j || !j.ok) { el.innerHTML = '<button class="cu-back">← Back</button><p class="msg err">' + esc((j && j.error) || 'Could not open that.') + '</p>'; el.querySelector('.cu-back').onclick = draw; return; }
      var x = j.item, pg = x.kind === 'lesson' ? pages(x.body) : [{ name: 'Read', lines: String(x.body).split('\n') }], i = info(x.body);
      var h = '<button class="cu-back">← ' + (S.shift ? 'Your lessons' : esc(x.programme) + ' curriculum') + '</button><div class="cu-head"><p class="cu-k">' + esc(x.programme) + (x.week ? ' · Week ' + x.week + ' · from ' + weekDate(x.week) : '') + (x.month ? ' · ' + MON[x.month - 1] : '') + '</p><p class="cu-t">' + esc(x.title) + '</p>';
      if (x.kind === 'lesson') h += (i.skill ? '<p class="cu-m"><b>Main skill:</b> ' + esc(i.skill) + '</p>' : '') + (i.mission ? '<div class="cu-quote">“' + esc(i.mission) + '”</div>' : '');
      h += '</div>';
      // 14 Dec 2026 (Mark): BJJ pieces come with page data; bjjpages.js draws them in the Taekwondo pages' look
      var lay = Array.isArray(x.layout) && x.layout.length && window.AMA_BJJP ? x.layout : null;
      var im = lay ? lay.map(function (p) { return window.AMA_BJJP.page(p, x.programme, x.week || x.month || 1); }) : imgsFor(x); S.mode = S.mode || 'pages'; var useImg = im.length && S.mode === 'pages';
      var names = lay ? lay.map(function (p) { return p.name || p.title || 'Page'; }) : im.length === pg.length || im.length === pg.length + 1 ? pg.map(function (p) { return p.name; }) : null;
      var tabs = useImg ? (names || im.map(function (_, k) { return 'Page ' + (k + 1); })).slice(0, Math.max(1, Math.min(im.length, (names || im).length))) : pg.map(function (p) { return p.name; });
      h += '<div class="cu-pages">' + (tabs.length > 1 ? tabs.map(function (n, k) { return '<button class="cu-tab' + (k ? '' : ' on') + '" data-pg="' + k + '">' + esc(n) + '</button>'; }).join('') : '') + (im.length ? '<button class="cu-tab cu-mode" data-mode="1">' + (useImg ? 'Text version' : 'Designed pages') + '</button>' : '') + '</div>';
      h += '<div class="cu-body" id="cuBody"></div>';
      var L = (S.items || []).filter(function (y) { return y.programme === x.programme && y.kind === 'lesson'; }), prev = L.filter(function (y) { return y.week === x.week - 1; })[0], next = L.filter(function (y) { return y.week === x.week + 1; })[0];
      if (x.kind === 'lesson') h += '<div class="cu-nav">' + (prev ? '<button class="cu-g" data-go="' + prev.id + '">← Week ' + prev.week + ': ' + esc(prev.title) + '</button>' : '<span></span>') + (next ? '<button class="cu-g" data-go="' + next.id + '">Week ' + next.week + ': ' + esc(next.title) + ' →</button>' : '') + '</div>';
      el.innerHTML = h;
      var body = el.querySelector('#cuBody'); if (useImg) { body.className = 'cu-pgs'; }
      var show = function (k) {
        if (useImg && lay) body.innerHTML = im[k] || '';
        else if (useImg) { var last = k === tabs.length - 1; body.innerHTML = (last ? im.slice(k) : [im[k]]).map(pageImg).join(''); }
        else body.innerHTML = tidy(pg[k].lines, /set-?up/i.test(pg[k].name)) || '<p class="note">Nothing on this page.</p>';
        el.querySelectorAll('[data-pg]').forEach(function (b) { b.classList.toggle('on', Number(b.getAttribute('data-pg')) === k); }); };
      var mb = el.querySelector('[data-mode]'); if (mb) mb.onclick = function () { S.mode = useImg ? 'text' : 'pages'; openItem(id); };
      show(0);
      el.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { show(Number(b.getAttribute('data-pg'))); }; });
      el.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { openItem(Number(b.getAttribute('data-go'))); }; });
      el.querySelectorAll('.cu-back').forEach(function (b) { b.onclick = draw; });
    });
  }
  window.AMA_CURR = {
    shift: function (el, o) { // 12 Dec 2026: the Instructor Hub (o.today: only today's shifts; shows nothing when there's nothing to teach)
      S.el = el; S.shift = o || {}; el.classList.add('cu-scope'); draw();
      if (!S.pages) call({ op: 'pages' }).then(function (p) { if (p && p.ok) S.pages = p.pages; });
      if (S.mine && Date.now() - (S.mineAt || 0) < 300000) return;
      call({ op: 'mine' }).then(function (m) { S.mine = m && m.ok ? m : { error: 1 }; S.mineAt = Date.now(); if (S.el === el && S.shift && !el.querySelector('.cu-back')) draw(); },
        function () { S.mine = { error: 1 }; if (S.el === el && S.shift) draw(); });
    },
    open: function (el) {
      S.el = el; S.shift = null; draw();
      if (S.items) return;
      call({ op: 'index' }).then(function (j) {
        if (!j || !j.ok) { el.innerHTML = '<h2 class="sec">Curriculum</h2><p class="msg err">' + esc((j && j.error) || 'Could not load the curriculum.') + '</p>'; return; }
        S.items = j.items.map(function (x) { x.id = Number(x.id); return x; });
        // 14 Dec 2026 (Mark): BJJ Kids and BJJ Adults appear when the server sends them (Mark and Tate first, then everyone once approved)
        ['BJJ Kids', 'BJJ Adults', 'Black Belt Club', 'Masters Club'].forEach(function (p) { if (PROGS.indexOf(p) < 0 && S.items.some(function (x) { return x.programme === p; })) PROGS.push(p); });
        if (PROGS.indexOf(S.prog) < 0) S.prog = 'Little Dragons';
        draw();
        call({ op: 'pages' }).then(function (p) { if (p && p.ok) { S.pages = p.pages; if (S.el && !S.el.querySelector('.cu-back')) draw(); } });
        call({ op: 'mine' }).then(function (m) { S.mine = m && m.ok ? m : { error: 1 };
          var first = ((S.mine.shifts || []).filter(function (x) { return x.progs && x.progs.length; })[0] || {}).progs; // open on the programme they teach next
          if (first && !S.picked && first.indexOf(S.prog) < 0) S.prog = first[0];
          if (S.el && !S.el.querySelector('.cu-back')) draw(); }, function () { S.mine = { error: 1 }; draw(); });
      });
    },
    _tidy: tidy, _pages: pages, _info: info
  };
})();
