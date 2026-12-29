/* 29 Dec 2026 (Tate: "redo the staff tab, make it nicer"): the Staff screen (Staff and pay > Staff) redrawn. A list with one filter row, then a
   page per person in tabs (Overview, File, Documents, Profile). Same data and saves as before (kind "staff": _shared/staffm.ts, and the hub for the
   lateness text), so what each person can see or change is still decided by the server.
   Mark and Tate first (Mark's rule): SP_ALL true opens it to everyone; the old screen (hubscreens.js) stays for the rest until then.
   Sample staff (invented): node scripts/staffpage-samples.mjs out.html */
(function () {
  var SP_ALL = false, SP_PREVIEW = ['mark', 'tate'], old = window.AMA_STAFFM_OPEN;
  var S = { d: null, view: 'list', id: 0, p: null, q: '', school: '', f: 'all', mgrs: false, tab: 'over', edit: '', add: false, dr: {}, top: 0, n: 0 };
  var ONE_DAYS = 35;
  var HELP = { 'One-on-one': 'Wins, commitments from last month, performance (scorecard), challenges, and an action plan with dates.', 'Feedback': 'What you saw, the standard, the value it links to, and your belief they can meet it.',
    'Verbal warning (VCE)': 'Vision: why their role matters. Commitment: what you will do for them and what they will do. Execution: exactly what changes, how it is measured and by when. Talk to Mark first.',
    'PIP': 'The measurable steps, the support you will give, the weekly check-in day, and the end date (4 to 6 weeks). Talk to Mark first.', 'PIP check-in': 'Progress against each step this week.', 'Recognition': 'What they did, who noticed, and how we celebrated it.',
    'Review': 'Annual review summary, rating and agreed development plan.', 'Note': 'Anything else worth keeping on their file.' };
  function E(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function post(b) { return Promise.resolve(window.AMA_HUB_POST(b)).then(function (r) { return r || { ok: false, error: 'No answer just now. Try again.' }; }, function () { return { ok: false, error: 'No answer just now. Try again.' }; }); }
  function dt(d) { return new Date(String(d).slice(0, 10) + 'T12:00:00'); }
  function day(d) { var x = dt(d); return !d ? '' : isNaN(x) ? String(d) : x.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); }
  function since(d) { return Math.round((dt(today()) - dt(d)) / 864e5); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0]; }
  function pl(n, w, ws) { return n + ' ' + (n === 1 ? w : ws || w + 's'); }
  function av(n, big) { var h = 0, w = String(n || '').trim().split(/\s+/); String(n || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 360; });
    return '<span class="sp-av' + (big ? ' big' : '') + '" style="background:hsl(' + h + ',35%,36%)" aria-hidden="true">' + esc(((w[0] || '')[0] || '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() + '</span>'; }
  function toast(m) { var x = document.createElement('div'); x.className = 'sp-toast'; x.setAttribute('role', 'status'); x.textContent = m; document.body.appendChild(x); setTimeout(function () { x.remove(); }, 3200); }

  /* what needs doing for a person: [kind, words, red or amber] */
  function oneDue(p) { return !p.lastOne || since(p.lastOne) > ONE_DAYS; }
  function flags(p, rel) {
    var F = [];
    if (p.pip) F.push(['pip', 'PIP open', 1]);
    (p.exp || []).forEach(function (x) { var m = /^(.*?) (expired|expires) (\d{4}-\d\d-\d\d)$/.exec(x); F.push(['doc', m ? m[1] + ' ' + m[2] + ' ' + day(m[3]) : x, m && m[2] === 'expires' ? 0 : 1]); });
    if (rel && p.late30 >= 3) F.push(['late', 'Late ' + p.late30 + ' times in 30 days', 1]);
    if (rel && p.none30 >= 2) F.push(['late', pl(p.none30, 'shift') + ' with no clock-on in 30 days', 1]);
    if (oneDue(p)) F.push(['one', p.lastOne ? 'One-on-one overdue, last was ' + pl(since(p.lastOne), 'day') + ' ago' : 'No one-on-one yet', 0]);
    return F;
  }
  function has(p, k, rel) { return flags(p, rel).some(function (f) { return f[0] === k; }); }
  var FIL = [['all', 'Everyone', function () { return true; }], ['att', 'Needs attention', function (p, r) { return flags(p, r).length > 0; }], ['one', 'One-on-one due', function (p, r) { return has(p, 'one', r); }],
    ['doc', 'Documents expiring', function (p, r) { return has(p, 'doc', r); }], ['late', 'Late or no clock-on', function (p, r) { return has(p, 'late', r); }], ['pip', 'PIP open', function (p) { return p.pip; }], ['nomgr', 'No manager', function (p) { return !p.mgr; }]];

  function on() { var n = first(window.AMA_HUB_USER && window.AMA_HUB_USER.name).toLowerCase(); return SP_ALL || SP_PREVIEW.indexOf(n) > -1; }
  function open() {
    css(); var w = E('smWrap'); if (!w) { w = document.createElement('div'); w.id = 'smWrap'; w.className = 'ao-page'; w.setAttribute('data-keep-colours', '1'); document.body.appendChild(w); }
    w.style.display = 'block'; w.innerHTML = '<div class="sp"><header class="sp-top"><h1>Staff</h1><button type="button" class="sp-b" data-sp="close">Close</button></header><main id="spMain"></main></div>';
    w.onclick = click; w.onchange = change; w.oninput = input;
    S.view = 'list'; S.p = null; S.dr = {}; load();
  }
  window.AMA_STAFFM_OPEN = function () { if (on()) open(); else if (old) old(); };
  window.AMA_STAFFPAGE = { open: open };

  function load() { var n = ++S.n; list();
    post({ kind: 'staff', act: 'list' }).then(function (r) { if (n !== S.n) return; if (!(S.d && S.d.rel && r.ok)) { S.d = r; list(); } if (!r.ok) return;
      post({ kind: 'staff', act: 'list', rel: true }).then(function (r2) { if (n !== S.n) return; if (r2.ok) S.d = r2; else S.relBad = true; list(); }); }); }

  /* ---------- the list ---------- */
  function relTxt(p, d) { if (!d.rel) return '<span class="sp-dim">' + (S.relBad ? 'Deputy didn\u2019t answer' : 'Checking Deputy\u2026') + '</span>'; if (!p.s30) return '<span class="sp-dim">No shifts</span>';
    return !p.late30 && !p.none30 ? 'On time, ' + pl(p.s30, 'shift') : [p.late30 ? p.late30 + ' late' : '', p.none30 ? p.none30 + ' no clock-on' : ''].filter(Boolean).join(', ') + '<small>of ' + pl(p.s30, 'shift') + '</small>'; }
  function list() {
    if (S.view !== 'list') return; var m = E('spMain'), d = S.d; if (!m) return;
    if (!d) { m.innerHTML = '<p class="sp-dim sp-pad" role="status">Loading the team\u2026</p>'; return; }
    if (!d.ok) { m.innerHTML = '<p class="sp-err sp-pad">' + esc(d.error || 'Could not load the team.') + '</p><button type="button" class="sp-b" data-sp="reload">Try again</button>'; return; }
    var act = document.activeElement, keep = act && act.id === 'spQ' ? [act.selectionStart, act.selectionEnd] : null;
    var schools = {}; d.people.forEach(function (p) { p.schools.forEach(function (s) { schools[s] = 1; }); });
    var base = d.people.filter(function (p) { return (!S.q || p.name.toLowerCase().indexOf(S.q.trim().toLowerCase()) > -1) && (!S.school || p.schools.indexOf(S.school) > -1); });
    var fil = FIL.filter(function (f) { return f[0] !== 'nomgr' || d.full; }), cur = fil.filter(function (f) { return f[0] === S.f; })[0] || fil[0];
    var L = base.filter(function (p) { return cur[2](p, d.rel); }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var h = '<div class="sp-find"><input id="spQ" type="search" placeholder="Search a name" aria-label="Search a name" value="' + esc(S.q) + '"><select id="spS" aria-label="School"><option value="">All schools</option>' + Object.keys(schools).sort().map(function (s) { return '<option' + (S.school === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
      (d.full ? '<button type="button" class="sp-b" data-sp="mgrs" aria-pressed="' + S.mgrs + '">' + (S.mgrs ? 'Done' : 'Set managers') + '</button>' : '') + '</div>' +
      '<div class="sp-fil" role="group" aria-label="Show">' + fil.map(function (f) { var n = base.filter(function (p) { return f[2](p, d.rel); }).length; return n || f[0] === 'all' || f[0] === cur[0] ? '<button type="button" data-sp="fil" data-v="' + f[0] + '" aria-pressed="' + (f[0] === cur[0]) + '">' + f[1] + ' <b>' + n + '</b></button>' : ''; }).join('') + '</div>';
    h += L.length ? '<div class="sp-list"><div class="sp-row sp-head" aria-hidden="true"><span></span><span>Name</span><span>Manager</span><span>Last 30 days</span><span>To do</span></div>' + L.map(function (p) { var F = flags(p, d.rel);
      return '<div class="sp-row" data-sp="open" data-id="' + p.id + '">' + av(p.name) + '<span class="sp-nm"><button type="button" class="sp-link" data-sp="open" data-id="' + p.id + '">' + esc(p.name) + '</button><small>' + esc([p.path || p.roles[0] || '', p.schools.join(', ')].filter(Boolean).join(' \u00b7 ') || 'No role or school set') + '</small></span>' +
        '<span class="sp-mg">' + (S.mgrs && d.full ? mgrSel(p, d) : p.mgrName ? '<i>Manager: </i>' + esc(p.mgrName) : '<span class="sp-dim">No manager</span>') + '</span><span class="sp-rl">' + relTxt(p, d) + '</span>' +
        '<span class="sp-fl">' + (F.length ? F.map(tag).join('') : '<span class="sp-dim">Nothing due</span>') + '</span></div>'; }).join('') + '</div>'
      : '<p class="sp-dim sp-pad">' + (d.people.length ? 'Nobody matches. Try another filter or school.' : 'No team members are assigned to you yet.') + '</p>';
    h += '<details class="sp-how"><summary>How reviews work at AMA</summary><div class="sp-two"><div><h3>Our rhythm</h3><p><b>Every shift:</b> 15-minute huddle.</p><p><b>Monthly:</b> 30-minute one-on-one with each team member, recorded here.</p><p><b>December:</b> annual review (their self-review, then the manager\u2019s), with pay and pathway changes in January.</p></div>' +
      '<div><h3>When something slips</h3><ol><li><b>Same-day feedback.</b> Calm, specific and linked to a value. Record it as Feedback.</li><li><b>Verbal warning (VCE).</b> Vision, Commitment, Execution, in a private meeting.</li><li><b>PIP.</b> 4 to 6 weeks, measurable steps, weekly check-ins.</li><li><b>Final review</b> with Mark before any further step.</li></ol><p>Follow the award and Fair Work. Talk to Mark before any warning or PIP.</p></div></div></details>' +
      '<p class="sp-dim sp-foot">Private. ' + (d.full ? 'Management sees everyone; other managers only see the people assigned to them.' : 'You only see the people assigned to you.') + '</p>';
    var hw = m.querySelector('.sp-how'), wasOpen = hw && hw.open; m.innerHTML = h; if (wasOpen) m.querySelector('.sp-how').open = true;
    if (keep) { var q = E('spQ'); q.focus(); try { q.setSelectionRange(keep[0], keep[1]); } catch (e) {} }
  }
  function tag(f) { return '<span class="sp-tag' + (f[2] ? ' bad' : '') + '">' + esc(f[1]) + '</span>'; }
  function mgrSel(p, d) { return '<select data-spmgr="' + p.id + '" aria-label="Manager for ' + esc(p.name) + '"><option value="">No manager</option>' + (d.managers || []).filter(function (x) { return x.id !== p.id; }).map(function (x) { return '<option value="' + x.id + '"' + (x.id === p.mgr ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>'; }

  /* ---------- one person ---------- */
  function person(id, tab) { var n = ++S.n; if (S.view === 'list') { S.top = E('smWrap').scrollTop; } if (S.id !== id) S.p = null;
    S.view = 'p'; S.id = id; if (tab) S.tab = tab; draw(); if (tab) E('smWrap').scrollTop = 0;
    return post({ kind: 'staff', act: 'get', id: id }).then(function (r) { if (n !== S.n) return; if (!r.ok && S.p) { toast(r.error || 'Could not refresh.'); return; } S.p = r; draw(); }); }
  function fact(l, v) { return '<div><dt>' + l + '</dt><dd>' + (v || '<span class="sp-dim">Not set</span>') + '</dd></div>'; }
  function stat(n, l, bad) { return '<div' + (bad ? ' class="bad"' : '') + '><b>' + n + '</b><span>' + l + '</span></div>'; }
  function docs(r) { return (r.files || []).filter(function (f) { return !f.rid; }); }
  function draw() {
    if (S.view !== 'p') return; var m = E('spMain'), r = S.p, back = '<button type="button" class="sp-back" data-sp="back">\u2039 All staff</button>'; if (!m) return;
    if (!r) { var q = ((S.d && S.d.people) || []).filter(function (x) { return x.id === S.id; })[0]; m.innerHTML = back + '<div class="sp-hd">' + (q ? av(q.name, 1) + '<div class="sp-hn"><h2>' + esc(q.name) + '</h2></div>' : '') + '</div><p class="sp-dim" role="status">Loading\u2026</p>'; return; }
    if (!r.ok) { m.innerHTML = back + '<p class="sp-err sp-pad">' + esc(r.error || 'Could not load.') + '</p>'; return; }
    var p = r.p, c = r.contact || {}, T = [['over', 'Overview'], ['file', 'File', (r.recs || []).length]]; if (r.native) T.push(['docs', 'Documents', docs(r).length]); if (r.full) T.push(['prof', 'Profile']);
    if (!T.some(function (t) { return t[0] === S.tab; })) S.tab = 'over';
    m.innerHTML = back + '<div class="sp-hd">' + av(p.name, 1) + '<div class="sp-hn"><h2>' + esc(p.name) + '</h2><p>' + esc([p.path || p.roles.join(', '), p.schools.join(', ')].filter(Boolean).join(' \u00b7 ') || 'No role or school set') + '</p></div>' +
      '<div class="sp-acts">' + (c.mobile ? '<a class="sp-b" href="tel:' + esc(String(c.mobile).replace(/[^\d+]/g, '')) + '">Call</a>' : '') + (c.email ? '<a class="sp-b" href="mailto:' + esc(c.email) + '">Email</a>' : '') + '<button type="button" class="sp-b pri" data-sp="addopen">Add to file</button></div></div>' +
      '<div class="sp-tabs" role="tablist">' + T.map(function (t) { return '<button type="button" role="tab" data-sp="tab" data-v="' + t[0] + '" aria-selected="' + (t[0] === S.tab) + '">' + t[1] + (t[2] ? ' <small>' + t[2] + '</small>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="sp-body">' + (S.tab === 'file' ? fileTab(r) : S.tab === 'docs' ? docsTab(r) : S.tab === 'prof' ? profTab(r) : overTab(r)) + '</div>';
  }
  function overTab(r) {
    var p = r.p, pr = r.prof || {}, c = r.contact || {}, R = r.rel || {}, F = flags(p, 1), L = r.late, sc = r.score, T = today();
    (r.recs || []).forEach(function (x) { if (x.due && x.due < T && x.status !== 'Closed') F.push(['fu', 'Follow-up was due ' + day(x.due) + ': ' + (x.title || x.type), 0]); });
    var h = F.length ? '<section class="sp-sec sp-todo"><h3>To do</h3><ul>' + F.map(function (f) { return '<li' + (f[2] ? ' class="bad"' : '') + '>' + esc(f[1]) + (f[0] === 'one' ? ' <button type="button" class="sp-link" data-sp="addone">Record one</button>' : f[0] === 'doc' && r.full ? ' <button type="button" class="sp-link" data-sp="tab" data-v="prof">Update the date</button>' : f[0] === 'fu' ? ' <button type="button" class="sp-link" data-sp="tab" data-v="file">Open file</button>' : '') + '</li>'; }).join('') + '</ul></section>' : '';
    if (L && L.due) h += '<section class="sp-sec"><h3>Lateness heads-up</h3><p class="sp-dim">' + pl(L.n, 'late clock-on') + ' in the last 30 days. This is the text they would get' + (L.sent ? ' (last sent ' + esc(day(L.sent)) + '; it can go again 14 days after that)' : '') + ':</p><blockquote>' + esc(L.text) + '</blockquote>' +
      (!L.full ? '<p class="sp-dim">Management can send this.</p>' : L.mobile ? '<button type="button" class="sp-b" data-sp="latehu">Send this text</button><details class="sp-auto"><summary>Send these automatically</summary><p class="sp-dim">When on, anyone with ' + L.min + ' or more late clock-ons in 30 days gets this text, at most once a fortnight each. It applies to all staff. AMA OS can\u2019t show whether it is on now, because the hub runs it.</p><button type="button" class="sp-b" data-sp="auto" data-v="1">Turn on for all staff</button> <button type="button" class="sp-b" data-sp="auto" data-v="">Turn off</button></details>' : '<p class="sp-dim">There is no mobile in Deputy, so it can\u2019t be sent.</p>') + '<p class="sp-err" id="spLE"></p></section>';
    h += '<div class="sp-two"><section class="sp-sec"><h3>Reliability</h3>' + (R.shifts ? '<div class="sp-stats">' + stat(R.shifts, R.shifts === 1 ? 'shift' : 'shifts') + stat(R.late || 0, 'late', R.late30 >= 3) + stat(R.none || 0, 'no clock-on', R.none30 >= 2) + stat(R.leave || 0, 'leave requests') + '</div><p class="sp-dim">Last 90 days, from Deputy. Late means more than 5 minutes.' + (R.late ? ' ' + Math.round(R.lateMin / R.late) + ' minutes late on average, last on ' + day(R.last) + '.' : '') + '</p>' : '<p class="sp-dim">No shifts counted in the last 90 days.</p>') + '</section>' +
      '<section class="sp-sec"><h3>Scorecard' + (sc && sc.pct != null ? ' <b class="sp-pct">' + sc.pct + '%</b>' : '') + '</h3>' + (sc && sc.pct != null ? '<p class="sp-dim">' + (sc.pct >= 90 ? 'Leader' : sc.pct >= 75 ? 'Strong contributor' : sc.pct >= 60 ? 'Needs coaching' : 'Improvement plan') + '</p>' + sc.lines.map(function (l) { return '<div class="sp-bar"><span>' + esc(l.k) + '<small>target ' + esc(l.t) + '</small></span><b>' + esc(l.v) + '</b><i><u style="width:' + Math.round(Math.min(1, Math.max(0, l.p)) * 100) + '%"></u></i></div>'; }).join('') : '<p class="sp-dim">Not enough to measure yet.</p>') + '</section></div>';
    h += '<section class="sp-sec"><h3>Details</h3><dl class="sp-dl">' + fact('Manager', esc(p.mgrName)) + fact('Started', pr.start ? esc(day(pr.start)) : '') + fact('Mobile', esc(c.mobile)) + fact('Email', esc(c.email)) + fact('Roles', esc(p.roles.join(', '))) + fact('Schools', esc(p.schools.join(', '))) + fact('WWCC expires', pr.wwcc ? esc(day(pr.wwcc)) : '') + fact('First aid expires', pr.fa ? esc(day(pr.fa)) : '') + fact('Child safe policy signed', pr.cs ? esc(day(pr.cs)) : '') + fact('Last one-on-one', p.lastOne ? esc(day(p.lastOne)) : '') + '</dl></section>';
    var rc = (r.recs || []).slice(0, 3); if (rc.length) h += '<section class="sp-sec"><h3>Latest on file</h3>' + rc.map(function (x) { return '<button type="button" class="sp-mini" data-sp="tab" data-v="file"><b>' + esc(x.title || x.type) + '</b><small>' + esc(x.type) + ' \u00b7 ' + esc(day(x.at)) + ' \u00b7 ' + esc(x.by) + '</small></button>'; }).join('') + '</section>';
    return h;
  }
  function val(k, d) { return S.dr[k] != null ? S.dr[k] : d || ''; }
  function fld(k, label, d, type, ph) { return '<label>' + label + (type === 'area' ? '<textarea data-dr="' + k + '" rows="4">' + esc(val(k, d)) + '</textarea>' : '<input data-dr="' + k + '" type="' + (type || 'text') + '" value="' + esc(val(k, d)) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>') + '</label>'; }
  function selF(k, label, L, d) { var c = val(k, d); return '<label>' + label + '<select data-dr="' + k + '">' + L.map(function (x) { return '<option value="' + esc(x) + '"' + (x === c ? ' selected' : '') + '>' + esc(x || 'Not set') + '</option>'; }).join('') + '</select></label>'; }
  function recForm(k, x, btns) { var T = (S.d && S.d.types) || Object.keys(HELP), t = val(k + 'type', x.type || T[0]);
    return '<div class="sp-form"><div class="sp-fg">' + selF(k + 'type', 'Type', T, x.type || T[0]) + fld(k + 'title', 'Title', x.title, '', 'For example: November one-on-one') + fld(k + 'due', 'Follow up by', x.due, 'date') + (x.id ? selF(k + 'status', 'Status', ['Open', 'Closed'], x.status === 'Closed' ? 'Closed' : 'Open') : '') + '</div><p class="sp-dim">' + esc(HELP[t] || '') + '</p>' + fld(k + 'detail', 'What happened', x.detail, 'area') + fld(k + 'actions', 'Agreed actions', x.actions, 'area') + '<div class="sp-btns">' + btns + '</div><p class="sp-err" id="spFE"></p></div>'; }
  function fileRow(r, f) { return '<div class="sp-file"><span><button type="button" class="sp-link" data-sp="fileopen" data-fid="' + f.id + '">' + esc(f.name) + '</button><small>' + (f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB') + ' \u00b7 ' + esc(day(f.at)) + ' \u00b7 ' + esc(f.by) + '</small></span>' + (r.full || f.by === r.myName ? '<button type="button" class="sp-b sm" data-sp="filerm" data-fid="' + f.id + '">Remove</button>' : '') + '</div>'; }
  function fileTab(r) {
    var L = r.recs || [], h = S.add ? '<section class="sp-sec"><h3>Add to ' + esc(first(r.p.name)) + '\u2019s file</h3>' + recForm('a.', {}, '<button type="button" class="sp-b pri" data-sp="add">Save to file</button><button type="button" class="sp-b" data-sp="addcancel">Cancel</button>') + '</section>' : '';
    if (!L.length) return h + (S.add ? '' : '<p class="sp-dim sp-pad">Nothing on file yet. Use Add to file for one-on-ones, feedback and recognition.</p>');
    return h + '<section class="sp-sec">' + L.map(function (x) {
      if (S.edit === x.id) return '<article class="sp-rec">' + recForm('e.', x, '<button type="button" class="sp-b pri" data-sp="editsave" data-rid="' + esc(x.id) + '">Save changes</button><button type="button" class="sp-b" data-sp="editcancel">Cancel</button>') + '</article>';
      var fs = (r.files || []).filter(function (f) { return f.rid === x.id; }), shut = x.status === 'Closed', track = /PIP|warning|Feedback/.test(x.type), late = x.due && x.due < today() && !shut;
      return '<article class="sp-rec"><header><span class="sp-tag' + (/warning|PIP/.test(x.type) && !shut ? ' bad' : x.type === 'Recognition' ? ' ok' : ' pl') + '">' + esc(x.type) + '</span>' + (shut ? '<span class="sp-tag ok">Resolved</span>' : '') + '<small>' + esc(day(x.at)) + ' \u00b7 ' + esc(x.by) + '</small></header>' + (x.title ? '<h4>' + esc(x.title) + '</h4>' : '') + (x.detail ? '<p class="sp-pre">' + esc(x.detail) + '</p>' : '') + (x.actions ? '<p class="sp-pre"><b>Agreed actions</b>\n' + esc(x.actions) + '</p>' : '') + (x.due ? '<p class="' + (late ? 'sp-err' : 'sp-dim') + '">Follow up by ' + esc(day(x.due)) + '</p>' : '') + fs.map(function (f) { return fileRow(r, f); }).join('') +
        '<div class="sp-btns">' + (track && !shut ? '<button type="button" class="sp-b sm" data-sp="closerec" data-rid="' + esc(x.id) + '">Mark resolved</button>' : '') + (r.native ? (r.full || x.by === r.myName ? '<button type="button" class="sp-b sm" data-sp="editrec" data-rid="' + esc(x.id) + '">Edit</button>' : '') + '<button type="button" class="sp-b sm" data-sp="fileadd" data-rid="' + esc(x.id) + '">Attach a file</button>' : '') + '</div></article>'; }).join('') + '</section>';
  }
  function docsTab(r) { var L = docs(r); return '<section class="sp-sec"><p class="sp-dim">Contracts, certificates, WWCC, first aid and signed policies. PDF, photo, Word or text, up to 8 MB. Only people who can see this profile can open them.</p>' + (L.length ? L.map(function (f) { return fileRow(r, f); }).join('') : '<p class="sp-pad">No documents yet.</p>') + '<div class="sp-btns"><button type="button" class="sp-b pri" data-sp="fileadd" data-rid="">Upload a document</button></div></section>'; }
  function profTab(r) { var p = r.p, pr = r.prof || {};
    return '<section class="sp-sec"><h3>Manager</h3><div class="sp-fg">' + '<label>Saves as soon as you choose' + mgrSel(p, S.d || {}) + '</label></div></section><section class="sp-sec"><h3>Profile</h3><div class="sp-form"><div class="sp-fg">' + selF('p.path', 'Pathway', (S.d && S.d.pathway) || [''], p.path) + fld('p.start', 'Start date', pr.start, 'date') + fld('p.wwcc', 'WWCC expiry', pr.wwcc, 'date') + fld('p.fa', 'First aid expiry', pr.fa, 'date') + fld('p.cs', 'Child safe policy signed', pr.cs, 'date') + '</div>' + fld('p.notes', 'Private notes (management only)', pr.notes, 'area') +
      '<div class="sp-btns"><button type="button" class="sp-b pri" data-sp="save">Save profile</button></div><p class="sp-err" id="spFE"></p></div></section>'; }

  /* ---------- taps and saves ---------- */
  function clear(pre) { Object.keys(S.dr).forEach(function (k) { if (!pre || k.indexOf(pre) === 0) delete S.dr[k]; }); }
  function leave(pre) { var any = Object.keys(S.dr).some(function (k) { return (!pre || k.indexOf(pre) === 0) && !/type$/.test(k); }); if (any && !confirm('You have changes that aren\u2019t saved. Leave without saving them?')) return false; clear(pre); return true; }
  function err(t) { var e = E('spFE'); if (e) e.textContent = t; else toast(t); }
  function save(t, b, okText, done) { var id = S.id; t.disabled = true; return post(Object.assign({ kind: 'staff', id: id }, b)).then(function (r) { t.disabled = false; if (!r.ok) { err(r.error || 'Not saved. Try again.'); return; } if (okText) toast(okText); if (S.view !== 'p' || S.id !== id) return; if (done) done(); person(id); }); }
  function cur(rid) { return (S.p.recs || []).filter(function (x) { return x.id === rid; })[0] || {}; }
  function body(k, x) { var o = {}; ['type', 'title', 'detail', 'actions', 'due'].forEach(function (f) { o[f] = val(k + f, x[f]); }); if (!o.type) o.type = ((S.d && S.d.types) || Object.keys(HELP))[0]; return o; }
  function input(e) { var t = e.target; if (t.id === 'spQ') { S.q = t.value; list(); return; } if (t.dataset && t.dataset.dr) S.dr[t.dataset.dr] = t.value; }
  function change(e) { var t = e.target;
    if (t.id === 'spS') { S.school = t.value; list(); return; }
    if (t.dataset.dr) { S.dr[t.dataset.dr] = t.value; if (/^[ae]\.type$/.test(t.dataset.dr)) { var h = t.closest('.sp-form').querySelector('.sp-dim'); if (h) h.textContent = HELP[t.value] || ''; } return; }
    if (t.dataset.spmgr) { var id = +t.dataset.spmgr, mg = +t.value || 0, nm = mg ? t.options[t.selectedIndex].text : ''; t.disabled = true;
      post({ kind: 'staff', act: 'assign', id: id, mgr: mg }).then(function (r) { t.disabled = false; var L = ((S.d && S.d.people) || []).filter(function (x) { return x.id === id; }); if (S.p && S.p.ok && S.p.p.id === id) L.push(S.p.p);
        if (r.ok) { L.forEach(function (p) { p.mgr = mg; p.mgrName = nm; }); toast('Manager saved.'); } else { t.value = L[0] && L[0].mgr ? String(L[0].mgr) : ''; toast(r.error || 'Not saved.'); } }); } }
  function upload(rid) { var i = document.createElement('input'), id = S.id; i.type = 'file'; i.accept = '.pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx,.txt';
    i.onchange = function () { var f = i.files && i.files[0]; if (!f) return; if (f.size > 8 * 1048576) { toast('Files can be up to 8 MB.'); return; }
      var MT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain' }, rd = new FileReader(); toast('Uploading ' + f.name + '\u2026');
      rd.onerror = function () { toast('Could not read that file.'); };
      rd.onload = function () { post({ kind: 'staff', act: 'fileadd', id: id, rid: rid, name: f.name, mime: MT[(f.name.split('.').pop() || '').toLowerCase()] || f.type, data: String(rd.result) }).then(function (r) { toast(r.ok ? 'Added.' : r.error || 'Could not upload.'); if (r.ok && S.view === 'p' && S.id === id) person(id); }); }; rd.readAsDataURL(f); }; i.click(); }
  function click(e) {
    var t = e.target.closest('[data-sp]'); if (!t || (e.target.closest('select') && t.dataset.sp === 'open')) return; var k = t.dataset.sp, v = t.dataset.v, rid = t.dataset.rid;
    if (k === 'close') { if (leave()) { S.n++; E('smWrap').style.display = 'none'; } }
    else if (k === 'reload') { S.d = null; load(); }
    else if (k === 'fil') { S.f = v; list(); }
    else if (k === 'mgrs') { S.mgrs = !S.mgrs; list(); }
    else if (k === 'open') { S.add = false; S.edit = ''; person(+t.dataset.id, 'over'); }
    else if (k === 'back') { if (!leave()) return; S.view = 'list'; S.p = null; S.add = false; S.edit = ''; load(); E('smWrap').scrollTop = S.top; }
    else if (k === 'tab') { S.tab = v; draw(); }
    else if (k === 'addopen' || k === 'addone') { S.tab = 'file'; S.add = true; if (k === 'addone') S.dr['a.type'] = 'One-on-one'; draw(); var i = E('spMain').querySelector('[data-dr="a.title"]'); if (i) i.focus(); }
    else if (k === 'addcancel') { if (leave('a.')) { S.add = false; draw(); } }
    else if (k === 'add') save(t, Object.assign({ act: 'addrec' }, body('a.', {})), 'Saved to their file.', function () { clear('a.'); S.add = false; });
    else if (k === 'editrec') { if (leave('e.')) { S.edit = rid; draw(); } }
    else if (k === 'editcancel') { if (leave('e.')) { S.edit = ''; draw(); } }
    else if (k === 'editsave') { var x = cur(rid); save(t, Object.assign({ act: 'editrec', rid: rid, status: val('e.status', x.status === 'Closed' ? 'Closed' : 'Open') }, body('e.', x)), 'Saved.', function () { clear('e.'); S.edit = ''; }); }
    else if (k === 'closerec') save(t, { act: 'closerec', rid: rid }, 'Marked resolved.');
    else if (k === 'save') { var pr = S.p.prof || {}, o = { act: 'save', path: val('p.path', S.p.p.path) }; ['start', 'wwcc', 'fa', 'cs', 'notes'].forEach(function (f) { o[f] = val('p.' + f, pr[f]); }); save(t, o, 'Profile saved.', function () { clear('p.'); }); }
    else if (k === 'fileadd') upload(rid || '');
    else if (k === 'fileopen') { var w = window.open('', '_blank'); post({ kind: 'staff', act: 'fileurl', id: S.id, fid: +t.dataset.fid }).then(function (r) { if (r.ok && r.url) { if (w) w.location = r.url; else location.href = r.url; } else { if (w) w.close(); toast(r.error || 'Could not open it.'); } }); }
    else if (k === 'filerm') { if (confirm('Remove this file from their profile? It is kept in the archive.')) save(t, { act: 'fileremove', fid: +t.dataset.fid }, 'Removed.'); }
    else if (k === 'latehu') { if (confirm('Send this lateness text to ' + S.p.p.name + ' now?\n\n' + S.p.late.text)) { t.disabled = true; post({ kind: 'staff', act: 'latehu', id: S.id }).then(function (r) { t.disabled = false; if (r.ok) { toast('Text sent.'); person(S.id); } else E('spLE').textContent = r.error || 'Not sent.'; }); } }
    else if (k === 'auto') { if (v && !confirm('Send this text automatically to any staff member with ' + S.p.late.min + ' or more late clock-ons in 30 days?')) return; t.disabled = true; post({ kind: 'staff', act: 'latehuauto', on: !!v }).then(function (r) { t.disabled = false; if (r.ok) toast('Automatic lateness texts are ' + (v ? 'on.' : 'off.')); else E('spLE').textContent = r.error || 'Not changed.'; }); }
  }
  function css() { if (E('spCss')) return; var s = document.createElement('style'); s.id = 'spCss'; s.textContent =
    '.sp{min-height:100%;background:var(--bg);color:var(--ink);font:15px/1.5 Inter,-apple-system,"Segoe UI",sans-serif}.sp *{box-sizing:border-box}.sp-top{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:10px 20px;background:var(--panel);border-bottom:1px solid var(--line)}.sp h1{margin:0;font-size:18px;font-weight:700}.sp main{max-width:1120px;margin:0 auto;padding:20px 20px 60px}' +
    '.sp h2,.sp h3,.sp h4,.sp p{margin:0}.sp h3{font-size:16px;font-weight:700;margin-bottom:8px}.sp small{font-size:13px;color:var(--ink-3);font-weight:400}.sp-dim{color:var(--ink-3)}.sp-err{color:var(--err)}.sp-err:empty{display:none}.sp-pad{padding:20px 0}' +
    '.sp button,.sp input,.sp select,.sp textarea{font:inherit;color:inherit}.sp input,.sp select,.sp textarea{width:100%;min-height:44px;padding:9px 12px;border:1px solid var(--line-2);border-radius:8px;background:var(--panel)}.sp textarea{resize:vertical;display:block}.sp :focus-visible{outline:2px solid var(--ok);outline-offset:2px}' +
    '.sp-b{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border:1px solid var(--line-2);border-radius:8px;background:var(--panel);color:var(--ink)!important;font-weight:600!important;text-decoration:none;cursor:pointer;white-space:nowrap}.sp-b:hover{border-color:var(--ok)}.sp-b:disabled{opacity:.5}.sp-b.pri{background:#1B7A3D;border-color:#1B7A3D;color:#fff!important}.sp-b.sm{min-height:36px;padding:0 12px;font-size:14px}' +
    '.sp-link{border:0;background:none;padding:0;color:var(--ok)!important;font-weight:600!important;text-align:left;cursor:pointer;overflow-wrap:anywhere}.sp-link:hover{text-decoration:underline}' +
    '.sp-find{display:flex;gap:10px;margin-bottom:12px}.sp-find input{flex:1;min-width:0}.sp-find select{width:180px}.sp-fil{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}.sp-fil button{min-height:36px;padding:0 12px;border:1px solid var(--line-2);border-radius:8px;background:var(--panel);cursor:pointer;font-size:14px}.sp-fil b{font-weight:600;color:var(--ink-3);margin-left:3px}.sp-fil button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--bg)}.sp-fil button[aria-pressed=true] b{color:inherit}' +
    '.sp-list{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden}.sp-row{display:grid;grid-template-columns:40px minmax(0,1.5fr) minmax(0,1fr) minmax(0,.9fr) minmax(0,1.6fr);gap:14px;align-items:center;padding:12px 16px;border-top:1px solid var(--line);cursor:pointer}.sp-row:hover{background:var(--panel-2)}.sp-head{border:0;padding:9px 16px;cursor:default;font-size:13px;color:var(--ink-3);background:var(--panel-2)}.sp-nm button{color:var(--ink)!important}.sp-nm small,.sp-rl small{display:block}.sp-mg i{display:none;font-style:normal}.sp-fl{display:flex;flex-wrap:wrap;gap:5px}.sp-row select{min-height:38px;padding:5px 8px;font-size:14px}' +
    '.sp-av{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;color:#fff;font-size:14px;font-weight:600;flex:none}.sp-av.big{width:60px;height:60px;font-size:20px}' +
    '.sp-tag{display:inline-block;padding:2px 8px;border-radius:6px;font-size:13px;line-height:1.5;background:var(--warn-bg);color:var(--ink);border:1px solid var(--warn-line)}.sp-tag.bad{background:var(--hot-bg);border-color:var(--hot-line);color:var(--err)}.sp-tag.ok{background:var(--icon);border-color:var(--line-2);color:var(--ok)}.sp-tag.pl{background:var(--panel-2);border-color:var(--line-2)}' +
    '.sp-how{margin-top:20px;padding:0 16px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}.sp summary{cursor:pointer;font-weight:600;padding:12px 0}.sp-how .sp-two{padding:4px 0 16px;margin:0}.sp-how p,.sp-how li{margin-bottom:6px}.sp-how ol{margin:0;padding-left:20px}.sp-foot{margin-top:14px!important;font-size:13px}' +
    '.sp-back{border:0;background:none;padding:6px 0;margin-bottom:8px;color:var(--ink-2)!important;cursor:pointer;font-weight:600!important}.sp-hd{display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-bottom:18px}.sp-hn{flex:1;min-width:200px}.sp-hn h2{font-size:26px;line-height:1.2;font-weight:700;overflow-wrap:anywhere}.sp-hn p{color:var(--ink-2);margin-top:3px}.sp-acts,.sp-btns{display:flex;flex-wrap:wrap;gap:8px}.sp-btns:not(:empty){margin-top:12px}' +
    '.sp-tabs{display:flex;gap:24px;border-bottom:1px solid var(--line-2);margin-bottom:16px;overflow-x:auto}.sp-tabs button{min-height:44px;padding:0 0 2px;border:0;border-bottom:3px solid transparent;background:none;color:var(--ink-2);font-weight:600;cursor:pointer;white-space:nowrap}.sp-tabs button:focus-visible{outline-offset:-3px}.sp-tabs [aria-selected=true]{color:var(--ink);border-color:var(--ok)}' +
    '.sp-sec{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:18px 20px;margin-bottom:16px}.sp-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.sp-two .sp-sec{margin-bottom:16px}.sp-todo ul{margin:0;padding:0;list-style:none}.sp-todo li{display:flex;flex-wrap:wrap;gap:2px 10px;padding:8px 0;border-top:1px solid var(--line)}.sp-todo li:first-child{border:0;padding-top:0}.sp-todo li:last-child{padding-bottom:0}.sp-todo li.bad{color:var(--err)}' +
    '.sp blockquote{margin:10px 0 12px;padding:12px 14px;background:var(--panel-2);border:1px solid var(--line);border-radius:8px;white-space:pre-wrap}.sp-auto{margin-top:8px}.sp-auto p{margin-bottom:10px}' +
    '.sp-stats{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:12px;margin:4px 0 12px}.sp-stats b{display:block;font-size:26px;line-height:1.2;font-weight:700;font-variant-numeric:tabular-nums}.sp-stats span{font-size:13px;color:var(--ink-3)}.sp-stats .bad b{color:var(--err)}.sp-pct{float:right;font-size:20px;line-height:1.2}' +
    '.sp-bar{display:grid;grid-template-columns:1fr auto;gap:4px 12px;margin-top:12px}.sp-bar small{margin-left:8px}.sp-bar i{grid-column:1/-1;height:6px;border-radius:3px;background:var(--line);overflow:hidden}.sp-bar u{display:block;height:100%;background:#1B7A3D;border-radius:3px}' +
    '.sp-dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px 20px;margin:0}.sp-dl dt{font-size:13px;color:var(--ink-3)}.sp-dl dd{margin:0;overflow-wrap:anywhere}.sp-mini{display:block;width:100%;padding:10px 0;border:0;border-top:1px solid var(--line);background:none;text-align:left;cursor:pointer}.sp-mini:hover b{text-decoration:underline}.sp-mini b{font-weight:600}.sp-mini small{display:block}' +
    '.sp-form label,.sp-fg label{display:block;font-size:14px;font-weight:600;color:var(--ink-2)}.sp-form label>*,.sp-fg label>*{margin-top:5px;font-size:15px;font-weight:400;color:var(--ink)}.sp-fg{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px}.sp-form>label,.sp-form>.sp-dim{margin-top:14px}.sp-form>.sp-err{margin-top:10px}' +
    '.sp-rec{padding:18px 0;border-top:1px solid var(--line)}.sp-rec:first-child{border:0;padding-top:0}.sp-rec:last-child{padding-bottom:0}.sp-rec header{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px}.sp-rec h4{font-size:16px;font-weight:700;margin-bottom:4px}.sp-pre{white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:8px!important;max-width:75ch}.sp-file{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.sp-file small{display:block}' +
    '.sp-toast{position:fixed;left:50%;bottom:32px;transform:translateX(-50%);max-width:90vw;background:#16241b;color:#fff;padding:11px 18px;border-radius:8px;z-index:10100;font:600 14px Inter,-apple-system,sans-serif}' +
    '@media(max-width:820px){.sp main{padding:16px 14px 50px}.sp-top{padding:8px 14px}.sp-find{flex-wrap:wrap}.sp-find input{flex:1 0 100%}.sp-find select{flex:1;width:auto}.sp-head{display:none}.sp-row{grid-template-columns:40px minmax(0,1fr);gap:4px 12px;align-items:start;padding:14px}.sp-row:nth-child(2){border-top:0}.sp-row .sp-av{grid-row:1/span 4}.sp-row>span:not(.sp-av){grid-column:2}.sp-mg,.sp-rl{font-size:14px;color:var(--ink-2)}.sp-mg i{display:inline}.sp-rl small{display:inline;margin-left:4px}.sp-fl{margin-top:4px}.sp-two{grid-template-columns:1fr;gap:0}.sp-how .sp-two{gap:16px}.sp-sec{padding:16px}.sp-acts{width:100%}.sp-acts .sp-b{flex:1}.sp-hn h2{font-size:22px}.sp-tabs{gap:20px}.sp-bar small{display:block;margin:0}.sp-stats{grid-template-columns:repeat(2,1fr)}}';
    document.head.appendChild(s); }
})();
