/* 10 Dec 2026 (Mark): Email. The shared info@ Gmail inbox inside AMA OS for front desk and management: inbox, unread, starred, sent,
   search, read a conversation, reply (with an AI draft to edit first), new email, archive, star, read/unread, and the AMA family each email is from. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, box: 'inbox', q: '', items: [], next: '', open: null, th: null, busy: false, compose: null, st: null };
  var TZ = 'Australia/Sydney';
  function when(ms) { var d = new Date(ms), now = new Date(), same = d.toDateString() === now.toDateString();
    return same ? d.toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-AU', { timeZone: TZ, day: 'numeric', month: 'short' }); }
  function who(f) { var m = String(f || '').match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/); return m ? (m[1].trim() || m[2]) : String(f || ''); }
  function addr(f) { var m = String(f || '').match(/<([^>]+)>/); return m ? m[1] : String(f || '').trim(); }
  var CSS = '<style>.em-wrap{max-width:1100px}.em-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 12px}.em-top input{flex:1;min-width:200px;padding:9px 11px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit}' +
    '.em-list{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;overflow:hidden}.em-it{display:grid;grid-template-columns:24px 190px 1fr 64px;gap:10px;align-items:center;padding:10px 14px;border-top:1px solid var(--line,#eee);cursor:pointer}' +
    '.em-it:first-child{border-top:0}.em-it:hover{background:rgba(0,0,0,.025)}.em-it.u .f,.em-it.u .s{font-weight:700}.em-it .f,.em-it .s{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.em-it .sn{color:#888;font-weight:400}.em-it .d{font-size:12.5px;color:#777;text-align:right}' +
    '.em-star{background:none;border:0;cursor:pointer;font-size:16px;color:#bbb;padding:0}.em-star.on{color:#e6a400}@media(max-width:700px){.em-it{grid-template-columns:20px 1fr 54px}.em-it .f{grid-column:2}.em-it .s{grid-column:2/4}}' +
    '.em-msg{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:0 0 10px}.em-msg .h{display:flex;justify-content:space-between;gap:10px;font-size:13.5px}.em-msg .b{margin-top:10px;font-size:14.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}' +
    '.em-msg iframe{width:100%;border:0;min-height:120px;margin-top:8px}.em-fam{background:#eef7f0;border:1px solid #cfe8d6;border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:14px}.em-cmp{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;padding:14px 16px;margin:10px 0}' +
    '.em-cmp input,.em-cmp textarea{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}.em-cmp textarea{min-height:200px}.em-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}</style>';

  function shell(inner) { S.el.innerHTML = CSS + '<div class="em-wrap"><h2 class="sec">Email <span class="tsum" style="font-weight:400">info@australianmartialarts.com.au</span></h2>' + inner + '</div>'; }

  function start() {
    shell('<p class="note">Loading the inbox…</p>');
    // Google sends the person back with the connect result as ?gm=...; show it once, then tidy the address.
    try { var gm = new URLSearchParams(location.search).get('gm'); if (gm) { S.gm = gm; history.replaceState(history.state, '', location.pathname + location.hash); } } catch (e) {}
    API({ op: 'status' }).then(function (j) {
      S.st = j;
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      if (!j.connected) { shell('<div class="em-msg"><b>The info@ inbox isn\'t connected yet.</b><p class="note">' + (S.gm ? '<b>' + esc(S.gm) + '</b> ' : '') + (j.why ? esc(j.why) + ' ' : '') + (j.canConnect ? 'Press Connect, sign in as info@australianmartialarts.com.au and allow AMA OS. It only needs doing once.' : 'Mark connects it once; then it shows here for the front desk and management.') + '</p>' +
        (j.canConnect ? '<button type="button" class="btn" id="emConn" style="width:auto;padding:9px 18px">Connect Gmail</button> <span class="note" id="emConnMsg"></span>' : '') + '</div>');
        var c = S.el.querySelector('#emConn'); if (c) c.onclick = function () { c.disabled = true; API({ op: 'connect' }).then(function (r) { if (r && r.ok && r.url) location.href = r.url; else { c.disabled = false; S.el.querySelector('#emConnMsg').textContent = (r && r.error) || 'Couldn\'t start.'; } }); };
        return; }
      list();
    }).catch(function () { shell('<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'); });
  }

  function list(more) {
    if (!more) { S.items = []; S.next = ''; }
    S.busy = true; drawList();
    API({ op: 'list', box: S.box, q: S.q, page: more ? S.next : '' }).then(function (j) {
      S.busy = false; if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'); return; }
      S.items = S.items.concat(j.items); S.next = j.next; drawList();
    }).catch(function () { S.busy = false; drawList(); });
  }

  function drawList() {
    var h = '<div class="em-top"><button type="button" class="btn" id="emNew" style="width:auto;padding:9px 16px">New email</button>' +
      [['inbox', 'Inbox'], ['unread', 'Unread'], ['starred', 'Starred'], ['sent', 'Sent'], ['all', 'All mail']].map(function (b) { return '<button type="button" class="chip" data-box="' + b[0] + '" aria-pressed="' + (S.box === b[0]) + '">' + b[1] + '</button>'; }).join('') +
      '<input id="emQ" placeholder="Search email (name, subject, words)" value="' + esc(S.q) + '"></div>';
    if (S.compose && !S.open) h += composeBox();
    h += '<div class="em-list">' + (S.items.length ? S.items.map(function (x) {
      return '<div class="em-it' + (x.unread ? ' u' : '') + '" data-th="' + esc(x.id) + '"><button type="button" class="em-star' + (x.starred ? ' on' : '') + '" data-star="' + esc(x.id) + '" title="Star">★</button><div class="f">' + esc(S.box === 'sent' ? 'To: ' + who(x.to) : who(x.from)) + (x.n > 1 ? ' <span class="sn">(' + x.n + ')</span>' : '') + '</div>' +
        '<div class="s">' + esc(x.subject) + ' <span class="sn">– ' + esc(x.snippet) + '</span></div><div class="d">' + when(x.at) + '</div></div>'; }).join('') : '<p class="note" style="padding:14px">' + (S.busy ? 'Loading…' : 'Nothing here.') + '</p>') + '</div>' +
      (S.next ? '<div class="em-row"><button type="button" class="chip" id="emMore">' + (S.busy ? 'Loading…' : 'Show more') + '</button></div>' : '');
    shell(h); wireList();
  }

  function wireList() {
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-box]'), function (b) { b.onclick = function () { S.box = b.dataset.box; list(); }; });
    var q = S.el.querySelector('#emQ'); q.onkeydown = function (e) { if (e.key === 'Enter') { S.q = q.value.trim(); list(); } };
    S.el.querySelector('#emNew').onclick = function () { S.compose = { to: '', subject: '', body: '' }; drawList(); };
    var m = S.el.querySelector('#emMore'); if (m) m.onclick = function () { list(true); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-th]'), function (r) { r.onclick = function (e) { if (e.target.closest('[data-star]')) return; openThread(r.dataset.th); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-star]'), function (b) { b.onclick = function () { var x = S.items.filter(function (i) { return i.id === b.dataset.star; })[0]; x.starred = !x.starred; b.classList.toggle('on', x.starred); API({ op: 'modify', id: x.id, action: x.starred ? 'star' : 'unstar' }); }; });
    wireCompose();
  }

  function openThread(id) {
    S.open = id; S.th = null; S.compose = null; shell('<p class="note">Opening…</p>');
    API({ op: 'thread', id: id }).then(function (j) {
      if (!j || !j.ok) { shell('<p class="msg err">' + esc((j && j.error) || 'Couldn\'t open it.') + '</p><button type="button" class="chip" id="emBack">Back</button>'); S.el.querySelector('#emBack').onclick = back; return; }
      S.th = j; var it = S.items.filter(function (x) { return x.id === id; })[0]; if (it) it.unread = false; drawThread();
    });
  }
  function back() { S.open = null; S.th = null; S.compose = null; drawList(); }

  function drawThread() {
    var j = S.th, ms = j.messages, last = ms[ms.length - 1];
    var h = '<div class="em-row" style="margin:0 0 12px"><button type="button" class="chip" id="emBack">← Back</button><button type="button" class="chip" data-act="archive">Archive</button><button type="button" class="chip" data-act="unread">Mark unread</button><button type="button" class="btn" id="emReply" style="width:auto;padding:8px 16px">Reply</button></div>' +
      '<h3 style="margin:0 0 10px">' + esc(ms[0].subject || '(no subject)') + '</h3>';
    if (j.family) h += '<div class="em-fam"><b>AMA family:</b> ' + esc(j.family.name) + (j.family.school ? ' · ' + esc(j.family.school) : '') + (j.family.mobile ? ' · ' + esc(j.family.mobile) : '') + ' <a href="#" id="emFam">Open their family page</a></div>';
    h += ms.map(function (m, i) {
      return '<div class="em-msg"><div class="h"><div><b>' + esc(who(m.from)) + '</b> <span class="tsum">&lt;' + esc(addr(m.from)) + '&gt;</span><div class="tsum">To: ' + esc(m.to) + (m.cc ? ' · Cc: ' + esc(m.cc) : '') + '</div></div><div class="tsum">' + new Date(m.at).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</div></div>' +
        (m.html ? '<iframe sandbox="" data-i="' + i + '"></iframe>' : '<div class="b">' + esc(m.text) + '</div>') +
        (m.files.length ? '<div class="em-row">' + m.files.map(function (f, k) { return '<button type="button" class="chip" data-att="' + i + ':' + k + '">📎 ' + esc(f.name) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
    if (S.compose) h += composeBox();
    shell(h);
    Array.prototype.forEach.call(S.el.querySelectorAll('iframe[data-i]'), function (f) { var m = ms[+f.dataset.i]; f.srcdoc = '<base target="_blank"><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;margin:0;color:#222;word-break:break-word}img{max-width:100%;height:auto}</style>' + m.html;
      f.onload = function () { try { f.style.height = (f.contentDocument.body.scrollHeight + 20) + 'px'; } catch (e) { f.style.height = '500px'; } }; });
    S.el.querySelector('#emBack').onclick = back;
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-act]'), function (b) { b.onclick = function () { API({ op: 'modify', id: j.id, action: b.dataset.act }).then(function () { if (b.dataset.act === 'archive') S.items = S.items.filter(function (x) { return x.id !== j.id; }); else { var it = S.items.filter(function (x) { return x.id === j.id; })[0]; if (it) it.unread = true; } back(); }); }; });
    S.el.querySelector('#emReply').onclick = function () { var re = /^re:/i.test(ms[0].subject) ? ms[0].subject : 'Re: ' + ms[0].subject, fr = addr(last.from).toLowerCase() === 'info@australianmartialarts.com.au' ? last.to : addr(last.from);
      S.compose = { to: fr, subject: re, body: '', threadId: j.id, inReplyTo: last.msgId, refs: last.refs }; drawThread(); var t = S.el.querySelector('#emBody'); if (t) t.focus(); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-att]'), function (b) { b.onclick = function () { var p = b.dataset.att.split(':'), m = ms[+p[0]], f = m.files[+p[1]]; b.textContent = 'Opening…';
      API({ op: 'attachment', msg: m.id, att: f.id }).then(function (r) { b.textContent = '📎 ' + f.name; if (!r || !r.ok) { alert((r && r.error) || 'Couldn\'t open it.'); return; }
        var bin = atob(r.data.replace(/-/g, '+').replace(/_/g, '/')), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([u8], { type: f.type || 'application/octet-stream' })), a = document.createElement('a'); a.href = url; a.download = f.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); }); }; });
    var fam = S.el.querySelector('#emFam'); if (fam) fam.onclick = function (e) { e.preventDefault(); try { if (window.AMAOS_OPEN_FAMILY) window.AMAOS_OPEN_FAMILY(j.family.mobile || j.family.name); else location.hash = '#/family'; } catch (x) {} };
    wireCompose();
  }

  function composeBox() {
    var c = S.compose;
    return '<div class="em-cmp" id="emCmp"><b>' + (c.threadId ? 'Reply' : 'New email') + '</b><input id="emTo" placeholder="To" value="' + esc(c.to) + '"><input id="emCc" placeholder="Cc (optional)" value="' + esc(c.cc || '') + '"><input id="emSub" placeholder="Subject" value="' + esc(c.subject) + '">' +
      '<textarea id="emBody" placeholder="Write your email…">' + esc(c.body) + '</textarea>' +
      '<div class="em-row"><button type="button" class="btn" id="emSend" style="width:auto;padding:9px 18px">Send</button>' + (c.threadId ? '<button type="button" class="chip" id="emDraft">Draft a reply with AI</button>' : '') +
      '<button type="button" class="chip" id="emCancel">Cancel</button><span class="note" id="emMsg">Sends from info@australianmartialarts.com.au.</span></div></div>';
  }
  function wireCompose() {
    var box = S.el.querySelector('#emCmp'); if (!box) return;
    var keep = function () { S.compose.to = S.el.querySelector('#emTo').value; S.compose.cc = S.el.querySelector('#emCc').value; S.compose.subject = S.el.querySelector('#emSub').value; S.compose.body = S.el.querySelector('#emBody').value; };
    box.oninput = keep;
    S.el.querySelector('#emCancel').onclick = function () { S.compose = null; if (S.open) drawThread(); else drawList(); };
    var d = S.el.querySelector('#emDraft'); if (d) d.onclick = function () { d.disabled = true; d.textContent = 'Writing…';
      API({ op: 'draft', id: S.compose.threadId }).then(function (r) { d.disabled = false; d.textContent = 'Draft a reply with AI'; if (r && r.ok) { S.compose.body = r.text; S.el.querySelector('#emBody').value = r.text; S.el.querySelector('#emMsg').textContent = 'AI draft: read it, fill in anything in [square brackets], then send.'; } else alert((r && r.error) || 'The AI didn\'t answer.'); }); };
    S.el.querySelector('#emSend').onclick = function () { keep(); var c = S.compose, m = S.el.querySelector('#emMsg');
      if (/\[check:/i.test(c.body)) { m.innerHTML = '<span style="color:#b3261e">Fill in the [check: …] parts first.</span>'; return; }
      if (!confirm('Send this email to ' + c.to + '?')) return;
      var b = this; b.disabled = true; m.textContent = 'Sending…';
      API({ op: 'send', to: c.to, cc: c.cc, subject: c.subject, body: c.body, threadId: c.threadId, inReplyTo: c.inReplyTo, refs: c.refs }).then(function (r) {
        if (r && r.ok) { var t = c.threadId; S.compose = null; if (t) openThread(t); else { S.box = 'sent'; list(); } } else { b.disabled = false; m.innerHTML = '<span style="color:#b3261e">' + esc((r && r.error) || 'Not sent.') + '</span>'; } }); };
  }

  window.AMA_EMAIL = { open: function (el) { S.el = el; if (S.st && S.st.connected && S.items.length && !S.open) { drawList(); return; } start(); } };
  var t0 = document.getElementById('tabEmail'); if (t0 && !t0.hidden && !t0.querySelector('.em-wrap')) window.AMA_EMAIL.open(t0);
})();
