/* 15 Dec 2026 (Tate): Promotions as its own AMA OS page (was the hub's pop-up, run through hubscreens.js).
   Same server calls (kind 'promo': read by AMA OS, changes through the hub as the signed-in person), same tabs:
   Today & tomorrow (tick in, hand-outs, joined), People, Promotions, Follow-ups, Add/Edit, Texts.
   Book a session opens AMA OS's Book screen filled in from the family (the pop-up's #book/c/ link went nowhere). */
(function () {
  var S = { tab: 'today', d: null, ppl: null, chk: null, edit: null, msg: '', info: {}, wins: null, winsAt: 0, el: null };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var P = function (b) { b.kind = 'promo'; return window.AMAOS_HUBACT ? window.AMAOS_HUBACT(b) : Promise.resolve({ ok: false, error: 'Sign in again.' }); };
  var fmt = function (d) { if (!d) return ''; var x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? String(d) : x.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }); };
  var $q = function (s) { return S.el ? S.el.querySelector(s) : null; };

  function css() {
    if (document.getElementById('prCss')) return;
    var st = document.createElement('style'); st.id = 'prCss';
    st.textContent = '.pr2 .pr-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px}' +
      '.pr2 .pr-card{border:1px solid var(--line,#dfe8e2);border-radius:14px;padding:12px 14px;margin:8px 0;background:var(--card,#fff)}' +
      '.pr2 .pr-card.warn{border-color:var(--warn-line,#e7c35a);background:var(--warn-bg,#fff8e1)}' +
      '.pr2 .pr-h{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline;font-weight:700}' +
      '.pr2 .pr-m{font-size:13px;color:var(--muted,#5a6b62);margin-top:2px}' +
      '.pr2 .pr-pill{display:inline-block;font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px;background:var(--chip,#eef3ef);color:var(--ink,#10241b)}' +
      '.pr2 .pr-pill.y{background:#ffe680;color:#3d3200}.pr2 .pr-pill.g{background:var(--green,#0B6A35);color:#fff}' +
      '.pr2 .pr-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}' +
      '.pr2 .pr-row .btn{width:auto;padding:8px 14px;font-size:14px}.pr2 .btn.on{background:var(--green,#0B6A35);color:#fff}' +
      '.pr2 .btn.ghost{background:transparent;color:inherit;box-shadow:inset 0 0 0 1.5px var(--line,#c9d6ce)}.pr2 .btn.ghost:hover{box-shadow:inset 0 0 0 1.5px var(--ink,#10241b)}' +
      '.pr2 .pr-sch{font-weight:800;margin:16px 0 2px;font-size:13px;letter-spacing:.02em;color:var(--green,#0B6A35)}' +
      '.pr2 .pr-sec{margin:14px 0 4px;font-size:16px}.pr2 .pr-sec small{font-weight:500;color:var(--muted,#5a6b62);font-size:13px;margin-left:6px}' +
      '.pr2 .pr-f label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}.pr2 .pr-f input,.pr2 .pr-f select,.pr2 .pr-f textarea{width:100%;box-sizing:border-box}' +
      '.pr2 .pr-f textarea{min-height:64px}.pr2 .pr-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:640px){.pr2 .pr-2{grid-template-columns:1fr}}' +
      '.pr2 .pr-pre{white-space:pre-wrap;background:var(--chip,#eef3ef);border-radius:10px;padding:10px;font-size:13px;margin-top:6px}' +
      '.pr2 .pr-wins{border-radius:14px;padding:12px 14px;margin:0 0 12px;background:color-mix(in srgb,#ffd200 16%,transparent);border:1px solid color-mix(in srgb,#ffd200 55%,transparent)}' +
      '.pr2 .pr-wins b{font-size:22px}.pr2 .pr-wins-l{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.pr2 .pr-wins-l span{font-size:12px;background:var(--card,#fff);border-radius:999px;padding:4px 10px}' +
      '.prp-b{position:fixed;left:50%;top:22%;transform:translate(-50%,0) scale(.6);opacity:0;z-index:99999;background:#111;color:#fff;border:3px solid #ffd200;border-radius:18px;padding:22px 26px;text-align:center;min-width:260px;max-width:88vw;box-shadow:0 18px 50px rgba(0,0,0,.45);animation:prpPop .45s cubic-bezier(.2,1.4,.4,1) forwards;cursor:pointer}' +
      '@keyframes prpPop{to{transform:translate(-50%,0) scale(1);opacity:1}}.prp-b .t{font-size:32px;font-weight:800;color:#ffd200}.prp-b .n{font-size:21px;font-weight:700;margin-top:4px}.prp-b .s{font-size:13px;opacity:.85;margin-top:8px}' +
      '.prp-c{position:fixed;top:-12px;width:9px;height:14px;z-index:99998;pointer-events:none;border-radius:2px;animation:prpFall linear forwards}@keyframes prpFall{to{transform:translate3d(var(--dx),110vh,0) rotate(var(--r));opacity:.9}}';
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
    if (!S.wins || Date.now() - S.winsAt > 60000) { if (!S.winsLoading) { S.winsLoading = 1; P({ act: 'wins' }).then(function (j) { S.winsLoading = 0; if (j && j.ok && j.wins) { S.wins = j.wins; S.winsAt = Date.now(); var w = $q('#prWins'); if (w) w.innerHTML = winsHtml(); } }, function () { S.winsLoading = 0; }); } if (!S.wins) return ''; }
    var W = S.wins;
    return '<div class="pr-wins"><div class="pr-h"><span><b>' + W.today + '</b> joined today</span><span class="pr-m">' + W.month + ' this month</span></div><div class="pr-wins-l">' +
      (W.list && W.list.length ? W.list.map(function (x) { return '<span>' + esc(x.name) + (x.by ? ' · ' + esc(x.by) : '') + (x.at ? ' · ' + esc(x.at) : '') + '</span>'; }).join('') : '<span>The first join of the day is up for grabs.</span>') + '</div></div>';
  }
  function shell() {
    S.el.innerHTML = '<div class="pr2"><h2 class="sec">Promotions</h2><p class="note" style="margin-top:-4px">Who is coming in on an offer, what to hand out, their sessions and joining.</p>' +
      '<div id="prWins"></div><div class="pr-tabs chips" id="prTabs"></div><div id="prBody"><p class="note">Loading…</p></div></div>';
  }
  function tabs() {
    var t = [['today', 'Today & tomorrow'], ['people', 'People'], ['promos', 'Promotions']];
    if (S.d && S.d.head) t.push(['fu', 'Follow-ups']);
    if (S.d && S.d.can) t.push(['add', S.edit && S.edit.id ? 'Edit' : 'Add a promotion']);
    if (S.d && S.d.head) t.push(['log', 'Texts']);
    $q('#prTabs').innerHTML = t.map(function (x) { return '<button type="button" class="chip" data-prtab="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('');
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
    else if (S.tab === 'add') b.innerHTML = formHtml();
    else if (S.tab === 'log') { b.innerHTML = '<p class="note">Loading…</p>'; P({ act: 'log' }).then(function (j) { if (S.tab === 'log') b.innerHTML = logHtml(j); }); }
  }
  function bookBtn(cid, done) { return '<button type="button" class="btn" data-prbook="' + esc(cid) + '">' + (done ? 'Book next session' : 'Book first session') + '</button>'; }
  function toBookHtml() {
    var L = S.d.toBook || []; if (!L.length) return '';
    return '<h3 class="pr-sec">Paid, nothing booked<small>' + L.length + ' to book in</small></h3>' + L.map(function (x) {
      return '<div class="pr-card warn"><div class="pr-h"><span>' + esc(x.name) + (x.kids && x.kids.length ? ' <span class="pr-m">(' + esc(x.kids.join(', ')) + ')</span>' : '') + '</span><span class="pr-pill y">' + esc(x.promo) + '</span></div>' +
        '<div class="pr-m">' + esc(x.done ? x.label : 'Not started yet') + (x.phone ? ' · <a href="tel:' + esc(x.phone) + '">' + esc(x.phone) + '</a>' : '') + '</div><div class="pr-row">' + bookBtn(x.cid, x.done) + '</div></div>';
    }).join('');
  }
  function dayHtml(list, title, later) {
    list = list || [];
    var h = '<h3 class="pr-sec">' + esc(title) + '<small>' + list.length + ' on a promotion</small></h3>';
    if (!list.length) return h + '<p class="note">Nobody booked on a promotion.</p>';
    var by = {}; list.forEach(function (a) { (by[a.school] = by[a.school] || []).push(a); });
    Object.keys(by).forEach(function (s) {
      h += '<div class="pr-sch">' + esc(s) + '</div>';
      by[s].forEach(function (a) {
        var due = (a.items || []).filter(function (i) { return i.due; }), open = !a.here || due.some(function (i) { return !i.given; });
        var at = ' data-pid="' + esc(a.pid) + '" data-name="' + esc(a.who) + '" data-school="' + esc(a.school) + '"';
        h += '<div class="pr-card' + (open && !later ? ' warn' : '') + '"><div class="pr-h"><span>' + esc(a.time) + (a.time2 ? '–' + esc(a.time2) : '') + ' · ' + esc(a.who) + '</span><span class="pr-pill y">' + esc(a.promo) + '</span></div>' +
          '<div class="pr-m">' + esc(a.prog || '') + (a.collect ? ' · ' + esc(a.collect) : '') + (a.joined ? ' · <b>Joined</b>, membership starts ' + esc(a.joined.start ? fmt(a.joined.start) : 'end of offer') : '') + '</div>' +
          (a.near ? '<div style="margin-top:4px">Talk to them about joining. Membership would start <b>' + esc(a.startText) + '</b>.</div>' : '') +
          (a.notes ? '<div class="pr-m" style="margin-top:4px">' + esc(a.notes) + '</div>' : '') +
          '<div class="pr-row">' + (later ? '' : '<button type="button" class="btn' + (a.here ? ' on' : ' ghost') + '" data-prhere="' + esc(a.cid) + '" data-ev="' + esc(a.ev) + '"' + at + ' data-on="' + (a.here ? 1 : 0) + '">' + (a.here ? '✓ Here' : 'Tick in: here') + '</button>') +
          due.map(function (i) { return later ? '<span class="pr-pill">Have ready: ' + esc(i.item) + (i.given ? ' (given ' + esc(fmt(i.given)) + ')' : '') + '</span>' :
            '<button type="button" class="btn' + (i.given ? ' on' : ' ghost') + '" data-prgive="' + esc(a.cid) + '" data-item="' + esc(i.item) + '"' + at + ' data-on="' + (i.given ? 1 : 0) + '">' + (i.given ? '✓ ' + esc(i.item) + ' given' : 'Give ' + esc(i.item)) + '</button>'; }).join('') +
          (!a.joined && !later ? '<button type="button" class="btn ghost" data-prjoin="' + esc(a.cid) + '" data-name="' + esc(a.who) + '" data-start="' + esc(a.startText) + '">Joined</button>' : '') + '</div></div>';
      });
    });
    return h;
  }
  function promosHtml() {
    var c = S.d.counts || {};
    return (S.d.can ? '<div class="pr-row" style="margin-top:0"><button type="button" class="btn" data-pradd>+ Add a promotion</button></div>' : '') + ((S.d.promos || []).map(function (p) {
      var hand = (p.hand || []).map(function (h) { return h.item + (h.when === 'first' ? ' (first class)' : h.when ? ' (' + h.when + ')' : ''); }).join(', ');
      return '<div class="pr-card"><div class="pr-h"><span>' + esc(p.name) + '</span><span class="pr-pill ' + (p.status === 'Live' ? 'g' : '') + '">' + esc(p.status) + '</span></div>' +
        '<div class="pr-m">' + (p.start ? 'From ' + esc(fmt(p.start)) : '') + (p.end ? ' to ' + esc(fmt(p.end)) : '') + (p.lenText ? ' · ' + esc(p.lenText) + ' each' : '') + ((p.schools || []).length ? ' · ' + esc(p.schools.join(', ')) : '') + (c[p.id] != null ? ' · ' + c[p.id] + ' people' : '') + '</div>' +
        (p.forWho ? '<div style="margin-top:6px"><b>Who for:</b> ' + esc(p.forWho) + '</div>' : '') + (p.included ? '<div><b>Includes:</b> ' + esc(p.included) + '</div>' : '') +
        (hand ? '<div><b>Hand out:</b> ' + esc(hand) + '</div>' : '') + '<div><b>At the desk:</b> ' + esc(p.collect || 'Nothing to collect') + '</div>' +
        (p.notes ? '<div class="pr-m">' + esc(p.notes) + '</div>' : '') +
        (S.d.can ? '<div class="pr-m">GHL tag: ' + esc((p.tags || []).join(', ')) + ' · ' + (p.skip ? 'skips the trial texts and calls' : 'treated as a trial') + (p.briefing ? ' · Staff briefing: ' + esc(p.briefing) : '') + '</div>' : '') +
        '<div class="pr-row">' + (S.d.can ? '<button type="button" class="btn ghost" data-predit="' + esc(p.id) + '">Edit</button>' : '') +
        (S.d.head ? '<button type="button" class="btn ghost" data-prbrief="' + esc(p.id) + '">Staff briefing</button>' : '') + '</div><div data-briefbox="' + esc(p.id) + '"></div></div>';
    }).join('') || '<p class="note">No promotions yet.</p>');
  }
  function infoHtml(x) {
    var i = S.info[x.cid]; if (!i) return '<div class="pr-m" style="margin-top:6px">Loading details…</div>'; if (i.err) return '';
    var bk = function (b) { return fmt(b.d) + ' ' + b.t + (b.school ? ' ' + b.school : '') + (b.cls ? ' (' + b.cls + ')' : ''); };
    return '<div style="margin-top:6px;font-size:14px;line-height:1.6">' +
      (i.kids && i.kids.length ? '<div><b>Student' + (i.kids.length > 1 ? 's' : '') + ':</b> ' + esc(i.kids.join(', ')) + '</div>' : '') +
      '<div><b>Contact:</b> ' + esc(i.first || '') + (i.phone ? ' · <a href="tel:' + esc(i.phone) + '">' + esc(i.phone) + '</a>' : '') + (i.email ? ' · ' + esc(i.email) : '') + '</div>' +
      (i.school ? '<div><b>School:</b> ' + esc(i.school) + '</div>' : '') +
      '<div><b>Next class:</b> ' + (i.next ? esc(bk(i.next)) : '<b style="color:var(--err,#b3261e)">Nothing booked</b>') + '</div>' +
      (i.upcoming && i.upcoming.length > 1 ? '<div class="pr-m">Also booked: ' + esc(i.upcoming.slice(1).map(bk).join('; ')) + '</div>' : '') +
      (i.past && i.past.length ? '<div class="pr-m">Been: ' + i.past.map(function (b) { return esc(fmt(b.d)) + (b.here ? ' ✓' : ' (not ticked in)'); }).join(', ') + '</div>' : '') +
      (i.added ? '<div class="pr-m">Signed up ' + esc(fmt(i.added)) + '</div>' : '') + '</div>';
  }
  function peopleHtml() {
    var L = (S.ppl && S.ppl.people) || [], fu = (S.ppl && S.ppl.fu) || {};
    if (!L.length) return '<p class="note">Nobody on a promotion right now.</p>';
    var h = '', last = '';
    L.forEach(function (x) {
      if (x.promo !== last) { h += '<div class="pr-sch">' + esc(x.promo) + '</div>'; last = x.promo; }
      var st = x.joined ? '<span class="pr-pill g">Joined · starts ' + esc(x.joined.start ? fmt(x.joined.start) : 'end of offer') + '</span>' + (x.joined.efc ? ' <span class="pr-pill g">EFC checked (' + esc(x.joined.efc) + ')</span>' : '')
        : x.finished ? '<span class="pr-pill y">Finished, not joined</span>' : x.near ? '<span class="pr-pill y">Nearly finished</span>' : '';
      h += '<div class="pr-card"><div class="pr-h"><span>' + esc(x.name) + '</span><span>' + st + '</span></div><div class="pr-m">' + esc(x.done ? x.label + ' (' + x.done + ' attended' + (x.first ? ', first ' + fmt(x.first) : '') + ')' : 'Not started yet') +
        ' · Membership would start: <b>' + esc(x.startText || '-') + '</b>' + (fu[x.cid] ? ' · Last call ' + esc(fmt(fu[x.cid].d)) + ': ' + esc(fu[x.cid].outcome) : '') + '</div>' +
        infoHtml(x) + '<div class="pr-row">' + (x.joined || x.finished ? '' : bookBtn(x.cid, x.done)) +
        (x.joined ? (x.joined.efc ? '' : '<button type="button" class="btn" data-prefc="' + esc(x.cid) + '">EFC start date set</button>') : '<button type="button" class="btn ghost" data-prjoin="' + esc(x.cid) + '" data-name="' + esc(x.name) + '" data-start="' + esc(x.startText) + '" data-iso="' + esc(x.start || '') + '">Joined</button>') + '</div></div>';
    });
    return '<p class="note">Sessions count when the front desk ticks them in. Older ones came from past bookings, so check them if a number looks wrong. They can join any time, and their membership starts at the end of the offer.</p>' + h;
  }
  function fuRow(x, why) {
    return '<div class="pr-card"><div class="pr-h"><span>' + esc(x.name || x.who) + '</span><span class="pr-pill">' + esc(x.promo) + '</span></div><div class="pr-m">' + esc(why) + '</div>' +
      '<div class="pr-row"><select data-fuout style="width:auto"><option value="">What happened?</option><option>Booked in</option><option>Will join</option><option>Joined</option><option>Left a message</option><option>No answer</option><option>Not interested</option><option>Wrong number</option></select>' +
      '<input data-funote placeholder="Note (optional)" style="flex:1;min-width:140px;width:auto">' +
      '<button type="button" class="btn" data-pruse="' + esc(x.cid) + '" data-name="' + esc(x.name || x.who) + '" data-why="' + esc(why) + '">Save call</button>' + '<button type="button" class="btn ghost" data-prbook="' + esc(x.cid) + '">Book a session</button></div></div>';
  }
  function fuHtml() {
    var c = S.chk || {}, fu = c.fu || {}, h = '<p class="note">Calls for Bianca or Mady (whoever is working). Anything still open 2 days after it shows up here gets texted to Mark.</p>';
    var last = function (cid) { var f = fu[cid]; return f ? ' Last call ' + fmt(f.d) + ': ' + f.outcome + (f.by ? ' (' + f.by + ')' : '') + '.' : ''; };
    var sec = function (t, L, f) { return '<h3 class="pr-sec">' + t + '<small>' + L.length + '</small></h3>' + (L.map(f).join('') || '<p class="note">None.</p>'); };
    h += sec('Paid, not booked into a class', c.unbooked || [], function (u) { return fuRow(u, 'Paid ' + u.days + ' days ago, no class booked.' + last(u.cid)); });
    h += sec('Finished, not joined', c.finishedNotJoined || [], function (x) { return fuRow(x, x.label + '. Membership would start ' + x.startText + '.' + last(x.cid)); });
    h += sec('Booked but not ticked in, last 14 days', c.notHere || [], function (a) { return fuRow({ cid: a.cid, name: a.who, promo: a.promo }, fmt(a.day) + ' ' + a.time + ' at ' + a.school + '. Did they come? If so, tick them in on that day. If not, rebook.' + last(a.cid)); });
    h += sec('Hand-outs not ticked', c.notGiven || [], function (a) { return '<div class="pr-card"><b>' + esc(a.who) + '</b> (' + esc(a.promo) + ') ' + esc(fmt(a.day)) + ' at ' + esc(a.school) + ': ' + esc((a.items || []).filter(function (i) { return i.due && !i.given; }).map(function (i) { return i.item; }).join(', ')) + '</div>'; });
    return h;
  }
  function handRow(h) { return '<div class="pr-row" data-prhandrow style="margin-top:4px"><input data-hi value="' + esc(h.item || '') + '" placeholder="Item, e.g. Uniform" style="flex:2;width:auto"><select data-hw style="flex:1;width:auto">' +
    [['first', 'At their first class'], ['session 2', 'Session 2'], ['session 3', 'Session 3'], ['week 2', 'Week 2'], ['week 3', 'Week 3'], ['week 4', 'Week 4'], ['last', 'At the end']].map(function (o) { return '<option value="' + o[0] + '"' + (h.when === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'; }
  function formHtml() {
    var p = S.edit || { status: 'Draft', skip: true, schools: (S.d.schools || []).slice(), hand: [], lenText: '' }, hand = p.hand && p.hand.length ? p.hand : [{ item: '', when: 'first' }];
    return '<div class="box pr-f">' + (S.msg ? '<p class="msg err">' + esc(S.msg) + '</p>' : '') +
      '<div class="pr-2"><div><label>Name</label><input id="prName" value="' + esc(p.name || '') + '" placeholder="e.g. Black Friday 2026"></div>' +
      '<div><label>GHL tag(s) that mark people on it (comma separated)</label><input id="prTags" value="' + esc((p.tags || []).join(', ')) + '" placeholder="e.g. bf2026-paid"></div></div>' +
      '<div class="pr-2"><div><label>Sign-ups from</label><input type="date" id="prStart" value="' + esc(p.start || '') + '"></div><div><label>Sign-ups until (blank = still running)</label><input type="date" id="prEnd" value="' + esc(p.end || '') + '"></div></div>' +
      '<div class="pr-2"><div><label>How long each person\'s offer lasts</label><input id="prLen" value="' + esc(p.lenText || '') + '" placeholder="e.g. 4 weeks, or 6 sessions"></div>' +
      '<div><label>Status</label><select id="prStatus">' + ['Draft', 'Live', 'Ended'].map(function (s) { return '<option' + (p.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div></div>' +
      '<label>Schools</label><div class="chips">' + (S.d.schools || []).map(function (s) { return '<label style="display:inline-flex;gap:6px;align-items:center;margin:0 12px 0 0;font-weight:500"><input type="checkbox" data-prsch value="' + esc(s) + '"' + ((p.schools || []).indexOf(s) > -1 ? ' checked' : '') + ' style="width:auto"> ' + esc(s) + '</label>'; }).join('') + '</div>' +
      '<label>Who it is for</label><input id="prFor" value="' + esc(p.forWho || '') + '" placeholder="e.g. New families, kids and adults">' +
      '<label>What is included</label><textarea id="prInc" placeholder="e.g. First month of classes, uniform and belt">' + esc(p.included || '') + '</textarea>' +
      '<label>Things to hand out, and when</label><div id="prHand">' + hand.map(handRow).join('') + '</div><button type="button" class="link" data-praddhand>+ Another item</button>' +
      '<label>What the front desk collects (staff never see dollar amounts)</label><input id="prCol" value="' + esc(p.collect || '') + '" placeholder="e.g. Nothing. Already paid.">' +
      '<label>Notes for staff</label><textarea id="prNotes" placeholder="e.g. Ask their size before class so the right uniform is ready.">' + esc(p.notes || '') + '</textarea>' +
      '<label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="prSkip" style="width:auto"' + (p.skip ? ' checked' : '') + '> They have paid: no trial texts, trial calls or trial counting</label>' +
      '<div class="pr-row" style="margin-top:12px"><button type="button" class="btn" data-prsave>Save</button><button type="button" class="btn ghost" data-prcancel>Cancel</button></div>' +
      '<p class="note" style="margin-top:6px">When a promotion goes Live, Mark checks the staff briefing text before it goes to the team.</p></div>';
  }
  function logHtml(j) {
    var L = (j && j.log) || []; if (!L.length) return '<p class="note">No promotion texts yet.</p>';
    return '<p class="note">' + (S.d.sendOn ? 'Texts are on.' : 'Texts are off until Mark approves the wording. These are previews of what would have gone out.') + '</p>' + L.map(function (x) {
      return '<div class="pr-card"><div class="pr-h"><span>' + esc(x.what) + ' → ' + esc(x.to) + '</span><span class="pr-m">' + esc(x.at) + ' · ' + esc(x.sent) + '</span></div><div class="pr-pre">' + esc(x.text) + '</div></div>'; }).join('');
  }
  function busy(btn, on) { if (btn) btn.disabled = on; }
  function book(cid) { // AMA OS's Book screen, filled in from the family
    var i = S.info[cid], go2 = function (x) { if (window.AMAOS_BOOKFOR) window.AMAOS_BOOKFOR({ first: x.first || '', phone: x.phone || '', email: x.email || '', kid: (x.kids || [])[0] || '', kid2: (x.kids || [])[1] || '', loc: x.school || '' }); };
    if (i && !i.err) return go2(i);
    P({ act: 'pinfo', cids: [cid] }).then(function (k) { var x = k && k.info && k.info[cid]; if (x && !x.err) { S.info[cid] = x; go2(x); } else if (window.AMAOS_BOOKFOR) window.AMAOS_BOOKFOR({}); });
  }
  function click(e) {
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
          '<textarea data-brtext style="width:100%;box-sizing:border-box;min-height:150px;margin-top:6px">' + esc(j.text) + '</textarea>' +
          (S.d.approver ? '<div class="pr-row"><button type="button" class="btn" data-brsend="' + esc(pid) + '">Send to ' + j.to.length + ' staff</button></div>' : '<p class="note">Mark checks and sends this.</p>');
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
    css(); if (S.el !== el) { S.el = el; el.addEventListener('click', click); }
    S.tab = S.tab === 'add' ? 'promos' : S.tab; S.ppl = null; S.chk = null; S.edit = null; S.msg = '';
    shell(); if (S.d) draw(); load();
  } };
})();
