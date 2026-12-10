/* 10 Dec 2026 (Mark): Staff reviews. One button builds a review pack for a staff member over a chosen period: sales, trials,
   calls, retention, admin work and Deputy shifts against the roster, each number beside the team total. Preview: Mark and Tate. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'review' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var TZ = 'Australia/Sydney';
  var ymd = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); };
  var nice = function (d) { return d ? new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  var when = function (u) { return new Date(u * 1000).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SECT = { sales: 'Sales and trials', calls: 'Calls and retention', admin: 'Admin work', floor: 'On the floor' };
  var ord = function (n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); };
  var S = { el: null, staff: null, email: '', period: 'year', busy: false, data: null };
  var PER = [['3m', 'Last 3 months'], ['6m', 'Last 6 months'], ['year', 'This year'], ['12m', 'Last 12 months']];
  function range(p) {
    var now = new Date(), to = ymd(now), d = new Date(now);
    if (p === 'year') return [to.slice(0, 4) + '-01-01', to];
    d.setMonth(d.getMonth() - (p === '3m' ? 3 : p === '6m' ? 6 : 12)); return [ymd(d), to];
  }
  var CSS = '<style>.rv-wrap{max-width:860px}.rv-pick{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0 16px}.rv-pick select{padding:9px 10px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;min-width:220px;background:var(--card,#fff);color:inherit}' +
    '.rv-card{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:16px 18px;margin:0 0 14px}.rv-card h3{margin:0 0 10px;font-size:16px}' +
    '.rv-t{width:100%;border-collapse:collapse;font-size:14px}.rv-t th{text-align:left;font-size:12px;color:#777;font-weight:600;padding:6px 8px;border-bottom:2px solid var(--line,#ddd)}.rv-t td{padding:7px 8px;border-bottom:1px solid var(--line,#eee);vertical-align:top}.rv-t td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '.rv-big{font-weight:700;font-size:15px}.rv-sub{color:#888;font-size:12px}.rv-bars{display:flex;align-items:flex-end;gap:6px;height:120px;margin:8px 0 4px}.rv-bar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:11px;color:#666}' +
    '.rv-bar i{display:block;width:100%;max-width:34px;background:#c8102e;border-radius:5px 5px 0 0;min-height:2px}.rv-bar b{font-size:11px;color:#333;margin-bottom:2px}.rv-pills{display:flex;flex-wrap:wrap;gap:6px}.rv-pill{background:#f2f2f2;border-radius:20px;padding:4px 10px;font-size:13px}' +
    '.rv-tp li{margin:4px 0}.rv-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}.rv-note{background:#fff8e1;border:1px solid #f0dc9a;border-radius:10px;padding:10px 12px;font-size:13px;color:#5a4a00;margin:0 0 14px}' +
    '.rv-late{color:#b3261e;font-weight:600}.rv-ok{color:#1b7a3d}' +
    '@media print{body *{visibility:hidden}#rvOut,#rvOut *{visibility:visible}#rvOut{position:absolute;left:0;top:0;width:100%}.rv-noprint{display:none!important}.rv-card{break-inside:avoid;border-color:#ccc}}</style>';

  function shell() {
    var opts = (S.staff || []).map(function (p) { return '<option value="' + esc(p.email) + '"' + (p.email === S.email ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    S.el.innerHTML = CSS + '<div class="rv-wrap"><h2 class="sec">Staff reviews <span class="rv-sub">(preview)</span></h2>' +
      '<p class="note">Pick a staff member and a period, then build their review pack. It gathers everything AMA OS, the hub and Deputy record against their name, with the team total beside each number.</p>' +
      '<div class="rv-pick rv-noprint"><select id="rvWho"><option value="">Choose a staff member…</option>' + opts + '</select>' +
      PER.map(function (p) { return '<button type="button" class="chip" data-per="' + p[0] + '" aria-pressed="' + (p[0] === S.period) + '">' + p[1] + '</button>'; }).join('') +
      '<button type="button" class="btn" id="rvGo" style="width:auto;padding:9px 18px">' + (S.busy ? 'Building…' : 'Build review pack') + '</button></div><div id="rvOut"></div></div>';
    S.el.querySelector('#rvWho').onchange = function () { S.email = this.value; };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-per]'), function (b) { b.onclick = function () { S.period = b.dataset.per; shell(); if (S.data) draw(); }; });
    S.el.querySelector('#rvGo').onclick = build;
  }

  function build() {
    if (!S.email) { S.el.querySelector('#rvOut').innerHTML = '<p class="msg err">Choose a staff member first.</p>'; return; }
    if (S.busy) return; S.busy = true; S.data = null; shell();
    var r = range(S.period);
    S.el.querySelector('#rvOut').innerHTML = '<p class="note">Gathering their records and Deputy shifts. This takes about 10 seconds…</p>';
    API({ op: 'pack', email: S.email, from: r[0], to: r[1] }).then(function (j) {
      S.busy = false; shell();
      if (!j || !j.ok) { S.el.querySelector('#rvOut').innerHTML = '<p class="msg err">' + esc((j && j.error) || 'That didn\'t work. Please try again.') + '</p>'; return; }
      S.data = j; draw();
    }).catch(function () { S.busy = false; shell(); S.el.querySelector('#rvOut').innerHTML = '<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'; });
  }

  function months(from, to) { var out = [], y = +from.slice(0, 4), m = +from.slice(5, 7); while (y * 100 + m <= +to.slice(0, 4) * 100 + +to.slice(5, 7)) { out.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++; } } return out; }
  function pills(o) { var k = Object.keys(o || {}).sort(function (a, b) { return o[b] - o[a]; }); return k.length ? '<div class="rv-pills">' + k.map(function (x) { return '<span class="rv-pill">' + esc(x) + ': <b>' + o[x] + '</b></span>'; }).join('') + '</div>' : '<p class="rv-sub">Nothing recorded.</p>'; }

  function draw() {
    var j = S.data, out = S.el.querySelector('#rvOut'); if (!j) return;
    var cut = new Date(new Date(j.from + 'T12:00:00').getTime() + 14 * 864e5).toISOString().slice(0, 10), late = j.metrics.filter(function (m) { return m.since && m.since > cut; }); // tracking that began more than 2 weeks into the period
    var h = '<div class="rv-card"><div class="rv-head"><div><div style="font-size:22px;font-weight:700">' + esc(j.name) + '</div><div class="rv-sub">' + esc(j.role) + ' · ' + nice(j.from) + ' to ' + nice(j.to) + ' · built ' + new Date(j.built).toLocaleString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</div></div>' +
      '<button type="button" class="chip rv-noprint" id="rvPrint">Print or save as PDF</button></div></div>';
    if (late.length) h += '<div class="rv-note">Some records only started part-way through this period: ' + late.map(function (m) { return esc(m.label.toLowerCase()) + ' from ' + nice(m.since); }).join(', ') + '. Earlier months show none because they weren\'t tracked, not because nothing happened.</div>';
    // Talking points first: what a manager needs in the room.
    if (j.strengths.length || j.check.length) {
      h += '<div class="rv-card"><h3>Talking points</h3>' + (j.strengths.length ? '<b>Strengths to recognise</b><ul class="rv-tp">' + j.strengths.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        (j.check.length ? '<b>Things to check with them</b><ul class="rv-tp">' + j.check.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
        '<p class="rv-sub">Worked out from the numbers below. They are points to talk through, not conclusions.</p></div>';
    }
    h += '<div class="rv-card" id="rvOoo"></div>'; // 10 Dec 2026 (Mark): the one-on-one review form, written to their staff profile
    Object.keys(SECT).forEach(function (sk) {
      var L = j.metrics.filter(function (m) { return m.section === sk && (m.n || m.team); }); if (!L.length) return;
      h += '<div class="rv-card"><h3>' + SECT[sk] + '</h3><table class="rv-t"><tr><th>What</th><th style="text-align:right">' + esc(j.name.split(' ')[0]) + '</th><th style="text-align:right">Team total</th><th style="text-align:right">Share</th><th>Place</th></tr>' +
        L.map(function (m) { return '<tr><td>' + esc(m.label) + '</td><td class="n rv-big">' + m.n + '</td><td class="n">' + m.team + '</td><td class="n">' + (m.team ? Math.round(100 * m.n / m.team) + '%' : '') + '</td><td>' + (m.n ? ord(m.rank) + ' of ' + m.people : '<span class="rv-sub">none</span>') + '</td></tr>'; }).join('') + '</table>';
      if (sk === 'sales') {
        var en = j.metrics.filter(function (m) { return m.label === 'Enrolments credited'; })[0];
        if (en && en.n) { var ms = months(j.from, j.to), max = Math.max.apply(null, ms.map(function (k) { return en.months[k] || 0; }).concat([1]));
          h += '<p style="margin:16px 0 0;font-weight:600">Enrolments credited each month</p><div class="rv-bars">' + ms.map(function (k) { var v = en.months[k] || 0; return '<div class="rv-bar"><b>' + v + '</b><i style="height:' + Math.round(90 * v / max) + '%"></i>' + MON[+k.slice(5) - 1] + '</div>'; }).join('') + '</div>' +
            '<p style="margin:12px 0 6px;font-weight:600">Enrolments by school</p>' + pills(j.outcomes.enrolSchools); }
        var R = j.retention; if (R && Object.keys(R.mine || {}).length) h += '<p style="margin:14px 0 6px;font-weight:600">Are the students they enrolled still training? <span class="rv-sub" style="font-weight:400">' + R.minePct + '% still training · team ' + R.teamPct + '%</span></p>' + pills(R.mine) + '<p class="rv-sub" style="margin-top:6px">Students who joined on a joining form in this period, at least 2 weeks ago. Still training = a class in the last 3 weeks. No longer enrolled in EFC = not a current member (includes families who left before the hub logged cancellations in late October).</p>';
        if (Object.keys(j.outcomes.trialsReported).length) h += '<p style="margin:14px 0 6px;font-weight:600">Trials they reported on</p>' + pills(j.outcomes.trialsReported);
        if (Object.keys(j.outcomes.followUps).length) h += '<p style="margin:14px 0 6px;font-weight:600">Trial follow-ups they did</p>' + pills(j.outcomes.followUps);
        if (Object.keys(j.outcomes.chase).length) h += '<p style="margin:14px 0 6px;font-weight:600">Families they recommended</p>' + pills(j.outcomes.chase);
      }
      if (sk === 'calls') {
        if (Object.keys(j.outcomes.calls).length) h += '<p style="margin:14px 0 6px;font-weight:600">Calls and messages logged</p>' + pills(j.outcomes.calls);
        if (Object.keys(j.outcomes.absentees).length) h += '<p style="margin:14px 0 6px;font-weight:600">Absentee follow-up outcomes</p>' + pills(j.outcomes.absentees);
      }
      h += '</div>';
    });
    var d = j.deputy;
    h += '<div class="rv-card"><h3>Shifts and punctuality (Deputy)</h3>';
    if (!d) h += '<p class="rv-sub">No Deputy profile matched this name.</p>';
    else if (d.error) h += '<p class="msg err">' + esc(d.error) + '</p>';
    else if (!d.shifts.length) h += '<p class="rv-sub">No rostered shifts with clock-ins in this period.</p>';
    else {
      h += '<p class="rv-sub" style="margin:0 0 10px">From their first clock-in on ' + when(d.since) + '. Clocking on within 5 minutes of the rostered start counts as on time.</p><div class="rv-pills" style="margin-bottom:12px">' +
        '<span class="rv-pill">Rostered shifts: <b>' + d.shifts.length + '</b></span><span class="rv-pill">Hours worked: <b>' + d.hours + '</b></span><span class="rv-pill">On time: <b class="rv-ok">' + d.onTime + '</b></span>' +
        '<span class="rv-pill">Late: <b class="rv-late">' + d.late + '</b></span><span class="rv-pill">No clock-in: <b class="rv-late">' + d.noClock + '</b></span><span class="rv-pill">Left 10+ min early: <b>' + d.leftEarly + '</b></span></div>';
      var flag = d.shifts.filter(function (x) { return x.late === null || x.late > 5 || (x.early || 0) > 10; });
      if (flag.length) h += '<table class="rv-t"><tr><th>Shift</th><th>School</th><th>What happened</th></tr>' + flag.map(function (x) {
        var w = x.late === null ? '<span class="rv-late">No clock-in</span>' : [x.late > 5 ? '<span class="rv-late">Clocked on ' + x.late + ' min late</span>' : '', (x.early || 0) > 10 ? 'Clocked off ' + x.early + ' min early' : ''].filter(Boolean).join(' · ');
        return '<tr><td>' + when(x.at) + '</td><td>' + esc(x.school) + '</td><td>' + w + '</td></tr>'; }).join('') + '</table><p class="rv-sub" style="margin-top:8px">Very long \"late\" times can mean the shift was changed and the roster wasn\'t. Check with them first.</p>';
      if (Object.keys(j.outcomes.shiftAlerts).length) h += '<p style="margin:14px 0 6px;font-weight:600">Shift alerts logged</p>' + pills(j.outcomes.shiftAlerts);
    }
    h += '</div><div class="rv-card rv-sub">Not included yet: their GHL calls and texts (including how fast new leads are contacted), whether the students they enrolled are still training, and feedback from families or staff. Counts come from records with their name on them, so work logged under someone else\'s name isn\'t counted.</div>';
    out.innerHTML = h; ooo(out.querySelector('#rvOoo'));
    var pb = out.querySelector('#rvPrint'); if (pb) pb.onclick = function () { window.print(); };
  }


  /* ---------- One-on-one review form (10 Dec 2026, Mark): saved in AMA OS and written to their staff profile in the hub ---------- */
  var KINDS = ['Monthly one-on-one', 'Quarterly check-in', 'Annual review', 'Career conversation', 'Other chat'];
  var RATE = ['Reliability and punctuality', 'Quality of work', 'Communication', 'Teamwork and culture', 'Following AMA systems'];
  var DRAFT = {};
  function ooo(box) {
    if (!box) return; var j = S.data, first = esc(j.name.split(' ')[0]), d = DRAFT[S.email] || {}, F = d.form || {}, today = ymd(new Date());
    var ta = function (k, label, hint) { return '<label style="display:block;margin:12px 0 4px;font-weight:600">' + label + (hint ? ' <span class="rv-sub" style="font-weight:400">' + hint + '</span>' : '') + '</label><textarea data-f="' + k + '" rows="3" style="width:100%;box-sizing:border-box;padding:9px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit">' + esc(F[k] || '') + '</textarea>'; };
    var inp = 'padding:8px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit';
    var rates = (F.ratings || []);
    var acts = (F.actions && F.actions.length ? F.actions : [{}, {}, {}]);
    var dep = j.deputy && !j.deputy.error && j.deputy.id;
    var h = '<div class="rv-head"><h3 style="margin:0">One-on-one notes</h3><button type="button" class="chip rv-noprint" id="oooHist">Earlier one-on-ones</button></div>' +
      '<p class="rv-sub" style="margin:6px 0 10px">Fill this in during the meeting. Saving writes it to ' + first + '\'s staff profile' + (dep ? '' : ' <b style="color:#b3261e">(no Deputy profile matched, so it will only be kept in AMA OS)</b>') + '. ' + first + ' can see it on their profile, except the private notes.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px"><select id="oooKind" style="' + inp + '">' + KINDS.map(function (k) { return '<option' + ((d.kind || 'Monthly one-on-one') === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select><input type="date" id="oooHeld" value="' + esc(d.held || today) + '" style="' + inp + '"></div>' +
      ta('wins', 'Wins to recognise', 'Start here.') + ta('theirView', 'How they feel it\'s going', 'They talk first.') + ta('well', 'What\'s going well') + ta('work', 'What to work on', 'Use the pack below for examples.') +
      '<p style="margin:14px 0 4px;font-weight:600">Ratings <span class="rv-sub" style="font-weight:400">1 = needs a lot of work, 5 = excellent. Back each one with an example.</span></p>' +
      RATE.map(function (r, i) { var R = rates[i] || {}; return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0"><span style="min-width:210px">' + r + '</span><span class="rv-pills">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="chip" data-rate="' + i + '" data-n="' + n + '" aria-pressed="' + (R.n === n) + '">' + n + '</button>'; }).join('') + '</span><input data-why="' + i + '" placeholder="Example" value="' + esc(R.why || '') + '" style="' + inp + ';flex:1;min-width:180px"></div>'; }).join('') +
      '<label style="display:block;margin:12px 0 4px;font-weight:600">Focus for the next period <span class="rv-sub" style="font-weight:400">One KPI or habit.</span></label><input data-f="kpi" value="' + esc(F.kpi || '') + '" style="' + inp + ';width:100%;box-sizing:border-box">' +
      '<p style="margin:14px 0 4px;font-weight:600">Actions <span class="rv-sub" style="font-weight:400">Each with an owner and a date.</span></p><div id="oooActs">' + acts.map(actRow).join('') + '</div><button type="button" class="chip rv-noprint" id="oooAdd">Add another action</button>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0 0"><b>Next meeting</b><input type="date" data-f="next" value="' + esc(F.next || '') + '" style="' + inp + '"></div>' +
      '<label style="display:block;margin:14px 0 4px;font-weight:600">Private notes <span class="rv-sub" style="font-weight:400">Managers only. Not shown to ' + first + '.</span></label><textarea id="oooPriv" rows="2" style="width:100%;box-sizing:border-box;padding:9px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit">' + esc(d.private || '') + '</textarea>' +
      '<div class="rv-noprint" style="display:flex;gap:10px;align-items:center;margin-top:14px"><button type="button" class="btn" id="oooSave" style="width:auto;padding:10px 20px">Save to ' + first + '\'s profile</button><span id="oooMsg" class="rv-sub"></span></div><div id="oooList"></div>';
    box.innerHTML = h;
    function actRow(a) { a = a || {}; return '<div class="ooo-act" style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0"><input data-a="what" placeholder="Action" value="' + esc(a.what || '') + '" style="' + inp + ';flex:2;min-width:200px"><select data-a="who" style="' + inp + '">' + ['Them', 'Manager', 'Both'].map(function (o) { return '<option' + ((a.who || 'Them') === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select><input type="date" data-a="due" value="' + esc(a.due || '') + '" style="' + inp + '"></div>'; }
    function collect() {
      var f = {}; Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (x) { f[x.dataset.f] = x.value; });
      f.ratings = RATE.map(function (r, i) { var on = box.querySelector('[data-rate="' + i + '"][aria-pressed="true"]'); return { n: on ? +on.dataset.n : 0, why: box.querySelector('[data-why="' + i + '"]').value }; });
      f.actions = Array.prototype.map.call(box.querySelectorAll('.ooo-act'), function (r) { return { what: r.querySelector('[data-a="what"]').value, who: r.querySelector('[data-a="who"]').value, due: r.querySelector('[data-a="due"]').value }; });
      DRAFT[S.email] = { kind: box.querySelector('#oooKind').value, held: box.querySelector('#oooHeld').value, form: f, private: box.querySelector('#oooPriv').value };
      try { sessionStorage.setItem('amaosOooDraft', JSON.stringify(DRAFT)); } catch (e) {}
      return DRAFT[S.email];
    }
    box.oninput = function () { collect(); };
    Array.prototype.forEach.call(box.querySelectorAll('[data-rate]'), function (b) { b.onclick = function () { var i = b.dataset.rate; Array.prototype.forEach.call(box.querySelectorAll('[data-rate="' + i + '"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); collect(); }; });
    box.querySelector('#oooAdd').onclick = function () { box.querySelector('#oooActs').insertAdjacentHTML('beforeend', actRow({})); };
    box.querySelector('#oooHist').onclick = function () { hist(box.querySelector('#oooList')); };
    box.querySelector('#oooSave').onclick = function () {
      var d2 = collect(), btn = this, msg = box.querySelector('#oooMsg'); btn.disabled = true; msg.textContent = 'Saving…';
      var pack = { period: j.from + ' to ' + j.to, metrics: j.metrics.map(function (m) { return [m.label, m.n, m.team]; }), deputy: j.deputy && !j.deputy.error ? { shifts: (j.deputy.shifts || []).length, late: j.deputy.late, noClock: j.deputy.noClock } : null };
      API({ op: 'ooosave', email: S.email, kind: d2.kind, held: d2.held, form: d2.form, private: d2.private, deputyId: dep || 0, deputyName: j.deputy && j.deputy.dname, pack: pack }).then(function (r) {
        btn.disabled = false;
        if (!r || !r.ok) { msg.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'That didn\'t save. Please try again.') + '</span>'; return; }
        delete DRAFT[S.email]; try { sessionStorage.setItem('amaosOooDraft', JSON.stringify(DRAFT)); } catch (e) {}
        msg.innerHTML = '<span class="rv-ok">Saved.' + (r.profile ? ' It will show on ' + first + '\'s staff profile within 5 minutes.' : ' Kept in AMA OS (no Deputy profile matched).') + '</span>';
        hist(box.querySelector('#oooList'));
      }).catch(function () { btn.disabled = false; msg.innerHTML = '<span style="color:#b3261e">Couldn\'t reach AMA OS. Your notes are still here; try again.</span>'; });
    };
  }
  function hist(el) {
    el.innerHTML = '<p class="rv-sub" style="margin-top:12px">Loading earlier one-on-ones…</p>';
    API({ op: 'ooolist', email: S.email }).then(function (r) {
      if (!r || !r.ok) { el.innerHTML = '<p class="msg err">' + esc((r && r.error) || 'Couldn\'t load them.') + '</p>'; return; }
      if (!r.list.length) { el.innerHTML = '<p class="rv-sub" style="margin-top:12px">No one-on-ones saved in AMA OS yet. Earlier ones from the hub are on their hub staff profile.</p>'; return; }
      el.innerHTML = '<p style="margin:16px 0 6px;font-weight:600">Earlier one-on-ones</p>' + r.list.map(function (x) { var f = x.form || {};
        var bits = [['Wins', f.wins], ['Their view', f.theirView], ['Going well', f.well], ['To work on', f.work], ['Focus', f.kpi]].filter(function (b) { return b[1]; }).map(function (b) { return '<div><b>' + b[0] + ':</b> ' + esc(b[1]) + '</div>'; }).join('');
        var rt = (f.ratings || []).filter(function (q) { return q.n; }).map(function (q) { return esc(q.k) + ' ' + q.n + '/5'; }).join(' · ');
        var ac = (f.actions || []).map(function (a) { return '<li>' + esc(a.what) + ' (' + esc(a.who) + (a.due ? ', by ' + nice(a.due) : '') + ')</li>'; }).join('');
        return '<details style="border-top:1px solid var(--line,#eee);padding:8px 0"><summary><b>' + esc(x.kind) + '</b>, ' + nice(x.held_on) + ' <span class="rv-sub">by ' + esc(x.by_name) + '</span></summary><div style="font-size:14px;margin-top:6px;display:grid;gap:4px">' + bits + (rt ? '<div><b>Ratings:</b> ' + rt + '</div>' : '') + (ac ? '<div><b>Actions:</b><ul style="margin:4px 0 0 18px">' + ac + '</ul></div>' : '') + (x.private ? '<div class="rv-sub"><b>Private:</b> ' + esc(x.private) + '</div>' : '') + '</div></details>'; }).join('');
    }).catch(function () { el.innerHTML = '<p class="msg err">Couldn\'t reach AMA OS.</p>'; });
  }
  try { DRAFT = JSON.parse(sessionStorage.getItem('amaosOooDraft') || '{}') || {}; } catch (e) { DRAFT = {}; }

  window.AMA_REVIEW = { open: function (el) {
    S.el = el; if (S.staff) { shell(); if (S.data) draw(); return; }
    el.innerHTML = '<h2 class="sec">Staff reviews</h2><p class="note">Loading…</p>';
    API({ op: 'list' }).then(function (j) { if (!j || !j.ok) { el.innerHTML = '<h2 class="sec">Staff reviews</h2><p class="msg err">' + esc((j && j.error) || 'Couldn\'t load staff.') + '</p>'; return; } S.staff = j.staff; shell(); })
      .catch(function () { el.innerHTML = '<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'; });
  } };
  // opened before this file finished loading (deep link to #/review): open it now
  var t0 = document.getElementById('tabRev'); if (t0 && !t0.hidden && !t0.querySelector('.rv-wrap')) window.AMA_REVIEW.open(t0);
})();
