/* 10 Dec 2026 (Mark): Email. The shared info@ Gmail inbox inside AMA OS for front desk and management, as a working queue:
   inbox, unread, starred, sent, search; an AI tag for each conversation (filter by Cancellation, Hold, Enquiry...); "Waiting for a reply";
   who is handling each one and Done; private team notes; the AMA family beside each email (children, belts, classes, what's open);
   one tap to log a cancellation or hold request, or book a trial; replies with approved templates or an AI draft that uses the family's details.
   Nothing sends by itself: every email is a person pressing Send. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, box: 'inbox', tag: 'families', sel: {}, cur: -1, cache: {}, files: [], syncAt: 0, q: '', items: [], next: '', open: null, th: null, busy: false, compose: null, st: null, counts: null, labels: {}, tpls: null, work: null, ins: null, fam: undefined };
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
    '.em-need{font-size:11.5px;font-weight:700;background:#fff3c4;color:#7a5600;border:1px solid #f0dc8a;border-radius:999px;padding:1px 8px;white-space:nowrap}.em-rd{font-size:11px;font-weight:400;opacity:.75;margin-left:6px}html[data-theme=dark] .em-need{background:rgba(255,210,0,.12);color:#f3d36b;border-color:rgba(255,210,0,.35)}' +
    '.em-who{font-size:11.5px;background:#eef2f7;color:#334;border-radius:999px;padding:1px 8px;white-space:nowrap}.em-wt{width:8px;height:8px;border-radius:50%;background:#e0a800;display:inline-block}.em-dn{font-size:11.5px;color:#1e6b3a;font-weight:700}' +
    '.em-star{background:none;border:0;cursor:pointer;font-size:16px;color:#bbb;padding:0}.em-star.on{color:#e6a400}@media(max-width:800px){.em-it{grid-template-columns:20px 1fr 54px}.em-it .f{grid-column:2}.em-it .s{grid-column:2/4}.em-it .x{grid-column:2/4;justify-content:flex-start}}' +
    '.em-grid{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:14px;align-items:start}@media(max-width:980px){.em-grid{grid-template-columns:1fr}.em-side{order:-1}}' +
    '.em-msg{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:0 0 10px}.em-msg .h{display:flex;justify-content:space-between;gap:10px;font-size:13.5px}.em-msg .b{margin-top:10px;font-size:14.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}' +
    '.em-msg iframe{width:100%;border:0;min-height:120px;margin-top:8px;background:#fff;border-radius:8px}.em-card{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:12px 14px;margin:0 0 10px;font-size:14px}' +
    '.em-card h4{margin:0 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#777}.em-card .k{padding:5px 0;border-top:1px solid var(--line,#eee)}.em-card h4+.k{border-top:0}.em-card small{color:#777}' +
    '.em-card.fam{background:#eef7f0;border-color:#cfe8d6}.em-card.need{border-color:#e0a800}.em-card .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.em-card textarea{width:100%;box-sizing:border-box;min-height:60px;padding:8px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit;margin-top:6px}' +
    '.em-cmp{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:10px 0}' +
    '.em-cmp input,.em-cmp textarea,.em-cmp select{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}.em-cmp textarea#emBody{min-height:240px}.em-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}' +
    '.em-it{grid-template-columns:22px 24px 190px minmax(0,1fr) auto 64px}.em-it .ck{width:16px;height:16px;margin:0;cursor:pointer}.em-it.cur{box-shadow:inset 3px 0 0 #e0a800;background:rgba(224,168,0,.07)}.em-it .lb{display:block;font-size:11.5px;color:#777;font-weight:400;overflow:hidden;text-overflow:ellipsis}' +
    '.em-bulk{position:sticky;top:0;z-index:3;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff8db;border:1px solid #f0dc8a;border-radius:12px;padding:8px 12px;margin:0 0 8px}.em-rp{font-size:11.5px;font-weight:700;color:#b3261e;white-space:nowrap}' +
    '.em-undo{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;background:#1b1b1b;color:#fff;border-radius:12px;padding:12px 16px;display:flex;gap:14px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.25)}.em-undo button{background:#ffd200;border:0;border-radius:8px;padding:6px 14px;font-weight:700;cursor:pointer}' +
    '.em-keys{font-size:12px;color:#777;margin:8px 2px}.em-keys kbd{border:1px solid #ccc;border-bottom-width:2px;border-radius:4px;padding:0 5px;font:inherit;font-size:11px;background:#fff;color:#333}.em-files{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}' +
    '@media(max-width:800px){.em-it{grid-template-columns:20px 20px 1fr 54px}.em-it .f{grid-column:3}.em-it .s{grid-column:2/5}.em-it .x{grid-column:2/5}}' +
    'html[data-theme=dark] .em-bulk{background:rgba(255,210,0,.1);border-color:rgba(255,210,0,.35)}html[data-theme=dark] .em-card.fam{background:rgba(60,140,80,.12);border-color:rgba(60,140,80,.35)}html[data-theme=dark] .em-who{background:rgba(255,255,255,.08);color:inherit}</style>';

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

  function counts() { return API({ op: 'counts' }).then(function (j) { if (j && j.ok) { S.counts = j; S.labels = j.labels || S.labels; if (window.AMAOS_EMAILN) window.AMAOS_EMAILN(j.waiting); if (!S.open && !S.compose && S.el) drawList(); } }).catch(function () {}); }

  function list(more, quiet) {
    if (!more || quiet) { S.items = []; S.next = ''; }
    S.busy = true; if (!quiet) drawList(); counts();
    var req = S.tag === 'drafts' ? API({ op: 'drafts' }) : S.tag ? API({ op: 'queue', tag: S.tag === 'mine' ? '' : S.tag, who: S.tag === 'mine' ? 'me' : '' }) : API({ op: 'list', box: S.box, q: S.q, page: more && !quiet ? S.next : '' });
    if (S.tag && S.tag !== 'drafts') sync();
    req.then(function (j) {
      S.busy = false; if (!j || !j.ok) { if (!S.open) shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (j.tags) S.labels = j.tags;
      S.items = S.items.concat(j.items); S.next = j.next || ''; if (!S.open) drawList();
      S.tagError = j.tagError || ''; if (S.tagError && !S.open) drawList();
    }).catch(function () { S.busy = false; if (!S.open) drawList(); });
  }
  /* AMA OS's own copy shows at once; Gmail is checked in the background and the list quietly updates if anything changed. */
  function sync(force) { if (S.syncing || (!force && Date.now() - S.syncAt < 30000)) return; S.syncing = true; S.syncAt = Date.now();
    API({ op: 'sync' }).then(function (r) { S.syncing = false; if (r && r.ok && r.changed) { counts(); requery(); } }).catch(function () { S.syncing = false; }); }
  function requery() { if (!S.tag) return; API({ op: 'queue', tag: S.tag === 'mine' ? '' : S.tag, who: S.tag === 'mine' ? 'me' : '' }).then(function (j) { if (!j || !j.ok) return; S.items = j.items; if (!S.open && !S.compose) drawList(); }); }
  setInterval(function () { var t = document.getElementById('tabEmail'); if (t && !t.hidden && document.visibilityState === 'visible' && S.st && S.st.connected) sync(); }, 60000);
  function refreshMeta() { var ids = S.items.map(function (x) { return x.id; }); if (!ids.length) return;
    API({ op: 'meta', ids: ids }).then(function (j) { if (!j || !j.ok) return; if (j.tags) S.labels = j.tags; S.items.forEach(function (x) { if (j.meta[x.id]) x.meta = j.meta[x.id]; }); if (!S.open) drawList(); counts(); }); }

  function pv() { var f = String((S.st && S.st.staff) || '').toLowerCase(); return f === 'mark' || f === 'tate'; } // 15 Dec 2026 (Mark): unread and reply-needed counts, preview on Mark's and Tate's logins first
  var NOWAIT = { spam: 1, supplier: 1, system: 1 };
  function drawList() {
    var C = S.counts || { tags: {}, waiting: 0, mine: 0 };
    var h = '<div class="em-top"><button type="button" class="btn" id="emNew" style="width:auto;padding:9px 16px">New email</button>' +
      '<button type="button" class="chip" data-tag="families" aria-pressed="' + (S.tag === 'families') + '" title="Families and real people only (no automatic emails or newsletters)">Families</button>' +
      '<button type="button" class="chip" data-tag="inbox" aria-pressed="' + (S.tag === 'inbox') + '">Whole inbox</button>' +
      [['unread', 'Unread'], ['starred', 'Starred'], ['sent', 'Sent'], ['all', 'All mail']].map(function (b) { return '<button type="button" class="chip" data-box="' + b[0] + '" aria-pressed="' + (!S.tag && S.box === b[0]) + '">' + b[1] + (pv() && b[0] === 'unread' && C.unread >= 0 && C.unread != null ? '<b>' + C.unread + '</b>' : '') + '</button>'; }).join('') +
      '<input id="emQ" placeholder="Search email (name, subject, words)" value="' + esc(S.q) + '"><button type="button" class="chip" id="emTpls">Templates and automatic emails</button></div>' +
      '<div class="em-q"><button type="button" class="chip" data-tag="waiting" aria-pressed="' + (S.tag === 'waiting') + '"><span class="em-wt"></span> Waiting for a reply<b>' + (C.waiting || 0) + '</b>' + (pv() && C.waiting && C.waitingUnread != null ? '<span class="em-rd">' + (C.waiting - C.waitingUnread) + ' already read</span>' : '') + '</button>' +
      '<button type="button" class="chip" data-tag="mine" aria-pressed="' + (S.tag === 'mine') + '">I\'m handling<b>' + (C.mine || 0) + '</b></button>' +
      '<button type="button" class="chip" data-tag="drafts" aria-pressed="' + (S.tag === 'drafts') + '">Drafts<b>' + (C.drafts || 0) + '</b></button>' +
      Object.keys(S.labels).filter(function (k) { return (C.tags || {})[k]; }).map(function (k) { return '<button type="button" class="chip" data-tag="' + k + '" aria-pressed="' + (S.tag === k) + '">' + esc(S.labels[k]) + '<b>' + C.tags[k] + '</b></button>'; }).join('') + '</div>';
    if (S.tagError && !S.tag) h += '<p class="msg err" style="margin:0 0 10px">The AI couldn\'t sort these emails just now (' + esc(S.tagError) + '). Tags will appear on the next try.</p>';
    if (S.tag === 'waiting') h += '<p class="note" style="margin:-4px 0 10px">Emails in the inbox where the last message is theirs' + (pv() ? ', read or not' : '') + ', oldest first' + (C.oldestHours ? ' (the oldest has waited ' + C.oldestHours + ' working hours)' : '') + '. Press Done when it\'s sorted.</p>';
    if (S.compose && !S.open) h += composeBox();
    var nsel = Object.keys(S.sel).length;
    if (nsel) h += '<div class="em-bulk"><b>' + nsel + ' selected</b><button type="button" class="btn" style="width:auto;padding:6px 14px" data-bulk="done">Done</button><button type="button" class="chip" data-bulk="archive">Archive</button><button type="button" class="chip" data-bulk="read">Mark read</button><button type="button" class="chip" data-bulk="unread">Mark unread</button><button type="button" class="chip" data-bulk="all">Select all ' + S.items.length + '</button><button type="button" class="chip" data-bulk="none">Clear</button><span class="note" id="emBulkMsg"></span></div>';
    h += '<div class="em-list">' + (S.items.length ? S.items.map(function (x, i) { var m = x.meta || {}, nm = S.box === 'sent' && !S.tag ? 'To: ' + who(x.to) : (m.fam || who(x.from));
      return '<div class="em-it' + (x.unread ? ' u' : '') + (i === S.cur ? ' cur' : '') + '" data-th="' + esc(x.id) + '" data-i="' + i + '"><input type="checkbox" class="ck" data-sel="' + esc(x.id) + '"' + (S.sel[x.id] ? ' checked' : '') + ' title="Select (X)"><button type="button" class="em-star' + (x.starred ? ' on' : '') + '" data-star="' + esc(x.id) + '" title="Star">★</button><div class="f">' + (m.waiting && m.status !== 'done' && (S.box !== 'sent' || S.tag) ? '<span class="em-wt" title="Waiting for our reply"></span> ' : '') + esc(nm) + (x.n > 1 ? ' <span class="sn">(' + x.n + ')</span>' : '') + (m.label ? '<span class="lb">' + esc(m.label) + '</span>' : '') + '</div>' +
        '<div class="s">' + esc(x.subject) + ' <span class="sn">– ' + esc(m.summary || x.snippet) + '</span></div><div class="x">' + (m.replying ? '<span class="em-rp">' + esc(first(m.replying)) + ' is replying</span>' : '') + pill(m.tag) + (m.handler ? '<span class="em-who" title="Handling it">' + esc(first(m.handler)) + '</span>' : '') + (m.status === 'done' ? '<span class="em-dn">Done</span>' : '') + (pv() && m.waiting && m.status !== 'done' && !NOWAIT[m.tag] && (S.box !== 'sent' || S.tag) ? '<span class="em-need" title="The last message is theirs: still needs our reply">Reply needed</span>' : '') + '</div><div class="d">' + when(x.at) + '</div></div>'; }).join('') : '<p class="note" style="padding:14px">' + (S.busy ? 'Loading…' : S.tag === 'waiting' ? 'Nothing waiting. Every family has a reply.' : 'Nothing here.') + '</p>') + '</div>' +
      (S.next ? '<div class="em-row"><button type="button" class="chip" id="emMore">' + (S.busy ? 'Loading…' : 'Show more') + '</button></div>' : '') +
      '<div class="em-keys">Keys: <kbd>J</kbd>/<kbd>K</kbd> next/previous · <kbd>Enter</kbd> open · <kbd>R</kbd> reply · <kbd>E</kbd> archive · <kbd>D</kbd> done · <kbd>X</kbd> select · <kbd>U</kbd> back to the list · <kbd>/</kbd> search</div>';
    shell(h); wireList();
  }

  function wireList() {
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; S.tag = ''; S.sel = {}; S.cur = -1; list(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-tag]'), function (b) { b.onclick = function () { S.tag = S.tag === b.dataset.tag ? 'families' : b.dataset.tag; S.sel = {}; S.cur = -1; list(); }; });
    var q = S.el.querySelector('#emQ'); q.onkeydown = function (e) { if (e.key === 'Enter') { S.q = q.value.trim(); S.tag = ''; list(); } };
    var tp = S.el.querySelector('#emTpls'); if (tp) tp.onclick = function () { if (typeof window.AMAOS_GO === 'function') window.AMAOS_GO('emtpl'); else location.hash = '#/emtpl'; };
    S.el.querySelector('#emNew').onclick = function () { S.compose = { to: '', subject: '', body: sig() }; drawList(); };
    var m = S.el.querySelector('#emMore'); if (m) m.onclick = function () { list(true); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-th]'), function (r) { r.onclick = function (e) { if (e.target.closest('[data-star]') || e.target.closest('[data-sel]')) return; var dr = /^draft:(\d+)$/.exec(r.dataset.th); if (dr) openDraft(+dr[1]); else openThread(r.dataset.th); };
      var t = 0; r.onmouseenter = function () { t = setTimeout(function () { prefetch(r.dataset.th); }, 150); }; r.onmouseleave = function () { clearTimeout(t); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-sel]'), function (c) { c.onchange = function () { if (c.checked) S.sel[c.dataset.sel] = 1; else delete S.sel[c.dataset.sel]; drawList(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-bulk]'), function (b) { b.onclick = function () { var a = b.dataset.bulk;
      if (a === 'none') { S.sel = {}; drawList(); return; } if (a === 'all') { S.items.forEach(function (x) { S.sel[x.id] = 1; }); drawList(); return; }
      bulk(a, Object.keys(S.sel)); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-star]'), function (b) { b.onclick = function () { var x = S.items.filter(function (i) { return i.id === b.dataset.star; })[0]; x.starred = !x.starred; b.classList.toggle('on', x.starred); API({ op: 'modify', id: x.id, action: x.starred ? 'star' : 'unstar' }); }; });
    wireCompose();
  }

  function bulk(a, ids) { if (!ids.length) return; var m = S.el.querySelector('#emBulkMsg'); if (m) m.textContent = 'Working…';
    API({ op: 'bulk', action: a, ids: ids }).then(function (r) { if (!r || !r.ok) { if (m) m.textContent = (r && r.error) || 'Didn\'t work.'; return; }
      if (a === 'read' || a === 'unread') S.items.forEach(function (x) { if (ids.indexOf(x.id) > -1) x.unread = a === 'unread'; }); else S.items = S.items.filter(function (x) { return ids.indexOf(x.id) < 0; });
      S.sel = {}; if (S.cur >= S.items.length) S.cur = S.items.length - 1; drawList(); counts(); }); }
  /* Opening is instant: the conversation is fetched while the pointer rests on it (without marking it read). */
  function prefetch(id) { if (S.cache[id]) return; S.cache[id] = API({ op: 'thread', id: id, peek: true }).then(function (j) { if (!j || !j.ok) delete S.cache[id]; return j; }, function () { delete S.cache[id]; return null; }); }
  /* A new email saved as a draft (not a reply): opens it in the box above the list. */
  function openDraft(n) { API({ op: 'draftbyid', draftId: n }).then(function (r) { if (!r || !r.ok) { alert((r && r.error) || 'Couldn\'t open it.'); list(); return; }
    var d = r.draft; S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, threadId: d.threadId, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at, by: d.mine ? '' : d.by };
    if (d.threadId) openThread(d.threadId); else { drawList(); window.scrollTo(0, 0); } }); }
  function staffFirst() { return (S.st && S.st.staff) || ''; }
  function sig() { return '\n\nKind regards,\n' + staffFirst() + '\nAustralian Martial Arts'; }

  function openThread(id) {
    S.open = id; S.th = null; if (S.compose && S.compose.threadId !== id) S.compose = null; S.work = null; S.ins = null; S.sug = null; S.fam = undefined; shell('<p class="note">Opening…</p>');
    var pre = S.cache[id]; delete S.cache[id];
    (pre ? pre.then(function (j) { if (j && j.ok) { var it0 = S.items.filter(function (x) { return x.id === id; })[0]; if (it0 && it0.unread) API({ op: 'modify', id: id, action: 'read' }); } return j && j.ok ? j : API({ op: 'thread', id: id }); }) : API({ op: 'thread', id: id })).then(function (j) {
      if (S.open !== id) return;
      S.cur = S.items.map(function (x) { return x.id; }).indexOf(id);
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t open it.') + '</p><button type="button" class="chip" id="emBack">Back</button>'); S.el.querySelector('#emBack').onclick = back; return; }
      S.th = j; S.fam = j.family || null; var it = S.items.filter(function (x) { return x.id === id; })[0]; if (it) it.unread = false; S.other = null;
      if (S.compose && S.compose.threadId !== id) S.compose = null; drawThread();
      // A saved draft for this email: yours opens straight away; someone else's is offered on the right.
      if (!S.compose) API({ op: 'draftget', threadId: id }).then(function (r) { if (S.open !== id || S.compose || !r || !r.ok || !r.draft) return; var d = r.draft;
        if (d.mine) { S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, threadId: id, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at }; drawThread(); }
        else { S.other = d; drawSide(); } });
      var refs = []; j.messages.forEach(function (m) { ((m.subject || '') + ' ' + (m.text || String(m.html || '').replace(/<[^>]+>/g, ' '))).replace(/\b([A-Z]{1,3}[0-9][0-9A-Z-]{3,19})\b/g, function (x) { if (refs.indexOf(x) < 0 && refs.length < 8) refs.push(x); return x; }); });
      S.links = null; API({ op: 'links', email: j.email, key: (j.family && j.family.key) || '', refs: refs }).then(function (r) { if (S.open !== id) return; S.links = r && r.ok ? r.groups : []; drawSide(); });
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
    // Everything this family has across AMA's systems, each a tap away (trials, joining, parties, private lessons, camp, holds...)
    // Tap a record to see it all here; the list button goes to that system's screen (the record is in that list).
    if (S.links && S.links.length) h += '<div class="em-card"><h4>Across AMA</h4><small style="display:block;margin:-4px 0 6px">Tap a line to see the whole record.</small>' + S.links.map(function (g, gi) { return '<div class="k"><b>' + esc(g.sys) + '</b>' +
      g.items.map(function (it, ii) { var k = gi + '_' + ii, op = S.linkOpen === k; return '<div data-lk="' + k + '" style="cursor:pointer;padding:3px 0"><small style="display:block">' + (op ? '▾ ' : '▸ ') + esc([it.when, it.what, it.status].filter(Boolean).join(' · ')) + '</small>' +
        (op ? '<div style="background:rgba(0,0,0,.03);border-radius:8px;padding:6px 8px;margin:4px 0;font-size:12.5px">' + (it.detail || []).map(function (kv) { return '<div><span style="color:#777">' + esc(kv[0]) + ':</span> ' + esc(kv[1]) + '</div>'; }).join('') + '</div>' : '') + '</div>'; }).join('') +
      (g.screen ? '<button type="button" class="chip" data-go="' + esc(g.screen) + '" style="padding:3px 10px;margin-top:4px">Go to the ' + esc(g.sys.replace(/^Mentioned in the email: /, '')) + ' screen</button>' : '') + '</div>'; }).join('') +
      (f && f.key ? '<div class="acts"><button type="button" class="chip" id="emFam2">Everything on their family page</button></div>' : '') + '</div>';
    h += '<div class="em-card"><h4>What it\'s about</h4>';
    if (!I) h += '<small>Reading the email…</small>';
    else if (I.error) h += '<small>' + esc(I.error) + '</small>';
    else {
      h += pill(I.tag) + '<div style="margin-top:6px">' + esc(I.summary || '') + '</div><div class="acts">';
      if (I.action === 'cancel' || I.tag === 'cancel') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" data-req="cancel">Log cancellation request</button>';
      if (I.action === 'hold' || I.tag === 'hold') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" data-req="hold">Log hold request</button>';
      if (I.action === 'trial' || I.tag === 'enquiry') h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" id="emTrial">Book a trial (filled in)</button>';
      if (I.party || (I.go || []).indexOf('parties') > -1) h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" id="emParty">Add party enquiry</button>';
      if (I.private || (I.go || []).indexOf('privates') > -1) h += '<button type="button" class="btn" style="width:auto;padding:7px 14px" id="emPv">Book a private lesson</button>';
      var GOL = { trials: 'Trials', close: 'Close the sale', parties: 'Birthday parties', privates: 'Private lessons', camp: 'Holiday camp', pno: 'Parents\' Night Out', holds: 'Holds', cancels: 'Cancels', grading: 'Gradings', shop: 'Shop', referrals: 'Referrals' };
      (I.go || []).forEach(function (g) { if (GOL[g]) h += '<button type="button" class="chip" data-go="' + g + '">Open ' + GOL[g] + '</button>'; });
      h += '<button type="button" class="chip" id="emAiR">Draft a reply with AI</button></div><div id="emReqMsg" class="note" style="margin-top:6px"></div>';
      if ((I.quick || []).length) h += '<h4 style="margin-top:12px">Quick replies</h4><div class="acts" style="margin-top:0">' + I.quick.slice(0, 3).map(function (q, i) { return '<button type="button" class="chip" data-quick="' + i + '" title="' + esc(q.text) + '">' + esc(q.label) + '</button>'; }).join('') + '</div>';
    }
    h += '</div>';
    if (S.other && !S.compose) h += '<div class="em-card" style="border-color:#e0a800"><h4>Draft reply</h4><b>' + esc(first(S.other.by)) + '</b> started a reply (' + esc(longWhen(S.other.at)) + ').<div style="white-space:pre-wrap;font-size:13px;max-height:120px;overflow:auto;margin-top:6px;color:#555">' + esc(String(S.other.body).slice(0, 400)) + '</div><div class="acts"><button type="button" class="btn" style="width:auto;padding:7px 14px" id="emOther">Open their draft</button></div></div>';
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
    var ng = el.querySelector('#emNoteGo'); if (ng) ng.onclick = function () { var t = el.querySelector('#emNote').value.trim(); if (!t) return; ng.disabled = true; API({ op: 'note', id: S.th.id, text: t, key: (f && f.key) || '' }).then(function (r) { reload(); if (r && r.ghl) setTimeout(function () { var x = S.el.querySelector('#emNote'); if (x) x.placeholder = 'Saved here and on their GHL contact.'; }, 400); }); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-quick]'), function (b) { b.onclick = function () { var q = I.quick[+b.dataset.quick]; S.compose = null; startReply(fill(q.text) + sig()); }; });
    if (W && W.replying) el.insertAdjacentHTML('afterbegin', '<div class="em-card" style="border-color:#b3261e"><b style="color:#b3261e">' + esc(W.replying) + ' is replying to this right now.</b><br><small>Check with them before you reply too.</small></div>');
    var ob = el.querySelector('#emOther'); if (ob) ob.onclick = function () { var d = S.other; S.compose = { to: d.to, cc: d.cc, subject: d.subject, body: d.body, threadId: d.threadId, inReplyTo: d.inReplyTo, refs: d.refs, draftId: d.draftId, savedAt: d.at, by: d.by }; S.other = null; drawThread(); var c = S.el.querySelector('#emCmp'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-lk]'), function (r) { r.onclick = function () { S.linkOpen = S.linkOpen === r.dataset.lk ? '' : r.dataset.lk; drawSide(); }; });
    var f2 = el.querySelector('#emFam2'); if (f2) f2.onclick = function () { if (window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(f.key); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { if (window.AMAOS_GO) window.AMAOS_GO(b.dataset.go); }; });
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
      if (window.AMAOS_BOOK) window.AMAOS_BOOK({ bkFirst: nm[0] || '', bkLast: nm.slice(1).join(' '), bkPhone: (f && f.mobile) || I.mobile || '', bkEmail: S.th.email || '', bkK1: kid, bkWhy: 'Email to info@: ' + [I.summary, I.facts && I.facts.age && 'age ' + I.facts.age, I.facts && I.facts.days && 'prefers ' + I.facts.days, I.facts && I.facts.experience && 'experience: ' + I.facts.experience, I.facts && I.facts.goals && 'hopes for: ' + I.facts.goals].filter(Boolean).join('; '), loc: (I.facts && I.facts.school) || (f && f.school) || I.school || '' }); };
    var pb = el.querySelector('#emParty'); if (pb) pb.onclick = function () { var P = I.party || {}, nm2 = (f && f.title) || I.from || who(S.th.messages[0].from);
      var p = { op: 'partyenq', id: S.th.id, parent: nm2, mobile: (f && f.mobile) || I.mobile || '', email: S.th.email, child: P.child || (I.students || '').split(/\s*,\s*/)[0] || '', turning: P.turning || '', kids: P.kids || '', date: P.date || '', school: P.school || (f && f.school) || '', notes: I.summary || '' };
      if (!confirm('Add a party enquiry to Birthday parties?\n\n' + p.parent + (p.child ? ' for ' + p.child + (p.turning ? ' (turning ' + p.turning + ')' : '') : '') + (p.date ? ', ' + p.date : '') + (p.kids ? ', ' + p.kids + ' kids' : '') + '\n\nNothing is sent to the family.')) return;
      pb.disabled = true; var m = el.querySelector('#emReqMsg'); m.textContent = 'Adding…';
      API(p).then(function (r) { if (r && r.ok) { m.innerHTML = '<b style="color:var(--ok,#1e6b3a)">On Birthday parties (' + esc(r.id) + ').</b> <a href="#" id="emPartyGo">Open it</a>'; var g = el.querySelector('#emPartyGo'); if (g) g.onclick = function (e) { e.preventDefault(); window.AMAOS_GO && window.AMAOS_GO('parties'); }; } else { pb.disabled = false; m.textContent = (r && r.error) || 'Couldn\'t add it.'; } }); };
    var pvb = el.querySelector('#emPv'); if (pvb) pvb.onclick = function () { var V = I.private || {};
      if (window.AMAOS_PV) window.AMAOS_PV({ family: (f && f.title) || I.from || who(S.th.messages[0].from), mobile: (f && f.mobile) || I.mobile || '', student: V.student || (I.students || '').split(/\s*,\s*/)[0] || '', notes: ['Email to info@', V.instructor && 'asked for ' + V.instructor, V.times && 'times: ' + V.times].filter(Boolean).join('; '), instructor: V.instructor || '' }); };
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
      '<div class="em-files">' + S.files.map(function (f, i) { return '<span class="chip">' + esc(f.name) + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB) <a href="#" data-rmf="' + i + '" title="Remove">×</a></span>'; }).join('') + '<label class="chip" style="cursor:pointer">Attach files<input type="file" id="emFile" multiple hidden></label></div>' +
      (c.threadId ? '<input id="emHint" placeholder="Optional: what the AI reply should say (e.g. offer Tuesday 4pm instead)" value="' + esc(c.hint || '') + '">' : '') +
      '<div class="em-row"><button type="button" class="btn" id="emSend" style="width:auto;padding:9px 18px">Send</button>' + (c.threadId ? '<button type="button" class="chip" id="emDraft">Draft a reply with AI</button>' : '') +
      '<button type="button" class="chip" id="emCancel" title="Close the box; the draft is kept">Close</button>' + (c.draftId ? '<button type="button" class="chip" id="emDiscard">Discard draft</button>' : '') +
      '<span class="note" id="emSaved">' + (c.savedAt ? (c.by ? esc(first(c.by)) + '\'s draft, saved ' : 'Draft saved ') + esc(longWhen(c.savedAt)) : '') + '</span><span class="note" id="emMsg">Sends from info@australianmartialarts.com.au, signed by you.</span></div></div>';
  }
  function groupOpts(T) { var by = {}; T.forEach(function (t) { (by[t.section] = by[t.section] || []).push(t); });
    var tag = (S.ins && S.ins.tag) || '', fit = { enquiry: /enquir|trial/i, hold: /hold|cancel/i, cancel: /hold|cancel/i, billing: /bill|pay/i, classes: /class|grad/i, events: /event|part|camp/i }[tag];
    return Object.keys(by).sort(function (a, b) { return fit ? (fit.test(b) ? 1 : 0) - (fit.test(a) ? 1 : 0) : 0; }).map(function (k) { return '<optgroup label="' + esc(k) + '">' + by[k].map(function (t) { return '<option value="' + esc(t.key) + '">' + esc(t.name) + '</option>'; }).join('') + '</optgroup>'; }).join(''); }
  function presence(on) { var id = S.compose && S.compose.threadId; clearInterval(S.pres); if (!id && on) return;
    var tid = id || S.presId; if (!tid) return; S.presId = on ? tid : '';
    API({ op: 'replying', id: tid, on: !!on }); if (on) S.pres = setInterval(function () { if (!S.compose) { presence(false); return; } API({ op: 'replying', id: tid, on: true }); }, 30000); }
  function wireCompose() {
    var box = S.el.querySelector('#emCmp'); if (!box) { if (S.presId) presence(false); return; }
    if (S.compose.threadId && S.presId !== S.compose.threadId) presence(true);
    var fi = S.el.querySelector('#emFile'); if (fi) fi.onchange = function () { Array.prototype.forEach.call(fi.files, function (f) { if (f.size > 15e6) { alert(f.name + ' is too big (15 MB at most).'); return; }
      var rd = new FileReader(); rd.onload = function () { S.files.push({ name: f.name, type: f.type || 'application/octet-stream', size: f.size, data: String(rd.result).split(',')[1] || '' }); if (S.open) drawThread(); else drawList(); }; rd.readAsDataURL(f); }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-rmf]'), function (a) { a.onclick = function (e) { e.preventDefault(); S.files.splice(+a.dataset.rmf, 1); if (S.open) drawThread(); else drawList(); }; });
    if (!S.tpls) API({ op: 'tpl', a: 'list' }).then(function (j) { S.tpls = j && j.ok ? j.items.filter(function (t) { return t.status === 'approved'; }) : []; var sel = S.el.querySelector('#emTpl'); if (sel) sel.innerHTML = '<option value="">' + (S.tpls.length ? 'Start from a template…' : 'No approved templates yet') + '</option>' + groupOpts(S.tpls); });
    var keep = function () { S.compose.to = S.el.querySelector('#emTo').value; S.compose.cc = S.el.querySelector('#emCc').value; S.compose.subject = S.el.querySelector('#emSub').value; S.compose.body = S.el.querySelector('#emBody').value; var hi = S.el.querySelector('#emHint'); if (hi) S.compose.hint = hi.value; };
    /* Saved as you type (2 seconds after you stop), in AMA OS and in Gmail's Drafts. */
    var save = function () { clearTimeout(S.saveT); S.saveT = setTimeout(function () { var c = S.compose; if (!c || !(String(c.body || '').replace(sig(), '').trim() || c.subject && !c.threadId)) return;
      var sv = S.el.querySelector('#emSaved'); if (sv) sv.textContent = 'Saving draft…';
      API({ op: 'draftsave', draftId: c.draftId || 0, to: c.to, cc: c.cc, subject: c.subject, body: c.body, threadId: c.threadId || '', inReplyTo: c.inReplyTo || '', refs: c.refs || '' }).then(function (r) {
        if (!r || !r.ok || S.compose !== c) return; c.draftId = r.draftId; c.savedAt = r.at; c.by = ''; var sv2 = S.el.querySelector('#emSaved'); if (sv2) sv2.textContent = 'Draft saved ' + longWhen(r.at);
        if (!S.el.querySelector('#emDiscard')) { var cb = S.el.querySelector('#emCancel'); if (cb) { cb.insertAdjacentHTML('afterend', '<button type="button" class="chip" id="emDiscard">Discard draft</button>'); wireDiscard(); } } }); }, 2000); };
    S.saveNow = save;
    box.oninput = function () { keep(); save(); };
    var wireDiscard = function () { var dz = S.el.querySelector('#emDiscard'); if (dz) dz.onclick = function () { if (!confirm('Discard this draft? It can\'t be got back.')) return; var c = S.compose; clearTimeout(S.saveT);
      if (c && c.draftId) API({ op: 'draftdel', draftId: c.draftId }); S.compose = null; S.files = []; presence(false); counts(); if (S.tag === 'drafts') list(); else if (S.open) drawThread(); else drawList(); }; };
    wireDiscard();
    S.el.querySelector('#emTpl').onchange = function () { var v = this.value, t = (S.tpls || []).filter(function (x) { return x.key === v; })[0]; if (!t) return; keep();
      if (S.compose.body.replace(sig(), '').trim() && !confirm('Replace what you\'ve written with this template?')) { this.value = ''; return; }
      S.compose.body = fill(t.text); if (t.subject && !S.compose.threadId) S.compose.subject = fill(t.subject); S.el.querySelector('#emBody').value = S.compose.body; S.el.querySelector('#emSub').value = S.compose.subject;
      S.el.querySelector('#emMsg').textContent = 'Template added: fill in anything in [check: …], then send.'; save(); };
    S.el.querySelector('#emCancel').onclick = function () { keep(); var c = S.compose; clearTimeout(S.saveT); if (c && (String(c.body || '').replace(sig(), '').trim())) { S.compose = c; S.saveT = 0; API({ op: 'draftsave', draftId: c.draftId || 0, to: c.to, cc: c.cc, subject: c.subject, body: c.body, threadId: c.threadId || '', inReplyTo: c.inReplyTo || '', refs: c.refs || '' }).then(function () { counts(); }); }
      S.compose = null; S.files = []; presence(false); if (S.open) drawThread(); else drawList(); };
    var d = S.el.querySelector('#emDraft'); if (d) d.onclick = function () { keep(); d.disabled = true; d.textContent = 'Writing…';
      API({ op: 'draft', id: S.compose.threadId, hint: S.compose.hint || '' }).then(function (r) { d.disabled = false; d.textContent = 'Draft a reply with AI'; if (r && r.ok) { S.compose.body = r.text; S.el.querySelector('#emBody').value = r.text; save(); S.el.querySelector('#emMsg').textContent = 'AI draft using the family\'s details: read it, fill in anything in [check: …], then send.'; } else alert((r && r.error) || 'The AI didn\'t answer.'); }); };
    S.el.querySelector('#emSend').onclick = function () { keep(); var c = S.compose, m = S.el.querySelector('#emMsg');
      if (/\[check:/i.test(c.body) || /\[check:/i.test(c.subject)) { m.innerHTML = '<span style="color:#b3261e">Fill in the [check: …] parts first.</span>'; return; }
      if (/\{(first|child|school|staff)\}/.test(c.body)) { m.innerHTML = '<span style="color:#b3261e">Replace the {…} parts first.</span>'; return; }
      if (!String(c.to || '').trim()) { m.innerHTML = '<span style="color:#b3261e">Add who it\'s to.</span>'; return; }
      var b = this; b.disabled = true; var files = S.files.slice(), left = 10;
      /* Undo send: 10 seconds to change your mind, then it goes. */
      var bar = document.createElement('div'); bar.className = 'em-undo'; bar.innerHTML = '<span>Sending to ' + esc(c.to) + ' in <b>10</b>…</span><button type="button">Undo</button>'; document.body.appendChild(bar);
      var tick = setInterval(function () { left--; var x = bar.querySelector('b'); if (x) x.textContent = left; if (left <= 0) { clearInterval(tick); go(); } }, 1000);
      bar.querySelector('button').onclick = function () { clearInterval(tick); bar.remove(); b.disabled = false; m.textContent = 'Not sent. Change anything you like, then press Send again.'; };
      function go() { bar.querySelector('span').textContent = 'Sending…'; bar.querySelector('button').remove(); m.textContent = 'Sending…';
      clearTimeout(S.saveT);
      API({ op: 'send', to: c.to, cc: c.cc, subject: c.subject, body: c.body, threadId: c.threadId, inReplyTo: c.inReplyTo, refs: c.refs, files: files, draftId: c.draftId || 0 }).then(function (r) {
        bar.remove();
        if (r && r.ok) { var t = c.threadId; S.compose = null; S.files = []; presence(false); if (t) openThread(t); else { S.box = 'sent'; S.tag = ''; list(); } } else { b.disabled = false; m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Not sent.') + '</span>'; } }, function () { bar.remove(); b.disabled = false; m.innerHTML = '<span style="color:#b3261e">Not sent: no connection. Try again.</span>'; }); } };
  }

  /* Keyboard shortcuts for the desk (only on the Email screen, never while typing). */
  document.addEventListener('keydown', function (e) {
    var t = document.getElementById('tabEmail'); if (!t || t.hidden || !S.el || e.metaKey || e.ctrlKey || e.altKey) return;
    var tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable); if (typing) { if (e.key === 'Escape') tg.blur(); return; }
    var k = e.key.toLowerCase(), it = S.items[S.cur];
    if (k === '/') { e.preventDefault(); if (S.open) back(); setTimeout(function () { var q = S.el.querySelector('#emQ'); if (q) q.focus(); }, 0); return; }
    if (k === 'j' || k === 'k') { e.preventDefault(); if (!S.items.length) return; S.cur = Math.max(0, Math.min(S.items.length - 1, S.cur + (k === 'j' ? 1 : -1)));
      if (S.open) openThread(S.items[S.cur].id); else { drawList(); var r = S.el.querySelector('.em-it.cur'); if (r) { r.scrollIntoView({ block: 'nearest' }); prefetch(S.items[S.cur].id); } } return; }
    if ((k === 'enter' || k === 'o') && !S.open && it) { e.preventDefault(); openThread(it.id); return; }
    if (k === 'u' || k === 'escape') { if (S.open) { e.preventDefault(); back(); } return; }
    if (k === 'x' && !S.open && it) { e.preventDefault(); if (S.sel[it.id]) delete S.sel[it.id]; else S.sel[it.id] = 1; drawList(); return; }
    if (k === 'r' && S.open && S.th) { e.preventDefault(); startReply(''); return; }
    if ((k === 'e' || k === 'd') && (S.open || it)) { e.preventDefault(); var id = S.open || it.id, a = k === 'e' ? 'archive' : 'done';
      var nx = S.items[S.items.map(function (x) { return x.id; }).indexOf(id) + 1];
      API(a === 'done' ? { op: 'done', id: id } : { op: 'modify', id: id, action: 'archive' }).then(function () { counts(); });
      S.items = S.items.filter(function (x) { return x.id !== id; });
      if (S.open) { if (nx) openThread(nx.id); else back(); } else { if (S.cur >= S.items.length) S.cur = S.items.length - 1; drawList(); } }
  });
  /* Any screen can start an email to a family: opens Email with a new email to them (and a template that fits, if one is approved). */
  window.AMAOS_EMAIL_TO = function (to, name) { S.open = null; S.tag = S.tag || 'families'; S.compose = { to: to || '', subject: '', body: 'Hi ' + (first(name) || 'there') + ',\n\n' + sig().replace(/^\n\n/, '\n\n') }; if (window.AMAOS_GO) window.AMAOS_GO('email'); };
  window.AMA_EMAIL = {
    open: function (el) { S.el = el; if (S.want) { start(); return; } if (S.st && S.st.connected && S.open && S.th) { drawThread(); return; } if (S.st && S.st.connected) { if (S.items.length) { drawList(); counts(); } else list(); return; } start(); },
    show: function (id) { S.want = id; S.open = null; }, // the family page opens an email here (then goes to the Email screen)
    queue: function (tag) { S.tag = tag || 'waiting'; S.open = null; S.items = []; }
  };
  var t0 = document.getElementById('tabEmail'); if (t0 && !t0.hidden && !t0.querySelector('.em-wrap')) window.AMA_EMAIL.open(t0);
})();
