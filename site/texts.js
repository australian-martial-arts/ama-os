/* 15 Dec 2026 (Mark): Texts. Every family text conversation from GHL inside AMA OS, as its own system like Email: the whole history,
   waiting for a reply (read or not), unread, mine, done, search by name, number or words; each conversation as a message thread with
   automatic texts marked; who is handling it and Done; private team notes; replies typed here go out through GHL from AMA's number.
   GHL still owns its automatic texts. Replies from here: Mark and Tate first (his OK opens it to the Email staff). No emoji in texts. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'texts' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var TZ = 'Australia/Sydney', LOC = 'mJHWOMMUzCTf7U6UVESA';
  var S = { el: null, box: 'waiting', q: '', rows: [], counts: {}, sync: {}, canSend: false, open: null, th: null, busy: false, more: true, draft: {} };
  var EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
  function when(v) { var d = new Date(v), now = new Date(); if (isNaN(d)) return ''; var same = d.toLocaleDateString('en-AU', { timeZone: TZ }) === now.toLocaleDateString('en-AU', { timeZone: TZ });
    return same ? d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); }
  function dayLabel(v) { return new Date(v).toLocaleDateString('en-AU', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function clock(v) { return new Date(v).toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }); }
  function phone(p) { var d = String(p || '').replace(/\D/g, ''); if (/^614\d{8}$/.test(d)) d = '0' + d.slice(2); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : String(p || ''); }
  function segs(t) { var uni = /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅå_ÆæßÉÄÖÑÜ§¿äöñüà€]/.test(t), n = t.length, one = uni ? 70 : 160, more = uni ? 67 : 153; return { n: n, uni: uni, parts: n === 0 ? 0 : n <= one ? 1 : Math.ceil(n / more) }; }
  function initials(n) { var p = String(n || '?').trim().split(/\s+/); return esc(((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase()); }
  function css() { if (document.getElementById('txCss')) return; var st = document.createElement('style'); st.id = 'txCss'; st.textContent =
    '.tx{display:grid;grid-template-columns:minmax(260px,360px) 1fr;gap:0;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel);min-height:70vh}' +
    '.tx-l{border-right:1px solid var(--line);display:flex;flex-direction:column;min-width:0}.tx-r{display:flex;flex-direction:column;min-width:0}' +
    '.tx-top{padding:10px;border-bottom:1px solid var(--line);display:grid;gap:8px}.tx-top input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--line);border-radius:999px;background:var(--bg);color:var(--ink);font:inherit}' +
    '.tx-chips{display:flex;gap:6px;flex-wrap:wrap}.tx-chips button{font:inherit;font-size:12.5px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:4px 10px;cursor:pointer}' +
    '.tx-chips button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}.tx-chips b{margin-left:5px}.tx-chips .rd{font-weight:400;opacity:.75;margin-left:5px;font-size:11px}' +
    '.tx-list{overflow:auto;flex:1;max-height:72vh}.tx-row{display:grid;grid-template-columns:36px 1fr auto;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line-2,var(--line));cursor:pointer;align-items:start}' +
    '.tx-row:hover{background:var(--panel-2)}.tx-row.on{background:var(--panel-2);box-shadow:inset 3px 0 0 var(--gold,#c9a227)}.tx-av{width:36px;height:36px;border-radius:50%;background:var(--panel-2);display:grid;place-items:center;font-size:12.5px;font-weight:700;color:var(--ink-2)}' +
    '.tx-nm{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tx-row.un .tx-nm{font-weight:800}.tx-sn{color:var(--ink-2);font-size:13px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
    '.tx-tm{font-size:12px;color:var(--ink-3);white-space:nowrap;text-align:right}.tx-need{display:inline-block;margin-top:4px;font-size:11px;font-weight:700;background:#fff3c4;color:#7a5600;border:1px solid #f0dc8a;border-radius:999px;padding:0 7px}' +
    '.tx-dot{display:inline-block;min-width:8px;height:8px;border-radius:999px;background:#1a73e8;margin-top:6px}html[data-theme=dark] .tx-need{background:rgba(255,210,0,.12);color:#f3d36b;border-color:rgba(255,210,0,.35)}' +
    '.tx-hd{padding:10px 14px;border-bottom:1px solid var(--line);display:flex;gap:10px;align-items:center;flex-wrap:wrap}.tx-hd h3{margin:0;font-size:16px}.tx-hd .sub{color:var(--ink-3);font-size:12.5px}' +
    '.tx-hd .sp{flex:1}.tx-btn{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:8px;padding:5px 10px;cursor:pointer;text-decoration:none}' +
    '.tx-msgs{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:6px;max-height:58vh;background:var(--bg)}.tx-day{align-self:center;font-size:11.5px;color:var(--ink-3);margin:10px 0 4px}' +
    '.tx-b{max-width:78%;padding:8px 11px;border-radius:16px;white-space:pre-wrap;word-wrap:break-word;font-size:14px;line-height:1.35}.tx-b.in{align-self:flex-start;background:var(--panel-2);color:var(--ink);border-bottom-left-radius:5px}' +
    '.tx-b.out{align-self:flex-end;background:#1f4f8a;color:#fff;border-bottom-right-radius:5px}.tx-b.out.auto{background:#5e6b7a}.tx-meta{font-size:11px;opacity:.75;margin-top:3px}.tx-b.in .tx-meta{color:var(--ink-3)}' +
    '.tx-note{align-self:stretch;background:#fff8dc;color:#5a4500;border:1px dashed #e0c96a;border-radius:10px;padding:7px 10px;font-size:13px}html[data-theme=dark] .tx-note{background:rgba(255,210,0,.08);color:#f3d36b}' +
    '.tx-cmp{border-top:1px solid var(--line);padding:10px;display:grid;gap:6px}.tx-cmp textarea{width:100%;box-sizing:border-box;min-height:70px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;font:inherit;background:var(--bg);color:var(--ink);resize:vertical}' +
    '.tx-cmp .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.tx-cmp .cnt{font-size:12px;color:var(--ink-3)}.tx-cmp .cnt.bad{color:var(--err,#b3261e);font-weight:600}' +
    '.tx-send{font:inherit;font-weight:700;background:var(--ink);color:var(--bg);border:0;border-radius:8px;padding:7px 14px;cursor:pointer}.tx-send[disabled]{opacity:.5;cursor:default}' +
    '.tx-empty{padding:30px;color:var(--ink-3);text-align:center}.tx-sync{font-size:11.5px;color:var(--ink-3);padding:6px 12px;border-top:1px solid var(--line)}' +
    '@media(max-width:760px){.tx{grid-template-columns:1fr}.tx.op .tx-l{display:none}.tx:not(.op) .tx-r{display:none}.tx-msgs{max-height:60vh}}';
    document.head.appendChild(st); }

  function draw() {
    css(); var C = S.counts || {}, el = S.el; if (!el) return;
    var chip = function (k, l, n, extra) { return '<button type="button" data-box="' + k + '" aria-pressed="' + (!S.q && S.box === k) + '">' + l + (n != null ? '<b>' + n + '</b>' : '') + (extra || '') + '</button>'; };
    var left = '<div class="tx-l"><div class="tx-top"><input id="txQ" type="search" placeholder="Search texts: name, mobile or words" value="' + esc(S.q) + '">' +
      '<div class="tx-chips">' + chip('waiting', 'Waiting for a reply', C.waiting, C.waiting ? '<span class="rd">' + (C.waiting_read || 0) + ' already read</span>' : '') + chip('unread', 'Unread', C.unread) + chip('mine', 'Mine', C.mine) + chip('all', 'All') + chip('done', 'Done') + '</div></div>' +
      '<div class="tx-list" id="txList">' + (S.rows.length ? S.rows.map(row).join('') + (S.more ? '<div class="tx-empty"><button type="button" class="tx-btn" id="txMore">Show more</button></div>' : '') : '<div class="tx-empty">' + (S.busy ? 'Loading…' : S.q ? 'No texts match.' : S.box === 'waiting' ? 'Nothing waiting for a reply.' : 'No conversations here yet.') + '</div>') + '</div>' +
      '<div class="tx-sync">' + syncLine() + '</div></div>';
    el.innerHTML = '<div class="tx' + (S.open ? ' op' : '') + '">' + left + '<div class="tx-r" id="txR">' + (S.open ? thread() : '<div class="tx-empty">Pick a conversation.</div>') + '</div></div>';
    wire();
    if (S.open) { var m = el.querySelector('#txMsgs'); if (m) m.scrollTop = m.scrollHeight; }
  }
  function syncLine() { var y = S.sync || {}; var t = (S.counts && S.counts.total) || 0;
    return t + ' conversations with texts' + (y.histDone ? '' : ' · importing the full history from GHL (' + (y.histConvs || 0) + ' conversations so far' + (y.left ? ', ' + y.left + ' to read' : '') + ')') + ' · new texts every 2 minutes'; }
  function row(r) {
    var need = r.last_in && r.status !== 'done', un = Number(r.unread) > 0;
    return '<div class="tx-row' + (S.open === r.id ? ' on' : '') + (un ? ' un' : '') + '" data-id="' + esc(r.id) + '"><div class="tx-av">' + initials(r.name || r.phone) + '</div>' +
      '<div style="min-width:0"><div class="tx-nm">' + esc(r.name || phone(r.phone) || 'Unknown') + '</div><div class="tx-sn">' + (r.last_in ? '' : (r.last_auto ? 'Automatic: ' : 'AMA: ')) + esc(r.last_body) + '</div>' +
      (need ? '<span class="tx-need" title="The last text is theirs: still needs our reply">Reply needed</span>' : '') + (r.handler && r.status !== 'done' ? ' <span class="tx-tm">' + esc(String(r.handler).split(' ')[0]) + ' has it</span>' : '') + (r.status === 'done' ? ' <span class="tx-tm">Done</span>' : '') + '</div>' +
      '<div class="tx-tm">' + when(r.last_at) + (un ? '<br><span class="tx-dot" title="Unread in GHL"></span>' : '') + '</div></div>';
  }
  function thread() {
    var t = S.th && S.th.thread; if (!t) return '<div class="tx-empty">Loading…</div>';
    var me = (window.AMAOS_ME_NAME || '').split(' ')[0];
    var items = (S.th.msgs || []).map(function (m) { return { k: 'm', at: m.at, m: m }; }).concat((S.th.notes || []).map(function (n) { return { k: 'n', at: n.at, n: n }; })).sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
    var last = '', body = items.map(function (x) { var d = dayLabel(x.at), h = d !== last ? '<div class="tx-day">' + esc(d) + '</div>' : ''; last = d;
      if (x.k === 'n') return h + '<div class="tx-note"><b>Team note</b> · ' + esc(x.n.by_name) + ' · ' + clock(x.at) + '<br>' + esc(x.n.text) + '</div>';
      var m = x.m, cls = m.dir === 'in' ? 'in' : 'out' + (m.auto ? ' auto' : ''), who = m.dir === 'in' ? '' : (m.auto ? (/bulk|campaign/i.test(m.source) ? 'Bulk text' : /workflow|automation|trigger/i.test(m.source) ? 'Automatic (GHL workflow)' + (m.by_name ? ' · ' + esc(m.by_name) : '') : 'Automatic (AMA system)') : esc(m.by_name || 'AMA'));
      var files = Array.isArray(m.files) ? m.files.map(function (u) { return '<br><a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:inherit">Picture or file</a>'; }).join('') : '';
      return h + '<div class="tx-b ' + cls + '">' + esc(m.body) + files + '<div class="tx-meta">' + clock(m.at) + (who ? ' · ' + who : '') + (m.status && /fail|undeliver/i.test(m.status) ? ' · not delivered' : '') + '</div></div>'; }).join('');
    var mine = t.handler && String(t.handler).split(' ')[0].toLowerCase() === me.toLowerCase();
    var hd = '<div class="tx-hd"><button type="button" class="tx-btn" id="txBack" title="Back">Back</button><div><h3>' + esc(t.name || phone(t.phone)) + '</h3><div class="sub">' + esc(phone(t.phone)) + ' · ' + (t.n || 0) + ' texts' + (t.handler ? ' · ' + esc(t.handler) + ' has it' : '') + '</div></div><span class="sp"></span>' +
      '<button type="button" class="tx-btn" data-op="' + (mine ? 'drop' : 'take') + '">' + (mine ? 'Let go' : "I'll handle it") + '</button>' +
      '<button type="button" class="tx-btn" data-op="' + (t.status === 'done' ? 'undone' : 'done') + '">' + (t.status === 'done' ? 'Not done' : 'Done') + '</button>' +
      '<a class="tx-btn" href="https://app.gohighlevel.com/v2/location/' + LOC + '/conversations/conversations/' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Open in GHL</a></div>';
    var d = S.draft[t.id] || '', sg = segs(d), bad = EMOJI.test(d);
    var cmp = '<div class="tx-cmp">' + (S.canSend ? '<textarea id="txText" placeholder="Text ' + esc(String(t.name || '').split(' ')[0] || 'them') + '…">' + esc(d) + '</textarea>' : '<div class="note">Replying from AMA OS is being checked by Mark first. Reply in GHL for now (Open in GHL above), or add a team note.</div>') +
      '<div class="bar">' + (S.canSend ? '<button type="button" class="tx-send" id="txSend"' + (!d.trim() || bad ? ' disabled' : '') + '>Send text</button><span class="cnt' + (bad || sg.parts > 3 ? ' bad' : '') + '" id="txCnt">' + cnt(d) + '</span>' : '') +
      '<span class="sp" style="flex:1"></span><button type="button" class="tx-btn" id="txNote">Add team note</button></div></div>';
    return hd + '<div class="tx-msgs" id="txMsgs">' + (body || '<div class="tx-empty">No texts yet.</div>') + '</div>' + cmp;
  }
  function cnt(d) { var sg = segs(d); if (EMOJI.test(d)) return 'No emoji in texts (they make each text cost much more)'; return sg.n ? sg.n + ' characters · ' + sg.parts + ' text' + (sg.parts === 1 ? '' : 's') + (sg.uni ? ' (special characters make texts shorter)' : '') : ''; }

  function wire() {
    var el = S.el, q = el.querySelector('#txQ'), tmr;
    if (q) q.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { S.q = q.value.trim(); load(); }, 350); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; S.q = ''; load(); }; });
    Array.prototype.forEach.call(el.querySelectorAll('.tx-row'), function (r) { r.onclick = function () { openThread(r.dataset.id); }; });
    var mo = el.querySelector('#txMore'); if (mo) mo.onclick = function () { load(true); };
    var bk = el.querySelector('#txBack'); if (bk) bk.onclick = function () { S.open = null; S.th = null; draw(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-op]'), function (b) { b.onclick = function () { var op = b.dataset.op; b.disabled = true;
      API({ op: op, id: S.open }).then(function () { return refresh(); }); }; });
    var tx = el.querySelector('#txText'), sd = el.querySelector('#txSend'), cn = el.querySelector('#txCnt');
    if (tx) tx.oninput = function () { S.draft[S.open] = tx.value; if (cn) { cn.textContent = cnt(tx.value); cn.className = 'cnt' + (EMOJI.test(tx.value) || segs(tx.value).parts > 3 ? ' bad' : ''); } if (sd) sd.disabled = !tx.value.trim() || EMOJI.test(tx.value); };
    if (sd) sd.onclick = function () { var v = (tx.value || '').trim(); if (!v) return; var t = S.th.thread;
      if (!window.confirm('Send this text to ' + (t.name || phone(t.phone)) + ' (' + phone(t.phone) + ') from AMA\'s number?\n\n' + v)) return;
      sd.disabled = true; sd.textContent = 'Sending…';
      API({ op: 'send', id: S.open, text: v }).then(function (j) { if (!j || !j.ok) { sd.disabled = false; sd.textContent = 'Send text'; window.alert((j && j.error) || 'Not sent.'); return; } S.draft[S.open] = ''; refresh(); }); };
    var nb = el.querySelector('#txNote'); if (nb) nb.onclick = function () { var v = window.prompt('Team note (only AMA staff see this):'); if (!v || !v.trim()) return; API({ op: 'note', id: S.open, text: v.trim() }).then(function () { refresh(); }); };
  }
  function load(more) {
    S.busy = true; if (!more) { S.rows = []; S.more = true; } draw();
    return API({ op: 'list', box: S.box, q: S.q, offset: more ? S.rows.length : 0, limit: 50 }).then(function (j) { S.busy = false; if (!j || !j.ok) { S.el.innerHTML = '<p class="note">' + esc((j && j.error) || 'Texts could not load.') + '</p>'; return; }
      S.rows = more ? S.rows.concat(j.rows || []) : (j.rows || []); S.more = (j.rows || []).length === 50; S.counts = j.counts || {}; S.sync = j.sync || {}; S.canSend = !!j.canSend; draw(); });
  }
  function openThread(id) { S.open = id; S.th = null; draw();
    API({ op: 'thread', id: id }).then(function (j) { if (S.open !== id) return; S.th = j && j.ok ? j : { thread: { id: id, name: 'Could not load' }, msgs: [] }; S.canSend = !!(j && j.canSend); draw(); }); }
  function refresh() { var id = S.open; return Promise.all([API({ op: 'list', box: S.box, q: S.q, limit: Math.max(50, S.rows.length) }), id ? API({ op: 'thread', id: id }) : null]).then(function (r) {
    if (r[0] && r[0].ok) { S.rows = r[0].rows || []; S.counts = r[0].counts || {}; S.sync = r[0].sync || {}; }
    if (id && r[1] && r[1].ok && S.open === id) S.th = r[1]; draw(); }); }
  var poll = null;
  window.AMA_TEXTS = { open: function (el) { S.el = el; load(); clearInterval(poll); poll = setInterval(function () { if (S.el && S.el.isConnected && !S.el.closest('[hidden]') && !document.hidden) { var a = document.activeElement; if (!(a && a.id === 'txText')) refresh(); } }, 60000); } };
  var t0 = document.getElementById('tabTexts'); if (t0 && !t0.hidden) window.AMA_TEXTS.open(t0);
})();
