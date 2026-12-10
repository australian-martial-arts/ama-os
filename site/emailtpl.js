/* 10 Dec 2026 (Mark): Settings > Email templates. Ready-made replies for the info@ inbox, organised by section. Staff only see a template
   in Email once Mark has approved it; any change sends it back to draft until he approves it again. Mark and Tate edit; AI can suggest a better version.
   Placeholders: {first} parent's first name, {child} child's name, {school} AMA school, {staff} the staff member's first name; [check: ...] must be filled in before sending. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'email', op: 'tpl' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, items: [], open: '', canEdit: false, canApprove: false, ai: {}, adding: false };
  var ST = { approved: ['Approved', '#1e6b3a'], draft: ['Needs Mark’s OK', '#8a5a00'], off: ['Off', '#888'] };
  var CSS = '<style>.et-wrap{max-width:980px}.et-sec{margin:18px 0 6px;font-weight:800}.et-row{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:12px;margin:0 0 8px}' +
    '.et-h{display:flex;gap:10px;align-items:center;padding:11px 14px;cursor:pointer}.et-h b{flex:1}.et-st{font-size:11.5px;font-weight:700;border:1px solid currentColor;border-radius:999px;padding:1px 8px;white-space:nowrap}' +
    '.et-b{padding:0 14px 14px}.et-b input,.et-b textarea{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;margin:4px 0;background:var(--card,#fff);color:inherit}.et-b textarea{min-height:230px}' +
    '.et-b label{font-size:12.5px;color:#777}.et-pre{white-space:pre-wrap;background:rgba(0,0,0,.03);border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.5}.et-pre i{font-style:normal;background:#fff3c4;border-radius:4px;padding:0 2px}' +
    '.et-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center}.et-ai{border:1px dashed #9bc4a8;border-radius:10px;padding:10px 12px;margin-top:10px}html[data-theme=dark] .et-pre i{background:rgba(255,200,0,.25)}</style>';
  function hi(t) { return esc(t).replace(/\{(first|child|school|staff)\}|\[check:[^\]]*\]/g, function (m) { return '<i>' + m + '</i>'; }); }
  function load() { S.el.innerHTML = CSS + '<div class="et-wrap"><h2 class="sec">Email templates</h2><p class="note">Loading…</p></div>';
    API({ a: 'list' }).then(function (j) { if (!j || !j.ok) { S.el.querySelector('.note').textContent = (j && j.error) || 'Couldn\'t load.'; return; } S.items = j.items; S.canEdit = j.canEdit; S.canApprove = j.canApprove; draw(); }); }
  function draw() {
    var by = {}, order = []; S.items.forEach(function (t) { if (!by[t.section]) { by[t.section] = []; order.push(t.section); } by[t.section].push(t); });
    var waiting = S.items.filter(function (t) { return t.status === 'draft'; }).length;
    var h = '<div class="et-wrap"><h2 class="sec">Email templates</h2><p class="note">Ready-made replies for the info@ inbox. Staff pick one when replying; the family\'s details are filled in for them. ' +
      'A template shows in Email only once Mark approves it, and any change sends it back for his OK. Nothing is ever sent automatically.</p>' +
      '<p class="note">Placeholders: <b>{first}</b> parent\'s first name, <b>{child}</b> child\'s name, <b>{school}</b> AMA school, <b>{staff}</b> your first name. Anything in <b>[check: …]</b> must be filled in before the email can be sent.</p>' +
      (waiting && S.canEdit ? '<div class="box" style="margin:10px 0"><b>' + waiting + ' template' + (waiting > 1 ? 's' : '') + ' waiting for Mark\'s OK.</b> ' + (S.canApprove ? 'Open each one, read it, and press Approve.' : 'Mark approves them here.') + '</div>' : '') +
      (S.canEdit ? '<div class="et-acts" style="margin:6px 0 4px"><button type="button" class="btn" id="etAdd" style="width:auto;padding:8px 16px">+ New template</button></div>' : '');
    if (S.adding) h += '<div class="et-row"><div class="et-b" style="padding-top:12px"><b>New template</b><label>Section</label><input id="etNs" list="etSecs" placeholder="e.g. Enquiries and trials"><datalist id="etSecs">' + order.map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>' +
      '<label>Name</label><input id="etNn" placeholder="e.g. Uniform sizes"><div class="et-acts"><button type="button" class="btn" id="etNgo" style="width:auto;padding:8px 16px">Add</button><button type="button" class="chip" id="etNx">Cancel</button></div></div></div>';
    order.forEach(function (sec) { h += '<div class="et-sec">' + esc(sec) + '</div>' + by[sec].map(row).join(''); });
    if (!S.items.length) h += '<p class="note">No templates yet.</p>';
    S.el.innerHTML = CSS + h + '</div>'; wire();
  }
  function row(t) { var st = ST[t.status] || ST.draft, open = S.open === t.key, A = S.ai[t.key];
    var h = '<div class="et-row" data-k="' + esc(t.key) + '"><div class="et-h" data-o="' + esc(t.key) + '"><b>' + esc(t.name) + '</b><span class="et-st" style="color:' + st[1] + '">' + st[0] + '</span><span class="tsum">' + (open ? '▲' : '▼') + '</span></div>';
    if (!open) return h + '</div>';
    h += '<div class="et-b">';
    if (!S.canEdit) return h + (t.subject ? '<div><b>Subject:</b> ' + hi(t.subject) + '</div>' : '') + '<div class="et-pre">' + hi(t.text) + '</div></div></div>';
    h += '<label>Name</label><input data-f="name" value="' + esc(t.name) + '"><label>Section</label><input data-f="section" value="' + esc(t.section) + '"><label>Subject (for new emails; replies keep the conversation\'s subject)</label><input data-f="subject" value="' + esc(t.subject) + '">' +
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
    var add = S.el.querySelector('#etAdd'); if (add) add.onclick = function () { S.adding = true; draw(); };
    var nx = S.el.querySelector('#etNx'); if (nx) nx.onclick = function () { S.adding = false; draw(); };
    var ng = S.el.querySelector('#etNgo'); if (ng) ng.onclick = function () { ng.disabled = true; API({ a: 'add', section: S.el.querySelector('#etNs').value, name: S.el.querySelector('#etNn').value }).then(function (r) { S.adding = false; if (r && r.ok) S.open = r.key; load(); }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-o]'), function (x) { x.onclick = function () { S.open = S.open === x.dataset.o ? '' : x.dataset.o; draw(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-a]'), function (b) { b.onclick = function () {
      var row = b.closest('[data-k]'), k = row.dataset.k, a = b.dataset.a, m = row.querySelector('[data-m]'), v = function (f) { var e = row.querySelector('[data-f="' + f + '"]'); return e ? e.value : ''; };
      if (a === 'save' || a === 'saveok') { m.textContent = 'Saving…'; API({ a: 'save', key: k, name: v('name'), section: v('section'), subject: v('subject'), text: v('text'), approve: a === 'saveok' }).then(function (r) { if (r && r.ok) load(); else m.textContent = (r && r.error) || 'Not saved.'; }); }
      else if (a === 'approve' || a === 'off') { API({ a: a, key: k }).then(function (r) { if (r && r.ok) load(); else m.textContent = (r && r.error) || 'Didn\'t work.'; }); }
      else if (a === 'remove') { if (!confirm('Remove this template?')) return; API({ a: 'remove', key: k }).then(function (r) { if (r && r.ok) { S.open = ''; load(); } else m.textContent = (r && r.error) || 'Didn\'t work.'; }); }
      else if (a === 'ai') { S.ai[k] = { busy: true }; draw(); API({ a: 'ai', key: k }).then(function (r) { S.ai[k] = r && r.ok ? r : { error: (r && r.error) || 'The AI didn\'t answer.' }; draw(); }); }
      else if (a === 'aix') { delete S.ai[k]; draw(); }
      else if (a === 'use') { var A = S.ai[k]; row.querySelector('[data-f="text"]').value = A.text; if (A.subject) row.querySelector('[data-f="subject"]').value = A.subject; m.textContent = 'Suggestion put in. Press Save to keep it.'; }
    }; });
  }
  window.AMA_EMTPL = { open: function (el) { S.el = el; load(); } };
  var t0 = document.getElementById('tabEmtpl'); if (t0 && !t0.hidden) window.AMA_EMTPL.open(t0);
})();
