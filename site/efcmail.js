/* 19 Dec 2026 (Tate: "I need a way for the EFC inbox to show up in our email thing and we can send all that"): each school's EFC inbox
   (Messages in EFC) in AMA OS: conversations from every school or one, unread only, the messages, and a reply from the school's EFC
   email address (or its SMS number for a text conversation). Reading here doesn't mark anything read in EFC. Nothing sends by itself.
   Preview: Mark and Tate first. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'efcmail' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var TZ = 'Australia/Sydney', SCH = ['Marrickville', 'Concord', 'Sydenham', 'Auburn', 'Sylvania'];
  var S = { el: null, school: localStorage.getItem('amaosEfcmSch') || '', unread: false, items: [], errors: [], next: '', busy: false, open: null, th: null, sum: {}, draft: {}, sending: false, msg: '' };
  var $ = function (q) { return S.el ? S.el.querySelector(q) : null; };
  function when(iso) { var d = new Date(iso); if (isNaN(d)) return ''; var now = new Date();
    return d.toDateString() === now.toDateString() ? d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short' }); }
  function longWhen(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  var CH = { email: 'Email', sms: 'Text', phoneCall: 'Call', faceToFace: 'Meeting', print: 'Letter' };

  function css() {
    if (document.getElementById('efcmCss')) return; var st = document.createElement('style'); st.id = 'efcmCss';
    st.textContent = [
      '.efm{max-width:1200px}', '.efm-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px}',
      '.efm-top h2{margin:0}.efm-top p{margin:2px 0 0;color:var(--ink-3);font-size:13px}',
      '.efm-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 12px}',
      '.efm-c{border:1px solid var(--line);background:var(--panel);color:var(--ink-2);border-radius:999px;padding:6px 12px;font-weight:700;font-size:13.5px;cursor:pointer}',
      '.efm-c[aria-pressed="true"]{background:var(--green);border-color:var(--green);color:#fff}.efm-c i{font-style:normal;margin-left:6px;background:var(--err);color:#fff;border-radius:9px;padding:0 6px;font-size:11.5px}',
      '.efm-c[aria-pressed="true"] i{background:#fff;color:var(--green)}',
      '.efm-g{display:grid;grid-template-columns:minmax(280px,380px) 1fr;gap:12px;align-items:start}',
      '.efm-l{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden}',
      '.efm-r{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:none;padding:10px 12px;cursor:pointer;color:var(--ink)}',
      '.efm-r:first-child{border-top:0}.efm-r:hover{background:var(--panel-2)}.efm-r.on{background:color-mix(in srgb,var(--green) 10%,transparent)}',
      '.efm-r .nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.efm-r.un .nm{font-weight:800}',
      '.efm-r .tm{font-size:12px;color:var(--ink-3);white-space:nowrap}.efm-r .sb{grid-column:2/4;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-2)}',
      '.efm-r .pv{grid-column:2/4;font-size:12.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.efm-r .dot{grid-row:1/4;width:8px;height:8px;border-radius:50%;margin-top:7px;background:transparent}.efm-r.un .dot{background:var(--green)}',
      '.efm-tag{display:inline-block;font-size:10.5px;font-weight:800;border-radius:6px;padding:0 5px;margin-right:5px;background:var(--panel-2);color:var(--ink-3);vertical-align:1px}',
      '.efm-t{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;min-height:200px}',
      '.efm-t h3{margin:0 0 2px;font-size:18px}.efm-t .sub{color:var(--ink-3);font-size:13px;margin:0 0 12px}',
      '.efm-m{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 10px}.efm-m.out{background:color-mix(in srgb,var(--green) 6%,transparent);margin-left:40px}.efm-m.in{margin-right:40px}',
      '.efm-m .hd{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--ink-3);margin:0 0 6px}.efm-m .hd b{color:var(--ink)}',
      '.efm-m iframe{width:100%;border:0;min-height:60px;background:#fff;border-radius:8px}.efm-m .tx{white-space:pre-wrap;font-size:14.5px;line-height:1.45}',
      '.efm-m .fl a{display:inline-block;margin:6px 8px 0 0;font-size:13px;color:var(--green);font-weight:600}',
      '.efm-rp{border-top:1px solid var(--line);margin-top:12px;padding-top:12px}.efm-rp label{display:block;font-size:12.5px;font-weight:700;color:var(--ink-3);margin:0 0 4px}',
      '.efm-rp input,.efm-rp textarea{width:100%;box-sizing:border-box;border:1px solid var(--line-2);border-radius:10px;padding:9px 11px;font:inherit;font-size:14.5px;background:var(--panel);color:var(--ink)}',
      '.efm-rp textarea{min-height:130px;resize:vertical}.efm-rp .row{display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap}',
      '.efm-rp .go{background:var(--green);color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:800;font-size:14.5px;cursor:pointer}.efm-rp .go:disabled{opacity:.5}',
      '.efm-note{color:var(--ink-3);font-size:12.5px}.efm-err{color:var(--err);font-size:13px;font-weight:600}.efm-ok{color:var(--green);font-size:13px;font-weight:700}',
      '.efm-more{display:block;width:100%;border:0;border-top:1px solid var(--line);background:none;padding:10px;color:var(--green);font-weight:700;cursor:pointer}',
      '.efm-back{display:none}',
      '@media (max-width:820px){.efm-g{grid-template-columns:1fr}.efm.op .efm-l,.efm.op .efm-bar{display:none}.efm:not(.op) .efm-t{display:none}.efm-back{display:inline-block;margin:0 0 8px;border:1px solid var(--line);background:var(--panel);border-radius:9px;padding:6px 12px;font-weight:700;cursor:pointer}.efm-m.out{margin-left:14px}.efm-m.in{margin-right:14px}}'
    ].join('\n'); document.head.appendChild(st);
  }

  function draw() {
    if (!S.el) return; css();
    var total = 0; SCH.forEach(function (k) { total += (S.sum[k] && S.sum[k].unread) || 0; });
    var chip = function (k, l) { var u = k ? (S.sum[k] && S.sum[k].unread) || 0 : total; return '<button type="button" class="efm-c" data-sch="' + esc(k) + '" aria-pressed="' + (S.school === k) + '">' + esc(l) + (u ? '<i>' + u + '</i>' : '') + '</button>'; };
    var h = '<div class="efm' + (S.open ? ' op' : '') + '"><div class="efm-top"><div><h2>EFC inbox</h2><p>Messages from EFC for each school. Replies go from the school\u2019s EFC email (or its text number) and show in EFC. Reading here doesn\u2019t mark anything read in EFC.</p></div>' +
      '<button type="button" class="efm-c" id="efmRef">Refresh</button></div>' +
      '<div class="efm-bar">' + chip('', 'All schools') + SCH.map(function (k) { return chip(k, k); }).join('') + '<span style="flex:1"></span><button type="button" class="efm-c" id="efmUn" aria-pressed="' + S.unread + '">Unread only</button></div>' +
      (S.errors.length ? '<p class="efm-err">' + S.errors.map(function (e) { return esc(e.school) + ': ' + esc(e.error); }).join('<br>') + '</p>' : '') +
      '<div class="efm-g"><div class="efm-l">' + listHtml() + '</div><div class="efm-t">' + threadHtml() + '</div></div></div>';
    S.el.innerHTML = h; wire();
  }
  function listHtml() {
    if (S.busy && !S.items.length) return '<p class="efm-note" style="padding:14px">Loading EFC messages\u2026</p>';
    if (!S.items.length) return '<p class="efm-note" style="padding:14px">' + (S.unread ? 'Nothing unread.' : 'No messages.') + '</p>';
    return S.items.map(function (c) { var k = c.school + '|' + c.id;
      return '<button type="button" class="efm-r' + (c.unread ? ' un' : '') + (S.open === k ? ' on' : '') + '" data-open="' + esc(k) + '"><span class="dot"></span><span class="nm">' + esc(c.name || c.address || 'Unknown') + '</span><span class="tm">' + esc(when(c.at)) + '</span>' +
        '<span class="sb"><span class="efm-tag">' + esc(CH[c.channel] || c.channel) + '</span>' + (S.school ? '' : '<span class="efm-tag">' + esc(c.school) + '</span>') + esc(c.subject || '') + (c.n > 1 ? ' (' + c.n + ')' : '') + '</span><span class="pv">' + esc(c.preview) + '</span></button>'; }).join('') +
      (S.next ? '<button type="button" class="efm-more" id="efmMore">' + (S.busy ? 'Loading\u2026' : 'Older') + '</button>' : '');
  }
  function cur() { var p = (S.open || '').split('|'); return S.items.filter(function (c) { return c.school === p[0] && c.id === p[1]; })[0] || null; }
  function threadHtml() {
    if (!S.open) return '<p class="efm-note">Pick a conversation.</p>';
    var c = cur() || {}, t = S.th;
    var h = '<button type="button" class="efm-back" id="efmBack">\u2190 Back</button><h3>' + esc(c.name || c.address || 'Conversation') + '</h3><p class="sub">' + esc([CH[c.channel] || c.channel, c.address, c.school].filter(Boolean).join(' \u00b7 ')) + '</p>';
    if (!t) return h + '<p class="efm-note">Loading\u2026</p>';
    if (!t.ok) return h + '<p class="efm-err">' + esc(t.error || 'Couldn\u2019t load it.') + '</p>';
    h += t.messages.map(function (m, i) { var out = m.dir !== 'inbound' && m.dir !== 'received' && m.status !== 'received';
      return '<div class="efm-m ' + (out ? 'out' : 'in') + '"><div class="hd"><span><b>' + esc((m.from && (m.from.name || m.from.address)) || (out ? c.school : '')) + '</b>' + (m.subject ? ' \u00b7 ' + esc(m.subject) : '') + '</span><span>' + esc(longWhen(m.at)) + (m.status === 'pending' ? ' \u00b7 sending' : '') + '</span></div>' +
        (m.channel === 'email' || /<[a-z][\s\S]*>/i.test(m.body) ? '<iframe sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" data-mi="' + i + '" title="Message"></iframe>' : '<div class="tx">' + esc(m.body) + '</div>') +
        (m.files.length ? '<div class="fl">' + m.files.map(function (f) { return f.url ? '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name || 'Attachment') + '</a>' : '<span class="efm-note">' + esc(f.name) + '</span>'; }).join('') + '</div>' : '') + '</div>'; }).join('');
    if (c.channel === 'email' || c.channel === 'sms') {
      var d = S.draft[S.open] || {}, sms = c.channel === 'sms', last = t.messages.filter(function (m) { return m.subject; }).slice(-1)[0];
      var subj = d.subject != null ? d.subject : (last && last.subject ? (/^re:/i.test(last.subject) ? last.subject : 'Re: ' + last.subject) : '');
      h += '<div class="efm-rp"><label>Reply ' + (sms ? 'by text to ' : 'by email to ') + esc(c.address || '') + ' (from ' + esc(c.school) + '\u2019s EFC)</label>' +
        (sms ? '' : '<input id="efmSub" placeholder="Subject" value="' + esc(subj) + '" style="margin-bottom:8px">') +
        '<textarea id="efmBody" placeholder="' + (sms ? 'Your text (no emoji)' : 'Your reply') + '">' + esc(d.body || '') + '</textarea>' +
        '<div class="row"><button type="button" class="go" id="efmSend"' + (S.sending ? ' disabled' : '') + '>' + (S.sending ? 'Sending\u2026' : 'Send') + '</button>' +
        (sms ? '<span class="efm-note" id="efmLen"></span>' : '') + (S.msg ? '<span class="' + (/^Sent/.test(S.msg) ? 'efm-ok' : 'efm-err') + '">' + esc(S.msg) + '</span>' : '') + '</div></div>';
    } else h += '<p class="efm-note">This is a logged ' + esc((CH[c.channel] || c.channel).toLowerCase()) + ', so there\u2019s nothing to reply to.</p>';
    return h;
  }
  function wire() {
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-sch]'), function (b) { b.onclick = function () { S.school = b.dataset.sch; localStorage.setItem('amaosEfcmSch', S.school); S.open = null; S.th = null; load(); }; });
    var un = $('#efmUn'); if (un) un.onclick = function () { S.unread = !S.unread; S.open = null; S.th = null; load(); };
    var rf = $('#efmRef'); if (rf) rf.onclick = function () { load(); summary(); };
    var mo = $('#efmMore'); if (mo) mo.onclick = function () { load(true); };
    var bk = $('#efmBack'); if (bk) bk.onclick = function () { S.open = null; S.th = null; draw(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-open]'), function (b) { b.onclick = function () { openConv(b.dataset.open); }; });
    if (S.th && S.th.ok) Array.prototype.forEach.call(S.el.querySelectorAll('iframe[data-mi]'), function (f) { var m = S.th.messages[+f.dataset.mi];
      f.srcdoc = '<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{font:14.5px/1.45 system-ui,sans-serif;margin:8px;color:#1b1b1b;word-wrap:break-word}img{max-width:100%;height:auto}</style>' + m.body;
      f.onload = function () { try { f.style.height = Math.min(1600, f.contentDocument.body.scrollHeight + 20) + 'px'; } catch (e) { f.style.height = '300px'; } }; });
    var sb = $('#efmSub'), bd = $('#efmBody'), keep = function () { S.draft[S.open] = { subject: sb ? sb.value : undefined, body: bd ? bd.value : '' }; var l = $('#efmLen'); if (l && bd) l.textContent = bd.value.length + ' characters'; };
    if (sb) sb.oninput = keep; if (bd) { bd.oninput = keep; keep(); }
    var go = $('#efmSend'); if (go) go.onclick = send;
  }
  function summary() { API({ op: 'summary' }).then(function (r) { if (r && r.ok) { S.sum = {}; (r.schools || []).forEach(function (x) { S.sum[x.school] = x; }); if (!S.open || window.innerWidth > 820) draw(); } }).catch(function () {}); }
  function load(more) {
    S.busy = true; if (!more) { S.items = []; S.next = ''; } draw();
    API({ op: 'list', school: S.school, unread: S.unread, cursor: more ? S.next : '' }).then(function (r) {
      S.busy = false; if (!r || !r.ok) { S.errors = [{ school: 'EFC', error: (r && r.error) || 'Couldn\u2019t load.' }]; draw(); return; }
      S.items = (more ? S.items : []).concat(r.items || []); S.next = r.next || ''; S.errors = r.errors || []; draw();
    }).catch(function () { S.busy = false; S.errors = [{ school: 'AMA OS', error: 'Couldn\u2019t reach AMA OS. Please try again.' }]; draw(); });
  }
  function openConv(k) { S.open = k; S.th = null; S.msg = ''; draw(); var p = k.split('|');
    API({ op: 'thread', school: p[0], id: p[1] }).then(function (r) { if (S.open !== k) return; S.th = r || { ok: false }; draw(); var t = S.el.querySelector('.efm-t'); if (t && window.innerWidth <= 820) window.scrollTo(0, 0); })
      .catch(function () { if (S.open === k) { S.th = { ok: false, error: 'Couldn\u2019t reach AMA OS.' }; draw(); } }); }
  function send() {
    var c = cur(); if (!c || S.sending) return; var d = S.draft[S.open] || {}, body = String(d.body || '').trim(), sms = c.channel === 'sms';
    if (!body) { S.msg = 'Write your reply first.'; draw(); return; }
    if (!sms && !String(d.subject != null ? d.subject : ($('#efmSub') || {}).value || '').trim()) { S.msg = 'Add a subject.'; draw(); return; }
    if (!confirm('Send this ' + (sms ? 'text' : 'email') + ' to ' + (c.name || c.address) + ' from ' + c.school + '\u2019s EFC?')) return;
    S.sending = true; S.msg = ''; draw(); var k = S.open;
    API({ op: 'send', school: c.school, channel: sms ? 'sms' : 'email', to: c.address, name: c.name, memberId: c.memberId, conversationId: c.id, subject: d.subject != null ? d.subject : (($('#efmSub') || {}).value || ''), body: body })
      .then(function (r) { S.sending = false; if (!r || !r.ok) { S.msg = (r && r.error) || 'It didn\u2019t send.'; draw(); return; }
        S.draft[k] = {}; S.msg = 'Sent. EFC sends it within a minute.'; if (S.open === k) openConv(k); setTimeout(function () { S.msg = 'Sent. EFC sends it within a minute.'; draw(); }, 600); })
      .catch(function () { S.sending = false; S.msg = 'Couldn\u2019t reach AMA OS. Check EFC before sending again.'; draw(); });
  }
  window.AMA_EFCM = { open: function (el) { S.el = el; draw(); load(); summary(); } };
})();
