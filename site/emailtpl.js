/* 10 Dec 2026 (Mark): Settings > Email templates. Two parts:
   1. Reply templates: ready-made replies for the info@ inbox, organised by section. Staff only see one once Mark approves it; any change
      sends it back for his OK. Mark and Tate add, edit, move between sections and create new sections.
   2. Automatic emails (nurture): every email AMA sends families automatically (trial, after-trial, first 30 days, yearly, holds,
      cancellations, camps, events, promotions), organised by system, like SMS features: see the real email, edit it, switch it on or off,
      AI suggestions, add new ones. The hub still sends them; nothing here sends until they move across in one go. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, tab: 'auto', items: [], autos: [], open: '', canEdit: false, canApprove: false, ai: {}, adding: false, html: {}, q: '' };
  try { S.tab = sessionStorage.getItem('amaosEtTab') || 'auto'; } catch (e) {}
  var ST = { approved: ['Approved', '#1e6b3a'], draft: ['Needs Mark’s OK', '#8a5a00'], off: ['Off', '#888'] };
  var CSS = '<style>.et-wrap{max-width:1000px}.et-tabs{display:flex;gap:8px;margin:6px 0 12px;flex-wrap:wrap}.et-sec{margin:18px 0 6px;font-weight:800;display:flex;gap:8px;align-items:center}.et-sec small{font-weight:400;color:#777}' +
    '.et-row{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:12px;margin:0 0 8px}' +
    '.et-h{display:flex;gap:10px;align-items:center;padding:11px 14px;cursor:pointer}.et-h .n{flex:1;min-width:0}.et-h .n small{display:block;color:#777;font-weight:400}.et-st{font-size:11.5px;font-weight:700;border:1px solid currentColor;border-radius:999px;padding:1px 8px;white-space:nowrap}' +
    '.et-b{padding:0 14px 14px}.et-b input,.et-b textarea,.et-b select{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}.et-b textarea{min-height:260px}' +
    '.et-b label{font-size:12.5px;color:#777;display:block;margin-top:6px}.et-pre{white-space:pre-wrap;background:rgba(0,0,0,.03);border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.5}.et-pre i,.et-b mark{font-style:normal;background:#fff3c4;border-radius:4px;padding:0 2px;color:inherit}' +
    '.et-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center}.et-ai{border:1px dashed #9bc4a8;border-radius:10px;padding:10px 12px;margin-top:10px}.et-frame{width:100%;height:560px;border:1px solid var(--line,#ddd);border-radius:10px;background:#fff;margin-top:6px}' +
    '.et-sw{position:relative;width:40px;height:22px;flex:none}.et-sw input{opacity:0;width:0;height:0}.et-sw i{position:absolute;inset:0;background:#ccc;border-radius:22px;transition:.2s;cursor:pointer}.et-sw i:before{content:"";position:absolute;width:16px;height:16px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}.et-sw input:checked+i{background:#1e6b3a}.et-sw input:checked+i:before{transform:translateX(18px)}' +
    '.et-new{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:12px;padding:12px 14px;margin:8px 0}.et-new input,.et-new select{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}' +
    'html[data-theme=dark] .et-pre i,html[data-theme=dark] .et-b mark{background:rgba(255,200,0,.25)}</style>';
  function hi(t) { return esc(t).replace(/\{(first|child|school|staff)\}|\[[^\]\n]{1,40}\]/g, function (m) { return '<i>' + m + '</i>'; }); }
  function msg(t) { var m = S.el.querySelector('#etMsg'); if (m) m.textContent = t; }

  function load() {
    S.el.innerHTML = CSS + '<div class="et-wrap"><h2 class="sec">Email templates</h2><p class="note">Loading…</p></div>';
    Promise.all([API({ op: 'tpl', a: 'list' }), API({ op: 'auto', a: 'list' })]).then(function (r) {
      var j = r[0], k = r[1];
      if (!j || !j.ok) { S.el.querySelector('.note').textContent = (j && j.error) || 'Couldn\'t load.'; return; }
      S.items = j.items; S.canEdit = j.canEdit; S.canApprove = j.canApprove; S.autos = k && k.ok ? k.items : []; draw();
    });
  }
  function sections(list, f) { var o = []; list.forEach(function (t) { if (o.indexOf(t[f]) < 0) o.push(t[f]); }); return o; }

  function draw() {
    var h = '<div class="et-wrap"><h2 class="sec">Email templates</h2><div class="et-tabs">' +
      '<button type="button" class="chip" data-tab="auto" aria-pressed="' + (S.tab === 'auto') + '">Automatic emails (nurture) <b>' + S.autos.length + '</b></button>' +
      '<button type="button" class="chip" data-tab="reply" aria-pressed="' + (S.tab === 'reply') + '">Reply templates <b>' + S.items.length + '</b></button></div><div id="etMsg" class="note"></div>';
    h += S.tab === 'auto' ? drawAuto() : drawReply();
    S.el.innerHTML = CSS + h + '</div>'; wire();
  }

  /* ---------- Automatic emails */
  function drawAuto() {
    var secs = sections(S.autos, 'system'), on = S.autos.filter(function (x) { return x.wantOn; }).length;
    var h = '<div class="box" style="margin:0 0 10px"><b>Nothing here sends.</b> These are the emails AMA sends families automatically, still sent by the hub today. Your switches and edits are saved here and take effect when the emails move across to AMA OS, all in one go (each is switched off in the hub at the same moment). ' + on + ' of ' + S.autos.length + ' switched on.</div>' +
      '<div class="et-acts" style="margin:0 0 6px"><input id="etQ" placeholder="Search the emails" value="' + esc(S.q) + '" style="flex:1;min-width:200px;padding:9px 11px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit">' +
      (S.canEdit ? '<button type="button" class="btn" id="etAddA" style="width:auto;padding:8px 16px">+ Add an email</button>' : '') + '</div>';
    if (S.adding === 'auto') h += '<div class="et-new"><b>New automatic email</b><label>Section (system)</label><select id="etNsS">' + secs.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '<option value="__new">+ New section…</option></select><input id="etNsN" placeholder="New section name" hidden>' +
      '<label>Name</label><input id="etNn" placeholder="e.g. Day 60: first grading coming up"><label>When it sends</label><input id="etNt" placeholder="e.g. 60 days after their start date, 10am">' +
      '<div class="et-acts"><button type="button" class="btn" id="etNgoA" style="width:auto;padding:8px 16px">Add</button><button type="button" class="chip" id="etNx">Cancel</button></div><p class="note">New emails are saved here with your wording. They\'re built and switched on when the emails move across.</p></div>';
    var q = S.q.toLowerCase(), list = S.autos.filter(function (x) { return !q || (x.name + ' ' + x.system + ' ' + x.trigger + ' ' + (x.subject || x.hubSubject) + ' ' + (x.text || x.hubText)).toLowerCase().indexOf(q) > -1; });
    secs.forEach(function (sec) { var L = list.filter(function (x) { return x.system === sec; }); if (!L.length) return;
      h += '<div class="et-sec">' + esc(sec) + ' <small>' + L.filter(function (x) { return x.wantOn; }).length + ' of ' + L.length + ' on</small></div>' + L.map(rowAuto).join(''); });
    return h;
  }
  function rowAuto(x) { var open = S.open === x.key, A = S.ai[x.key], edited = !!(x.text || x.subject);
    var stp = x.owner === 'hub' ? ['Sent by the hub', '#1d5f8a'] : x.owner === 'amaos' ? ['Sent by AMA OS', '#1e6b3a'] : ['Added here, not built yet', '#8a5a00'];
    var h = '<div class="et-row" data-k="' + esc(x.key) + '"><div class="et-h" data-o="' + esc(x.key) + '"><div class="n"><b>' + esc(x.name) + '</b><small>' + esc(x.trigger) + (edited ? ' · edited' : '') + '</small></div><span class="et-st" style="color:' + stp[1] + '">' + stp[0] + '</span>' +
      '<label class="et-sw" title="Switch on or off (takes effect when it moves across)"><input type="checkbox" data-tog="' + esc(x.key) + '"' + (x.wantOn ? ' checked' : '') + (S.canEdit ? '' : ' disabled') + '><i></i></label><span class="tsum">' + (open ? '▲' : '▼') + '</span></div>';
    if (!open) return h + '</div>';
    var subj = x.subject || x.hubSubject, text = x.text || x.hubText;
    h += '<div class="et-b">';
    if (x.html) h += '<div class="et-acts" style="margin-top:0"><button type="button" class="chip" data-a="prev">' + (S.html[x.key] ? 'Hide the real email' : 'See the real email (as families get it)') + '</button></div>' + (S.html[x.key] ? '<iframe class="et-frame" sandbox="" data-frame="' + esc(x.key) + '"></iframe><p class="tsum">Shown with sample details (a Marrickville family).</p>' : '');
    if (!S.canEdit) return h + '<div style="margin-top:8px"><b>Subject:</b> ' + hi(subj) + '</div><div class="et-pre" style="margin-top:6px">' + hi(text) + '</div></div></div>';
    h += '<label>Subject</label><input data-f="subject" value="' + esc(subj) + '"><label>Message' + (edited ? ' (your edited version; the hub still sends its own until this moves across)' : ' (the wording the hub sends now)') + '</label><textarea data-f="text">' + esc(text) + '</textarea>' +
      '<p class="tsum">Words in [square brackets] are filled in for each family. ' + (x.edited ? 'Last changed by ' + esc(x.edited) + '.' : '') + '</p>' +
      '<div class="et-acts"><button type="button" class="btn" data-a="asave" style="width:auto;padding:8px 16px">Save</button><button type="button" class="chip" data-a="aai">AI: suggest a better version</button>' +
      (edited && !x.custom ? '<button type="button" class="chip" data-a="areset">Back to the hub\'s wording</button>' : '') + '<button type="button" class="chip" data-a="ameta">Name, section, when it sends</button>' + (x.custom ? '<button type="button" class="chip" data-a="aremove">Remove</button>' : '') + '<span class="note" data-m="1"></span></div>';
    if (S.metaOpen === x.key) h += '<div class="et-new"><label>Name</label><input data-m2="name" value="' + esc(x.name) + '"><label>Section (system)</label><input data-m2="system" list="etSys" value="' + esc(x.system) + '"><datalist id="etSys">' + sections(S.autos, 'system').map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>' +
      '<label>When it sends</label><input data-m2="trigger" value="' + esc(x.trigger) + '"><label>Note</label><input data-m2="note" value="' + esc(x.note) + '"><div class="et-acts"><button type="button" class="btn" data-a="ametasave" style="width:auto;padding:8px 16px">Save</button></div></div>';
    if (A) h += '<div class="et-ai">' + (A.busy ? 'Thinking…' : A.error ? esc(A.error) : '<b>AI suggestion</b> <span class="tsum">' + esc(A.why) + '</span>' + (A.subject ? '<div style="margin-top:6px"><b>Subject:</b> ' + hi(A.subject) + '</div>' : '') + '<div class="et-pre" style="margin-top:6px">' + hi(A.text) + '</div><div class="et-acts"><button type="button" class="chip" data-a="use">Use this (then Save)</button><button type="button" class="chip" data-a="aix">Dismiss</button></div>') + '</div>';
    return h + '</div></div>';
  }

  /* ---------- Reply templates */
  function drawReply() {
    var secs = sections(S.items, 'section'), waiting = S.items.filter(function (t) { return t.status === 'draft'; }).length;
    var h = '<p class="note">Ready-made replies for the info@ inbox. Staff pick one when replying and the family\'s details are filled in for them. A template shows in Email only once Mark approves it, and any change sends it back for his OK. Nothing is sent automatically.</p>' +
      '<p class="note">Placeholders: <b>{first}</b> parent\'s first name, <b>{child}</b> child\'s name, <b>{school}</b> AMA school, <b>{staff}</b> your first name. Anything in <b>[check: …]</b> must be filled in before the email can be sent.</p>' +
      (waiting && S.canEdit ? '<div class="box" style="margin:10px 0"><b>' + waiting + ' template' + (waiting > 1 ? 's' : '') + ' waiting for Mark\'s OK.</b> ' + (S.canApprove ? 'Open each one, read it, and press Approve.' : 'Mark approves them here.') + '</div>' : '') +
      (S.canEdit ? '<div class="et-acts" style="margin:6px 0 4px"><button type="button" class="btn" id="etAdd" style="width:auto;padding:8px 16px">+ New template</button></div>' : '');
    if (S.adding === 'reply') h += '<div class="et-new"><b>New template</b><label>Section</label><select id="etNsS">' + secs.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '<option value="__new">+ New section…</option></select><input id="etNsN" placeholder="New section name" hidden>' +
      '<label>Name</label><input id="etNn" placeholder="e.g. Uniform sizes"><div class="et-acts"><button type="button" class="btn" id="etNgo" style="width:auto;padding:8px 16px">Add</button><button type="button" class="chip" id="etNx">Cancel</button></div></div>';
    secs.forEach(function (sec) { h += '<div class="et-sec">' + esc(sec) + '</div>' + S.items.filter(function (t) { return t.section === sec; }).map(rowReply).join(''); });
    if (!S.items.length) h += '<p class="note">No templates yet.</p>';
    return h;
  }
  function rowReply(t) { var st = ST[t.status] || ST.draft, open = S.open === t.key, A = S.ai[t.key];
    var h = '<div class="et-row" data-k="' + esc(t.key) + '"><div class="et-h" data-o="' + esc(t.key) + '"><div class="n"><b>' + esc(t.name) + '</b></div><span class="et-st" style="color:' + st[1] + '">' + st[0] + '</span><span class="tsum">' + (open ? '▲' : '▼') + '</span></div>';
    if (!open) return h + '</div>';
    h += '<div class="et-b">';
    if (!S.canEdit) return h + (t.subject ? '<div><b>Subject:</b> ' + hi(t.subject) + '</div>' : '') + '<div class="et-pre">' + hi(t.text) + '</div></div></div>';
    var secs = sections(S.items, 'section');
    h += '<label>Name</label><input data-f="name" value="' + esc(t.name) + '"><label>Section</label><select data-f="section">' + secs.map(function (x) { return '<option' + (x === t.section ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '<option value="__new">+ New section…</option></select><input data-f="newsec" placeholder="New section name" hidden>' +
      '<label>Subject (for new emails; replies keep the conversation\'s subject)</label><input data-f="subject" value="' + esc(t.subject) + '">' +
      '<label>Message</label><textarea data-f="text">' + esc(t.text) + '</textarea>' +
      '<div class="tsum">' + (t.edited ? 'Last changed by ' + esc(t.edited) + '. ' : '') + (t.approved && t.status === 'approved' ? 'Approved by ' + esc(t.approved) + '.' : '') + '</div>' +
      '<div class="et-acts"><button type="button" class="btn" data-a="save" style="width:auto;padding:8px 16px">Save' + (S.canApprove ? '' : ' (goes to Mark for OK)') + '</button>' +
      (S.canApprove ? '<button type="button" class="btn" data-a="saveok" style="width:auto;padding:8px 16px">Save and approve</button>' : '') +
      (S.canApprove && t.status !== 'approved' ? '<button type="button" class="chip" data-a="approve">Approve as it is</button>' : '') +
      '<button type="button" class="chip" data-a="ai">AI: suggest a better version</button>' + (t.status !== 'off' ? '<button type="button" class="chip" data-a="off">Switch off</button>' : '') +
      (t.custom ? '<button type="button" class="chip" data-a="remove">Remove</button>' : '') + '<span class="note" data-m="1"></span></div>';
    if (A) h += '<div class="et-ai">' + (A.busy ? 'Thinking…' : A.error ? esc(A.error) : '<b>AI suggestion</b> <span class="tsum">' + esc(A.why) + '</span>' + (A.subject ? '<div style="margin-top:6px"><b>Subject:</b> ' + hi(A.subject) + '</div>' : '') + '<div class="et-pre" style="margin-top:6px">' + hi(A.text) + '</div><div class="et-acts"><button type="button" class="chip" data-a="use">Use this (then Save)</button><button type="button" class="chip" data-a="aix">Dismiss</button></div>') + '</div>';
    return h + '</div></div>';
  }

  function wire() {
    var $$ = function (q) { return Array.prototype.slice.call(S.el.querySelectorAll(q)); };
    $$('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.tab; S.open = ''; S.adding = false; try { sessionStorage.setItem('amaosEtTab', S.tab); } catch (e) {} draw(); }; });
    var q = S.el.querySelector('#etQ'); if (q) q.oninput = function () { S.q = q.value; var pos = q.selectionStart; draw(); var n = S.el.querySelector('#etQ'); n.focus(); n.setSelectionRange(pos, pos); };
    var add = S.el.querySelector('#etAdd'); if (add) add.onclick = function () { S.adding = 'reply'; draw(); };
    var addA = S.el.querySelector('#etAddA'); if (addA) addA.onclick = function () { S.adding = 'auto'; draw(); };
    var nx = S.el.querySelector('#etNx'); if (nx) nx.onclick = function () { S.adding = false; draw(); };
    var nss = S.el.querySelector('#etNsS'); if (nss) nss.onchange = function () { S.el.querySelector('#etNsN').hidden = nss.value !== '__new'; if (nss.value === '__new') S.el.querySelector('#etNsN').focus(); };
    var secOf = function () { var v = nss ? nss.value : ''; return v === '__new' ? S.el.querySelector('#etNsN').value.trim() : v; };
    var ng = S.el.querySelector('#etNgo'); if (ng) ng.onclick = function () { ng.disabled = true; API({ op: 'tpl', a: 'add', section: secOf(), name: S.el.querySelector('#etNn').value }).then(function (r) { S.adding = false; if (r && r.ok) S.open = r.key; load(); }); };
    var nga = S.el.querySelector('#etNgoA'); if (nga) nga.onclick = function () { nga.disabled = true; API({ op: 'auto', a: 'add', system: secOf(), name: S.el.querySelector('#etNn').value, trigger: S.el.querySelector('#etNt').value }).then(function (r) { S.adding = false; if (r && r.ok) S.open = r.key; load(); }); };
    $$('[data-o]').forEach(function (x) { x.onclick = function (e) { if (e.target.closest('.et-sw')) return; S.open = S.open === x.dataset.o ? '' : x.dataset.o; S.metaOpen = ''; draw(); }; });
    $$('[data-tog]').forEach(function (c) { c.onchange = function () { var x = S.autos.filter(function (a) { return a.key === c.dataset.tog; })[0]; x.wantOn = c.checked; API({ op: 'auto', a: 'toggle', key: x.key, on: c.checked }).then(function (r) { if (!r || !r.ok) { msg((r && r.error) || 'Not saved.'); x.wantOn = !c.checked; } draw(); }); }; });
    $$('select[data-f="section"]').forEach(function (s) { s.onchange = function () { var n = s.parentNode.querySelector('[data-f="newsec"]'); n.hidden = s.value !== '__new'; if (!n.hidden) n.focus(); }; });
    $$('[data-frame]').forEach(function (f) { var k = f.dataset.frame; API({ op: 'auto', a: 'html', key: k }).then(function (r) { if (r && r.ok) f.srcdoc = r.html; }); });
    $$('[data-a]').forEach(function (b) { b.onclick = function () {
      var row = b.closest('[data-k]'), k = row.dataset.k, a = b.dataset.a, m = row.querySelector('[data-m]'), v = function (f) { var e = row.querySelector('[data-f="' + f + '"]'); return e ? e.value : ''; };
      var say = function (t) { if (m) m.textContent = t; };
      if (a === 'save' || a === 'saveok') { var sec = v('section') === '__new' ? v('newsec').trim() : v('section'); if (!sec) { say('Name the new section first.'); return; } say('Saving…');
        API({ op: 'tpl', a: 'save', key: k, name: v('name'), section: sec, subject: v('subject'), text: v('text'), approve: a === 'saveok' }).then(function (r) { if (r && r.ok) load(); else say((r && r.error) || 'Not saved.'); }); }
      else if (a === 'approve' || a === 'off') { API({ op: 'tpl', a: a, key: k }).then(function (r) { if (r && r.ok) load(); else say((r && r.error) || 'Didn\'t work.'); }); }
      else if (a === 'remove') { if (!confirm('Remove this template?')) return; API({ op: 'tpl', a: 'remove', key: k }).then(function (r) { if (r && r.ok) { S.open = ''; load(); } else say((r && r.error) || 'Didn\'t work.'); }); }
      else if (a === 'ai' || a === 'aai') { S.ai[k] = { busy: true }; draw(); API({ op: a === 'ai' ? 'tpl' : 'auto', a: 'ai', key: k }).then(function (r) { S.ai[k] = r && r.ok ? r : { error: (r && r.error) || 'The AI didn\'t answer.' }; draw(); }); }
      else if (a === 'aix') { delete S.ai[k]; draw(); }
      else if (a === 'use') { var A = S.ai[k]; row.querySelector('[data-f="text"]').value = A.text; if (A.subject) row.querySelector('[data-f="subject"]').value = A.subject; say('Suggestion put in. Press Save to keep it.'); }
      else if (a === 'prev') { S.html[k] = !S.html[k]; draw(); }
      else if (a === 'asave') { say('Saving…'); API({ op: 'auto', a: 'save', key: k, subject: v('subject'), text: v('text') }).then(function (r) { if (r && r.ok) load(); else say((r && r.error) || 'Not saved.'); }); }
      else if (a === 'areset') { if (!confirm('Go back to the wording the hub sends now?')) return; API({ op: 'auto', a: 'reset', key: k }).then(function (r) { if (r && r.ok) load(); else say((r && r.error) || 'Didn\'t work.'); }); }
      else if (a === 'ameta') { S.metaOpen = S.metaOpen === k ? '' : k; draw(); }
      else if (a === 'ametasave') { var g = function (f) { var e = row.querySelector('[data-m2="' + f + '"]'); return e ? e.value : ''; };
        API({ op: 'auto', a: 'meta', key: k, name: g('name'), system: g('system'), trigger: g('trigger'), note: g('note') }).then(function (r) { if (r && r.ok) { S.metaOpen = ''; load(); } else say((r && r.error) || 'Not saved.'); }); }
      else if (a === 'aremove') { if (!confirm('Remove this email?')) return; API({ op: 'auto', a: 'remove', key: k }).then(function (r) { if (r && r.ok) { S.open = ''; load(); } else say((r && r.error) || 'Didn\'t work.'); }); }
    }; });
  }
  window.AMA_EMTPL = { open: function (el) { S.el = el; load(); } };
  var t0 = document.getElementById('tabEmtpl'); if (t0 && !t0.hidden) window.AMA_EMTPL.open(t0);
})();
