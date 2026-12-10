/* 10 Dec 2026 (Mark): Email. The shared info@ Gmail inbox inside AMA OS for front desk and management, as a working queue:
   inbox, unread, starred, sent, search; an AI tag for each conversation (filter by Cancellation, Hold, Enquiry...); "Waiting for a reply";
   who is handling each one and Done; private team notes; the AMA family beside each email (children, belts, classes, what's open);
   one tap to log a cancellation or hold request, or book a trial; replies with approved templates or an AI draft that uses the family's details.
   Nothing sends by itself: every email is a person pressing Send. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, box: 'inbox', tag: '', q: '', items: [], next: '', open: null, th: null, busy: false, compose: null, st: null, counts: null, labels: {}, tpls: null, work: null, ins: null, fam: undefined };
  var TZ = 'Australia/Sydney';
  var TAGC = { cancel: '#b3261e', hold: '#8a5a00', enquiry: '#1e6b3a', billing: '#5b3fa3', classes: '#1d5f8a', events: '#a0457a', staff: '#555', supplier: '#777', spam: '#999', other: '#777' };
  function when(ms) { var d = new Date(ms), now = new Date(), same = d.toDateString() === now.toDateString();
    return same ? d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short' }); }
  function longWhen(ms) { return new Date(ms).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function who(f) { var m = String(f || '').match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/); return m ? (m[1].trim() || m[2]) : String(f || ''); }
  function addr(f) { var m = String(f || '').match(/<([^>]+)>/); return m ? m[1] : String(f || '').trim(); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function pill(tag) { if (!tag) return ''; var l = S.labels[tag] || tag; return '<span class="em-tag" style="--c:' + (TAGC[tag] || '#777') + '">' + esc(l) + '</span>'; }
  var CSS = '<style>.em-wrap{max-width:1240px}.em-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 8px}.em-top input{flex:1;min-width:200px;padding:9px 11px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit}' +
    '.em-q{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.em-q .chip b{margin-left:6px}' +
    '.em-list{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;overflow:hidden}.em-it{display:grid;grid-template-columns:24px 190px minmax(0,1fr) auto 64px;gap:10px;align-items:center;padding:10px 14px;border-top:1px solid var(--line,#eee);cursor:pointer}' +
    '.em-it:first-child{border-top:0}.em-it:hover{background:rgba(0,0,0,.025)}.em-it.u .f,.em-it.u .s{font-weight:700}.em-it .f,.em-it .s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.em-it .sn{color:#888;font-weight:400}.em-it .d{font-size:12.5px;color:#777;text-align:right}' +
    '.em-it .x{display:flex;gap:5px;align-items:center;justify-content:flex-end;white-space:nowrap}.em-tag{display:inline-block;font-size:11.5px;font-weight:700;color:var(--c);border:1px solid var(--c);border-radius:999px;padding:1px 8px;line-height:1.5;white-space:nowrap}' +
    '.em-who{font-size:11.5px;background:#eef2f7;color:#334;border-radius:999px;padding:1px 8px;white-space:nowrap}.em-wt{width:8px;height:8px;border-radius:50%;background:#e0a800;display:inline-block}.em-dn{font-size:11.5px;color:#1e6b3a;font-weight:700}' +
    '.em-star{background:none;border:0;cursor:pointer;font-size:16px;color:#bbb;padding:0}.em-star.on{color:#e6a400}@media(max-width:800px){.em-it{grid-template-columns:20px 1fr 54px}.em-it .f{grid-column:2}.em-it .s{grid-column:2/4}.em-it .x{grid-column:2/4;justify-content:flex-start}}' +
    '.em-grid{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:14px;align-items:start}@media(max-width:980px){.em-grid{grid-template-columns:1fr}.em-side{order:-1}}' +
    '.em-msg{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:0 0 10px}.em-msg .h{display:flex;justify-content:space-between;gap:10px;font-size:13.5px}.em-msg .b{margin-top:10px;font-size:14.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}' +
    '.em-msg iframe{width:100%;border:0;min-height:120px;margin-top:8px;background:#fff;border-radius:8px}.em-card{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:12px 14px;margin:0 0 10px;font-size:14px}' +
    '.em-card h4{margin:0 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#777}.em-card .k{padding:5px 0;border-top:1px solid var(--line,#eee)}.em-card h4+.k{border-top:0}.em-card small{color:#777}' +
    '.em-card.fam{background:#eef7f0;border-color:#cfe8d6}.em-card.need{border-color:#e0a800}.em-card .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.em-card textarea{width:100%;box-sizing:border-box;min-height:60px;padding:8px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit;margin-top:6px}' +
    '.em-cmp{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:10px 0}' +
    '.em-cmp input,.em-cmp textarea,.em-cmp select{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}.em-cmp textarea#emBody{min-height:240px}.em-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}' +
    'html[data-theme=dark] .em-card.fam{background:rgba(60,140,80,.12);border-color:rgba(60,140,80,.35)}html[data-theme=dark] .em-who{background:rgba(255,255,255,.08);color:inherit}</style>';

  function shell(inner) { S.el.innerHTML = CSS + '<div class="em-wrap"><h2 class="sec">Email <span class="tsum" style="font-weight:400">info@australianmartialarts.com.au</span></h2>' + inner + '</div>'; }

  function start() {
    shell('<p class="note">Loading the inbox…</p>');
    // Google sends the person back with the connect result as ?gm=...; show it once, then tidy the address.
    try { var gm = new URLSearchParams(location.search).get('gm'); if (gm) { S.gm = gm; history.replaceState(history.state, '', location.pathname + location.hash); } } catch (e) {}
    API({ op: 'status' }).then(function (j) {
      S.st = j;
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (!j.connected) { shell('<div class="em-msg"><b>The info@ inbox isn\'t connected yet.</b><p class="note">' + (S.gm && !/^Connected/.test(S.gm) ? '<b>' + esc(S.gm) + '</b> ' : '') + (j.why ? esc(j.why) + ' ' : '') + (j.canConnect ? 'Press Connect, sign in as info@australianmartialarts.com.au and allow AMA OS. It only needs doing once.' : 'Mark connects it once; then it shows here for the front desk and management.') + '</p>' +
        (j.canConnect ? '<button type="button" class="btn" id="emConn" style="width:auto;padding:9px 18px">Connect Gmail</button> <span class="note" id="emConnMsg"></span>' : '') + '</div>');
        var c = S.el.querySelector('#emConn'); if (c) c.onclick = function () { c.disabled = true; API({ op: 'connect' }).then(function (r) { if (r && r.ok && r.url) location.href = r.url; else { c.disabled = false; S.el.querySelector('#emConnMsg').textContent = (r && r.error) || 'Couldn\'t start.'; } }); };
        return; }
      if (S.want) { var w = S.want; S.want = null; list(true, true); openThread(w); return; }
      list();
    }).catch(function () { shell('<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'); });
  }

  function counts() { return API({ op: 'counts' }).then(function (j) { if (j && j.ok) { S.counts = j; S.labels = j.labels || S.labels; if (!S.open && S.el) drawList(); } }).catch(function () {}); }

  function list(more, quiet) {
    if (!more || quiet) { S.items = []; S.next = ''; }
    S.busy = true; if (!quiet) drawList(); counts();
    var req = S.tag ? API({ op: 'queue', tag: S.tag === 'mine' ? '' : S.tag, who: S.tag === 'mine' ? 'me' : '' }) : API({ op: 'list', box: S.box, q: S.q, page: more && !quiet ? S.next : '' });
    req.then(function (j) {
      S.busy = false; if (!j || !j.ok) { if (!S.open) shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (j.tags) S.labels = j.tags;
      S.items = S.items.concat(j.items); S.next = j.next || ''; if (!S.open) drawList();
      S.tagError = j.tagError || ''; if (S.tagError && !S.open) drawList();
    }).catch(function () { S.busy = false; if (!S.open) drawList(); });
  }
  function refreshMeta() { var ids = S.items.map(function (x) { return x.id; }); if (!ids.length) return;
    API({ op: 'meta', ids: ids }).then(function (j) { if (!j || !j.ok) return; if (j.tags) S.labels = j.tags; S.items.forEach(function (x) { if (j.meta[x.id]) x.meta = j.meta[x.id]; }); if (!S.open) drawList(); counts(); }); }

  function drawList() {
    var C = S.counts || { tags: {}, waiting: 0, mine: 0 };
    var h = '<div class="em-top"><button type="button" class="btn" id="emNew" style="width:auto;padding:9px 16px">New email</button>' +
      [['inbox', 'Inbox'], ['unread', 'Unread'], ['starred', 'Starred'], ['sent', 'Sent'], ['all', 'All mail']].map(function (b) { return '<button type="button" class="chip" data-box="' + b[0] + '" aria-pressed="' + (!S.tag && S.box === b[0]) + '">' + b[1] + '</button>'; }).join('') +
      '<input id="emQ" placeholder="Search email (name, subject, words)" value="' + esc(S.q) + '"><button type="button" class="chip" id="emTpls">Templates and automatic emails</button></div>' +
      '<div class="em-q"><button type="button" class="chip" data-tag="waiting" aria-pressed="' + (S.tag === 'waiting') + '"><span class="em-wt"></span> Waiting for a reply<b>' + (C.waiting || 0) + '</b></button>' +
      '<button type="button" class="chip" data-tag="mine" aria-pressed="' + (S.tag === 'mine') + '">I\'m handling<b>' + (C.mine || 0) + '</b></button>' +
      Object.keys(S.labels).filter(function (k) { return (C.tags || {})[k]; }).map(function (k) { return '<button type="button" class="chip" data-tag="' + k + '" aria-pressed="' + (S.tag === k) + '">' + esc(S.labels[k]) + '<b>' + C.tags[k] + '</b></button>'; }).join('') + '</div>';
    if (S.tagError && !S.tag) h += '<p class="msg err" style="margin:0 0 10px">The AI couldn\'t sort these emails just now (' + esc(S.tagError) + '). Tags will appear on the next try.</p>';
    if (S.tag === 'waiting') h += '<p class="note" style="margin:-4px 0 10px">Emails in the inbox where the last message is theirs, oldest first' + (C.oldestHours ? ' (the oldest has waited ' + C.oldestHours + ' working hours)' : '') + '. Press Done when it\'s sorted.</p>';
    if (S.compose && !S.open) h += composeBox();
    h += '<div class="em-list">' + (S.items.length ? S.items.map(function (x) { var m = x.meta || {};
      return '<div class="em-it' + (x.unread ? ' u' : '') + '" data-th="' + esc(x.id) + '"><button type="button" class="em-star' + (x.starred ? ' on' : '') + '" data-star="' + esc(x.id) + '" title="Star">★</button><div class="f">' + (m.waiting && m.status !== 'done' && (S.box !== 'sent' || S.tag) ? '<span class="em-wt" title="Waiting for our reply"></span> ' : '') + esc(S.box === 'sent' && !S.tag ? 'To: ' + who(x.to) : who(x.from)) + (x.n > 1 ? ' <span class="sn">(' + x.n + ')</span>' : '') + '</div>' +
        '<div class="s">' + esc(x.subject) + ' <span class="sn">– ' + esc(m.summary || x.snippet) + '</span></div><div class="x">' + pill(m.tag) + (m.handler ? '<span class="em-who" title="Handling it">' + esc(first(m.handler)) + '</span>' : '') + (m.status === 'done' ? '<span class="em-dn">Done</span>' : '') + '</div><div class="d">' + when(x.at) + '</div></div>'; }).join('') : '<p class="note" style="padding:14px">' + (S.busy ? 'Loading…' : S.tag === 'waiting' ? 'Nothing waiting. Every family has a reply.' : 'Nothing here.') + '</p>') + '</div>' +
      (S.next ? '<div class="em-row"><button type="button" class="chip" id="emMore">' + (S.busy ? 'Loading…' : 'Show more') + '</button></div>' : '');
    shell(h); wireList();
  }

  function wireList() {
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; S.tag = ''; list(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-tag]'), function (b) { b.onclick = function () { S.tag = S.tag === b.dataset.tag ? '' : b.dataset.tag; list(); }; });
    var q = S.el.querySelector('#emQ'); q.onkeydown = function (e) { if (e.key === 'Enter') { S.q = q.value.trim(); S.tag = ''; list(); } };
    var tp = S.el.querySelector('#emTpls'); if (tp) tp.onclick = function () { if (typeof window.AMAOS_GO === 'function') window.AMAOS_GO('emtpl'); else location.hash = '#/emtpl'; };
    S.el.querySelector('#emNew').onclick = function () { S.compose = { to: '', subject: '', body: sig() }; drawList(); };
    var m = S.el.querySelector('#emMore'); if (m) m.onclick = function () { list(true); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-th]'), function (r) { r.onclick = function (e) { if (e.target.closest('[data-star]')) return; openThread(r.dataset.th); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-star]'), function (b) { b.onclick = function () { var x = S.items.filter(function (i) { return i.id === b.dataset.star; })[0]; x.starred = !x.starred; b.classList.toggle('on', x.starred); API({ op: 'modify', id: x.id, action: x.starred ? 'star' : 'unstar' }); }; });
    wireCompose();
  }

  function staffFirst() { return (S.st && S.st.staff) || ''; }
  function sig() { return '\n\nKind regards,\n' + staffFirst() + '\nAustralian Martial Arts'; }

  function openThread(id) {
    S.open = id; S.th = null; S.compose = null; S.work = null; S.ins = null; S.sug = null; S.fam = undefined; shell('<p class="note">Opening…</p>');
    API({ op: 'thread', id: id }).then(function (j) {
      if (S.open !== id) return;
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t open it.') + '</p><button type="button" class="chip" id="emBack">Back</button>'); S.el.querySelector('#emBack').onclick = back; return; }
      S.th = j; S.fam = j.family || null; var it = S.items.filter(function (x) { return x.id === id; })[0]; if (it) it.unread = false; drawThread();
      API({ op: 'work', id: id }).then(function (w) { if (S.open !== id || !w || !w.ok) return; S.work = w; if (w.tags) S.labels = w.tags; drawSide(); });
      API({ op: 'insight', id: id, email: j.email }).then(function (r) { if (S.open !== id) return; S.ins = r && r.ok ? r.insight : { error: (r && r.error) || 'No answer' }; drawSide();
        if (S.ins && !S.ins.error && ['system', 'spam', 'supplier'].indexOf(S.ins.tag) < 0) { S.sug = { busy: true }; drawSide(); suggest(id); } });
    });
  }
  function suggest(id) { API({ op: 'suggest', id: id }).then(function (r) { if (S.open !== id) return; S.sug = r && r.ok ? { text: r.text } : { error: (r && r.error) || 'The AI didn\'t answer.' }; drawSide(); }); }
  function back() { S.open = null; S.th = null; S.compose = null; if (!S.items.length) list(); else drawList(); counts(); }

  function drawThread() {
    var j = S.th, ms = j.messages;
    var h = '<div class="em-row" style="margin:0 0 12px"><button type="button" class="chip" id="emBack">← Back</button><button type="button" class="chip" data-act="archive">Archive</button><button type="button" class="chip" data-act="unread">Mark unread</button><button type="button" class="btn" id="emReply" style="width:auto;padding:8px 16px">Reply</button></div>' +
      '<h3 style="margin:0 0 10px">' + esc(ms[0].subject || '(no subject)') + '</h3><div class="em-grid"><div>';
    h += ms.map(function (m, i) {
      return '<div class="em-msg"><div class="h"><div><b>' + esc(who(m.from)) + '</b> <span class="tsum">&lt;' + esc(addr(m.from)) + '&gt;</span><div class="tsum">To: ' + esc(m.to) + (m.cc ? ' · Cc: ' + esc(m.cc) : '') + '</div></div><div class="tsum">' + longWhen(m.at) + '</div></div>' +
        (m.html ? '<iframe sandbox="allow-same-origin" data-i="' + i + '"></iframe>' : '<div class="b">' + esc(m.text) + '</div>') +
        (m.files.length ? '<div class="em-row">' + m.files.map(function (f, k) { return '<button type="button" class="chip" data-att="' + i + ':' + k + '">Attachment: ' + esc(f.name) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
    if (S.compose) h += composeBox();
    h += '</div><div class="em-side" id="emSide"></div></div>';
    shell(h); drawSide();
    Array.prototype.forEach.call(S.el.querySelectorAll('iframe[data-i]'), function (f) { var m = ms[+f.dataset.i]; f.srcdoc = '<base target="_blank"><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;margin:8px;color:#222;word-break:break-word}img{max-width:100%;height:auto}</style>' + m.html;
      f.onload = function () { try { f.style.height = (f.contentDocument.body.scrollHeight + 24) + 'px'; } catch (e) { f.style.height = '500px'; } }; });
    S.el.querySelector('#emBack').onclick = back;
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-act]'), function (b) { b.onclick = function () { API({ op: 'modify', id: j.id, action: b.dataset.act }).then(function () { if (b.dataset.act === 'archive') S.items = S.items.filter(function (x) { return x.id !== j.id; }); else { var it = S.items.filter(function (x) { return x.id === j.id; })[0]; if (it) it.unread = true; } back(); }); }; });
    S.el.querySelector('#emReply').onclick = function () { startReply(''); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-att]'), function (b) { b.onclick = function () { var p = b.dataset.att.split(':'), m = ms[+p[0]], f = m.files[+p[1]], was = b.textContent; b.textContent = 'Opening…';
      API({ op: 'attachment', msg: m.id, att: f.id }).then(function (r) { b.textContent = was; if (!r || !r.ok) { alert((r && r.error) || 'Couldn\'t open it.'); return; }
        var bin = atob(r.data.replace(/-/g, '+').replace(/_/g, '/')), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([u8], { type: f.type || 'application/octet-stream' })), a = document.createElement('a'); a.href = url; a.download = f.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); }); }; });
    wireCompose();
  }
  function startReply(body) { var j = S.th, ms = j.messages, last = ms[ms.length - 1];
    var re = /^re:/i.test(ms[0].subject) ? ms[0].subject : 'Re: ' + ms[0].subject, fr = addr(last.from).toLowerCase() === 'info@australianmartialarts.com.au' ? last.to : addr(last.from);
    if (!S.compose) S.compose = { to: fr, subject: re, body: body || sig(), threadId: j.id, inReplyTo: last.msgId, refs: last.refs };
    drawThread();
    var c = S.el.querySelector('#emCmp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); var t = S.el.querySelector('#emBody'); if (t) { t.focus(); t.setSelectionRange(0, 0); } }

  /* The side panel: the family, what the email is about (with one-tap actions), who is handling it, and team notes. */
  function drawSide() {
    var el = S.el && S.el.querySelector('#emSide'); if (!el || !S.th) return;
    var f = S.fam, I = S.ins, W = S.work, h = '', me = String((S.work && S.work.me) || '');
    if (f) {
      h += '<div class="em-card fam"><h4>AMA family</h4><b>' + esc(f.title) + '</b><div><small>' + esc([f.mobile, f.school].filter(Boolean).join(' · ')) + '</small></div>' +
        (f.students || []).map(function (x) { return '<div class="k"><b>' + esc(x.name) + '</b>' + (x.trial ? ' <small>(trial)</small>' : '') + '<br><small>' + esc([x.belt && x.belt + ' belt', x.program, x.school].filter(Boolean).join(' · ')) + (x.last ? '<br>Last class ' + esc(x.last) + (x.lastMonth !== '' && x.lastMonth != null ? ' · ' + esc(x.lastMonth) + ' classes last month' : '') : '') + '</small></div>'; }).join('') +
        '<div class="acts"><button type="button" class="chip" id="emFam">Open family page</button></div></div>';
      if ((f.need || []).length) h += '<div class="em-card need"><h4>Open for this family</h4>' + f.need.map(function (n) { return '<div class="k">' + esc(n) + '</div>'; }).join('') + '</div>';
    } else if (S.fam === null) h += '<div class="em-card"><h4>AMA family</h4><small>No AMA family matches ' + esc(S.th.email || 'this address') + '. It may be a new enquiry or a supplier.</small></div>';
    h += '<div class="em-card"><h4>What it\'s about</h4>';
    if (!I) h += '<small>Reading the email…</small>';
    else if (I.error) h += '<small>' + esc(I.error) + '</small>';
    else {
      h += pill(I.tag) + '<div style="margin-top:6px">' + esc(I.summary || '') + '</div><div class="acts">';
      if (I.action === 'cancel' || I.tag === 'cancel') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" data-req="cancel">Log cancellation request</button>';
      if (I.action === 'hold' || I.tag === 'hold') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" data-req="hold">Log hold request</button>';
      if (I.action === 'trial' || I.tag === 'enquiry') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" id="emTrial">Book a trial</button>';
      h += '<button type="button" class="chip" id="emAiR">Draft a reply with AI</button></div><div id="emReqMsg" class="note" style="margin-top:6px"></div>';
    }
    h += '</div>';
    if (S.sug) h += '<div class="em-card" style="border-color:#9bc4a8"><h4>Suggested reply</h4>' + (S.sug.busy ? '<small>Writing a reply using the family\'s details…</small>' : S.sug.error ? '<small>' + esc(S.sug.error) + '</small>' :
      '<div style="white-space:pre-wrap;font-size:13.5px;line-height:1.45;max-height:260px;overflow:auto">' + esc(S.sug.text).replace(/\[check:[^\]]*\]/g, function (m) { return '<mark>' + m + '</mark>'; }) + '</div><div class="acts"><button type="button" class="btn" style="width:auto;padding:7px 14px" id="emSugUse">Use this reply</button><button type="button" class="chip" id="emSugNew">Write another</button></div><small>Read it and fill in anything highlighted before sending.</small>') + '</div>';
    h += '<div class="em-card"><h4>Who\'s on it</h4>';
    if (!W) h += '<small>Loading…</small>';
    else {
      h += W.status === 'done' ? '<div><b>Done</b> by ' + esc(first(W.doneBy)) + (W.doneAt ? ', ' + longWhen(W.doneAt) : '') + '</div>' : W.handler ? '<div><b>' + esc(W.handler) + '</b> is handling this' + (W.handlerAt ? ' (since ' + longWhen(W.handlerAt) + ')' : '') + '</div>' : '<div><small>Nobody yet.</small></div>';
      h += '<div class="acts">' + (W.status !== 'done' ? (W.handler && W.handler === me ? '<button type="button" class="chip" data-w="unclaim">Let go</button>' : '<button type="button" class="chip" data-w="claim">I\'m handling this</button>') +
        '<button type="button" class="btn" style="width:auto;padding:7px 14px" data-w="done">Done</button>' : '<button type="button" class="chip" data-w="reopen">Reopen</button>') + '</div>';
      h += '<h4 style="margin-top:14px">Team notes <span style="text-transform:none;letter-spacing:0;font-weight:400">(never sent)</span></h4>' + (W.notes || []).map(function (n) { return '<div class="k">' + esc(n.text) + '<br><small>' + esc(first(n.by)) + ', ' + longWhen(n.at) + '</small></div>'; }).join('') +
        '<textarea id="emNote" placeholder="A note for the team"></textarea><div class="acts"><button type="button" class="chip" id="emNoteGo">Add note</button></div>';
    }
    h += '</div>';
    el.innerHTML = h;
    var reload = function () { API({ op: 'work', id: S.th.id }).then(function (w) { if (w && w.ok && S.th) { S.work = w; drawSide(); } }); };
    var fb = el.querySelector('#emFam'); if (fb) fb.onclick = function () { if (window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-w]'), function (b) { b.onclick = function () { var op = b.dataset.w; b.disabled = true;
      API({ op: op, id: S.th.id }).then(function () { if (op === 'done') { var id = S.th.id; S.items = S.items.filter(function (x) { return x.id !== id; }); back(); return; } reload(); }); }; });
    var ng = el.querySelector('#emNoteGo'); if (ng) ng.onclick = function () { var t = el.querySelector('#emNote').value.trim(); if (!t) return; ng.disabled = true; API({ op: 'note', id: S.th.id, text: t }).then(reload); };
    var su = el.querySelector('#emSugUse'); if (su) su.onclick = function () { S.compose = null; startReply(S.sug.text); };
    var sn = el.querySelector('#emSugNew'); if (sn) sn.onclick = function () { var id = S.th.id; S.sug = { busy: true }; drawSide(); API({ op: 'draft', id: id }).then(function (r) { if (S.open !== id) return; S.sug = r && r.ok ? { text: r.text } : { error: (r && r.error) || 'The AI didn\'t answer.' }; drawSide(); }); };
    var air = el.querySelector('#emAiR'); if (air) air.onclick = function () { startReply(''); var d = S.el.querySelector('#emDraft'); if (d) d.click(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-req]'), function (b) { b.onclick = function () { var type = b.dataset.req, m = el.querySelector('#emReqMsg');
      var p = { op: 'logreq', id: S.th.id, type: type, from: (f && f.title) || I.from || who(S.th.messages[0].from), email: S.th.email, mobile: (f && f.mobile) || I.mobile || '', school: (f && f.school) || I.school || '', students: I.students || (f ? (f.students || []).filter(function (x) { return !x.trial; }).map(function (x) { return x.name; }).join(', ') : ''), summary: I.request || I.summary || S.th.messages[0].subject };
      if (!confirm('Log a ' + (type === 'cancel' ? 'cancellation' : 'hold') + ' request for ' + p.from + (p.students ? ' (' + p.students + ')' : '') + '?\n\nIt goes on Requests received, like any other request. Nothing is sent to the family.')) return;
      b.disabled = true; m.textContent = 'Logging…';
      API(p).then(function (r) { if (r && r.ok) { var done = '<b style="color:var(--ok,#1e6b3a)">Logged (' + esc(r.id) + ').</b> It\'s on Requests received now.'; m.innerHTML = done;
          API({ op: 'work', id: S.th.id }).then(function (w) { if (w && w.ok) { S.work = w; drawSide(); var mm = S.el.querySelector('#emReqMsg'); if (mm) mm.innerHTML = done; } }); }
        else { b.disabled = false; m.textContent = (r && r.error) || 'Couldn\'t log it.'; } }); }; });
    var tb = el.querySelector('#emTrial'); if (tb) tb.onclick = function () { var nm = ((f && f.title) || I.from || who(S.th.messages[0].from)).split(/\s+/), kid = (I.students || '').split(/\s*,\s*/)[0] || '';
      if (window.AMAOS_BOOK) window.AMAOS_BOOK({ bkFirst: nm[0] || '', bkLast: nm.slice(1).join(' '), bkPhone: (f && f.mobile) || I.mobile || '', bkEmail: S.th.email || '', bkK1: kid, bkWhy: 'Email to info@: ' + (I.summary || '') }); };
  }

  function fill(t) { var f = S.fam || {}, I = S.ins || {};
    var kids = (f.students || []).filter(function (x) { return !x.trial; }).map(function (x) { return first(x.name); }); if (!kids.length && I.students) kids = String(I.students).split(/\s*,\s*/).map(first).filter(Boolean);
    var par = first(f.title || I.from || (S.th ? who(S.th.messages[0].from) : ''));
    return String(t || '').replace(/\{first\}/g, par || 'there').replace(/\{child\}/g, kids.length ? kids.slice(0, -1).join(', ') + (kids.length > 1 ? ' and ' : '') + kids[kids.length - 1] : '[check: child\'s name]')
      .replace(/\{school\}/g, f.school || I.school || '[check: school]').replace(/\{staff\}/g, staffFirst()); }

  function composeBox() {
    var c = S.compose, T = S.tpls || [];
    return '<div class="em-cmp" id="emCmp"><b>' + (c.threadId ? 'Reply' : 'New email') + '</b><input id="emTo" placeholder="To" value="' + esc(c.to) + '"><input id="emCc" placeholder="Cc (optional)" value="' + esc(c.cc || '') + '"><input id="emSub" placeholder="Subject" value="' + esc(c.subject) + '">' +
      '<select id="emTpl"><option value="">' + (S.tpls ? (T.length ? 'Start from a template…' : 'No approved templates yet') : 'Loading templates…') + '</option>' + groupOpts(T) + '</select>' +
      '<textarea id="emBody" placeholder="Write your email…">' + esc(c.body) + '</textarea>' +
      (c.threadId ? '<input id="emHint" placeholder="Optional: what the AI reply should say (e.g. offer Tuesday 4pm instead)" value="' + esc(c.hint || '') + '">' : '') +
      '<div class="em-row"><button type="button" class="btn" id="emSend" style="width:auto;padding:9px 18px">Send</button>' + (c.threadId ? '<button type="button" class="chip" id="emDraft">Draft a reply with AI</button>' : '') +
      '<button type="button" class="chip" id="emCancel">Cancel</button><span class="note" id="emMsg">Sends from info@australianmartialarts.com.au, signed by you.</span></div></div>';
  }
  function groupOpts(T) { var by = {}; T.forEach(function (t) { (by[t.section] = by[t.section] || []).push(t); });
    return Object.keys(by).map(function (k) { return '<optgroup label="' + esc(k) + '">' + by[k].map(function (t) { return '<option value="' + esc(t.key) + '">' + esc(t.name) + '</option>'; }).join('') + '</optgroup>'; }).join(''); }
  function wireCompose() {
    var box = S.el.querySelector('#emCmp'); if (!box) return;
    if (!S.tpls) API({ op: 'tpl', a: 'list' }).then(function (j) { S.tpls = j && j.ok ? j.items.filter(function (t) { return t.status === 'approved'; }) : []; var sel = S.el.querySelector('#emTpl'); if (sel) sel.innerHTML = '<option value="">' + (S.tpls.length ? 'Start from a template…' : 'No approved templates yet') + '</option>' + groupOpts(S.tpls); });
    var keep = function () { S.compose.to = S.el.querySelector('#emTo').value; S.compose.cc = S.el.querySelector('#emCc').value; S.compose.subject = S.el.querySelector('#emSub').value; S.compose.body = S.el.querySelector('#emBody').value; var hi = S.el.querySelector('#emHint'); if (hi) S.compose.hint = hi.value; };
    box.oninput = keep;
    S.el.querySelector('#emTpl').onchange = function () { var v = this.value, t = (S.tpls || []).filter(function (x) { return x.key === v; })[0]; if (!t) return; keep();
      if (S.compose.body.replace(sig(), '').trim() && !confirm('Replace what you\'ve written with this template?')) { this.value = ''; return; }
      S.compose.body = fill(t.text); if (t.subject && !S.compose.threadId) S.compose.subject = fill(t.subject); S.el.querySelector('#emBody').value = S.compose.body; S.el.querySelector('#emSub').value = S.compose.subject;
      S.el.querySelector('#emMsg').textContent = 'Template added: fill in anything in [check: …], then send.'; };
    S.el.querySelector('#emCancel').onclick = function () { S.compose = null; if (S.open) drawThread(); else drawList(); };
    var d = S.el.querySelector('#emDraft'); if (d) d.onclick = function () { keep(); d.disabled = true; d.textContent = 'Writing…';
      API({ op: 'draft', id: S.compose.threadId, hint: S.compose.hint || '' }).then(function (r) { d.disabled = false; d.textContent = 'Draft a reply with AI'; if (r && r.ok) { S.compose.body = r.text; S.el.querySelector('#emBody').value = r.text; S.el.querySelector('#emMsg').textContent = 'AI draft using the family\'s details: read it, fill in anything in [check: …], then send.'; } else alert((r && r.error) || 'The AI didn\'t answer.'); }); };
    S.el.querySelector('#emSend').onclick = function () { keep(); var c = S.compose, m = S.el.querySelector('#emMsg');
      if (/\[check:/i.test(c.body) || /\[check:/i.test(c.subject)) { m.innerHTML = '<span style="color:#b3261e">Fill in the [check: …] parts first.</span>'; return; }
      if (/\{(first|child|school|staff)\}/.test(c.body)) { m.innerHTML = '<span style="color:#b3261e">Replace the {…} parts first.</span>'; return; }
      if (!confirm('Send this email to ' + c.to + '?')) return;
      var b = this; b.disabled = true; m.textContent = 'Sending…';
      API({ op: 'send', to: c.to, cc: c.cc, subject: c.subject, body: c.body, threadId: c.threadId, inReplyTo: c.inReplyTo, refs: c.refs }).then(function (r) {
        if (r && r.ok) { var t = c.threadId; S.compose = null; if (t) openThread(t); else { S.box = 'sent'; S.tag = ''; list(); } } else { b.disabled = false; m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Not sent.') + '</span>'; } }); };
  }

  window.AMA_EMAIL = {
    open: function (el) { S.el = el; if (S.want) { start(); return; } if (S.st && S.st.connected && S.open && S.th) { drawThread(); return; } if (S.st && S.st.connected) { if (S.items.length) { drawList(); counts(); } else list(); return; } start(); },
    show: function (id) { S.want = id; S.open = null; }, // the family page opens an email here (then goes to the Email screen)
    queue: function (tag) { S.tag = tag || 'waiting'; S.open = null; S.items = []; }
  };
  var t0 = document.getElementById('tabEmail'); if (t0 && !t0.hidden && !t0.querySelector('.em-wrap')) window.AMA_EMAIL.open(t0);
})();
