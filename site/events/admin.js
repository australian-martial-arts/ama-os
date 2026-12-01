/* AMA Events calendar: the staff screen, shared by the hub (Business > Events calendar) and AMA OS (Classes & events > Events calendar).
   29 Nov 2026 (Mark): one list of every event; change dates, prices, caps, owners or turn events off, and the website calendar,
   event pages and the hub's event lists follow. Talks to the hub only (kind 'evcal'). */
(function () {
  if (window.AMA_EVCAL_MOUNT) return;
  var CSS = '.ec{font:14px/1.45 Poppins,system-ui,-apple-system,Segoe UI,sans-serif;color:#15221b}.ec *{box-sizing:border-box}.ec h2{font-size:20px;margin:0}.ec .m{color:#5f6d65}.ec .sm{font-size:12px}' +
    '.ec .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.ec input,.ec select,.ec textarea{font:inherit;color:inherit;background:#fff;border:1px solid #cfd8d2;border-radius:8px;padding:7px 9px}.ec textarea{width:100%;min-height:70px}' +
    '.ec .b{font:inherit;font-size:13px;border:1px solid #cfd8d2;background:#fff;border-radius:999px;padding:6px 12px;cursor:pointer;color:#15221b}.ec .b:hover{border-color:#15221b}.ec .b.y{background:#ffd200;border-color:#e2bb00;font-weight:600}.ec .b.on{background:#15221b;color:#fff;border-color:#15221b}.ec .b:disabled{opacity:.5}' +
    '.ec .note{background:#fff8d6;border:1px solid #f0dc7a;border-radius:10px;padding:8px 12px;font-size:13px;margin:8px 0}.ec .mh{display:flex;align-items:center;gap:8px;margin:22px 0 8px;font-weight:600;font-size:15px}.ec .dot{width:14px;height:14px;border-radius:50%;border:1px solid #9aa79f;display:inline-block}' +
    '.ec .row{display:grid;grid-template-columns:150px 1fr auto;gap:12px;align-items:center;background:#fff;border:1px solid #e1e7e3;border-radius:12px;padding:10px 12px;margin:6px 0}.ec .row.off{opacity:.55}.ec .dt{font-weight:600;font-size:13px}.ec .t{font-weight:600}.ec .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}' +
    '.ec .c{font-size:11.5px;border-radius:999px;padding:2px 8px;background:#eef2ef;color:#33433a}.ec .c.lead{background:#e6f3ea;color:#1f6b3a}.ec .c.ret{background:#e8eefb;color:#2c4f9a}.ec .c.rev{background:#fdf1dc;color:#8a5a00}.ec .c.warn{background:#fde9e7;color:#a33a2c}' +
    '.ec .sw{width:42px;height:24px;border-radius:999px;border:0;background:#cfd8d2;position:relative;cursor:pointer}.ec .sw:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}.ec .sw.y{background:#2f8a4a}.ec .sw.y:after{left:21px}' +
    '.ec .ed{grid-column:1/-1;border-top:1px solid #e1e7e3;padding-top:10px;margin-top:4px}.ec .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.ec label{display:block;font-size:12px;color:#5f6d65;margin-bottom:3px}.ec .g input,.ec .g select{width:100%}' +
    '.ec .act{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center}.ec .msg{font-size:13px;color:#1f6b3a}.ec .msg.err{color:#a33a2c}@media(max-width:640px){.ec .row{grid-template-columns:1fr}.ec .row>div:last-child{justify-self:start}}';
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], SM = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function d(s) { var x = new Date(s + 'T12:00:00'); return isNaN(x) ? s : WD[x.getDay()] + ' ' + x.getDate() + ' ' + SM[x.getMonth()]; }
  function span(e) { return e.end && e.end !== e.start ? d(e.start) + ' to ' + d(e.end) : d(e.start); }
  function jobCls(j) { j = String(j || '').toLowerCase(); return /lead/.test(j) ? 'lead' : /revenue/.test(j) ? 'rev' : /retention/.test(j) ? 'ret' : ''; }
  window.AMA_EVCAL_MOUNT = function (el, post, opts) {
    opts = opts || {};
    if (!document.getElementById('ecCss')) { var st = document.createElement('style'); st.id = 'ecCss'; st.textContent = CSS; document.head.appendChild(st); }
    var D = null, F = { q: '', school: '', month: '', show: 'all' }, open = '', themesOpen = false, adding = false, msgsOpen = false, M = null;
    function P(b) { b.kind = 'evcal'; return Promise.resolve(post(b)).catch(function () { return { ok: false, error: 'Could not reach the hub.' }; }); }
    function load() { el.innerHTML = '<div class="ec"><p class="m">Loading the events calendar...</p></div>'; P({ act: 'list' }).then(function (j) { if (!j || !j.ok) { el.innerHTML = '<div class="ec"><p>' + esc((j && j.error) || 'Could not load.') + '</p></div>'; return; } D = j; draw();
      // 1 Dec 2026 (Mark: "loads way too slow" in AMA OS): AMA OS shows its saved copy at once (cachedAt), then fetches the latest and redraws if it changed, unless an event is open for editing.
      if (j.cachedAt) P({ act: 'list', _fresh: 1 }).then(function (j2) { if (!j2 || !j2.ok || open || adding || themesOpen) return; var a = Object.assign({}, j); delete a.cachedAt; if (JSON.stringify(a) !== JSON.stringify(j2)) { D = j2; draw(); } }); }); }
    function kindL(k) { var x = (D.kinds || []).filter(function (z) { return z.k === k; })[0]; return x ? x.l : k; }
    function schoolsOf(e) { return /^all$/i.test(String(e.schools).trim()) || !String(e.schools).trim() ? D.schools.slice() : String(e.schools).split(/\s*,\s*/).filter(function (s) { return D.schools.indexOf(s) > -1; }); }
    function ownerTxt(e) { var o = e.owners || {}, ks = Object.keys(o); if (!ks.length) return '<span class="c warn">No owner yet</span>'; return ks.map(function (k) { return '<span class="c">' + esc(o[k]) + ' · ' + esc(k) + '</span>'; }).join(''); }
    function form(e) {
      var sc = schoolsOf(e), all = /^all$/i.test(String(e.schools).trim());
      var opt = function (list, v) { return list.map(function (x) { var val = typeof x === 'string' ? x : x[0], l = typeof x === 'string' ? x : x[1]; return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); };
      var h = '<div class="ed" data-ecform="' + esc(e.id || 'new') + '"><div class="g">' +
        '<div><label>Title</label><input data-f="title" value="' + esc(e.title) + '"></div>' +
        '<div><label>Kind of event</label><select data-f="kind">' + opt(D.kinds.map(function (k) { return [k.k, k.l]; }), e.kind) + '</select></div>' +
        '<div><label>Start</label><input type="date" data-f="start" value="' + esc(e.start) + '"></div>' +
        '<div><label>End</label><input type="date" data-f="end" value="' + esc(e.end || e.start) + '"></div>' +
        '<div><label>Times</label><input data-f="times" value="' + esc(e.times) + '" placeholder="e.g. 1:30pm, or In class"></div>' +
        '<div><label>Ages / who</label><input data-f="ages" value="' + esc(e.ages) + '"></div>' +
        '<div><label>Price (as parents see it)</label><input data-f="price" value="' + esc(e.price) + '" placeholder="Free, $60, $80 a day"></div>' +
        '<div><label>Places (0 = no limit)</label><input type="number" min="0" data-f="cap" value="' + esc(e.cap || 0) + '"></div>' +
        '<div><label>How families book</label><select data-f="booking">' + opt(D.bookings, e.booking) + '</select></div>' +
        '<div><label>Booking link (camp or PNO page)</label><input data-f="link" value="' + esc(e.link) + '" placeholder="https://"></div>' +
        '<div><label>Job</label><input data-f="job" value="' + esc(e.job) + '" placeholder="Lead, Retention, Revenue"></div>' +
        '<div><label>Page look</label><select data-f="look">' + opt(['Grown-up', 'Fun'], e.look || 'Grown-up') + '</select></div>' +
        '<div><label>Photo (https link)</label><input data-f="img" value="' + esc((e.data || {}).img) + '"></div>' +
        '</div><div style="margin-top:10px"><label>Schools</label><div class="chips">' +
        '<label style="display:inline-flex;gap:4px;align-items:center;margin-right:10px;color:#15221b"><input type="checkbox" data-sch="All"' + (all ? ' checked' : '') + '> All schools</label>' +
        D.schools.map(function (s) { return '<label style="display:inline-flex;gap:4px;align-items:center;margin-right:10px;color:#15221b"><input type="checkbox" data-sch="' + esc(s) + '"' + (!all && sc.indexOf(s) > -1 ? ' checked' : '') + '> ' + esc(s) + '</label>'; }).join('') + '</div></div>' +
        '<div style="margin-top:10px"><label>Owner at each school (who runs it and gets asked about it)</label><div class="g">' +
        sc.map(function (s) { var v = (e.owners || {})[s] || ''; return '<div><label>' + esc(s) + '</label><select data-own="' + esc(s) + '"><option value="">No owner yet</option>' + opt(D.staff.indexOf(v) > -1 || !v ? D.staff : D.staff.concat([v]), v) + '</select></div>'; }).join('') + '</div></div>' +
        '<div style="margin-top:10px"><label>What parents read (2 or 3 sentences)</label><textarea data-f="blurb">' + esc(e.blurb) + '</textarea></div>' +
        '<div style="margin-top:6px"><label>Staff notes (not shown to parents)</label><textarea data-f="notes" style="min-height:48px">' + esc((e.data || {}).notes) + '</textarea></div>' +
        '<div class="act"><button type="button" class="b y" data-ecsave>' + (e.id ? 'Save' : 'Add event') + '</button><button type="button" class="b" data-ecclose>Close</button>';
      if (e.id) h += '<span class="m sm">Move dates:</span><button type="button" class="b" data-ecshift="-7">−1 week</button><button type="button" class="b" data-ecshift="-1">−1 day</button><button type="button" class="b" data-ecshift="1">+1 day</button><button type="button" class="b" data-ecshift="7">+1 week</button>' +
        '<button type="button" class="b" data-ecdup>Duplicate</button><a class="b" style="text-decoration:none" target="_blank" rel="noopener" href="' + esc(D.pageBase + '?e=' + e.id) + '">Open page</a>' +
        (e.booking === 'Free booking' ? '<button type="button" class="b" data-ecsetup>' + (e.lists && e.lists.length ? 'Bookings in hub (' + e.booked + ')' : 'Set up booking lists in hub') + '</button>' : '');
      h += '<span class="msg" data-ecmsg></span></div></div>';
      return h;
    }
    function row(e) {
      var today = new Date().toISOString().slice(0, 10), past = (e.end || e.start) < today;
      return '<div class="row' + (e.on ? '' : ' off') + '" data-ecrow="' + esc(e.id) + '"><div><div class="dt">' + esc(span(e)) + '</div><div class="m sm">' + esc(e.times || '') + '</div></div>' +
        '<div><div class="t">' + esc(e.title) + (e.data && e.data.draft ? ' <span class="c">draft</span>' : '') + (past ? ' <span class="c">past</span>' : '') + '</div><div class="chips"><span class="c ' + jobCls(e.job) + '">' + esc(kindL(e.kind)) + '</span>' +
        '<span class="c">' + esc(/^all$/i.test(e.schools) ? 'All schools' : e.schools) + '</span>' + (e.price ? '<span class="c">' + esc(e.price) + '</span>' : '') + (e.cap ? '<span class="c">' + esc(e.cap) + ' places</span>' : '') +
        '<span class="c">' + esc(e.booking) + (e.booking === 'Free booking' ? ': ' + e.booked + ' booked' : '') + '</span>' + (e.kind === 'closure' ? '' : ownerTxt(e)) + '</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center">' + (D.can ? '<button type="button" class="sw' + (e.on ? ' y' : '') + '" title="' + (e.on ? 'On: shows on the website. Tap to turn off' : 'Off: hidden from the website. Tap to turn on') + '" data-econ="' + esc(e.id) + '"></button><button type="button" class="b" data-ecedit="' + esc(e.id) + '">' + (open === e.id ? 'Close' : 'Edit') + '</button>' : '') + '</div>' +
        (open === e.id ? form(e) : '') + '</div>';
    }
    function draw() {
      var q = F.q.toLowerCase(), L = D.events.filter(function (e) {
        if (F.show === 'on' && !e.on) return false; if (F.show === 'off' && e.on) return false; if (F.show === 'noowner' && (e.kind === 'closure' || Object.keys(e.owners || {}).length)) return false;
        if (F.school && schoolsOf(e).indexOf(F.school) < 0) return false; if (F.month && Number(e.start.slice(5, 7)) !== Number(F.month)) return false;
        return !q || (e.title + ' ' + e.schools + ' ' + kindL(e.kind) + ' ' + e.price).toLowerCase().indexOf(q) > -1;
      }).sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
      var seg = function (v, l) { return '<button type="button" class="b' + (F.show === v ? ' on' : '') + '" data-ecshow="' + v + '">' + l + '</button>'; };
      var h = '<div class="ec"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><div><h2>Events calendar ' + esc(D.year) + '</h2><div class="m sm">' + D.events.filter(function (e) { return e.on; }).length + ' events on · changes show on the website within 5 minutes</div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' + (D.can ? '<button type="button" class="b y" data-ecadd>+ Add event</button><button type="button" class="b" data-ecthemes>Monthly themes</button>' : '') + '<button type="button" class="b" data-ecmsgs>Messages to families</button>' + '<a class="b" style="text-decoration:none" target="_blank" rel="noopener" href="' + esc(D.pageBase) + '">Open public calendar</a>' + (opts.close ? '<button type="button" class="b" data-ecx>Close</button>' : '') + '</div></div>';
      if (!D.live) h += '<div class="note">Preview: bookings on the event pages are marked TEST and nothing is sent to families until you say go live. Dates, prices and caps marked draft come from the 2026 calendar.</div>';
      if (themesOpen) h += '<div class="row" style="display:block"><b>Monthly themes</b> <span class="m sm">the character theme and belt colour for each month</span><div class="g" style="margin-top:8px">' + D.themes.map(function (t, i) { return '<div><label>' + MON[i] + '</label><div style="display:flex;gap:6px"><input data-thn="' + i + '" value="' + esc(t[0]) + '" style="flex:1"><input type="color" data-thc="' + i + '" value="' + esc(t[1]) + '" style="width:44px;padding:2px"></div></div>'; }).join('') + '</div><div class="act"><button type="button" class="b y" data-ecthsave>Save themes</button><span class="msg" data-ecmsg></span></div></div>';
      if (msgsOpen) h += '<div class="row" style="display:block"><b>Messages to families</b> <span class="m sm">what everyone who books a free event gets, by text. Camps and Parents\u2019 Night Out have their own messages; gradings stay with Tate\u2019s Toolkit.</span>' +
        (!M ? '<p class="m">Loading...</p>' : '<div class="note" style="margin-top:8px">' + (M.on && M.live ? 'On: messages are being sent.' : 'Off: nothing is sent yet. ' + (M.live ? '' : 'The calendar is still in preview. ') + 'Mark approves the wording before they go on.') + (M.sent ? ' Sent so far: ' + esc(M.sent) + '.' : '') + '</div>' +
          M.items.map(function (x) { return '<div style="margin-top:10px"><div style="font-weight:600">' + esc(x[0]) + ' <span class="m sm">' + x[1].length + ' characters</span></div><div style="background:#f4f7f5;border:1px solid #e1e9e4;border-radius:12px;padding:10px 12px;margin-top:4px;white-space:pre-wrap">' + esc(x[1]) + '</div></div>'; }).join('') +
          '<p class="m sm" style="margin-top:10px">When: confirmation straight away; reminder at 4pm the day before; follow-up at 10am the day after (only once staff have checked people in on the day); the family whose invite link was used hears straight away; each academy\u2019s event owner gets the list at 3pm the day before.</p>') + '</div>';
      if (adding) h += '<div class="row" style="display:block"><b>New event</b>' + form({ title: '', kind: 'community', start: D.year + '-01-01', end: '', schools: 'All', booking: 'Free booking', look: 'Grown-up', owners: {}, data: {} }) + '</div>';
      h += '<div class="bar"><input data-ecq placeholder="Search events" value="' + esc(F.q) + '" style="min-width:180px"><select data-ecschool><option value="">All schools</option>' + D.schools.map(function (s) { return '<option' + (F.school === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select>' +
        '<select data-ecmonth><option value="">Every month</option>' + MON.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (String(F.month) === String(i + 1) ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select>' + seg('all', 'All') + seg('on', 'On') + seg('off', 'Off') + seg('noowner', 'No owner yet') + '</div>';
      var cur = -1; L.forEach(function (e) { var m = Number(e.start.slice(5, 7)) - 1, y = e.start.slice(0, 4); if (m !== cur) { cur = m; var t = D.themes[m] || ['', '#ccc']; h += '<div class="mh"><span class="dot" style="background:' + esc(t[1]) + '"></span>' + MON[m] + (String(y) !== String(D.year) ? ' ' + y : '') + ' <span class="m" style="font-weight:400">· Month of ' + esc(t[0]) + '</span></div>'; } h += row(e); });
      if (!L.length) h += '<p class="m">Nothing matches.</p>';
      h += '</div>'; el.innerHTML = h;
    }
    function read(f) {
      var g = function (k) { var x = f.querySelector('[data-f="' + k + '"]'); return x ? x.value : undefined; }, ev = {};
      ['title', 'kind', 'start', 'end', 'times', 'ages', 'price', 'cap', 'booking', 'link', 'job', 'look', 'img', 'blurb', 'notes'].forEach(function (k) { var v = g(k); if (v !== undefined) ev[k] = v; });
      var all = f.querySelector('[data-sch="All"]').checked, sc = [].slice.call(f.querySelectorAll('[data-sch]')).filter(function (x) { return x.checked && x.getAttribute('data-sch') !== 'All'; }).map(function (x) { return x.getAttribute('data-sch'); });
      ev.schools = all || !sc.length ? 'All' : sc.join(', '); ev.owners = {}; [].slice.call(f.querySelectorAll('[data-own]')).forEach(function (x) { if (x.value) ev.owners[x.getAttribute('data-own')] = x.value; });
      return ev;
    }
    function say(f, t, bad) { var m = f && f.querySelector('[data-ecmsg]'); if (m) { m.textContent = t; m.className = 'msg' + (bad ? ' err' : ''); } }
    function reload(keep) { return P({ act: 'list', _fresh: 1 }).then(function (j) { if (j && j.ok) { D = j; if (!keep) open = ''; draw(); } }); }
    el.addEventListener('input', function (ev) { var t = ev.target; if (t.matches('[data-ecq]')) { F.q = t.value; var p = t.selectionStart; draw(); var n = el.querySelector('[data-ecq]'); n.focus(); try { n.setSelectionRange(p, p); } catch (x) { } } });
    el.addEventListener('change', function (ev) { var t = ev.target; if (t.matches('[data-ecschool]')) { F.school = t.value; draw(); } else if (t.matches('[data-ecmonth]')) { F.month = t.value; draw(); }
      else if (t.matches('[data-f="kind"]')) { var k = (D.kinds || []).filter(function (z) { return z.k === t.value; })[0], f = t.closest('[data-ecform]'); if (k && f) { var j = f.querySelector('[data-f="job"]'), l = f.querySelector('[data-f="look"]'); if (j && !j.value) j.value = k.job; if (l) l.value = k.look; } }
      else if (t.matches('[data-sch]')) { var f2 = t.closest('[data-ecform]'); if (t.getAttribute('data-sch') === 'All' && t.checked) [].slice.call(f2.querySelectorAll('[data-sch]')).forEach(function (x) { if (x !== t) x.checked = false; }); else if (t.checked) f2.querySelector('[data-sch="All"]').checked = false; } });
    el.addEventListener('click', function (ev) {
      var t = ev.target, x;
      if (t.closest('[data-ecx]')) { if (opts.close) opts.close(); return; }
      if ((x = t.closest('[data-ecshow]'))) { F.show = x.getAttribute('data-ecshow'); draw(); return; }
      if (t.closest('[data-ecadd]')) { adding = !adding; themesOpen = false; open = ''; draw(); return; }
      if (t.closest('[data-ecthemes]')) { themesOpen = !themesOpen; adding = false; draw(); return; }
      if (t.closest('[data-ecmsgs]')) { msgsOpen = !msgsOpen; if (msgsOpen && !M) P({ act: 'msgs' }).then(function (j) { M = j && j.ok ? j : { items: [], on: false, live: false, sent: (j && j.error) || 'could not load' }; draw(); }); draw(); return; }
      if ((x = t.closest('[data-ecedit]'))) { var id = x.getAttribute('data-ecedit'); open = open === id ? '' : id; adding = false; draw(); return; }
      if (t.closest('[data-ecclose]')) { open = ''; adding = false; draw(); return; }
      if ((x = t.closest('[data-econ]'))) { var e = D.events.filter(function (z) { return z.id === x.getAttribute('data-econ'); })[0]; if (!e) return; x.disabled = true; e.on = !e.on; draw(); P({ act: 'save', id: e.id, ev: { on: e.on } }).then(function (j) { if (!j || !j.ok) { e.on = !e.on; draw(); alert((j && j.error) || 'Not saved.'); } }); return; }
      if (t.closest('[data-ecthsave]')) { var th = D.themes.map(function (z, i) { return [el.querySelector('[data-thn="' + i + '"]').value, el.querySelector('[data-thc="' + i + '"]').value]; }); P({ act: 'themes', themes: th }).then(function (j) { if (j && j.ok) { D.themes = th; themesOpen = false; draw(); } else alert((j && j.error) || 'Not saved.'); }); return; }
      var f = t.closest('[data-ecform]'); if (!f) return; var fid = f.getAttribute('data-ecform'), btn = t.closest('button');
      if (t.closest('[data-ecsave]')) { btn.disabled = true; say(f, 'Saving...'); P({ act: 'save', id: fid === 'new' ? '' : fid, ev: read(f) }).then(function (j) { if (j && j.ok) { adding = false; open = j.id; reload(true).then(function () { var g = el.querySelector('[data-ecform="' + j.id + '"]'); say(g, 'Saved.'); }); } else { btn.disabled = false; say(f, (j && j.error) || 'Not saved.', true); } }); return; }
      if ((x = t.closest('[data-ecshift]'))) { btn.disabled = true; P({ act: 'shift', id: fid, days: +x.getAttribute('data-ecshift') }).then(function (j) { if (j && j.ok) reload(true); else { btn.disabled = false; say(f, (j && j.error) || 'Not moved.', true); } }); return; }
      if (t.closest('[data-ecdup]')) { btn.disabled = true; P({ act: 'dup', id: fid }).then(function (j) { if (j && j.ok) { open = j.id; reload(true); } else { btn.disabled = false; say(f, (j && j.error) || 'Not copied.', true); } }); return; }
      if (t.closest('[data-ecsetup]')) { var ex = D.events.filter(function (z) { return z.id === fid; })[0]; if (ex && ex.lists && ex.lists.length && typeof window.AMA_CGD_OPEN === 'function') { if (opts.close) opts.close(); window.AMA_CGD_OPEN(); return; }
        btn.disabled = true; P({ act: 'setup', id: fid }).then(function (j) { if (j && j.ok) { reload(true).then(function () { say(el.querySelector('[data-ecform="' + fid + '"]'), j.lists + ' list' + (j.lists === 1 ? '' : 's') + ' ready under Community Growth Day: staff can see it, post shifts and check people in.'); }); } else { btn.disabled = false; say(f, (j && j.error) || 'Not set up.', true); } }); return; }
    });
    load();
    return { reload: load };
  };
})();
