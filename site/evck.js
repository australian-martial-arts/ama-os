/* 18 Dec 2026 (Tate: "for the checkin screen make it so events can sign into there and there is a dashboard for people that are there"):
   Event check-in. Today's holiday camp and Parents' Night Out: who's here, who isn't yet, who has gone home and who picked them up,
   medical and allergy notes at the top, and the parent's number to call. Kids sign themselves in on the check-in tablet by typing their
   name (like a class); staff can sign in, sign out and undo here. Reads the hub's Camp bookings and PNO bookings; nothing is sent. */
(function () {
  var S = { el: null, d: null, open: '', t: 0, msg: '', busy: 0 };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var A = function (b) { b.act = 'evck'; return window.AMAOS_API ? window.AMAOS_API(b) : Promise.resolve({ ok: false, error: 'Sign in again.' }); };
  var t12 = function (v) { var m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); if (!m) return v || ''; var h = +m[1]; return ((h % 12) || 12) + (m[2] === '00' ? '' : ':' + m[2]) + (h < 12 ? 'am' : 'pm'); };
  var ph = function (m) { return String(m || '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3'); };
  var med = function (p) { return [p.allergies && 'Allergies: ' + p.allergies, p.medical && 'Medical: ' + p.medical, p.medication && 'Medication: ' + p.medication].filter(Boolean).join(' · '); };
  var $q = function (s) { return S.el ? S.el.querySelector(s) : null; };

  function css() {
    if (document.getElementById('evCss')) return;
    var st = document.createElement('style'); st.id = 'evCss';
    st.textContent = [
      '.ev2{max-width:980px}.ev2 .ev-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:14px}',
      '.ev2 .ev-top h2{margin:0 0 2px}.ev2 .ev-top p{margin:0;color:var(--ink-3);font-size:13.5px}',
      '.ev2 .ev-card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px 18px;margin:0 0 16px}',
      '.ev2 .ev-card h3{margin:0 0 2px;font-size:19px}.ev2 .ev-card .ev-sub{color:var(--ink-3);font-size:13.5px;margin:0 0 12px}',
      '.ev2 .ev-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 14px}',
      '.ev2 .ev-st{border:1px solid var(--line);border-radius:12px;padding:10px 12px}.ev2 .ev-st b{display:block;font-size:24px;line-height:1.1;font-weight:800;font-variant-numeric:tabular-nums}.ev2 .ev-st span{font-size:12.5px;color:var(--ink-3)}',
      '.ev2 .ev-st.here b{color:var(--green)}:root[data-theme="dark"] .ev2 .ev-st.here b{color:var(--ok)}.ev2 .ev-st.due b{color:var(--warn,#b45309)}',
      '.ev2 .ev-med{border:1px solid var(--bad-line,#f1b5ab);background:var(--bad-bg,#fff1ee);border-radius:12px;padding:10px 14px;margin:0 0 14px;font-size:14px}',
      '.ev2 .ev-med h4{margin:0 0 4px;font-size:14px}.ev2 .ev-med div{padding:2px 0}',
      '.ev2 .ev-h{font-size:12.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:14px 0 4px}',
      '.ev2 .ev-p{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}',
      '.ev2 .ev-p .who{flex:1;min-width:0}.ev2 .ev-p .who b{font-weight:700}.ev2 .ev-p .who small{color:var(--ink-3);font-size:12.5px;margin-left:6px}',
      '.ev2 .ev-p .line{font-size:13.5px;color:var(--ink-2);margin-top:2px}.ev2 .ev-p .line a{color:var(--green);font-weight:600;text-decoration:none}',
      '.ev2 .ev-p .mline{font-size:13.5px;color:var(--bad,#b42318);margin-top:2px}.ev2 .ev-p .wline{font-size:13.5px;color:var(--warn,#b45309);margin-top:2px}',
      '.ev2 .tg{display:inline-block;font-size:11.5px;font-weight:700;border-radius:999px;padding:2px 8px;margin-left:6px;vertical-align:1px;background:var(--icon);color:var(--ink-2)}',
      '.ev2 .tg.ok{background:var(--ok-bg,#e7f6ec);color:var(--green)}.ev2 .tg.bad{background:var(--bad-bg,#fff1ee);color:var(--bad,#b42318)}',
      '.ev2 .ev-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;flex:none}',
      '.ev2 .ev-pick{margin:8px 0 0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}',
      '.ev2 .ev-pick input{font:inherit;width:100%;max-width:320px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink)}',
      '.ev2 .btn{padding:8px 14px;font-size:14px;border-radius:10px;cursor:pointer}.ev2 .btn.ghost{background:none;border:1px solid var(--line);color:var(--ink-2);font-weight:600}',
      '.ev2 .ev-set .ev-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.ev2 .ev-f{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink-2)}.ev2 .ev-f input{font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink);max-width:180px}',
      '.ev2 .ev-sw{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line);cursor:pointer}.ev2 .ev-sw input{margin-top:3px;width:18px;height:18px;accent-color:var(--green)}.ev2 .ev-sw b{display:block;font-size:14px}.ev2 .ev-sw small{display:block;color:var(--ink-3);font-size:12.5px}',
      '@media(max-width:700px){.ev2 .ev-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.ev2 .ev-p{flex-wrap:wrap}.ev2 .ev-act{justify-content:flex-start}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function row(e, p) {
    var k = e.key + '|' + p.key, m = med(p), open = S.open === k;
    var st = p.state === 'here' ? '<span class="tg ok">Here since ' + esc(p.in) + '</span>' : p.state === 'gone' ? '<span class="tg">Gone home ' + esc(p.out) + '</span>' : '<span class="tg bad">Not here yet</span>';
    var btn = p.state === 'here' ? '<button class="btn" data-out="' + esc(k) + '">Sign out</button><button class="btn ghost" data-unin="' + esc(k) + '" title="Signed in by mistake">Undo sign-in</button>'
      : p.state === 'gone' ? '<button class="btn ghost" data-unout="' + esc(k) + '">Undo sign-out</button>' : '<button class="btn" data-in="' + esc(k) + '">Sign in</button>';
    var h = '<div class="ev-p"><div class="who"><b>' + esc(p.name) + '</b>' + (p.age ? '<small>' + esc(p.age) + '</small>' : '') + st + (m ? '<span class="tg bad">Medical</span>' : '') + (/^no$/i.test(p.photoOk) ? '<span class="tg">No photos</span>' : '') +
      '<div class="line">' + esc(p.parent || 'Parent') + (p.mobile ? ' · <a href="tel:' + esc(p.mobile) + '">' + esc(ph(p.mobile)) + '</a>' : '') + (p.pickup ? ' · Pick-up: ' + esc(p.pickup) : '') + '</div>' +
      (p.emergency ? '<div class="line">Emergency: ' + esc(p.emergency) + '</div>' : '') + (m ? '<div class="mline">' + esc(m) + '</div>' : '') + (p.notes ? '<div class="line">Notes: ' + esc(p.notes) + '</div>' : '') +
      (p.paid && !/^paid$/i.test(p.paid) ? '<div class="wline">' + esc(p.paid) + '</div>' : '') +
      (p.state !== 'due' ? '<div class="line" style="color:var(--ink-3)">In ' + esc(p.in) + (p.inBy ? ' (' + esc(p.inBy) + ')' : '') + (p.state === 'gone' ? ' · Out ' + esc(p.out) + ', picked up by ' + esc(p.picked) + (p.outBy ? ' (signed out by ' + esc(p.outBy) + ')' : '') : '') + '</div>' : '');
    if (open) { var who = String(p.pickup || '').split(/,|;|\band\b/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 6);
      h += '<div class="ev-pick"><b>Who picked ' + esc(p.name.split(' ')[0]) + ' up?</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' + who.map(function (w) { return '<button class="btn" data-pick="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') + '</div>' +
        (who.length ? '' : '<p style="margin:0 0 8px;color:var(--warn,#b45309);font-size:13.5px">No pick-up people on the booking: check with the parent.</p>') +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input id="evWho" placeholder="Someone else: their name" autocomplete="off"><button class="btn" id="evWhoGo">Sign out</button>' + (S.d && S.d.rules && !S.d.rules.needPickup ? '<button class="btn ghost" id="evNoName">Sign out without a name</button>' : '') + '<button class="btn ghost" id="evWhoX">Cancel</button></div></div>'; }
    return h + '</div><div class="ev-act">' + btn + '</div></div>';
  }

  function draw() {
    if (!S.el) return; var d = S.d;
    var h = '<div class="ev2"><div class="ev-top"><div><h2>Event check-in</h2><p>Today\u2019s holiday camp and Parents\u2019 Night Out. Kids sign in on the check-in tablet by typing their name; sign them out here or on the tablet (Staff, Events today).</p></div>' + (S.d && S.d.canEdit ? '<button class="btn ghost" id="evSet" aria-pressed="' + !!S.set + '">Settings</button> ' : '') + '<button class="btn ghost" id="evRef">Refresh</button></div>';
    if (S.msg) h += '<p class="msg err">' + esc(S.msg) + '</p>';
    if (S.set && d && d.rules) h += setCard(d.rules);
    if (!d) h += '<p class="note">Loading…</p>';
    else if (!(d.events || []).length) h += '<div class="ev-card"><p style="margin:0">No holiday camp or Parents\u2019 Night Out today.</p></div>';
    else d.events.forEach(function (e) {
      var meds = e.people.filter(function (p) { return med(p) && p.state !== 'gone'; }), sec = function (t, st) { var l = e.people.filter(function (p) { return p.state === st; }); return l.length ? '<div class="ev-h">' + t + ' (' + l.length + ')</div>' + l.map(function (p) { return row(e, p); }).join('') : ''; };
      h += '<div class="ev-card"><h3 style="display:flex;gap:10px;align-items:center">' + esc(e.title) + (d.rules && d.rules.selfOut ? '<button class="btn ghost" data-evqr="' + esc(e.key) + '" data-evs="' + esc(e.school) + '" data-evt="' + esc(e.title) + '" style="margin-left:auto;width:auto;padding:6px 12px;font-size:13px">Sign-out QR code</button>' : '') + '</h3><p class="ev-sub">' + esc(e.school) + ' · ' + esc(t12(e.start)) + '–' + esc(t12(e.end)) + '</p>' +
        '<div class="ev-stats"><div class="ev-st here"><b>' + e.here + '</b><span>Here now</span></div><div class="ev-st due"><b>' + e.due + '</b><span>Not here yet</span></div><div class="ev-st"><b>' + e.gone + '</b><span>Gone home</span></div><div class="ev-st"><b>' + e.booked + '</b><span>Booked</span></div></div>' +
        (meds.length ? '<div class="ev-med"><h4>Medical and allergies (' + meds.length + ')</h4>' + meds.map(function (p) { return '<div><b>' + esc(p.name) + '</b>: ' + esc(med(p)) + '</div>'; }).join('') + '</div>' : '') +
        sec('Here now', 'here') + sec('Not here yet', 'due') + sec('Gone home', 'gone') + '</div>';
    });
    S.el.innerHTML = h + '</div>';
    $q('#evRef').onclick = function () { S.open = ''; load(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-evqr]'), function (b) { b.onclick = function () { qrPage(b.dataset.evqr, b.dataset.evs, b.dataset.evt); }; });
    if ($q('#evSet')) $q('#evSet').onclick = function () { S.set = !S.set; S.setMsg = ''; draw(); };
    if ($q('#evSave')) $q('#evSave').onclick = saveSet;
    if ($q('#evSetX')) $q('#evSetX').onclick = function () { S.set = false; draw(); };
    if ($q('#evNoName')) $q('#evNoName').onclick = function () { act('out', S.open, { picked: '' }); };
    var each = function (sel, fn) { Array.prototype.forEach.call(S.el.querySelectorAll(sel), fn); };
    each('[data-in]', function (b) { b.onclick = function () { act('in', b.dataset.in); }; });
    each('[data-unin]', function (b) { b.onclick = function () { if (confirm('Take this sign-in out? (Use this if they were signed in by mistake.)')) act('unin', b.dataset.unin); }; });
    each('[data-unout]', function (b) { b.onclick = function () { act('unout', b.dataset.unout); }; });
    each('[data-out]', function (b) { b.onclick = function () { S.open = b.dataset.out; draw(); var w = $q('#evWho'); if (w) w.scrollIntoView({ block: 'center' }); }; });
    each('[data-pick]', function (b) { b.onclick = function () { act('out', S.open, { picked: b.dataset.pick }); }; });
    if ($q('#evWhoGo')) { $q('#evWhoGo').onclick = function () { var v = $q('#evWho').value.trim(); if (!v) { $q('#evWho').focus(); return; } // 18 Dec 2026 (Mark): someone not on the pick-up list needs a check first
      var P = null; ((S.d && S.d.events) || []).forEach(function (e) { (e.people || []).forEach(function (x) { if (e.key + '|' + x.key === S.open) P = x; }); }); var list = String((P && P.pickup) || '') + ' ' + String((P && P.parent) || ''), on = v.toLowerCase().split(/\s+/).some(function (w) { return w.length > 2 && list.toLowerCase().indexOf(w) > -1; });
      if (!on && (!S.d || !S.d.rules || S.d.rules.pickupCheck) && !window.confirm(v + ' is not on the pick-up list' + (P && P.pickup ? ' (' + P.pickup + ')' : '') + '. Call the parent to check before letting them go. Sign out to ' + v + '?')) return; act('out', S.open, { picked: v }); };
      $q('#evWho').onkeydown = function (e) { if (e.key === 'Enter') $q('#evWhoGo').click(); }; $q('#evWhoX').onclick = function () { S.open = ''; draw(); }; }
  }

  /* 19 Dec 2026 (Tate: "add settings to the page so we can edit this, like can sign into other things"): the event check-in rules.
     Shown to Mark, Tate, management and whoever can set up check-in tablets. Saved for every tablet at once. */
  var hm12 = function (v) { return t12(v); };
  function setCard(r) {
    var tg = function (k, t, sub) { return '<label class="ev-sw"><input type="checkbox" data-r="' + k + '"' + (r[k] ? ' checked' : '') + '><span><b>' + t + '</b><small>' + sub + '</small></span></label>'; };
    var num = function (k, t) { return '<label class="ev-f"><span>' + t + '</span><input type="number" min="0" max="480" step="5" data-r="' + k + '" value="' + esc(r[k]) + '"></label>'; };
    var tm = function (k, t) { return '<label class="ev-f"><span>' + t + '</span><input type="time" step="300" data-r="' + k + '" value="' + esc(r[k]) + '"></label>'; };
    var camp = hm12(r.campStart) + '–' + hm12(r.campEnd), from = function (st) { var m = /^(\d+):(\d+)/.exec(st); if (!m) return ''; var x = +m[1] * 60 + +m[2] - r.opensBefore; x = (x + 1440) % 1440; return hm12(String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0')); };
    return '<div class="ev-card ev-set"><h3>Settings</h3><p class="ev-sub">For every check-in tablet. Right now kids can sign in to holiday camp from ' + esc(from(r.campStart)) + ' (camp runs ' + esc(camp) + ').</p>' +
      '<div class="ev-h">When kids can sign in on the tablet</div><div class="ev-grid">' + num('opensBefore', 'Opens, minutes before it starts') + num('closesAfter', 'Closes, minutes after it ends') + '</div>' +
      '<div class="ev-h">Times</div><div class="ev-grid">' + tm('campStart', 'Holiday camp starts') + tm('campEnd', 'Holiday camp ends') + tm('pnoStart', 'Parents\u2019 Night Out starts (if the event has no time)') + tm('pnoEnd', 'Parents\u2019 Night Out ends (if the event has no time)') + '</div>' +
      '<div class="ev-h">Signing in</div>' +
      tg('camp', 'Holiday camp kids can sign in on the tablet', 'Off: only staff sign them in.') +
      tg('pno', 'Parents\u2019 Night Out kids can sign in on the tablet', 'Off: only staff sign them in.') +
      tg('selfIn', 'Kids sign themselves in', 'Off: the tablet tells them to see a staff member, and staff sign them in with the PIN or here.') +
      tg('alsoClasses', 'They can also sign in to their normal classes', 'A member booked into camp or PNO still sees their own classes when they type their name. Off: only the event shows that day.') +
      tg('anySchool', 'Sign in at any school\u2019s tablet', 'Off: only on the tablets at the school the event is at.') +
      '<div class="ev-h">Going home</div>' +
      tg('needPickup', 'Ask who picked them up', 'Off: staff can sign a child out without a name.') +
      tg('pickupCheck', 'Check the name against the pick-up list', 'Someone not on the booking\u2019s pick-up list needs a second tap, after calling the parent.') +
      tg('selfOut', 'Parents sign their child out on the tablet', 'They type who is picking up and sign. With the pick-up list check on, anyone not on the booking is sent to a staff member.') +
      tg('review', 'Ask for a Google review after signing out', 'Shows a Google review card with a QR code to scan with their phone. Needs the school\u2019s review link below.') +
      '<div class="ev-grid">' + ['Marrickville', 'Sydenham'].map(function (x) { return '<label class="ev-f"><span>Google review link, ' + x + '</span><input type="url" placeholder="https://g.page/r/\u2026/review" data-r="review' + x + '" value="' + esc(r['review' + x] || '') + '"></label>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:14px"><button class="btn" id="evSave">Save</button><button class="btn ghost" id="evSetX">Close</button><span class="ev-sub" style="margin:0" id="evSetM">' + esc(S.setMsg || '') + '</span></div></div>';
  }
  /* 19 Dec 2026 (Tate: "they can sign out on their phone, like a QR code to sign out, for events"): a printable sign-out QR code for one
     event (today's camp day or one PNO); parents scan it at the door and sign their child out on their own phone (site/event/out/). */
  function qrPage(ev, school, title) {
    var url = location.origin + '/event/out/?ev=' + encodeURIComponent(ev) + '&s=' + encodeURIComponent(school);
    var go = function () { var q = window.qrcode(0, 'M'); q.addData(url); q.make(); var w = window.open('', '_blank'); if (!w) { alert('Allow pop-ups to print the QR code.'); return; }
      w.document.write('<!doctype html><title>Sign-out QR code</title><style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:40px 20px;color:#10241b}h1{font-size:44px;margin:0 0 6px}p{font-size:22px;color:#444;margin:0 0 24px}svg{width:min(70vw,420px);height:auto}small{display:block;margin-top:18px;color:#777;font-size:14px}@media print{button{display:none}}</style>' +
        '<h1>Picking up? Sign out here</h1><p>' + esc(title) + ', AMA ' + esc(school) + '</p>' + q.createSvgTag({ cellSize: 8, margin: 2 }) + '<p style="margin-top:20px">Scan with your phone camera, find your child, type who is picking up and sign.</p><small>' + esc(url) + '</small><button onclick="print()" style="margin-top:20px;font-size:18px;padding:10px 22px">Print</button>');
      w.document.close(); };
    if (window.qrcode) go(); else { var sc = document.createElement('script'); sc.src = '/party/qrcode.js'; sc.onload = go; document.head.appendChild(sc); }
  }
  function saveSet() {
    var r = {}; Array.prototype.forEach.call(S.el.querySelectorAll('[data-r]'), function (i) { r[i.dataset.r] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value; });
    var b = $q('#evSave'); b.disabled = true; $q('#evSetM').textContent = 'Saving\u2026';
    A({ op: 'rules', rules: r }).then(function (x) { if (x && x.ok) { S.d.rules = x.rules; S.setMsg = 'Saved. The tablets use it within a minute.'; draw(); load(); } else { b.disabled = false; $q('#evSetM').textContent = (x && x.error) || 'Not saved.'; } },
      function () { b.disabled = false; $q('#evSetM').textContent = 'No internet just now.'; });
  }
  function act(op, k, extra) {
    if (S.busy) return; S.busy = 1; var i = k.indexOf('|');
    A(Object.assign({ op: op, ev: k.slice(0, i), person: k.slice(i + 1) }, extra || {})).then(function (r) { S.busy = 0; S.msg = r && r.ok ? '' : (r && r.error) || 'That didn\u2019t work.'; S.open = ''; load(); },
      function () { S.busy = 0; S.msg = 'No internet just now.'; draw(); });
  }
  function load() {
    return A({}).then(function (r) { if (r && r.ok) { S.d = r; if (S.msg === 'No internet just now.') S.msg = ''; } else S.msg = (r && r.error) || 'That didn\u2019t load.'; if (!S.open) draw(); },
      function () { S.msg = 'No internet just now.'; if (!S.open) draw(); });
  }
  function tick() { clearTimeout(S.t); S.t = setTimeout(function () { if (window.AMA_VIEW !== 'evck' || !S.el || !document.body.contains(S.el)) return; if (document.visibilityState === 'visible' && !S.busy) load(); tick(); }, 30000); }

  window.AMA_EVCK = { open: function (el) { css(); S.el = el; S.open = ''; draw(); load(); tick(); } };
})();
