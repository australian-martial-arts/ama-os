/* 29 Dec 2026 (Tate: "i need call things, where i can send them links and easy stuff like holiday camp booking links"): Send a link.
   On the live call card, "On the phone now", Texts and the Ctrl+K family actions. Pick a link and the text opens in that family's
   conversation in Texts, ready to check; nothing goes until the staff member presses Send there. Or copy the link.
   Mark and Tate first (Mark's rule: he sees the exact wording before families do): LINKS_ALL true opens it to everyone with Texts.
   A link with "until" drops off the list after that day. The camp wording is the camp link text Mark approved (camp.ts linkText). */
(function () {
  var LINKS_ALL = false, PREVIEW = ['mark', 'tate'];
  var CALL = ' Any questions, call us on (02) 9569 1943. AMA';
  var LINKS = [
    { k: 'camp', l: 'Holiday camp', s: 'Marrickville, ages 5 to 13, until 27 January', until: '2027-01-27', u: 'https://train.australianmartialarts.com.au/holiday-camp/summer-2027?utm_source=admin-text',
      t: function (hi, u) { return hi + ', here is the link to book AMA Holiday Ninja Camp in Marrickville (9am to 3pm, ages 5 to 13): ' + u + '\n$80 a day, or $70 a day when you book 5 or more days.' + CALL; } },
    { k: 'trial', l: 'Free trial class', s: 'Pick a school and time', u: 'https://train.australianmartialarts.com.au/book',
      t: function (hi, u) { return hi + ', here is the link to book a free trial class at AMA: ' + u + CALL; } },
    { k: 'party', l: 'Birthday party', s: 'See open dates and hold one', u: 'https://ama-os.train-ama.com/party/book/',
      t: function (hi, u) { return hi + ', here is the link to see dates and book a birthday party at AMA: ' + u + CALL; } },
    { k: 'events', l: 'Events calendar', s: 'Every AMA event for 2027', u: 'https://ama-os.train-ama.com/events/',
      t: function (hi, u) { return hi + ', here are all the AMA events coming up: ' + u + CALL; } }
  ];
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); }
  function list() { var d = today(); return LINKS.filter(function (x) { return !x.until || x.until >= d; }); }
  function on() { var m = typeof window.AMAOS_ME === 'function' ? window.AMAOS_ME() : null, f = String((m && m.name) || '').trim().split(/\s+/)[0].toLowerCase(); return !!f && (LINKS_ALL || PREVIEW.indexOf(f) >= 0); }
  /* A first name only when it looks like one (a caller with no name shows as their number, or "Unknown caller") */
  function first(n) { var w = String(n || '').trim().split(/\s+/)[0] || ''; return /^[A-Za-z][A-Za-z'\u2019-]{1,29}$/.test(w) && !/['\u2019]s$/i.test(w) && !/^(unknown|guest|the|mr|mrs|ms|dr|no|new|wireless|caller)$/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : ''; }
  function text(x, name) { var f = first(name); return x.t('Hi' + (f ? ' ' + f : ''), x.u); }
  function css() { if (document.getElementById('lkCss')) return; var st = document.createElement('style'); st.id = 'lkCss'; st.textContent =
    '.lk{position:fixed;inset:0;z-index:10000;background:rgba(10,25,18,.45);display:flex;justify-content:center;align-items:flex-start;padding:10vh 12px 12px}' +
    '.lk-b{background:var(--panel,#fff);color:var(--ink,#111);border-radius:16px;width:100%;max-width:480px;max-height:78vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.3);padding:18px}' +
    '.lk-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.lk-h b{font-size:18px}.lk-h small,.lk-r small{display:block;color:var(--ink-3,#666);font-size:13px;margin-top:2px}' +
    '.lk-x{border:0;background:none;font-size:24px;line-height:1;color:var(--ink-3,#666);cursor:pointer;padding:4px 8px}' +
    '.lk-r{display:flex;align-items:center;gap:8px;padding:12px 0;border-top:1px solid var(--line,#ddd)}.lk-r:first-child{margin-top:12px}.lk-r>div{flex:1;min-width:0}' +
    '.lk-r button{font:inherit;font-size:14px;border:1px solid var(--line,#ddd);background:var(--bg,#fff);color:var(--ink,#111);border-radius:999px;padding:8px 14px;cursor:pointer;white-space:nowrap}.lk-r .p{background:#0B6A35;border-color:#0B6A35;color:#fff}';
    document.head.appendChild(st); }
  /* w: { name, phone, use(text) }. use puts the text in their conversation. */
  function open(w) {
    if (!on()) return; css(); var old = document.getElementById('lkBox'); if (old) old.remove(); var was = document.activeElement;
    var d = document.createElement('div'); d.id = 'lkBox'; d.className = 'lk'; var L = list();
    d.innerHTML = '<div class="lk-b" role="dialog" aria-modal="true" aria-label="Send a link"><div class="lk-h"><div><b>Send a link</b><small>To ' + esc(w.name || w.phone || 'this caller') + '. You check the text before it sends.</small></div><button type="button" class="lk-x" aria-label="Close">&times;</button></div><div>' +
      L.map(function (x, i) { return '<div class="lk-r"><div><b>' + esc(x.l) + '</b><small>' + esc(x.s) + '</small></div><button type="button" data-c="' + i + '" aria-label="Copy the ' + esc(x.l) + ' link">Copy</button><button type="button" class="p" data-t="' + i + '" aria-label="Text the ' + esc(x.l) + ' link">Text it</button></div>'; }).join('') + '</div></div>';
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }
    function shut() { document.removeEventListener('keydown', key, true); d.remove(); try { if (was && was.isConnected) was.focus(); } catch (e) {} }
    document.addEventListener('keydown', key, true);
    d.onclick = function (e) { var b = e.target.closest('button'); if (e.target === d || (b && b.className === 'lk-x')) { shut(); return; } if (!b) return;
      if (b.dataset.t) { var x = L[+b.dataset.t]; shut(); w.use(text(x, w.name)); return; }
      var u = L[+b.dataset.c].u, said = function (ok) { if (ok) { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 2000); } else window.prompt('Copy this link:', u); };
      try { navigator.clipboard.writeText(u).then(function () { said(true); }, function () { said(false); }); } catch (er) { said(false); } };
    document.body.appendChild(d); var f = d.querySelector('.p'); if (f) f.focus();
  }
  window.AMA_LINKS = { on: on, open: open, list: list, text: text };
})();
