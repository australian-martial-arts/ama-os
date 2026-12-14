/* AMA OS Executive meeting and Year to date (12 Dec 2026, Mark). Started from the hub's pages so every section is kept; AMA OS's own
   file from here on (scripts/execnative.py made it once). Notes and actions are saved by AMA OS (amaos-dash kinds execget, execnote,
   execaction). Opened from the menu: window.AMA_EXEC_OPEN() and window.AMA_YTD_OPEN(). Start meeting and the AI notes: site/meeting.js. */
/* 1 Nov 2026 (Mark): EXECUTIVE MEETING page (Monday 12pm) and YEAR TO DATE view, opened from tiles on the management dashboard (and #exec from the 9am text). Laurie sees the marketing side of the dashboard only. */
(function(){
  var E = null, MG = null, PP = null, YT = null, saving = {}, MGW = {}, PPW = {}; /* 30 Nov 2026 (Mark): MGW/PPW = numbers and names for earlier meetings' weeks */
  function exCur(){ return !E || !E.current || E.meeting === E.current; }
  function exLW(){ return exCur() ? (MG && MG.lastWeek) : (MGW[E.meeting] && MGW[E.meeting].lastWeek); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function P(b){ return window.AMA_HUB_POST(b); }
  function me(){ return String((window.AMA_HUB_USER || {}).name || '').toLowerCase().split(' ')[0]; }
  function css(){
    if (document.getElementById('exCss')) return;
    var s = document.createElement('style'); s.id = 'exCss';
    s.textContent = '.ex-wrap{position:fixed;inset:0;z-index:9997;background:rgba(10,30,20,.45);display:flex;justify-content:center;align-items:flex-start;padding:20px 10px;overflow:auto}' +
      '.ex-box{width:100%;max-width:980px;background:#ffffff;border:1px solid #e1e7e3;border-radius:18px;padding:18px 18px 28px;color:#15241b;font:14px/1.5 Inter,-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif}' +
      '.ex-box h2{margin:0;font-size:19px;letter-spacing:.04em}.ex-box h3{margin:22px 0 6px;font-size:15px;color:#1B7A3D;letter-spacing:.03em}.ex-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}.ex-x{margin-left:auto;background:none;border:1px solid #e1e7e3;color:#15241b;border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit}' +
      '.ex-card{border:1px solid #e1e7e3;border-radius:14px;background:#f7f9f8;padding:12px 14px;margin:8px 0}.ex-mini{font-size:12px;color:#566a5e}.ex-ok{color:#1B7A3D}.ex-bad{color:#c0392b}' +
      '.ex-box table{border-collapse:collapse;width:100%;font-size:13px}.ex-box th,.ex-box td{border-bottom:1px solid #e1e7e3;padding:5px 7px;text-align:left;vertical-align:top}.ex-box th{color:#566a5e;font-weight:600}' +
      '.ex-box textarea{width:100%;min-height:90px;padding:10px 12px;border-radius:12px;border:1px solid #cdd8d1;background:#ffffff;color:#15241b;font:inherit;line-height:1.5}.ex-box input,.ex-box select{padding:8px 10px;border-radius:10px;border:1px solid #cdd8d1;background:#ffffff;color:#15241b;font:inherit;margin:3px 4px 3px 0}' +
      '.ex-go{padding:8px 15px;border-radius:999px;border:none;background:#ffd200;color:#15241b;font:inherit;font-weight:700;cursor:pointer;margin:6px 6px 0 0}.ex-gh{padding:6px 12px;border-radius:999px;border:1px solid #cdd8d1;background:transparent;color:#15241b;font:inherit;font-size:13px;cursor:pointer;margin:3px 6px 0 0}' +
      '.ex-nav{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}.ex-nav a{font-size:12px;padding:5px 10px;border:1px solid #cdd8d1;border-radius:999px;color:#15241b;text-decoration:none}.ex-pill{display:inline-block;padding:1px 8px;border-radius:999px;border:1px solid #cdd8d1;font-size:12px;margin:2px 4px 2px 0}';
    s.textContent += '#tabExec .rt-kpi,#tabExec .rt-step,#tabExec .rt-card,#tabExec .gn-card{background:#fff;border-color:#e1e7e3;color:#15241b}#tabExec .rt-kpi b{color:#15241b}#tabExec .rt-kpi span,#tabExec .rt-mini,#tabExec .gn-mini{color:#566a5e}#tabExec .rt-btn,#tabExec .gn-btn{background:#fff;border:1px solid #cdd8d1;color:#15241b;font-weight:600}#tabExec .rt-btn:hover,#tabExec .gn-btn:hover{border-color:#1B7A3D}#tabExec .rt-up{color:#1B7A3D}#tabExec .rt-down{color:#c0392b}#tabExec .rt-bar{background:#eef2ef}#tabExec .gn-ahead{background:#e9f5ec;color:#1B7A3D}#tabExec .gn-on{background:#fff8db;color:#8a6d00}#tabExec .gn-behind{background:#fdecea;color:#c0392b}#tabExec .gn-none{background:#eef2ef;color:#566a5e}';
    s.textContent += '.ex-page .ex-box{max-width:none;border:none;border-radius:0;background:transparent;padding:0;font:inherit;color:inherit}.ex-page .ex-box h2.sec{margin:0 0 10px;font-size:inherit;letter-spacing:inherit}';
    document.head.appendChild(s);
  }
  function wrap(id, title){
    css();
    /* 12 Dec 2026 (Mark: "why does this come up as a pop up not its own page?"): in AMA OS each is a page of its own (#/exec, #/ytd) */
    var host = document.getElementById(id === 'exWrap' ? 'tabExec' : 'tabYtd');
    if (host) { if (!host.querySelector('#' + id)) host.innerHTML = '<div id="' + id + '" class="ex-page"><div class="ex-box"><h2 class="sec">' + (id === 'exWrap' ? 'Executive meeting' : 'Year to date') + '</h2><div class="ex-body"></div></div></div>';
      if (host.hidden && window.AMAOS_GO) { window.AMAOS_GO(id === 'exWrap' ? 'exec' : 'ytd'); return host.querySelector('.ex-body'); }
      return host.querySelector('.ex-body'); } var w = document.getElementById(id);
    if (!w) { w = document.createElement('div'); w.id = id; w.className = 'ex-wrap'; w.innerHTML = '<div class="ex-box"><div class="ex-top"><h2>' + title + '</h2><button type="button" class="ex-x" data-exclose="1">Close</button></div><div class="ex-body"></div></div>'; document.body.appendChild(w);
      w.addEventListener('click', function(e){ if (e.target === w || e.target.closest('[data-exclose]')) { w.style.display = 'none'; try { if (false) {}; } catch (x) {} } }); }
    w.style.display = 'flex'; return w.querySelector('.ex-body');
  }
  function n(v){ return v == null ? '–' : v; }
  function pc(v){ return v == null ? '–' : (Math.round(v * 10) / 10) + '%'; }
  function kv(list, max){ return (list || []).slice(0, max || 8).map(function(x){ return '<span class="ex-pill">' + esc(x.k) + ': <b>' + x.n + '</b></span>'; }).join('') || '<span class="ex-mini">None</span>'; }
  function col(t, names){ var c = t.cols.map(function(x){ return String(typeof x === 'object' ? (x.l || x.label || x.k || '') : x); }); for (var i = 0; i < names.length; i++) { var j = c.indexOf(names[i]); if (j > -1) return j; } return -1; }
  function people(t, spec){
    if (!t || !t.rows || !t.rows.length) return '<p class="ex-mini">None.</p>';
    var idx = spec.map(function(s){ return col(t, s[1]); });
    return '<div style="overflow-x:auto"><table><tr>' + spec.map(function(s){ return '<th>' + esc(s[0]) + '</th>'; }).join('') + '</tr>' + t.rows.map(function(r){ return '<tr>' + idx.map(function(i){ var v = i > -1 ? r[i] : ''; return '<td>' + esc(String(v == null ? '' : v).slice(0, 220)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
  }
  function noteText(sec){ var x = (E.notes || []).filter(function(n){ return n.section === sec; })[0]; return x || null; }
  function box(sec, label, hint){
    var x = noteText(sec);
    return '<div class="ex-card"><div><b>' + esc(label) + '</b>' + (hint ? ' <span class="ex-mini">' + esc(hint) + '</span>' : '') + '</div><textarea data-exsec="' + esc(sec) + '" placeholder="Type here. It saves when you click away.">' + esc(x ? x.text : '') + '</textarea><div class="ex-mini" data-exst="' + esc(sec) + '">' + (x && x.text ? 'Last saved by ' + esc(x.by) + ', ' + esc(x.at) : '') + '</div></div>';
  }
  function insights(lw){
    var out = [], bl = (lw.byLoc || []).slice().sort(function(a, b){ return (b.enrol || 0) - (a.enrol || 0); });
    if (bl[0] && bl[0].enrol) out.push('Most starts: ' + bl[0].loc + ' (' + bl[0].enrol + ').');
    var neg = bl.filter(function(r){ return (r.net || 0) < 0; }); if (neg.length) out.push('Went backwards: ' + neg.map(function(r){ return r.loc + ' (' + r.net + ')'; }).join(', ') + '.');
    if (lw.showRate != null) out.push('Trial show rate ' + pc(lw.showRate) + ', showed to joined ' + pc(lw.trialToEnrol) + '.');
    var lowRep = bl.filter(function(r){ return r.reportRate != null && r.reportRate < 80 && r.trials; }); if (lowRep.length) out.push('After-trial reports missing at ' + lowRep.map(function(r){ return r.loc + ' (' + r.reportRate + '% done)'; }).join(', ') + ', so conversion there is uncertain.');
    if (lw.heard && lw.heard[0]) out.push('Top way new families heard about AMA: ' + lw.heard[0].k + ' (' + lw.heard[0].n + ').');
    if (lw.cancelReasons && lw.cancelReasons[0]) out.push('Top stop reason: ' + lw.cancelReasons[0].k + ' (' + lw.cancelReasons[0].n + ').');
    if (lw.tenure && lw.tenure.under3) out.push(lw.tenure.under3 + ' of the stops had been with us under 3 months.');
    if (lw.holdsDetail && lw.holdsDetail.outside) out.push(lw.holdsDetail.outside + ' hold request(s) outside the terms, ' + lw.holdsDetail.outsideApproved + ' approved.');
    return out.length ? '<ul style="margin:6px 0 0 18px;padding:0">' + out.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '';
  }
  function drawExec(){
    var b = document.querySelector('#exWrap .ex-body'); if (!b || !E) return;
    var lw = exLW(), nm = MG && MG.noMoney;
    var h = '<div class="ex-top" style="margin:0"><span class="ex-mini">Meeting</span><select id="exMeet">' + E.meetings.map(function(m){ var p = m.split('-'); return '<option value="' + m + '"' + (m === E.meeting ? ' selected' : '') + '>' + new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (m === E.current ? ' (next / today)' : '') + '</option>'; }).join('') + '</select><span class="ex-mini">Numbers: ' + esc(lw ? lw.label : 'loading') + '</span></div>';
    h += '<div class="ex-nav">' + nav().map(function(x){ return '<a href="#" data-exjump="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</div>';
    var L = E.people.filter(function(p){ return p.k === 'laurie'; })[0];
    h += '<h3 id="exD">Decisions made</h3>' + box('meeting:decisions', 'Decisions made at this meeting', 'One line per decision: what was agreed. Actions with an owner go in Actions at the bottom.');
    h += '<h3 id="ex1">1. Marketing for the week (Laurie)</h3>' + box('person:laurie', 'Laurie', L ? L.topic : '');
    if (lw) h += '<div class="ex-card"><b>Where enquiries and new members came from</b><div style="overflow-x:auto"><table><tr><th>Channel</th><th>Enquiries</th><th>Trials</th><th>Joined</th>' + (nm ? '' : '<th>New $/wk</th>') + '</tr>' + (lw.channels || []).map(function(c){ return '<tr><td>' + esc(c.k) + '</td><td>' + n(c.enquiries) + '</td><td>' + n(c.trials) + '</td><td>' + n(c.joined) + '</td>' + (nm ? '' : '<td>$' + Math.round(c.newWeekly || 0) + '</td>') + '</tr>'; }).join('') + '</table></div><div style="margin-top:6px"><span class="ex-mini">How new members heard about AMA: </span>' + kv(lw.heard) + '</div><div class="ex-mini" style="margin-top:6px">Ad spend from Meta and Google isn’t connected yet: Laurie adds it above for now.</div></div>';
    h += box('meeting:marketing', 'Meeting notes: marketing');
    h += '<h3 id="ex2">2. Weekly overview by school</h3>';
    if (lw) { var tot = { enrol: lw.enrolStudents, cancel: lw.cancelStudents, holds: lw.holds, net: lw.net, trials: lw.trialFamilies };
      h += '<div class="ex-card" style="overflow-x:auto"><table><tr><th>School</th><th>Starts</th><th>Stops</th><th>Holds</th><th>Net</th><th>Trials</th><th>Showed</th><th>Showed to joined</th>' + (nm ? '' : '<th>New $/wk</th>') + '</tr>' + (lw.byLoc || []).slice().sort(function(a, c){ return String(a.loc).localeCompare(String(c.loc)); }).map(function(r){ return '<tr><td>' + esc(r.loc) + '</td><td>' + n(r.enrol) + '</td><td>' + n(r.cancel) + '</td><td>' + n(r.holds) + '</td><td>' + ((r.net > 0 ? '+' : '') + n(r.net)) + '</td><td>' + n(r.trials) + '</td><td>' + pc(r.showRate) + '</td><td>' + pc(r.conv) + '</td>' + (nm ? '' : '<td>$' + Math.round(r.newWeekly || 0) + '</td>') + '</tr>'; }).join('') +
        '<tr><td><b>All schools</b></td><td><b>' + n(tot.enrol) + '</b></td><td><b>' + n(tot.cancel) + '</b></td><td><b>' + n(tot.holds) + '</b></td><td><b>' + ((tot.net > 0 ? '+' : '') + n(tot.net)) + '</b></td><td><b>' + n(tot.trials) + '</b></td><td>' + pc(lw.showRate) + '</td><td>' + pc(lw.trialToEnrol) + '</td>' + (nm ? '' : '<td><b>$' + Math.round(lw.newWeekly || 0) + '</b></td>') + '</tr></table><div style="margin-top:8px"><b>Worth knowing</b>' + insights(lw) + '</div></div>'; }
    else h += '<p class="ex-mini">Loading the numbers…</p>';
    h += box('meeting:overview', 'Meeting notes: overview');
    var pp = exCur() ? (PP && PP.ok ? PP : null) : (PPW[E.meeting] && PPW[E.meeting].ok ? PPW[E.meeting] : null);
    h += '<h3 id="ex3">3. Starts</h3>' + (lw ? '<div class="ex-card"><span class="ex-mini">Packages: </span>' + kv(lw.packages) + '<br><span class="ex-mini">Enquiry sources: </span>' + kv(lw.enquirySources) + '<br><span class="ex-mini">Signed up by: </span>' + kv((lw.staff || []).map(function(s){ return { k: String(s.k || '').split(' ')[0], n: s.credited || 0 }; }).filter(function(s){ return s.k && s.n; })) + '</div>' : '') +
      (pp ? '<div class="ex-card"><b>Who started</b> <span class="ex-mini">(' + esc(pp.label) + ')</span>' + people(pp.enrolled, [['Date', ['Enrolled date']], ['School', ['Location']], ['Student', ['Student name']], ['Package', ['Package']], ['Heard about AMA', ['How they heard about AMA']], ['Recommended by', ['Recommended by']], ['Why', ['Why']]]) + '</div>' : '<p class="ex-mini">Names are for management only.</p>') + box('meeting:starts', 'Meeting notes: starts');
    h += '<h3 id="ex4">4. Stops</h3>' + (lw ? '<div class="ex-card"><span class="ex-mini">Reasons: </span>' + kv(lw.cancelReasons) + '<br><span class="ex-mini">Time with us: </span>' + (lw.tenure ? 'average ' + lw.tenure.avgMonths + ' months, ' + lw.tenure.under3 + ' under 3 months, ' + lw.tenure.under12 + ' under 12 months' : '–') + (lw.cancelDetail ? '<br><span class="ex-mini">Saves: </span>' + n(lw.cancelDetail.saved) + ' saved, save rate ' + pc(lw.cancelDetail.saveRate) : '') + '</div>' : '') +
      (pp ? '<div class="ex-card"><b>Who stopped</b>' + people(pp.cancellations, [['Logged', ['Logged at']], ['School', ['Trains at', 'Location']], ['Account holder', ['Account holder']], ['Students', ['Students']], ['Reason', ['Reason']], ['In their words', ['In their words']], ['Status', ['Status']]]) + '</div>' : '') + box('meeting:stops', 'Meeting notes: stops');
    h += '<h3 id="ex5">5. Holds</h3>' + (lw ? '<div class="ex-card"><span class="ex-mini">Reasons: </span>' + kv(lw.holdReasons) + (lw.holdsDetail ? '<br><span class="ex-mini">Requests: </span>' + lw.holdsDetail.requests + ' (' + lw.holdsDetail.approved + ' approved, ' + lw.holdsDetail.waiting + ' waiting), ' + lw.holdsDetail.weeksGranted + ' weeks granted' + (nm ? '' : ', about $' + Math.round(lw.holdsDetail.cost || 0) + ' paused') + ', ' + lw.holdsDetail.outside + ' outside the terms' : '') + '</div>' : '') +
      (pp ? '<div class="ex-card"><b>Who went on hold</b>' + people(pp.holds, [['Logged', ['Logged at']], ['School', ['Trains at']], ['Account holder', ['Account holder']], ['Students', ['Students']], ['Reason', ['Reason']], ['Weeks', ['Weeks']], ['Meets terms', ['Meets terms']], ['Status', ['Status']]]) + '</div>' : '') + box('meeting:holds', 'Meeting notes: holds');
    h += (window.AMA_RET_EXEC ? window.AMA_RET_EXEC(box) : ''); h += (window.AMA_GMONEY_EXEC ? window.AMA_GMONEY_EXEC(box) : '');
    h += peopleSections();
    h += '<h3 id="exA">Actions</h3>' + drawActions() + summaryBlock();
    b.innerHTML = h;
  }
  // 1 Nov 2026 (Mark): each person has their own numbered section with an item list; actions carry forward until Done or Dropped; meeting summary.
  var NEEDS = ['For info', 'Decision needed', 'Discussion'], OUTS = ['', 'Agreed', 'Not agreed', 'Needs more info', 'Action', 'Noted'], STS = ['open', 'in progress', 'waiting', 'done', 'dropped'];
  function items(k){ var x = noteText('items:' + k); try { return x && x.text ? JSON.parse(x.text) : []; } catch (e) { return []; } }
  function itemsTable(k){
    var L = items(k);
    var sel = function(i, f, opts, v){ return '<select data-exitem="' + k + '" data-i="' + i + '" data-f="' + f + '">' + opts.map(function(o){ return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; };
    var h = '<div class="ex-card" style="overflow-x:auto"><table><tr><th style="width:22%">Item</th><th>What it is</th><th style="width:13%">Needs</th><th style="width:26%">Notes and outcome</th><th></th></tr>';
    h += L.map(function(it, i){ return '<tr><td><textarea data-exitem="' + k + '" data-i="' + i + '" data-f="item" style="min-height:44px">' + esc(it.item) + '</textarea></td><td><textarea data-exitem="' + k + '" data-i="' + i + '" data-f="what" style="min-height:44px">' + esc(it.what) + '</textarea></td><td>' + sel(i, 'needs', NEEDS, it.needs) + '</td><td>' + sel(i, 'outcome', OUTS, it.outcome) + '<textarea data-exitem="' + k + '" data-i="' + i + '" data-f="notes" style="min-height:44px" placeholder="Notes from the meeting">' + esc(it.notes || '') + '</textarea></td><td><button type="button" class="ex-gh" data-exdel="' + k + '" data-i="' + i + '">Remove</button></td></tr>'; }).join('');
    return h + '</table><button type="button" class="ex-gh" data-exadd="' + k + '">Add an item</button> <span class="ex-mini" data-exist="' + k + '"></span></div>';
  }
  function readItems(k){
    var L = items(k);
    [].forEach.call(document.querySelectorAll('[data-exitem="' + k + '"]'), function(e){ var i = +e.getAttribute('data-i'); L[i] = L[i] || {}; L[i][e.getAttribute('data-f')] = e.value; });
    return L;
  }
  function saveItems(k, L){
    var st = document.querySelector('[data-exist="' + k + '"]'); if (st) st.textContent = 'Saving…';
    var txt = JSON.stringify(L);
    var x = noteText('items:' + k); if (x) x.text = txt; else (E.notes = E.notes || []).push({ section: 'items:' + k, text: txt, by: 'you', at: 'now' });
    return P({ kind: 'execnote', meeting: E.meeting, section: 'items:' + k, text: txt }).then(function(j){ if (st) st.innerHTML = j && j.ok ? '<span class="ex-ok">Saved</span>' : '<span class="ex-bad">Not saved</span>'; });
  }
  function personActions(p){
    var A = (E.actions || []).filter(function(a){ return String(a.owner || '').toLowerCase().split(' ')[0] === p.k && STS.indexOf(a.status) < 3; });
    if (!A.length) return '';
    return '<div class="ex-card"><b>' + esc(p.name) + '’s open actions</b>' + A.map(actRow).join('') + '</div>';
  }
  function dmy(v){ var p = String(v || '').split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : v; }
  function today(){ return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); }
  function actRow(a){
    var open = STS.indexOf(a.status || 'open') < 3, late = open && a.due && a.due < today(); /* 12 Dec 2026 (Mark): overdue in red, one tap to close, carry over or drop */
    var quick = open ? '<span style="margin-left:6px"><button type="button" class="ex-gh" data-exquick="done">Done</button><button type="button" class="ex-gh" data-exquick="carry">Carry over a week</button><button type="button" class="ex-gh" data-exquick="dropped">Drop</button></span>' : '';
    return '<div data-exid="' + esc(a.id) + '" style="border-top:1px solid #e1e7e3;padding:6px 0' + (late ? ';border-left:3px solid #c0392b;padding-left:8px' : '') + '"><b>' + esc(a.action) + '</b> ' + (late ? '<span class="ex-bad" style="font-size:12px;font-weight:700">OVERDUE</span> ' : '') + '<span class="ex-mini">' + esc(a.owner || 'No owner') + (a.due ? ' · due ' + esc(dmy(a.due)) : '') + ' · from ' + esc(dmy(a.meeting)) + (a.doneAt ? ' · ' + esc(a.status) + ' ' + esc(a.doneAt) + (a.doneBy ? ' by ' + esc(a.doneBy) : '') : '') + '</span><br><select data-exstatus="1">' + STS.map(function(s){ return '<option value="' + s + '"' + (s === (a.status || 'open') ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>'; }).join('') + '</select>' + quick + '</div>';
  }
  function nav(){
    var n = [['exD', 'Decisions'], ['ex1', '1 Marketing'], ['ex2', '2 Overview'], ['ex3', '3 Starts'], ['ex4', '4 Stops'], ['ex5', '5 Holds'], ['exG', '6 Gradings']], i = 7;
    E.people.filter(function(p){ return p.k !== 'laurie'; }).forEach(function(p){ n.push(['exP' + p.k, (i++) + ' ' + (p.title || p.name)]); });
    n.push(['exO', i + ' Anything else'], ['exA', 'Actions'], ['exS', 'Summary']); return n;
  }
  function peopleSections(){
    var i = 7, h = '';
    E.people.filter(function(p){ return p.k !== 'laurie'; }).forEach(function(p){
      var old = noteText('person:' + p.k);
      h += '<h3 id="exP' + p.k + '">' + (i++) + '. ' + esc(p.title ? p.title + ' (' + p.name + ')' : p.name) + ' <span class="ex-mini" style="font-weight:400">' + esc(p.topic) + '</span></h3>' + itemsTable(p.k) + personActions(p) +
        (old && old.text ? box('person:' + p.k, 'Other notes') : '<details><summary class="ex-mini" style="cursor:pointer">Add other notes</summary>' + box('person:' + p.k, 'Other notes') + '</details>');
    });
    h += '<h3 id="exO">' + i + '. Anything else</h3>' + box('meeting:other', 'Other business', 'Anything else to raise, from anyone.');
    return h;
  }
  function summaryText(){
    var L = [], d = noteText('meeting:decisions');
    L.push('EXECUTIVE MEETING ' + E.meeting);
    if (d && d.text) L.push('', 'DECISIONS', d.text);
    var lw = exLW(); if (lw) { L.push('', 'THE WEEK (' + lw.label + ')'); (lw.byLoc || []).slice().sort(function(x, y){ return String(x.loc).localeCompare(String(y.loc)); }).forEach(function(r){ L.push('- ' + r.loc + ': ' + (r.enrol || 0) + ' starts, ' + (r.cancel || 0) + ' stops, ' + (r.holds || 0) + ' holds, net ' + ((r.net > 0 ? '+' : '') + (r.net || 0)) + ', ' + (r.trials || 0) + ' trials'); }); L.push('- All schools: ' + (lw.enrolStudents || 0) + ' starts, ' + (lw.cancelStudents || 0) + ' stops, ' + (lw.holds || 0) + ' holds, net ' + ((lw.net > 0 ? '+' : '') + (lw.net || 0)) + '. Showed ' + (lw.showRate == null ? '-' : lw.showRate + '%') + ', showed to joined ' + (lw.trialToEnrol == null ? '-' : lw.trialToEnrol + '%') + '.'); }
    E.people.forEach(function(p){ var it = items(p.k).filter(function(x){ return x.item; }); if (!it.length) return; L.push('', (p.title || p.name).toUpperCase()); it.forEach(function(x){ L.push('- ' + x.item + (x.outcome ? ': ' + x.outcome : '') + (x.notes ? ' (' + x.notes + ')' : '')); }); });
    ['marketing', 'overview', 'starts', 'stops', 'holds', 'other'].forEach(function(s){ var x = noteText('meeting:' + s); if (x && x.text) L.push('', s.toUpperCase() + ' NOTES', x.text); });
    var A = (E.actions || []).filter(function(a){ return STS.indexOf(a.status) < 3; });
    L.push('', 'OPEN ACTIONS (' + A.length + ')'); A.forEach(function(a){ L.push('- ' + a.action + ' | ' + (a.owner || 'no owner') + (a.due ? ' | due ' + a.due : '') + ' | ' + a.status); });
    var D = (E.actions || []).filter(function(a){ return a.status === 'done'; }); if (D.length) { L.push('', 'DONE SINCE LAST MEETING (' + D.length + ')'); D.forEach(function(a){ L.push('- ' + a.action + ' | ' + (a.doneBy || a.owner || '')); }); }
    return L.join('\n');
  }
  function summaryBlock(){
    var s = noteText('summary');
    return '<h3 id="exS">Meeting summary</h3><div class="ex-card"><p class="ex-mini" style="margin-top:0">At the end of the meeting, tap the button. It writes up the decisions, everyone’s items with outcomes, the meeting notes and the actions, and keeps it with this meeting. Pick any past Monday at the top to read its summary.</p><button type="button" class="ex-go" id="exSum">Write the meeting summary</button><span class="ex-mini" id="exSumMsg"></span>' + (s && s.text ? '<pre style="white-space:pre-wrap;font:inherit;font-size:13px;margin:10px 0 0">' + esc(s.text) + '</pre><div class="ex-mini">Saved by ' + esc(s.by) + ', ' + esc(s.at) + '</div>' : '') + '</div>';
  }
  document.addEventListener('focusout', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-exitem') && t.tagName === 'TEXTAREA') { var k = t.getAttribute('data-exitem'); saveItems(k, readItems(k)); } }, true);
  document.addEventListener('change', function(e){ var t = e.target; if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-exitem') && t.tagName === 'SELECT') { var k = t.getAttribute('data-exitem'); saveItems(k, readItems(k)); }
    if (t.getAttribute('data-exstatus')) { var c = t.closest('[data-exid]'); P({ kind: 'execaction', op: 'status', id: c.getAttribute('data-exid'), status: t.value }).then(function(){ loadExec(E.meeting); }); }
  }, true);
  document.addEventListener('click', function(e){ var t = e.target; if (!t.closest) return; var x;
    if ((x = t.closest('[data-exadd]'))) { var k = x.getAttribute('data-exadd'), L = readItems(k); L.push({ item: '', what: '', needs: 'For info', outcome: '', notes: '' }); saveItems(k, L).then(drawExec); drawExec(); return; }
    if ((x = t.closest('[data-exdel]'))) { var k2 = x.getAttribute('data-exdel'), L2 = readItems(k2); L2.splice(+x.getAttribute('data-i'), 1); saveItems(k2, L2); drawExec(); return; }
    if ((x = t.closest('#exSum'))) { var txt = summaryText(), m = document.getElementById('exSumMsg'); m.textContent = ' Saving…'; P({ kind: 'execnote', meeting: E.meeting, section: 'summary', text: txt }).then(function(j){ if (j && j.ok) loadExec(E.meeting); else m.innerHTML = ' <span class="ex-bad">Not saved</span>'; }); return; }
  }, true);
  function drawActions(){
    var A = E.actions || [], open = A.filter(function(a){ return STS.indexOf(a.status || 'open') < 3; }), done = A.filter(function(a){ return STS.indexOf(a.status || 'open') >= 3; });
    var names = E.people.map(function(p){ return p.name; }).concat(['Bianca', 'Mady', 'Tate', 'Everyone']);
    var row = function(a){ return '<div class="ex-card" data-exid="' + esc(a.id) + '" style="padding:8px 12px"><b>' + esc(a.action) + '</b><div class="ex-mini">' + esc(a.owner || 'No owner') + (a.due ? ' · due ' + esc(a.due) : '') + ' · from ' + esc(a.meeting) + (a.status === 'done' ? ' · <span class="ex-ok">done ' + esc(a.doneAt) + ' by ' + esc(a.doneBy) + '</span>' : '') + '</div>' + (a.status === 'done' ? '<button type="button" class="ex-gh" data-exact="reopen">Reopen</button>' : '<button type="button" class="ex-gh" data-exact="done">Done</button>') + '</div>'; };
    return '<div class="ex-card"><input id="exAT" placeholder="Action" style="width:min(100%,420px)"><select id="exAO"><option value="">Who…</option>' + names.map(function(x){ return '<option>' + esc(x) + '</option>'; }).join('') + '</select><input type="date" id="exAD"><button type="button" class="ex-go" id="exAGo">Add action</button><span class="ex-mini" id="exAMsg"></span></div>' +
      '<div class="ex-mini">Open (' + open.length + ')</div>' + (open.map(actRow).join('') || '<p class="ex-mini">No open actions.</p>') + (done.length ? '<details><summary class="ex-mini" style="cursor:pointer">Done recently (' + done.length + ')</summary>' + done.map(actRow).join('') + '</details>' : '');
  }
  function loadExec(meeting){
    var b = wrap('exWrap', 'EXECUTIVE MEETING'); if (!E) b.innerHTML = '<p>Loading…</p>';
    P({ kind: 'execget', meeting: meeting || '' }).then(function(j){ if (!j || !j.ok) { b.innerHTML = '<p class="ex-bad">' + esc((j && j.error) || 'Could not load') + '</p>'; return; } E = j; drawExec();
      if (!exCur()) { var mk = E.meeting; if (!MGW[mk]) P({ kind: 'mgmt', week: mk }).then(function(w){ if (w && w.ok) { MGW[mk] = w; drawExec(); } }).catch(function(){}); if (!PPW[mk]) P({ kind: 'mgmtpeople', week: mk }).then(function(w){ PPW[mk] = w || { ok: false }; drawExec(); }).catch(function(){ PPW[mk] = { ok: false }; }); } });
    P({ kind: 'mgmt' }).then(function(j){ if (j && j.ok && (!MG || JSON.stringify(j.lastWeek) !== JSON.stringify(MG.lastWeek))) { MG = j; drawExec(); } }).catch(function(){}); // 14 Dec 2026: always the latest numbers, redrawn if they changed
    if (!PP) P({ kind: 'mgmtpeople', week: 'last' }).then(function(j){ PP = j || { ok: false }; drawExec(); }).catch(function(){ PP = { ok: false }; });
  }
  function saveNote(t){
    var sec = t.getAttribute('data-exsec'), st = document.querySelector('[data-exst="' + sec.replace(/"/g, '') + '"]'), txt = t.value;
    if (saving[sec] === txt) return; saving[sec] = txt; if (st) st.textContent = 'Saving…';
    P({ kind: 'execnote', meeting: E.meeting, section: sec, text: txt }).then(function(j){ if (st) st.innerHTML = j && j.ok ? '<span class="ex-ok">Saved</span>' : '<span class="ex-bad">' + esc((j && j.error) || 'Not saved') + '</span>'; var x = (E.notes || []).filter(function(n){ return n.section === sec; })[0]; if (x) x.text = txt; else (E.notes = E.notes || []).push({ section: sec, text: txt, by: 'you', at: 'now' }); });
  }
  document.addEventListener('focusout', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-exsec')) saveNote(t); }, true);
  document.addEventListener('change', function(e){ if (e.target && e.target.id === 'exMeet') { E = null; loadExec(e.target.value); } }, true);
  document.addEventListener('click', function(e){
    var t = e.target; if (!t.closest) return;
    var x = t.closest('[data-exopen]'); if (x) { e.preventDefault(); e.stopPropagation(); if (x.getAttribute('data-exopen') === 'ytd') loadYtd(); else loadExec(); return; }
    if ((x = t.closest('[data-exjump]'))) { e.preventDefault(); var el = document.getElementById(x.getAttribute('data-exjump')); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if ((x = t.closest('[data-exquick]'))) { var cq = x.closest('[data-exid]'), id = cq.getAttribute('data-exid'), q = x.getAttribute('data-exquick'), aq = (E.actions || []).filter(function(y){ return y.id === id; })[0] || {}; x.disabled = true;
      var pq = q === 'carry' ? P({ kind: 'execaction', op: 'status', id: id, status: 'in progress' }).then(function(){ return P({ kind: 'execaction', op: 'note', id: id, notes: ((aq.notes ? aq.notes + ' | ' : '') + 'Carried over at the ' + E.meeting + ' meeting') }); }) : P({ kind: 'execaction', op: 'status', id: id, status: q });
      pq.then(function(){ loadExec(E.meeting); }); return; }
    if ((x = t.closest('#exAGo'))) { var m = document.getElementById('exAMsg'); var nA = { action: document.getElementById('exAT').value, owner: document.getElementById('exAO').value, due: document.getElementById('exAD').value }; P({ kind: 'execaction', op: 'add', meeting: E.meeting, action: nA.action, owner: nA.owner, due: nA.due }).then(function(j){ if (j && j.ok) { if (nA.owner) { P({ kind: 'meettodo', owner: nA.owner, action: nA.action }); P({ kind: 'meetpush', owner: nA.owner, action: nA.action, due: nA.due }); } loadExec(E.meeting); } else m.innerHTML = ' <span class="ex-bad">' + esc((j && j.error) || 'Not saved') + '</span>'; }); return; }
    if ((x = t.closest('[data-exact]'))) { var c = x.closest('[data-exid]'); x.disabled = true; P({ kind: 'execaction', op: x.getAttribute('data-exact'), id: c.getAttribute('data-exid') }).then(function(){ loadExec(E.meeting); }); return; }
  }, true);

  // ---- Year to date ----
  function loadYtd(){
    var b = wrap('ytdWrap', 'YEAR TO DATE'); b.innerHTML = '<p>Loading…</p>';
    var done = 0, go = function(){ if (++done < 2) return; drawYtd(b); };
    P({ kind: 'ytd' }).then(function(j){ YT = j; go(); }).catch(function(){ YT = { ok: false }; go(); });
    if (MG) go(); else P({ kind: 'mgmt' }).then(function(j){ if (j && j.ok) MG = j; go(); }).catch(go);
  }
  function drawYtd(b){
    if (!YT || !YT.ok) { b.innerHTML = '<p class="ex-bad">' + esc((YT && YT.error) || 'Could not load') + '</p>'; return; }
    var yNow = new Date().getFullYear(), schools = Object.keys(YT.schools), order = ['All schools'].concat(schools.filter(function(s){ return s !== 'All schools'; }).sort());
    var live = {}; ((MG && MG.targets) || []).forEach(function(t){ if (t.ytd) live[t.school] = t.ytd; });
    var h = '<p class="ex-mini">' + esc(YT.label) + ' each year, from the EFC numbers on the Targets tab. Past years count the current month pro rata, so every year is compared at the same point. This year uses the live hub count where there is one. Enquiries, trials and revenue only go back to when the hub started, so they can’t be compared with earlier years yet.</p>';
    order.forEach(function(sc){
      var S = YT.schools[sc]; if (!S) return; var st = S.start || {}, sp = S.stop || {}, yrs = Object.keys(st).concat(Object.keys(sp)).map(Number).filter(function(v, i, a){ return a.indexOf(v) === i; }).sort();
      if (live[sc]) { st[yNow] = live[sc].starts; sp[yNow] = live[sc].stops; if (yrs.indexOf(yNow) < 0) yrs.push(yNow); }
      var max = Math.max.apply(null, yrs.map(function(y){ return st[y] || 0; }).concat([1]));
      h += '<div class="ex-card"><b>' + esc(sc) + '</b><div style="overflow-x:auto"><table><tr><th>Year</th><th>Starts</th><th></th><th>Stops</th><th>Net</th></tr>' + yrs.slice().reverse().map(function(y){ var a = st[y], z = sp[y], net = (a != null && z != null) ? a - z : null; return '<tr' + (y === yNow ? ' style="color:#8a6d00;font-weight:700"' : '') + '><td>' + y + '</td><td>' + n(a) + '</td><td style="width:40%"><div style="height:8px;border-radius:4px;background:' + (y === yNow ? '#ffd200' : '#2f5b42') + ';width:' + Math.round(100 * (a || 0) / max) + '%"></div></td><td>' + n(z) + '</td><td>' + (net == null ? '–' : (net > 0 ? '+' : '') + net) + '</td></tr>'; }).join('') + '</table></div>';
      var prev = yrs.filter(function(y){ return y < yNow && st[y] != null; }); if (prev.length && st[yNow] != null) { var avg = Math.round(prev.reduce(function(s, y){ return s + st[y]; }, 0) / prev.length), ly = st[yNow - 1]; h += '<div class="ex-mini" style="margin-top:6px">This year ' + st[yNow] + ' starts vs ' + (ly != null ? ly + ' at this point last year (' + (st[yNow] - ly >= 0 ? '+' : '') + (st[yNow] - ly) + ')' : 'no figure last year') + ', and an average of ' + avg + ' across ' + prev.length + ' past years.</div>'; }
      h += '</div>';
    });
    b.innerHTML = h;
  }

  // ---- tiles on the dashboard + Laurie's view ----
  var LAURIE_HIDE = ['money', 'retention', 'team', 'gradings', 'data'];
  window.AMA_EXEC_OPEN = function(meeting){ loadExec(meeting); };
  window.AMA_YTD_OPEN = function(){ loadYtd(); };
  window.AMA_EXEC_REDRAW = function(){ if (E) loadExec(E.meeting); };
  window.AMA_EXEC_STATE = function(){ return E; };
})();
