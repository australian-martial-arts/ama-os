/* 18 Dec 2026 (Mark, for Grandmaster Ridvan): the Christmas roster, Sat 19 Dec to Sun 10 Jan, as a calendar.
   Manager view: for every day and school, a senior instructor on for the kids classes, a Little Dragons teacher, admin, support,
   the students to expect (last Christmas's drop applied), and anything wrong, each with a one-click fix.
   Who's working: every person on every day, so everyone is clear.
   Live from Deputy (the roster the tablets use) and Matside; differences between them and the November plan are flagged.
   Changes are published in Deputy straight away (staff get Deputy's notice) and made in Matside too. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'xmasroster' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var S = { el: null, data: null, school: 'All', view: 'who', day: null, busy: false, form: null };
  var SCH = ['Marrickville', 'Concord', 'Sydenham', 'Auburn', 'Sylvania'], SHORT = { Marrickville: 'Marr', Concord: 'Conc', Sydenham: 'Syd', Auburn: 'Aub', Sylvania: 'Sylv' };
  function call(b) { return Promise.resolve(API(b)).then(function (r) { if (!r || r.ok === false) throw new Error((r && r.error) || 'Something went wrong.'); return r; }); }
  function toast(t, bad) { var d = document.createElement('div'); d.className = 'xr-toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, bad ? 7000 : 5000); }
  function ap(t) { var m = /^(\d{1,2}):(\d{2})/.exec(t || ''); if (!m) return t || ''; var h = +m[1], mi = +m[2]; return (h % 12 || 12) + (mi ? ':' + m[2] : '') + (h < 12 ? 'am' : 'pm'); }
  function fn(x) { return String(x || '').split(' ')[0]; }
  function css() {
    if (document.getElementById('xrCss')) return; var st = document.createElement('style'); st.id = 'xrCss';
    st.textContent = '.xr{max-width:none;padding:4px 2px 40px}.xr h2{margin:0 0 2px;font-size:22px}.xr .sub{color:#5b6b61;font-size:13px;margin-bottom:12px}' +
      '.xr-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:0 0 12px}.xr-kpi{border:1px solid rgba(127,127,127,.25);border-radius:12px;padding:10px 12px}.xr-kpi b{display:block;font-size:20px}.xr-kpi span{font-size:12px;color:#5b6b61}' +
      '.xr-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px}.xr-chip{border:1px solid rgba(127,127,127,.35);background:transparent;border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;color:inherit}.xr-chip.on{background:#15241b;color:#fff;border-color:#15241b}.xr-sp{flex:1}' +
      '.xr-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.xr-dow{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5b6b61;padding:0 4px}' +
      '.xr-day{border:1px solid rgba(127,127,127,.25);border-radius:12px;padding:8px;min-height:96px;cursor:pointer;background:transparent;text-align:left;font:inherit;color:inherit}.xr-day:hover{border-color:#2e7d32}.xr-day.sel{outline:2px solid #2e7d32}.xr-day.out{opacity:.25;cursor:default}.xr-day.closed{background:rgba(127,127,127,.08);cursor:default}' +
      '.xr-day .dt{font-weight:700;font-size:14px;margin-bottom:4px;display:flex;justify-content:space-between;gap:4px}.xr-day .ln{font-size:12px;display:flex;flex-wrap:wrap;gap:3px 4px;align-items:center;line-height:1.5}' +
      '.xr-dot{width:9px;height:9px;border-radius:50%;flex:none;display:inline-block}.xr-dot.bad{background:#c62828}.xr-dot.warn{background:#ef8f00}.xr-dot.ok{background:#2e7d32}' +
      '.xr-ic{font-size:11px;padding:0 4px;border-radius:5px;font-weight:700}.xr-ic.y{background:#e3f1e5;color:#1b5e20}.xr-ic.n{background:#fde4e4;color:#b71c1c}.xr-ic.na{background:rgba(127,127,127,.12);color:#5b6b61}' +
      '.xr-panel{margin-top:14px;border:1px solid rgba(127,127,127,.3);border-radius:14px;padding:12px 14px}.xr-panel h3{margin:0 0 8px;font-size:18px}' +
      '.xr-sch{border-top:1px solid rgba(127,127,127,.2);padding:12px 0}.xr-sch:first-of-type{border-top:0}.xr-sch h4{margin:0 0 8px;font-size:15px;color:#2e7d32;text-transform:uppercase;letter-spacing:.06em}' +
      '.xr-checks{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.xr-ck{border-radius:10px;padding:6px 10px;font-size:13px;font-weight:600;border:1px solid rgba(127,127,127,.25)}.xr-ck.y{background:#e3f1e5;border-color:#b9dcbf}.xr-ck.n{background:#fde4e4;border-color:#f3b9b9}' +
      '.xr-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.xr-t{width:100%;border-collapse:collapse;font-size:13px}.xr-t td,.xr-t th{padding:5px 6px;border-top:1px solid rgba(127,127,127,.18);text-align:left;vertical-align:top}.xr-t th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#5b6b61;border-top:0}' +
      '.xr-tag{font-size:11px;border-radius:6px;padding:1px 6px;margin-left:4px;background:#fff3e0;color:#8a4b00;white-space:nowrap}.xr-tag.red{background:#fde4e4;color:#b71c1c}' +
      '.xr-btn{border:1px solid #2e7d32;color:#2e7d32;background:transparent;border-radius:8px;padding:4px 10px;font:inherit;font-size:12px;font-weight:600;cursor:pointer}.xr-btn.go{background:#2e7d32;color:#fff}.xr-btn:disabled{opacity:.5}' +
      '.xr-flag{display:flex;gap:8px;align-items:flex-start;padding:7px 10px;border-radius:10px;margin:4px 0;font-size:13px}.xr-flag.bad{background:#fde4e4}.xr-flag.warn{background:#fff3e0}.xr-flag.info{background:rgba(127,127,127,.08)}.xr-flag .tx{flex:1}.xr-flag .xr-btn{margin-left:4px}' +
      '.xr-form{border:1px solid #2e7d32;border-radius:12px;padding:10px 12px;margin:8px 0;display:grid;gap:8px;font-size:13px}.xr-form label{display:grid;gap:3px;font-weight:600}.xr-form select,.xr-form input{font:inherit;padding:6px 8px;border-radius:8px;border:1px solid rgba(127,127,127,.4)}.xr-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}' +
      '.xr-note{font-size:12px;color:#5b6b61}.xr-grip{color:#9aa69f;cursor:grab;margin-right:6px;font-size:12px;letter-spacing:-2px}tr[draggable]{cursor:grab}.xr-sch.xr-over{outline:2px dashed #2e7d32;outline-offset:4px;border-radius:10px;background:rgba(46,125,50,.05)}.xr-role{font:inherit;font-size:13px;padding:3px 6px;border-radius:7px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit;max-width:150px}.xr-list .xr-p{display:grid;grid-template-columns:140px 1fr;gap:6px;padding:5px 0;border-top:1px solid rgba(127,127,127,.18);font-size:13px}' +
      '.xr-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#15241b;color:#fff;padding:10px 16px;border-radius:10px;z-index:9999;font-size:14px;max-width:92vw}.xr-toast.bad{background:#b71c1c}' +
      '@media(max-width:760px){.xr-grid{grid-template-columns:1fr}.xr-dow,.xr-day.out{display:none}.xr-day{min-height:0}.xr-two{grid-template-columns:1fr}.xr-list .xr-p{grid-template-columns:1fr}}';
    document.head.appendChild(st);
  }
  function load(fresh) {
    if (!S.el) return; if (!S.data || fresh) S.el.innerHTML = '<div class="xr"><h2>Christmas roster</h2><p class="xr-note">Loading the roster from Deputy and Matside, and the classes from EFC… (the first time can take up to a minute)</p></div>';
    call({}).then(function (d) { S.data = d; if (!S.day) { var t = new Date().toISOString().slice(0, 10), f = d.days.filter(function (x) { return !x.closed && x.date >= t; })[0]; S.day = f ? f.date : d.days[0].date; } render(); })
      .catch(function (e) { S.el.innerHTML = '<div class="xr"><h2>Christmas roster</h2><p class="xr-note">' + esc(e.message) + '</p><button class="xr-btn" data-re>Try again</button></div>'; S.el.querySelector('[data-re]').onclick = function () { load(true); }; });
  }
  function sch(d) { return d.schools.filter(function (x) { return S.school === 'All' || x.school === S.school; }); }
  function worst(list) { var b = 0, w = 0; list.forEach(function (x) { x.flags.forEach(function (f) { if (f.ok) return; if (f.lvl === 'bad') b++; else if (f.lvl === 'warn') w++; }); }); return b ? 'bad' : w ? 'warn' : 'ok'; }
  function yn(v, t) { return v === null || v === undefined ? '' : v === 'na' ? '<span class="xr-ic na">' + t + '–</span>' : '<span class="xr-ic ' + (v ? 'y' : 'n') + '">' + t + (v ? '' : '✗') + '</span>'; }
  function render() {
    var d = S.data, h = '<div class="xr"><h2>Christmas roster</h2><div class="sub">Sat 19 Dec – Sun 10 Jan · live from Deputy and Matside, classes from EFC · ' + new Date(d.at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) +
      (d.open ? '' : ' · <b>preview: only Mark and Tate see this</b>') + (d.canEdit ? '' : ' · view only') + '</div>' + '<!--xs-->';
    var open = 0, shifts = 0, bad = 0, warn = 0, exp = 0, people = {};
    d.days.forEach(function (x) { var L = sch(x).filter(function (y) { return !y.closedHere; }); if (!L.length) return; open++; L.forEach(function (s) { shifts += s.shifts.length; exp += s.expected || 0; s.shifts.forEach(function (p) { if (p.emp) people[p.emp] = 1; }); s.flags.forEach(function (f) { if (f.ok) return; if (f.lvl === 'bad') bad++; else if (f.lvl === 'warn') warn++; }); }); });
    h += '<div class="xr-kpis"><div class="xr-kpi"><b>' + open + '</b><span>open days</span></div><div class="xr-kpi"><b>' + shifts + '</b><span>shifts · ' + Object.keys(people).length + ' people</span></div>' +
      (d.canEdit ? '<div class="xr-kpi"><b style="color:' + (bad ? '#c62828' : '#2e7d32') + '">' + bad + '</b><span>problems to fix</span></div><div class="xr-kpi"><b style="color:' + (warn ? '#ef8f00' : '#2e7d32') + '">' + warn + '</b><span>things to check</span></div>' : '') +
      '<div class="xr-kpi"><b>' + exp.toLocaleString() + '</b><span>student visits expected</span></div></div>';
    h += '<div class="xr-bar">' + ['All'].concat(SCH).map(function (s) { return '<button class="xr-chip' + (S.school === s ? ' on' : '') + '" data-s="' + s + '">' + s + '</button>'; }).join('') + '<span class="xr-sp"></span>' +
      '<button class="xr-chip' + (S.view === 'who' ? ' on' : '') + '" data-v="who">Who’s working</button>' + (d.canEdit ? '<button class="xr-chip' + (S.view === 'mgr' ? ' on' : '') + '" data-v="mgr">Manager view</button>' : '') + '<button class="xr-chip" data-re>Refresh</button></div>';
    // calendar from Mon 14 Dec to Sun 10 Jan
    h += '<div class="xr-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<div class="xr-dow">' + x + '</div>'; }).join('');
    var by = {}; d.days.forEach(function (x) { by[x.date] = x; });
    for (var t = Date.UTC(2026, 11, 14); t <= Date.UTC(2027, 0, 10); t += 864e5) {
      var k = new Date(t).toISOString().slice(0, 10), x = by[k], dn = new Date(t).getUTCDate() + ' ' + ['Jan', '', '', '', '', '', '', '', '', '', '', 'Dec'][new Date(t).getUTCMonth()];
      if (!x) { h += '<div class="xr-day out"><div class="dt">' + dn + '</div></div>'; continue; }
      var L = sch(x);
      if (!L.length || L.every(function (s) { return s.closedHere; })) { h += '<div class="xr-day closed"><div class="dt"><span>' + esc(x.label) + '</span></div><div class="ln">' + (x.closed ? 'Closed · ' + esc(x.reason || '') : 'Closed at ' + (S.school === 'All' ? 'every school' : esc(S.school))) + '</div></div>'; continue; }
      h += '<button class="xr-day' + (S.day === k ? ' sel' : '') + '" data-d="' + k + '"><div class="dt"><span>' + esc(x.label) + '</span>' + (S.data.canEdit ? '<span class="xr-dot ' + worst(L) + '"></span>' : '') + '</div>';
      L.forEach(function (s) {
        if (s.closedHere) { h += '<div class="ln" style="opacity:.55"><b>' + SHORT[s.school] + '</b> closed</div>'; return; }
        if (S.view === 'who') { h += '<div class="ln"><b>' + SHORT[s.school] + '</b> ' + esc(s.shifts.filter(function (p) { return p.emp; }).map(function (p) { return fn(p.name); }).join(', ') || 'nobody') + '</div>'; return; }
        h += '<div class="ln"><span class="xr-dot ' + worst([s]) + '"></span><b>' + SHORT[s.school] + '</b> ' + s.checks.staff + ' on' + (s.expected ? ' · ~' + s.expected : '') + ' ' + yn(s.checks.senior, 'S') + yn(s.checks.ld, 'LD') + yn(s.checks.admin, 'A') + '</div>';
      });
      h += '</button>';
    }
    h += '</div><p class="xr-note">S = senior instructor on for every kids class · LD = Little Dragons teacher on · A = admin rostered · ~ = students expected. Red: fix it. Orange: check it.</p>';
    if (d.canEdit && /^(mark|tate)\b/i.test(d.me || '')) h += '<details style="margin-top:12px" data-eds><summary class="xr-note" style="cursor:pointer"><b>Who can edit this roster</b> (everyone else with AMA OS sees it view only)</summary><div data-edlist class="xr-list"><p class="xr-note">Loading…</p></div></details>';
    /* 21 Dec 2026 (Mark: "see who has read the Christmas roster"): everyone rostered over Christmas, and when they last opened this screen */
    if (d.seen) {
      var nz = function (t) { return String(t || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim(); }, SK = Object.keys(d.seen), W = {};
      (d.days || []).forEach(function (x) { (x.avail || []).forEach(function (a) { if (a.st === 'working') (W[a.name] = W[a.name] || []).push(x.label || x.date); }); });
      var seenOf = function (nm) { var k = SK.filter(function (y) { return nz(y) === nz(nm); })[0]; if (!k) { var f = nz(nm).split(' ')[0], ks = SK.filter(function (y) { return nz(y).split(' ')[0] === f; }); if (ks.length === 1) k = ks[0]; } return k ? d.seen[k] : ''; };
      var R = Object.keys(W).map(function (nm) { return { nm: nm, at: seenOf(nm), n: W[nm].length }; }).sort(function (a, b) { return (a.at ? 1 : 0) - (b.at ? 1 : 0) || a.nm.localeCompare(b.nm); });
      var not = R.filter(function (r) { return !r.at; }).length, when = function (t) { return new Date(t).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
      h += '<details style="margin-top:12px"><summary class="xr-note" style="cursor:pointer"><b>Who has opened this roster</b> (' + (R.length - not) + ' of ' + R.length + ' rostered staff' + (not ? ', ' + not + ' not yet' : '') + ')</summary><div class="xr-list">' +
        R.map(function (r) { return '<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid var(--line)"><span><b>' + esc(r.nm) + '</b> <span class="xr-note">' + r.n + ' shift day' + (r.n === 1 ? '' : 's') + '</span></span><span' + (r.at ? '' : ' style="color:#c62828;font-weight:600"') + '>' + (r.at ? 'Opened ' + esc(when(r.at)) : 'Not opened yet') + '</span></div>'; }).join('') +
        '</div><p class="xr-note">Counted from 21 December, when this started. Opening it on any device counts.</p></details>';
    }
    /* 21 Dec 2026 (Tate): the Christmas hours text to families whose school is closed on a day they usually train (Mark and Tate) */
    if (/^(mark|tate)\b/i.test(d.me || '')) h = h.replace('<!--xs-->', '<details data-xs style="margin:4px 0 14px;border:2px solid #0b6b37;border-radius:12px;padding:10px 14px"><summary style="cursor:pointer;font-size:15px"><b>Christmas hours text to families</b> (for a school that\u2019s closed on a day they usually train)</summary><div data-xsb class="xr-list" style="padding:8px 0"></div></details>');
    h += '<div id="xrPanel"></div></div>';
    S.el.innerHTML = h;
    var xs = S.el.querySelector('[data-xs]'); if (xs) xs.ontoggle = function () { if (xs.open && !xs._l) { xs._l = 1; xsDraw(xs.querySelector('[data-xsb]'), null); } };
    S.el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { S.school = b.getAttribute('data-s'); S.form = null; render(); }; });
    S.el.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { S.view = b.getAttribute('data-v'); render(); }; });
    S.el.querySelector('[data-re]').onclick = function () { load(true); };
    var eds = S.el.querySelector('[data-eds]'); if (eds) eds.ontoggle = function () { if (!eds.open || eds._l) return; eds._l = 1;
      call({ op: 'editors' }).then(function (r) { eds.querySelector('[data-edlist]').innerHTML = r.list.map(function (e) { return '<div class="xr-p"><b>' + esc(e.name) + '</b><span>' + esc(e.why) + (e.on ? '' : ' · <i>can’t edit</i>') + '</span></div>'; }).join(''); }).catch(function (e) { eds.querySelector('[data-edlist]').innerHTML = '<p class="xr-note">' + esc(e.message) + '</p>'; }); };
    S.el.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { S.day = b.getAttribute('data-d'); S.form = null; render(); var p = document.getElementById('xrPanel'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
    panel();
  }
  function panel() {
    var host = document.getElementById('xrPanel'), d = S.data, x = d.days.filter(function (y) { return y.date === S.day; })[0]; if (!host || !x) return;
    var L = sch(x); if (!d.canEdit) return viewPanel(host, x, L);
    var h = '<div class="xr-panel"><h3>' + esc(x.label) + '</h3><label class="xr-note" style="display:flex;gap:6px;align-items:center;margin:-2px 0 6px"><input type="checkbox" data-allroles> When I change someone’s role, set it on all their Christmas shifts</label>';
    if (x.closed) { host.innerHTML = h + '<p>All schools closed · ' + esc(x.reason || '') + '.</p>' + ((x.efcLeft || []).length ? '<div class="xr-flag info"><span class="tx">EFC still shows the usual classes on this day at ' + x.efcLeft.map(function (e) { return esc(e.school) + ' (' + e.n + ')'; }).join(', ') + '. Cancel them in EFC so nobody books or signs in.</span></div>' : '') + '</div>'; return; }
    if (!L.length) { host.innerHTML = h + '<p class="xr-note">Nothing on at this school.</p></div>'; return; }
    L.forEach(function (s, si) {
      var c = s.checks, ck = function (v, t) { return v === null || v === undefined ? '' : v === 'na' ? '<span class="xr-ck">' + t + ': not needed</span>' : '<span class="xr-ck ' + (v ? 'y' : 'n') + '">' + (v ? '✓ ' : '✗ ') + t + '</span>'; };
      if (s.closedHere) { h += '<div class="xr-sch"><h4>' + esc(s.school) + '</h4><p class="xr-note">Closed this day (Christmas plan).</p>' + s.flags.map(function (f) { return '<div class="xr-flag info"><span class="tx">' + esc(f.t) + '</span></div>'; }).join('') + '</div>'; return; }
      h += '<div class="xr-sch" data-drop="' + si + '"><h4>' + esc(s.school) + '</h4><div class="xr-checks">' + ck(c.senior, 'Senior instructor') + ck(c.ld, 'Little Dragons teacher') + ck(c.admin, 'Admin') +
        '<span class="xr-ck">Support: ' + c.support + '</span><span class="xr-ck">' + c.staff + ' staff</span>' + (s.classes.length ? '<span class="xr-ck">~' + s.expected + ' students (' + Math.round(s.factor * 100) + '% of normal)</span>' : '') + '</div>';
      s.flags.forEach(function (f, fi) {
        if (f.ok) { h += '<div class="xr-flag info" style="opacity:.7"><span class="tx">✓ ' + esc(f.t) + ' <span class="xr-note">· OK’d by ' + esc(f.ok.by) + (f.ok.all ? ' for every day at ' + esc(s.school) : ' for this day') + '</span></span><button class="xr-btn" data-ok="' + si + ':' + fi + ':undo">Undo</button></div>'; return; }
        var pick = S.okPick === si + ':' + fi;
        h += '<div class="xr-flag ' + f.lvl + '"><span class="tx">' + esc(f.t) + '</span>' + (f.fix && !pick ? '<button class="xr-btn" data-fix="' + si + ':' + fi + '">' + fixLabel(f.fix) + '</button>' : '') +
          (f.k && f.lvl !== 'info' ? (pick ? '<button class="xr-btn go" data-ok="' + si + ':' + fi + ':day">OK this day</button><button class="xr-btn go" data-ok="' + si + ':' + fi + ':all">OK every day at ' + esc(s.school) + '</button><button class="xr-btn" data-ok="' + si + ':' + fi + ':x">Cancel</button>' : '<button class="xr-btn" data-ok="' + si + ':' + fi + ':pick">OK without</button>') : '') + '</div>'; });
      if (S.form && S.form.si === si) h += formHtml(s);
      h += '<div class="xr-two" style="margin-top:8px"><div><table class="xr-t"><tr><th>Who</th><th>Role</th><th>Time</th><th></th></tr>' +
        (s.shifts.length ? s.shifts.map(function (p) { return '<tr draggable="true" data-drag="' + si + ':' + p.id + '" title="Drag onto another school to move this shift"><td><span class="xr-grip">⋮⋮</span><b>' + esc(p.name) + '</b>' + (p.leave ? '<span class="xr-tag red">on leave</span>' : '') + (!p.pub ? '<span class="xr-tag">unpublished</span>' : '') + (!p.matside && p.emp ? '<span class="xr-tag">not in Matside</span>' : '') + '</td><td>' + roleSel(p) + '<div class="xr-note">' + (p.set ? 'set here' : 'from ' + esc(p.area || 'Deputy')) + '</div></td><td>' + ap(p.s) + '–' + ap(p.e) + '</td><td style="white-space:nowrap"><button class="xr-btn" data-tim="' + si + ':' + p.id + '">Change times</button> <button class="xr-btn" data-rep="' + si + ':' + p.id + '">Replace</button> <button class="xr-btn" data-off="' + si + ':' + p.id + '">' + (p.offers && p.offers.length ? 'Offer to more' : 'Offer') + '</button> <button class="xr-btn" data-mv="' + si + ':' + p.id + '">Move</button> <button class="xr-btn" style="border-color:#b71c1c;color:#b71c1c" data-rm="' + si + ':' + p.id + '">Remove</button></td></tr>' + offRow(p, si); }).join('') : '<tr><td colspan="4" class="xr-note">Nobody rostered in Deputy.</td></tr>') +
        (s.msOnly.length ? s.msOnly.map(function (y) { return '<tr><td>' + esc(y.name) + '<span class="xr-tag">Matside only</span></td><td>' + esc(y.role) + '</td><td>' + ap(y.s) + '–' + ap(y.e) + '</td><td></td></tr>'; }).join('') : '') +
        '</table><div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="xr-btn go" data-add="' + si + '">+ Add a shift</button><button class="xr-btn go" data-offnew="' + si + '">+ Offer a new shift</button></div></div>';
      h += '<div><table class="xr-t"><tr><th>Class</th><th>Time</th><th>Normal</th><th>Expect</th></tr>' + (s.classes.length ? s.classes.map(function (k) { return '<tr><td>' + esc(k.name) + '</td><td>' + ap(k.start) + '–' + ap(k.end) + '</td><td>' + (k.normal == null ? '–' : k.normal) + '</td><td><b>' + (k.exp == null ? '–' : k.exp) + '</b></td></tr>'; }).join('') : '<tr><td colspan="4" class="xr-note">No classes on the EFC timetable.</td></tr>') + '</table>';
      if (s.plan) h += '<details style="margin-top:8px"><summary class="xr-note" style="cursor:pointer">November plan for this day</summary><div class="xr-list">' + s.plan.map(function (p) { return '<div class="xr-p"><b>' + esc(p.name) + ' ' + esc(p.time) + '</b><span>' + esc(p.note) + '</span></div>'; }).join('') + '</div></details>';
      h += '</div></div></div>';
    });
    h += availHtml(x, L);
    h += '<p class="xr-note">Expected students: each class’s average over the 4 weeks before 19 Dec, times last Christmas’s drop at that school on that day (EFC sign-ins). Changes here are published in Deputy straight away (the staff member gets Deputy’s notice) and made in Matside too.</p></div>';
    host.innerHTML = h;
    host.querySelectorAll('[data-fix]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-fix').split(':'), s = L[+p[0]], f = s.flags[+p[1]].fix; doFix(+p[0], s, f, b); }; });
    host.querySelectorAll('[data-ok]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-ok').split(':'), s = L[+p[0]], f = s.flags[+p[1]], m = p[2];
      if (m === 'pick') { S.okPick = p[0] + ':' + p[1]; panel(); return; } if (m === 'x') { S.okPick = null; panel(); return; }
      b.disabled = true; call({ op: 'okflag', k: f.k, school: s.school, date: S.day, all: m === 'all', undo: m === 'undo' }).then(function (r) { toast(r.msg || 'Done.'); S.okPick = null; load(); }).catch(function (e) { toast(e.message, true); b.disabled = false; }); }; });
    host.querySelectorAll('[data-role]').forEach(function (sel) { sel.onchange = function () { var all = !!(host.querySelector('[data-allroles]') || {}).checked; sel.disabled = true;
      call({ op: 'role', rid: +sel.getAttribute('data-role'), role: sel.value, all: all }).then(function (r) { toast(r.msg || 'Saved.'); load(); }).catch(function (e) { toast(e.message, true); sel.disabled = false; }); }; });
    var ar = host.querySelector('[data-allroles]'); if (ar) { ar.checked = !!S.allRoles; ar.onchange = function () { S.allRoles = ar.checked; }; }
    host.querySelectorAll('[data-av]').forEach(function (b) { b.onclick = function () { var si = L.findIndex(function (s) { return !s.closedHere; }), s = L[si], k = s.classes;
      S.form = { si: si, op: 'add', school: s.school, area: 'Instructor', start: k[0] ? k[0].start : '15:30', end: k[0] ? k[k.length - 1].end : '19:00', emp: +b.getAttribute('data-av') }; panel(); var fm = document.querySelector('#xrPanel .xr-form'); if (fm) fm.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; });
    host.querySelectorAll('[data-mv]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-mv').split(':'); S.form = { si: +p[0], op: 'move', rid: +p[1], fromSi: +p[0] }; panel(); }; });
    host.querySelectorAll('[data-drag]').forEach(function (tr) { tr.ondragstart = function (e) { e.dataTransfer.setData('text/plain', tr.getAttribute('data-drag')); e.dataTransfer.effectAllowed = 'move'; tr.style.opacity = '.5'; }; tr.ondragend = function () { tr.style.opacity = ''; }; });
    host.querySelectorAll('[data-drop]').forEach(function (z) { z.ondragover = function (e) { e.preventDefault(); z.classList.add('xr-over'); }; z.ondragleave = function () { z.classList.remove('xr-over'); };
      z.ondrop = function (e) { e.preventDefault(); z.classList.remove('xr-over'); var p = (e.dataTransfer.getData('text/plain') || '').split(':'), to = +z.getAttribute('data-drop'); if (p.length < 2 || +p[0] === to) return;
        S.form = { si: +p[0], op: 'move', rid: +p[1], fromSi: +p[0], toSchool: L[to].school }; panel(); var fm = document.querySelector('#xrPanel .xr-form'); if (fm) fm.scrollIntoView({ behavior: 'smooth', block: 'center' }); }; });
    host.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-rm').split(':'); S.form = { si: +p[0], op: 'remove', rid: +p[1] }; panel(); }; });
    host.querySelectorAll('[data-offx]').forEach(function (b) { b.onclick = function () { b.disabled = true; b.textContent = 'Cancelling…';
      String(b.getAttribute('data-offx')).split(',').reduce(function (pr, id) { return pr.then(function () { return call({ op: 'offercancel', id: +id }); }); }, Promise.resolve()).then(function (r) { toast((r && r.msg) || 'Offer cancelled in Deputy.'); load(); }).catch(function (e) { toast(e.message, true); b.disabled = false; b.textContent = 'Cancel offer'; }); }; });
    host.querySelectorAll('[data-off]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-off').split(':'); S.form = { si: +p[0], op: 'offer', rid: +p[1], school: L[+p[0]].school, area: 'Instructor' }; panel(); }; });
    host.querySelectorAll('[data-offnew]').forEach(function (b) { b.onclick = function () { var si = +b.getAttribute('data-offnew'), s = L[si], k = s.classes; S.form = { si: si, op: 'offernew', school: s.school, area: 'Instructor', start: k[0] ? k[0].start : '15:30', end: k[0] ? k[k.length - 1].end : '19:00' }; panel(); }; });
    host.querySelectorAll('[data-avs]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-avs').split(':'), all = !!(host.querySelector('[data-avall]') || {}).checked; b.disabled = true;
      call({ op: 'avail', emp: +p[0], v: p[1], date: S.day, all: all || p[2] === 'all' }).then(function (r) { toast(r.msg || 'Saved.'); load(); }).catch(function (e) { toast(e.message, true); b.disabled = false; }); }; });
    var fo = host.querySelector('[data-freeopen]'); if (fo) fo.ontoggle = function () { S.freeOpen = fo.open; };
    var aa = host.querySelector('[data-avall]'); if (aa) { aa.checked = !!S.avAll; aa.onchange = function () { S.avAll = aa.checked; }; }
    host.querySelectorAll('[data-tim]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-tim').split(':'); S.form = { si: +p[0], op: 'times', rid: +p[1] }; panel(); }; });
    host.querySelectorAll('[data-rep]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-rep').split(':'); S.form = { si: +p[0], op: 'replace', rid: +p[1] }; panel(); }; });
    host.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { var si = +b.getAttribute('data-add'), s = L[si], k = s.classes; S.form = { si: si, op: 'add', school: s.school, area: 'Instructor', start: k[0] ? k[0].start : '15:30', end: k[0] ? k[k.length - 1].end : '19:00' }; panel(); }; });
    var fm = host.querySelector('.xr-form'); if (fm) wireForm(fm, L[S.form.si]);
  }
  function roleSel(p) { var R = S.data.roles || ['Head instructor', 'Senior instructor', 'Little Dragons', 'Instructor', 'Support', 'Admin'];
    if (R.indexOf(p.role) < 0) R = [p.role].concat(R);
    return '<select class="xr-role" data-role="' + p.id + '">' + R.map(function (r) { return '<option' + (r === p.role ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + (p.set ? '<option value="">Back to Deputy’s area</option>' : '') + '</select>'; }
  function availHtml(x, L) {
    var A = x.avail || [], g = function (st) { return A.filter(function (p) { return p.st === st; }); }, sc = (L.filter(function (s) { return !s.closedHere; })[0] || {}).school || '', one = S.school !== 'All' && sc;
    var tag = function (p) { return (p.types || []).length ? ' <span class="xr-note">' + esc(p.types.join(', ')) + '</span>' : ''; };
    var row = function (p, btns) { return '<div class="xr-p"><span><b>' + esc(p.name) + '</b>' + tag(p) + '</span><span>' + (p.note ? '<span class="xr-note">' + esc(p.note) + '</span> ' : '') + btns + '</span></div>'; };
    var b = function (p, v, t) { return '<button class="xr-btn" data-avs="' + p.id + ':' + v + '">' + t + '</button> '; }, ros = function (p) { return one ? '<button class="xr-btn go" data-av="' + p.id + '">Roster at ' + esc(sc) + '</button> ' : ''; };
    var ifn = g('ifneeded'), free = g('free').concat(g('asked'));
    var h = '<div class="xr-sch"><h4>Who’s available · ' + esc(x.label) + '</h4>' + (S.data.availRead === false ? '<p class="xr-note">Couldn’t read Deputy’s unavailability just now.</p>' : '') +
      '<label class="xr-note" style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><input type="checkbox" data-avall> When I mark someone, do it for the whole Christmas period (not just this day)</label>' + (one ? '' : '<p class="xr-note">Pick a school above to roster people there in one tap.</p>');
    h += '<div style="font-weight:700;margin:6px 0 2px">Available if needed (' + ifn.length + ')</div><div class="xr-list">' + (ifn.length ? ifn.map(function (p) { return row(p, ros(p) + b(p, '', 'Remove')); }).join('') : '<p class="xr-note">Nobody yet. Mark people below who’ve said they can pick up extra shifts.</p>') + '</div>';
    h += '<details style="margin-top:10px"' + (S.freeOpen ? ' open' : '') + ' data-freeopen><summary style="cursor:pointer;font-weight:700">Not working this day (' + free.length + ') <span class="xr-note" style="font-weight:400">· tap to show</span></summary><p class="xr-note" style="margin:4px 0">Not on leave and not marked unavailable in Deputy. If you know someone can’t, mark them not available.</p><div class="xr-list">' + free.map(function (p) { return row(p, ros(p) + b(p, 'yes', 'Available if needed') + b(p, 'no', 'Not available')); }).join('') + '</div></details>';
    var more = g('no').concat(g('unavailable'), g('working'), g('leave'));
    if (more.length) h += '<details style="margin-top:8px"><summary class="xr-note" style="cursor:pointer">Not available or already working (' + more.length + ')</summary><div class="xr-list">' + more.map(function (p) { return row(p, p.st === 'no' ? b(p, '', 'Undo') : ''); }).join('') + '</div></details>';
    return h + '</div>';
  }
  function viewPanel(host, x, L) {
    var h = '<div class="xr-panel"><h3>' + esc(x.label) + '</h3>';
    if (x.closed) { host.innerHTML = h + '<p>All schools closed · ' + esc(x.reason || '') + '.</p></div>'; return; }
    L.forEach(function (s) {
      if (s.closedHere) { h += '<div class="xr-sch"><h4>' + esc(s.school) + '</h4><p class="xr-note">Closed this day.</p></div>'; return; }
      var order = { 'Head instructor': 0, 'Senior instructor': 1, 'Little Dragons': 2, 'Instructor': 3, 'Support': 4, 'Admin': 5 };
      var sh = s.shifts.filter(function (p) { return p.emp; }).sort(function (a, b) { return (order[a.role] || 9) - (order[b.role] || 9) || a.s.localeCompare(b.s); });
      h += '<div class="xr-sch"><h4>' + esc(s.school) + '</h4><div class="xr-two"><div><table class="xr-t"><tr><th>Who</th><th>Role</th><th>Time</th></tr>' +
        (sh.length ? sh.map(function (p) { var mine = S.data.me && (p.name === S.data.me || fn(p.name) === fn(S.data.me) && p.name.indexOf(' ') < 0); return '<tr' + (mine ? ' style="background:rgba(46,125,50,.08)"' : '') + '><td><b>' + esc(p.name) + '</b>' + (mine ? ' <span class="xr-tag" style="background:#e3f1e5;color:#1b5e20">you</span>' : '') + '</td><td>' + esc(p.role) + '</td><td>' + ap(p.s) + '–' + ap(p.e) + '</td></tr>'; }).join('') : '<tr><td colspan="3" class="xr-note">Nobody rostered yet.</td></tr>') +
        '</table></div><div><table class="xr-t"><tr><th>Class</th><th>Time</th></tr>' + (s.classes.length ? s.classes.map(function (k) { return '<tr><td>' + esc(k.name) + '</td><td>' + ap(k.start) + '–' + ap(k.end) + '</td></tr>'; }).join('') : '<tr><td colspan="2" class="xr-note">No classes.</td></tr>') + '</table></div></div></div>';
    });
    var me = (x.avail || []).filter(function (p) { return S.data.me && (p.name === S.data.me || fn(p.name) === fn(S.data.me)); })[0];
    h += '<div class="xr-sch"><h4>My availability · ' + esc(x.label) + '</h4>' + (me ? '<p style="margin:0 0 6px">' + (me.st === 'working' ? 'You’re working: ' + esc(me.note) : me.st === 'ifneeded' ? '<b>You’re down as available if needed.</b>' : me.st === 'no' ? '<b>You’re down as not available.</b>' : me.st === 'leave' ? 'You’re on leave.' : 'You’re not rostered this day.') + '</p>' +
      (me.st !== 'working' && me.st !== 'leave' ? '<label class="xr-note" style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><input type="checkbox" data-myall> For the whole Christmas period (19 Dec – 10 Jan)</label><button class="xr-btn go" data-my="yes">I’m available if needed</button> <button class="xr-btn" data-my="no">I can’t work</button>' + (me.set ? ' <button class="xr-btn" data-my="">Clear</button>' : '') + '<p class="xr-note">So the managers know who to call if someone is sick.</p>' : '') : '<p class="xr-note">We couldn’t match you to Deputy. Ask Mark.</p>') + '</div></div>';
    host.innerHTML = h;
    host.querySelectorAll('[data-my]').forEach(function (b) { b.onclick = function () { b.disabled = true; call({ op: 'myavail', v: b.getAttribute('data-my'), date: S.day, all: !!(host.querySelector('[data-myall]') || {}).checked }).then(function (r) { toast(r.msg || 'Saved.'); load(); }).catch(function (e) { toast(e.message, true); b.disabled = false; }); }; });
  }
  function offRow(p, si) {
    var O = (p.offers || []).filter(function (o) { return !o.cancelled || o === (p.offers || [])[p.offers.length - 1]; }); if (!O.length) return '';
    // 23 Dec 2026 (Tate: "if i add more people ... should show up as 1"): every open offer on this shift shows as one, with everyone asked
    var isOpen = function (o) { return !o.taken && !o.cancelled && !/^Not sent/.test(o.result || ''); }, op = O.filter(isOpen), tk = O.filter(function (o) { return o.taken; });
    if (tk.length) O = tk.slice(-1);
    else if (op.length > 1) { var seen = {}, order = [], by = [];
      op.slice().sort(function (a, b) { return new Date(a.at) - new Date(b.at); }).forEach(function (o) { var f = String(o.by || '').split(' ')[0]; if (f && by.indexOf(f) < 0) by.push(f); (o.seen || []).forEach(function (x) { if (!seen[x.name]) order.push(x.name); seen[x.name] = x; }); });
      O = [{ id: op.map(function (o) { return o.id; }).join(','), at: op.reduce(function (m, o) { return new Date(o.at) < new Date(m) ? o.at : m; }, op[0].at), by: by.join(' and '), seen: order.map(function (n) { return seen[n]; }), result: '' }]; }
    else if (op.length) O = op;
    var ST = { accepted: ['#e3f1e5', '#1b5e20', '✓ took it'], declined: ['#fde4e4', '#b71c1c', '✗ declined'], waiting: ['#fff3e0', '#8a4b00', '… waiting'], '': ['rgba(127,127,127,.12)', '#5b6b61', ''] };
    return '<tr><td colspan="4" style="border-top:0;padding-top:0">' + O.map(function (o) {
      var when = new Date(o.at).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      var head = o.taken ? '<b style="color:#1b5e20">' + esc(o.taken) + ' took this shift</b>' : o.cancelled ? '<b>Offer cancelled</b>' : /^Not sent/.test(o.result) ? '<b style="color:#b71c1c">' + esc(o.result) + '</b>' : '<b>Offered in Deputy</b>';
      return '<div style="background:rgba(127,127,127,.06);border-radius:10px;padding:8px 10px;margin:2px 0 6px;font-size:13px">' + head + ' <span class="xr-note">· ' + esc(when) + ' by ' + esc(/ and /.test(String(o.by || '')) ? o.by : String(o.by || '').split(' ')[0]) + ' · ' + o.seen.length + ' asked</span>' +
        (!o.taken && !o.cancelled && !/^Not sent/.test(o.result) ? ' <span style="float:right;display:flex;gap:6px"><button class="xr-btn go" data-off="' + si + ':' + p.id + '">+ Add more people</button><button class="xr-btn" data-offx="' + o.id + '">Cancel offer</button></span>' : '') +
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">' + o.seen.map(function (x) { var c = ST[x.st] || ST['']; return '<span style="background:' + c[0] + ';color:' + c[1] + ';border-radius:7px;padding:2px 8px;font-size:12px"><b>' + esc(x.name) + '</b>' + (c[2] ? ' ' + c[2] : '') + '</span>'; }).join('') + '</div></div>';
    }).join('') + '</td></tr>';
  }
  function fixLabel(f) { return f.op === 'add' ? 'Add a shift' : f.op === 'replace' ? 'Replace' : f.op === 'publish' ? 'Publish' : f.op === 'tomatside' ? 'Add to Matside' : f.op === 'todeputy' ? 'Add to Deputy' : 'Fix'; }
  function doFix(si, s, f, btn) {
    if (f.op === 'add') { S.form = { si: si, op: 'add', school: f.school, area: f.area, start: f.start, end: f.end }; panel(); return; }
    if (f.op === 'replace') { S.form = { si: si, op: 'replace', rid: f.rid }; panel(); return; }
    btn.disabled = true; btn.textContent = 'Working…';
    call(f).then(function (r) { toast(r.msg || 'Done.'); load(); }).catch(function (e) { toast(e.message, true); btn.disabled = false; btn.textContent = fixLabel(f); });
  }
  function peopleFor(s) {
    var d = S.data, day = S.data.days.filter(function (y) { return y.date === S.day; })[0], busy = {}, lv = {};
    day.schools.forEach(function (x) { x.shifts.forEach(function (p) { busy[p.emp] = (busy[p.emp] || []).concat([x.school + ' ' + ap(p.s) + '–' + ap(p.e)]); }); });
    (d.leave[S.day] || []).forEach(function (e) { lv[e] = 1; });
    return d.people.slice().sort(function (a, b) { return (lv[a.id] ? 2 : busy[a.id] ? 1 : 0) - (lv[b.id] ? 2 : busy[b.id] ? 1 : 0) || a.name.localeCompare(b.name); })
      .map(function (p) { return '<option value="' + p.id + '"' + (lv[p.id] ? ' disabled' : '') + '>' + esc(p.name) + (lv[p.id] ? ' (on leave)' : busy[p.id] ? ' (already on: ' + esc(busy[p.id].join(', ')) + ')' : ' (free)') + '</option>'; }).join('');
  }
  function formHtml(s) {
    var f = S.form, d = S.data;
    if (f.op === 'offer' || f.op === 'offernew') {
      var day = S.data.days.filter(function (y) { return y.date === S.day; })[0], sh0 = f.op === 'offer' ? s.shifts.filter(function (p) { return p.id === f.rid; })[0] : null, role = sh0 ? sh0.role : roleName(f.area);
      var want = role === 'Little Dragons' ? 'Little Dragons' : role === 'Admin' ? 'Admin' : '', C = (day.avail || []).filter(function (p) { return p.st === 'ifneeded' || p.st === 'free' || p.st === 'working'; })
        .sort(function (a, b) { var o = { ifneeded: 0, free: 1, working: 2 }; return o[a.st] - o[b.st] || a.name.localeCompare(b.name); });
      var units = S.data.units.filter(function (u) { return u.school === f.school || u.school.indexOf(f.school) > -1 || f.school.indexOf(u.school) > -1; }), pick = units.filter(function (u) { return u.role === roleName(f.area); })[0] || units[0];
      var h2 = '<div class="xr-form"><b>' + (sh0 ? 'Offer ' + esc(sh0.name) + '’s shift · ' + ap(sh0.s) + '–' + ap(sh0.e) + ' (' + esc(sh0.role) + ')' : 'Offer a new shift · ' + esc(f.school) + ' · ' + esc(day.label)) + '</b>';
      if (!sh0) h2 += '<div class="xr-row"><label>Area<select data-f="unit">' + units.map(function (u) { return '<option value="' + u.id + '"' + (pick && u.id === pick.id ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>Role<select data-f="role">' + (S.data.roles || []).map(function (r) { return '<option' + (r === roleName(f.area) ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></label>' +
        '<label>Start<input type="time" data-f="start" value="' + esc(f.start) + '"></label><label>Finish<input type="time" data-f="end" value="' + esc(f.end) + '"></label></div>';
      h2 += '<div><b style="font-size:13px">Offer it to</b> <span class="xr-note">(available if needed first, then everyone free that day, then people already working that day' + (want ? '; ' + esc(want) + ' people ticked' : '') + ')</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px">' +
        (C.length ? C.map(function (p) { var asked = {}; ((sh0 && sh0.offers) || []).forEach(function (o) { if (!o.cancelled) o.seen.forEach(function (x) { asked[x.id] = x.st || 'asked'; }); });
          if (asked[p.id]) return '<label style="font-weight:400;display:flex;gap:6px;opacity:.6"><input type="checkbox" disabled> <span><b>' + esc(p.name) + '</b> <span class="xr-note">already asked (' + esc(asked[p.id]) + ')</span></span></label>';
          if (p.st === 'working') return '<label style="font-weight:400;display:flex;gap:6px;align-items:flex-start"><input type="checkbox" data-pp="' + p.id + '"> <span><b>' + esc(p.name) + '</b> <span class="xr-tag">already working</span><br><span class="xr-note">' + esc(p.note) + '</span></span></label>';
          var on = p.st === 'ifneeded' || (want ? (p.types || []).indexOf(want) > -1 : false); return '<label style="font-weight:400;display:flex;gap:6px;align-items:flex-start"><input type="checkbox" data-pp="' + p.id + '"' + (on ? ' checked' : '') + '> <span><b>' + esc(p.name) + '</b>' + (p.st === 'ifneeded' ? ' <span class="xr-tag" style="background:#e3f1e5;color:#1b5e20">if needed</span>' : '') + ((p.types || []).length ? ' <span class="xr-note">' + esc(p.types.join(', ')) + '</span>' : '') + (p.note && p.st !== 'ifneeded' ? '<br><span class="xr-note">' + esc(p.note) + '</span>' : '') + '</span></label>'; }).join('') : '<p class="xr-note">Nobody is free that day.</p>') + '</div>';
      h2 += '<label>Reason<input data-f="reason" placeholder="e.g. need a second Little Dragons teacher"></label><div class="xr-note">Deputy sends each person: “' + esc(S.data.offerMsg || '') + '” The first to accept in the Deputy app gets the shift.</div>' +
        (S.data.offerOn ? '<div><button class="xr-btn go" data-go>Offer in Deputy</button> <button class="xr-btn" data-x>Cancel</button></div>' : '<div class="xr-note"><b>Sending offers is switched off in Replacements.</b></div><div><button class="xr-btn" data-x>Close</button></div>') + '</div>';
      return h2;
    }
    if (f.op === 'move') { var m0 = s.shifts.filter(function (p) { return p.id === f.rid; })[0] || {}, others = SCH.filter(function (x) { return x !== s.school; }), to = f.toSchool || others[0];
      var opts = S.data.units.filter(function (u) { return u.school !== s.school && !(s.school.indexOf(u.school) > -1); }), best = function (u) { return u.role === m0.role; };
      var sel = opts.filter(function (u) { return (u.school === to || to.indexOf(u.school) > -1) && best(u); })[0] || opts.filter(function (u) { return u.school === to || to.indexOf(u.school) > -1; })[0];
      return '<div class="xr-form"><b>Move ' + esc(m0.name || 'shift') + ' · ' + ap(m0.s) + '–' + ap(m0.e) + ' from ' + esc(s.school) + '</b><label>To<select data-f="unit">' + opts.map(function (u) { return '<option value="' + u.id + '"' + (sel && u.id === sel.id ? ' selected' : '') + '>' + esc(u.school + ' · ' + u.name) + '</option>'; }).join('') + '</select></label>' +
        '<label>Reason<input data-f="reason" placeholder="e.g. Sydenham needs a senior instructor"></label><div><button class="xr-btn go" data-go>Move and publish</button> <button class="xr-btn" data-x>Cancel</button></div><div class="xr-note">Same person, same times, same role. Published in Deputy straight away (they get Deputy’s notice). Matside can’t move shifts from AMA OS yet, so move it there by hand.</div></div>'; }
    if (f.op === 'remove') { var r0 = s.shifts.filter(function (p) { return p.id === f.rid; })[0] || {};
      return '<div class="xr-form" style="border-color:#b71c1c"><b>Remove ' + esc(r0.name || 'this') + '’s shift · ' + ap(r0.s) + '–' + ap(r0.e) + ' (' + esc(r0.role || '') + ')?</b><label>Reason<input data-f="reason" placeholder="e.g. not needed, low numbers"></label>' +
        '<div><button class="xr-btn go" style="background:#b71c1c;border-color:#b71c1c" data-go>Remove the shift</button> <button class="xr-btn" data-x>Keep it</button></div><div class="xr-note">Removed in Deputy straight away (they get Deputy’s notice). It can’t be undone here: add it again if needed. Matside can’t remove shifts from AMA OS yet, so remove it there by hand.</div></div>'; }
    if (f.op === 'times') { var t = s.shifts.filter(function (p) { return p.id === f.rid; })[0] || {};
      return '<div class="xr-form"><b>Change times · ' + esc(t.name || 'shift') + ' (now ' + ap(t.s) + '–' + ap(t.e) + ')</b><div class="xr-row"><label>Start<input type="time" data-f="start" value="' + esc(t.s) + '"></label><label>Finish<input type="time" data-f="end" value="' + esc(t.e) + '"></label></div>' +
        '<label>Reason<input data-f="reason" placeholder="e.g. stays for Master’s Club"></label><div><button class="xr-btn go" data-go>Save and publish</button> <button class="xr-btn" data-x>Cancel</button></div><div class="xr-note">Published in Deputy straight away (they get Deputy’s notice). Matside changes too when the shift gets longer; a shorter or moved shift needs changing in Matside by hand.</div></div>'; }
    if (f.op === 'replace') { var sh = s.shifts.filter(function (p) { return p.id === f.rid; })[0];
      return '<div class="xr-form"><b>Replace ' + esc(sh ? sh.name : 'shift') + (sh ? ' · ' + ap(sh.s) + '–' + ap(sh.e) + ' (' + esc(sh.role) + ')' : '') + '</b><label>Who takes it<select data-f="emp"><option value="">Choose…</option>' + peopleFor(s) + '</select></label>' +
        '<label>Reason<input data-f="reason" placeholder="e.g. Phu covering for Lincoln"></label><div><button class="xr-btn go" data-go>Replace and publish</button> <button class="xr-btn" data-x>Cancel</button></div><div class="xr-note">Published in Deputy straight away (they get Deputy’s notice) and changed in Matside too.</div></div>'; }
    var units = d.units.filter(function (u) { return u.school === f.school || u.school.indexOf(f.school) > -1 || f.school.indexOf(u.school) > -1; });
    var pick = units.filter(function (u) { return u.role === roleName(f.area); })[0] || units[0];
    return '<div class="xr-form"><b>Add a shift · ' + esc(f.school) + ' · ' + esc(S.data.days.filter(function (y) { return y.date === S.day; })[0].label) + '</b><div class="xr-row"><label>Who<select data-f="emp"><option value="">Choose…</option>' + peopleFor(s).replace('value="' + f.emp + '"', 'value="' + f.emp + '" selected') + '</select></label>' +
      '<label>Area<select data-f="unit">' + units.map(function (u) { return '<option value="' + u.id + '"' + (pick && u.id === pick.id ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Role<select data-f="role">' + (S.data.roles || []).map(function (r) { return '<option' + (r === roleName(f.area) ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></label>' + '<label>Start<input type="time" data-f="start" value="' + esc(f.start) + '"></label><label>Finish<input type="time" data-f="end" value="' + esc(f.end) + '"></label></div>' +
      '<label>Reason<input data-f="reason" placeholder="e.g. extra senior for the 4:30pm Dragons"></label><div><button class="xr-btn go" data-go>Add and publish</button> <button class="xr-btn" data-x>Cancel</button></div><div class="xr-note">Published in Deputy straight away (they get Deputy’s notice) and added in Matside too.</div></div>';
  }
  function roleName(a) { return /senior/i.test(a) ? 'Senior instructor' : /head/i.test(a) ? 'Head instructor' : /little/i.test(a) ? 'Little Dragons' : /admin/i.test(a) ? 'Admin' : /support/i.test(a) ? 'Support' : 'Instructor'; }
  function wireForm(fm, s) {
    var v = function (k) { var e = fm.querySelector('[data-f="' + k + '"]'); return e ? e.value : ''; };
    fm.querySelector('[data-x]').onclick = function () { S.form = null; panel(); };
    fm.querySelector('[data-go]').onclick = function () {
      var b = this, f = S.form, ids = [].slice.call(fm.querySelectorAll('[data-pp]')).filter(function (x) { return x.checked; }).map(function (x) { return +x.getAttribute('data-pp'); });
      if ((f.op === 'offer' || f.op === 'offernew') && !ids.length) { toast('Tick at least one person.', true); return; }
      if (f.op === 'remove' && !v('reason').trim()) { toast('Add a reason.', true); return; }
      var body = f.op === 'move' ? { op: 'move', rid: f.rid, unit: +v('unit'), reason: v('reason') } : f.op === 'remove' ? { op: 'remove', rid: f.rid, reason: v('reason') } : f.op === 'offer' ? { op: 'offer', rid: f.rid, ids: ids, reason: v('reason') } : f.op === 'offernew' ? { op: 'offernew', unit: +v('unit'), role: v('role'), date: S.day, start: v('start'), end: v('end'), ids: ids, reason: v('reason') } : f.op === 'times' ? { op: 'times', rid: f.rid, start: v('start'), end: v('end'), reason: v('reason') } : f.op === 'replace' ? { op: 'replace', rid: f.rid, emp: +v('emp'), reason: v('reason') } : { op: 'add', emp: +v('emp'), unit: +v('unit'), role: v('role'), date: S.day, start: v('start'), end: v('end'), reason: v('reason') };
      if ((f.op === 'add' || f.op === 'replace') && !body.emp) { toast('Choose who.', true); return; }
      b.disabled = true; b.textContent = f.op === 'offer' || f.op === 'offernew' ? 'Offering…' : 'Publishing…';
      call(body).then(function (r) { toast(r.msg || 'Done.'); S.form = null; load(); }).catch(function (e) { toast(e.message, true); b.disabled = false; b.textContent = f.op === 'move' ? 'Move and publish' : f.op === 'remove' ? 'Remove the shift' : f.op === 'offer' || f.op === 'offernew' ? 'Offer in Deputy' : f.op === 'times' ? 'Save and publish' : f.op === 'replace' ? 'Replace and publish' : 'Add and publish'; });
    };
  }
  var XS = { date: '' };
  function xsDraw(box, r, msg) {
    var td = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); XS.date = XS.date || td;
    var h = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label class="xr-note">Day <input type="date" data-xsd value="' + esc(XS.date) + '" min="2026-12-21" max="2027-01-10"></label>' +
      '<button class="xr-btn" data-xsp>Check who gets it</button><button class="xr-btn" data-xsl>Who already has it</button><button class="xr-btn" data-xst>Send me a test</button></div>';
    if (msg) h += '<p class="xr-note" style="margin:8px 0 0">' + esc(msg) + '</p>';
    /* 21 Dec 2026 (Tate: "keep track of people who already got it") */
    if (r && r.ok && r.list) h += '<p class="xr-note" style="margin:10px 0 4px"><b>' + r.list.length + ' famil' + (r.list.length === 1 ? 'y' : 'ies') + ' texted for ' + esc(r.ymd) + '</b>' + (r.list.length ? '' : '. Nobody yet.') + '</p>' + (r.list.length ? '<div class="xr-list">' + r.list.map(function (x) { return '<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid var(--line)"><span><b>' + esc(x.first || 'Family') + '</b> <span class="xr-note">' + esc((x.kids || []).join(', ')) + ' \u00b7 ' + esc(x.school) + ' \u00b7 ' + esc(x.mobile) + '</span></span><span class="xr-note"' + (x.result === 'sent' ? '' : ' style="color:var(--err)"') + '>' + (x.result === 'sent' ? 'Sent ' : esc(x.result) + ' ') + esc(new Date(x.at).toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' })) + (x.by ? ' by ' + esc(String(x.by).split(' ')[0]) : '') + '</span></div>'; }).join('') + '</div>' : '');
    if (r && r.ok && r.sample) h += '<p class="xr-note" style="margin:10px 0 4px"><b>Closed that day:</b> ' + esc((r.closed || []).join(', ') || 'none') + (r.count != null ? ' \u00b7 <b>' + r.count + ' families</b> still to get it' + (r.already ? ' (' + r.already + ' already had a Christmas text, so skipped)' : '') + '' + (r.schools ? ' (' + Object.keys(r.schools).map(function (k) { return k + ' ' + r.schools[k]; }).join(', ') + ')' : '') : '') + '</p>' +
      ((r.errors || []).length ? '<p class="xr-note" style="color:var(--err)">' + esc(r.errors.join('; ')) + '</p>' : '') +
      '<div style="background:var(--panel-2,#f0f2f1);border-radius:10px;padding:10px 12px;font-size:14px;max-width:520px;white-space:pre-wrap">' + esc(r.sample) + '</div>' +
      '<p class="xr-note" style="margin:6px 0 0">The link opens <a href="/christmas/" target="_blank" rel="noopener">the Christmas hours page</a>. ' + (r.on ? 'AMA OS also sends this by itself at 10am on each closed day (not Marrickville). Each family gets one Christmas text only.' : 'Sending to families is off until Mark OKs this text and link.') + '</p>' +
      (r.on && r.count ? '<button class="xr-btn" data-xss style="margin-top:8px">Send to ' + r.count + ' families</button>' : '');
    box.innerHTML = h;
    var run = function (op, label) { XS.date = box.querySelector('[data-xsd]').value || td; xsDraw(box, r, label);
      window.AMAOS_API({ act: 'xmassms' }, { op: op, date: XS.date }).then(function (x) {
        if (op === 'test') xsDraw(box, r, x && x.ok ? 'Test sent to ' + x.to + '.' : 'Test not sent: ' + ((x && (x.error || x.result)) || 'no answer'));
        else if (op === 'send') xsDraw(box, r, x && x.ok ? 'Sent ' + x.sent + (x.skipped ? ', ' + x.skipped + ' already had it' : '') + (x.failed ? ', ' + x.failed + ' failed' : '') + '.' : (x && x.error) || 'Not sent.');
        else xsDraw(box, x, x && x.ok ? (x.note || '') : (x && x.error) || 'That didn\u2019t load.'); }, function () { xsDraw(box, r, 'No internet just now.'); }); };
    box.querySelector('[data-xsp]').onclick = function () { run('preview', 'Checking EFC for who usually trains that day\u2026'); };
    box.querySelector('[data-xsl]').onclick = function () { run('sent', 'Loading who has it\u2026'); };
    box.querySelector('[data-xst]').onclick = function () { run('test', 'Sending you a test\u2026'); };
    var sb = box.querySelector('[data-xss]'); if (sb) sb.onclick = function () { if (confirm('Text ' + r.count + ' families now?')) run('send', 'Sending\u2026'); };
  }
  function open(el) { css(); S.el = el; if (S.data) render(); load(!S.data); }
  window.AMA_XMASROSTER = { open: open };
  var t0 = document.getElementById('tabXr'); if (t0 && !t0.hidden) open(t0);
})();
