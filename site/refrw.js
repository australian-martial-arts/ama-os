/* 12 Dec 2026 (Mark): referral gift card thank-yous, at the top of Referrals. AMA OS texts the member who referred a link to choose the class
   where they'll get their $50 VISA gift card (suggesting their next usual class); the team gets the card ready and taps Presented.
   Mark and Tate first (preview); everyone with Referrals once it's switched on. Talks to amaos-dash kind 'refrw'. */
(function () {
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var D = null, busy = false, openPick = '', picks = {};
  function css() {
    if (document.getElementById('rrCss')) return; var s = document.createElement('style'); s.id = 'rrCss';
    s.textContent = '#rrBox{border:1px solid var(--line);border-radius:14px;background:var(--panel);padding:14px 16px;margin:0 0 16px}#rrBox h3{margin:0 0 2px}' +
      '#rrBox .rr-sub{color:var(--ink-3);font-size:13px;margin:0 0 10px}#rrBox .rr-g{margin:12px 0 4px;font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--ink-3)}' +
      '#rrBox .rr-i{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:6px 0;background:var(--panel-2)}#rrBox .rr-i b{font-size:15px}' +
      '#rrBox .rr-m{color:var(--ink-3);font-size:13px;margin:2px 0 6px}#rrBox .rr-a{display:flex;flex-wrap:wrap;gap:6px}#rrBox .rr-a button{font:inherit;font-size:13px;padding:5px 11px;border-radius:999px;border:1px solid var(--line);background:var(--panel);cursor:pointer;color:var(--ink)}' +
      '#rrBox .rr-a button.go{background:var(--green);border-color:var(--green);color:#fff}#rrBox .rr-stock{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px}#rrBox .rr-stock input{width:70px;font:inherit;padding:4px 8px;border:1px solid var(--line);border-radius:8px}' +
      '#rrBox .rr-opt{display:block;width:100%;text-align:left;margin:4px 0;padding:7px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font:inherit;font-size:14px;cursor:pointer;color:var(--ink)}#rrBox .rr-off{background:var(--warn-bg);border:1px solid var(--warn-line);border-radius:10px;padding:8px 10px;font-size:13px;margin:0 0 8px}';
    document.head.appendChild(s);
  }
  var G = [['booked', 'To present'], ['call', 'To call'], ['check', 'Who referred?'], ['texted', 'Waiting for them to choose'], ['reminded', 'Reminded, waiting'], ['new', 'About to be texted'], ['presented', 'Presented (last 14 days)']];
  function draw() {
    var box = document.getElementById('rrBox'); if (!box || !D) return;
    if (!D.ok) { box.innerHTML = '<h3>Gift card thank-yous</h3><p class="rr-sub">' + esc(D.error || 'Could not load.') + '</p>'; return; }
    var st = (D.stock || []).filter(function (x) { return x.school === D.stockSchool; })[0] || { cards: 0 };
    var h = '<h3>Gift card thank-yous</h3><p class="rr-sub">The member who referred chooses the class where they get their $50 VISA gift card. Cards are kept at ' + esc(D.stockSchool) + '.</p>' +
      (D.owned ? '' : '<div class="rr-off">Preview: the texts are off and the hub still runs referrals until Mark switches this on.</div>') +
      '<div class="rr-stock">Cards at ' + esc(D.stockSchool) + ': <b>' + esc(st.cards) + '</b> <input type="number" min="0" id="rrStock" value="' + esc(st.cards) + '"> <button type="button" class="chip" id="rrStockSave">Update count</button></div>';
    G.forEach(function (g) {
      var L = (D.items || []).filter(function (x) { return x.status === g[0]; }); if (!L.length) return;
      h += '<div class="rr-g">' + g[1] + ' (' + L.length + ')</div>';
      L.forEach(function (x) {
        var b = x.booked, a = [];
        if (x.status === 'booked') { if (!x.ready) a.push(['ready', 'Card ready']); a.push(['presented', 'Presented', 1]); a.push(['pick', 'Change class']); }
        if (['texted', 'reminded', 'call', 'new'].indexOf(x.status) > -1) { a.push(['pick', 'Book a class', 1]); a.push(['nextclass', 'Book next class']); if (x.school === D.stockSchool || (x.members || []).some(function (m) { return m.school === D.stockSchool; })) a.push(['presentnow', 'Present now']); }
        if (x.status === 'check') a.push(['fix', 'Add their mobile', 1]);
        if (x.status !== 'presented') a.push(['close', 'Close']);
        h += '<div class="rr-i"><b>' + esc(x.referrer || 'Not given') + '</b> <span class="rr-m">referred ' + esc(x.students || '') + ' · ' + esc(x.school || '') + '</span>' +
          '<div class="rr-m">' + (b ? 'Presenting: ' + esc(b.label) + (x.ready ? ' · card ready (' + esc(x.readyBy || '') + ')' : ' · card not ready') : x.status === 'presented' ? 'Presented by ' + esc(x.presentedBy || '') : (x.mobile ? esc(x.mobile) : 'No mobile yet') + (x.texted ? ' · texted ' + esc(String(x.texted).slice(0, 10)) : '') + (x.reminded ? ' · reminded ' + esc(String(x.reminded).slice(0, 10)) : '')) + '</div>' +
          (a.length ? '<div class="rr-a">' + a.map(function (q) { return '<button type="button" class="' + (q[2] ? 'go' : '') + '" data-rr="' + esc(q[0]) + '" data-id="' + esc(x.id) + '">' + esc(q[1]) + '</button>'; }).join('') + '</div>' : '') +
          (openPick === x.id ? '<div class="rr-pick">' + (picks[x.id] ? (picks[x.id].length ? picks[x.id].map(function (o) { return '<button type="button" class="rr-opt" data-book="' + esc(o.id) + '" data-id="' + esc(x.id) + '">' + esc(o.label) + (o.suggested ? ' (their next usual class)' : '') + '</button>'; }).join('') : '<p class="rr-m">No usual classes found in EFC in the next 2 weeks.</p>') : '<p class="rr-m">Finding their usual classes...</p>') + '</div>' : '') + '</div>';
      });
    });
    if (!(D.items || []).length) h += '<p class="rr-sub" style="margin-top:10px">Nothing yet. New referrals appear here once this is switched on.</p>';
    box.innerHTML = h;
    var sv = document.getElementById('rrStockSave'); if (sv) sv.onclick = function () { act({ act: 'stock', cards: Number(document.getElementById('rrStock').value) || 0 }); };
    Array.prototype.forEach.call(box.querySelectorAll('[data-rr]'), function (b) { b.onclick = function () {
      var id = b.dataset.id, k = b.dataset.rr;
      if (k === 'pick') { openPick = openPick === id ? '' : id; draw(); if (openPick && !picks[id]) window.AMAOS_HUBACT({ kind: 'refrw', act: 'options', id: id }).then(function (r) { picks[id] = (r && r.options) || []; draw(); }); return; }
      if (k === 'fix') { var m = prompt('Their mobile (the member who referred):'); if (m) act({ act: 'fix', id: id, mobile: m }); return; }
      if (k === 'close') { var n = prompt('Why close it? (optional)'); if (n !== null) act({ act: 'close', id: id, note: n }); return; }
      act({ act: k, id: id });
    }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-book]'), function (b) { b.onclick = function () { openPick = ''; act({ act: 'book', id: b.dataset.id, pick: b.dataset.book }); }; });
  }
  function act(b) { if (busy) return; busy = true; b.kind = 'refrw';
    window.AMAOS_HUBACT(b).then(function (r) { busy = false; if (r && !r.ok) alert(r.error || 'Not saved.'); load(); }).catch(function () { busy = false; alert('Could not reach AMA OS.'); }); }
  function load() { if (!window.AMAOS_HUBACT) return; window.AMAOS_HUBACT({ kind: 'refrw' }).then(function (r) { D = r; draw(); }); }
  function mount() {
    var tab = document.getElementById('tabRef'); if (!tab || tab.hidden) return;
    var me = (window.AMAOS_ME && window.AMAOS_ME().name || '').toLowerCase().split(' ')[0];
    if (!document.getElementById('rrBox')) {
      if (['mark', 'tate'].indexOf(me) < 0 && !(D && D.owned)) return; // preview on Mark's and Tate's logins first
      css(); var box = document.createElement('div'); box.id = 'rrBox'; box.innerHTML = '<h3>Gift card thank-yous</h3><p class="rr-sub">Loading...</p>'; tab.insertBefore(box, tab.firstChild); load();
    }
  }
  setInterval(mount, 700);
})();
