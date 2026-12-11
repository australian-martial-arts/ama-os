/* 10 Dec 2026 (Mark): Settings > SMS features. Every text AMA sends, organised by part of AMA: tap one to see and edit the full message,
   switch it on or off for go-live, ask AI for better wording, and get AI recommendations for texts AMA doesn't send yet.
   Nothing here sends a message: the whole set goes live together once the build is finished. */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'sms' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { el: null, list: [], canEdit: false, live: {}, q: '', who: 'all', open: '', recs: null, busy: '', adding: null };
  var EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u;
  function cur(x) { return x.text != null ? x.text : x.hub_text; }
  function isOn(x) { return x.want_on != null ? x.want_on : x.status === 'on'; }
  // SMS length: 160 characters for one text (153 each when it runs to more); anything outside plain GSM characters (emoji, curly quotes) drops it to 70/67
  function segs(t) { var uni = /[^\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅå_ÆæßÉÄÖÑÜ§¿äöñüà€]/.test(t), n = t.length, one = uni ? 70 : 160, more = uni ? 67 : 153; return { n: n, uni: uni, parts: n <= one ? 1 : Math.ceil(n / more) }; }
  function hl(t) { return esc(t).replace(/\[([^\]]{1,40})\]/g, '<span class="sf-ph">[$1]</span>').replace(/\n/g, '<br>'); }
  var CSS = '<style>.sf-wrap{max-width:980px}.sf-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 14px}.sf-top input{flex:1;min-width:180px;padding:9px 11px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit}' +
    '.sf-ban{background:#fff8e1;border:1px solid #f0dc9a;border-radius:12px;padding:12px 14px;margin:0 0 14px;font-size:14px;color:#4a3d00}.sf-grp{background:var(--card,#fff);border:1px solid var(--line,#e4e4e4);border-radius:14px;margin:0 0 12px;overflow:hidden}' +
    '.sf-grp h3{margin:0;padding:12px 16px;font-size:15px;display:flex;justify-content:space-between;align-items:center;background:var(--bg-2,#f7f7f5)}.sf-row{display:flex;gap:12px;align-items:center;padding:11px 16px;border-top:1px solid var(--line,#eee);cursor:pointer}' +
    '.sf-row:hover{background:rgba(0,0,0,.025)}.sf-row .t{flex:1;min-width:0}.sf-row .n{font-weight:600}.sf-row .w{font-size:12.5px;color:#777;margin-top:2px}.sf-pill{font-size:11px;border-radius:20px;padding:2px 8px;background:#eef3ff;color:#2b4a9a;margin-left:6px;font-weight:600}' +
    '.sf-pill.staff{background:#eefaf0;color:#1b6b34}.sf-pill.ed{background:#fff2e0;color:#8a4b00}.sf-pill.off{background:#f2f2f2;color:#666}.sf-pill.warn{background:#fde8e8;color:#a3201b}.sf-pill.new{background:#f1ecff;color:#5b3fb5}' +
    '.sf-sw{position:relative;width:42px;height:24px;flex:none}.sf-sw input{opacity:0;width:0;height:0}.sf-sw i{position:absolute;inset:0;background:#ccc;border-radius:24px;transition:.2s}.sf-sw i:before{content:"";position:absolute;width:18px;height:18px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}' +
    '.sf-sw input:checked+i{background:#1b7a3d}.sf-sw input:checked+i:before{transform:translateX(18px)}.sf-sw input:disabled+i{opacity:.5}' +
    '.sf-det{padding:4px 16px 16px;border-top:1px solid var(--line,#eee);background:rgba(0,0,0,.015)}.sf-msg{background:#e9f5ec;border-radius:16px 16px 16px 4px;padding:12px 14px;font-size:14.5px;line-height:1.45;max-width:560px;margin:10px 0}.sf-ph{background:#fff3c4;border-radius:4px;padding:0 3px;color:#6b5400;font-weight:600}' +
    '.sf-det textarea{width:100%;box-sizing:border-box;min-height:120px;padding:10px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit;font-size:14px}.sf-meta{font-size:12.5px;color:#666;margin:6px 0}.sf-ai{background:#f5f2ff;border:1px solid #dcd3ff;border-radius:12px;padding:12px 14px;margin:10px 0}' +
    '.sf-ai .alt{border-top:1px dashed #d6cdfa;margin-top:8px;padding-top:8px}.sf-rec{background:var(--card,#fff);border:1px solid #dcd3ff;border-radius:12px;padding:12px 14px;margin:8px 0}.sf-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}</style>';

  function load() {
    API({ op: 'list' }).then(function (j) {
      if (!j || !j.ok) { S.el.innerHTML = '<h2 class="sec">SMS features</h2><p class="msg err">' + esc((j && j.error) || 'Couldn\'t load.') + '</p>'; return; }
      S.list = j.list; S.canEdit = j.canEdit; S.live = j.live || {}; draw();
      if (S.recs === null) API({ op: 'lastrec' }).then(function (r) { if (r && r.ok && r.last) { S.recs = r.last.recs || []; S.recsAt = r.last.at; draw(); } });
    }).catch(function () { S.el.innerHTML = '<p class="msg err">Couldn\'t reach AMA OS. Please try again.</p>'; });
  }

  function draw() {
    var L = S.list.filter(function (x) { if (S.who !== 'all' && x.audience !== S.who) return false; if (!S.q) return true; var q = S.q.toLowerCase(); return (x.name + ' ' + x.system + ' ' + cur(x) + ' ' + x.trigger).toLowerCase().indexOf(q) > -1; });
    var on = S.list.filter(isOn).length, ed = S.list.filter(function (x) { return x.text != null; }).length, emo = S.list.filter(function (x) { return EMOJI.test(cur(x)); }).length;
    var h = CSS + '<div class="sf-wrap"><h2 class="sec">SMS features</h2>' +
      '<div class="sf-ban"><b>Nothing here sends a message yet.</b> Set each text the way you want it: tap one to read the whole message, edit it, or ask AI for better wording, and use the switch to choose whether it runs. When the build is finished, <b>Go live</b> switches the whole set on together (each text moves from the hub to AMA OS at that moment, so nothing is ever sent twice).' +
      '<div style="margin-top:8px">' + S.list.length + ' texts · ' + on + ' set to on · ' + ed + ' with your wording' + (emo ? ' · <span style="color:#a3201b">' + emo + ' still have emoji</span>' : '') + (S.live.live_at ? ' · Live since ' + esc(new Date(S.live.live_at).toLocaleString('en-AU')) : '') + '</div>' +
      (S.canEdit ? '<div class="sf-btns"><button type="button" class="btn" disabled style="width:auto;padding:8px 16px;opacity:.55" title="Once the build is finished">Go live (when the build is finished)</button></div>' : '<div class="sf-meta">Only Mark can change these.</div>') + '</div>' +
      '<div class="sf-top"><input id="sfQ" placeholder="Search texts" value="' + esc(S.q) + '">' + [['all', 'All'], ['families', 'To families'], ['staff', 'To staff']].map(function (o) { return '<button type="button" class="chip" data-who="' + o[0] + '" aria-pressed="' + (S.who === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    if (S.canEdit) h += S.adding !== null ? addForm() : '<div class="sf-btns" style="margin:0 0 12px"><button type="button" class="btn" data-add="" style="width:auto;padding:9px 18px">+ Add a text</button><button type="button" class="chip" data-add="__new">+ New section</button></div>';
    // Recommended texts (AI)
    h += '<div class="sf-grp"><h3>Recommended texts <span>' + (S.canEdit ? '<button type="button" class="chip" id="sfRec">' + (S.busy === 'rec' ? 'Thinking…' : S.recs && S.recs.length ? 'Ask AI again' : 'Ask AI for recommendations') + '</button>' : '') + '</span></h3><div style="padding:4px 16px 12px">' +
      (S.recs && S.recs.length ? '<p class="sf-meta">Texts AMA doesn\'t send yet that AI thinks would help most' + (S.recsAt ? ' (' + esc(new Date(S.recsAt).toLocaleDateString('en-AU')) + ')' : '') + '. Add any you like; they start switched off.</p>' + S.recs.map(function (r, i) {
        return '<div class="sf-rec"><div style="font-weight:600">' + esc(r.name) + '<span class="sf-pill' + (r.audience === 'staff' ? ' staff' : '') + '">' + (r.audience === 'staff' ? 'Staff' : 'Families') + '</span><span class="sf-pill off">' + esc(r.system) + '</span></div><div class="sf-meta">' + esc(r.trigger) + '</div><div class="sf-msg">' + hl(r.text) + '</div><div class="sf-meta"><b>Why:</b> ' + esc(r.why) + '</div>' +
          (S.canEdit ? '<div class="sf-btns"><button type="button" class="chip" data-addrec="' + i + '">Add to my SMS features</button></div>' : '') + '</div>'; }).join('') : '<p class="sf-meta">' + (S.canEdit ? 'Ask AI to look over every text AMA sends and suggest the ones that are missing.' : 'None yet.') + '</p>') + '</div></div>';
    var groups = {}; L.forEach(function (x) { (groups[x.system] = groups[x.system] || []).push(x); });
    Object.keys(groups).forEach(function (g) {
      h += '<div class="sf-grp"><h3>' + esc(g) + '<span class="sf-meta" style="margin:0">' + groups[g].filter(isOn).length + ' of ' + groups[g].length + ' on' + (S.canEdit ? ' <button type="button" class="chip" data-add="' + esc(g) + '" style="margin-left:8px">+ Add text</button>' : '') + '</span></h3>' + groups[g].map(row).join('') + '</div>';
    });
    if (!L.length) h += '<p class="note">No texts match.</p>';
    S.el.innerHTML = h + '</div>';
    wire();
  }

  function row(x) {
    var t = cur(x), sg = segs(t), open = S.open === x.key, emo = EMOJI.test(t);
    var h = '<div class="sf-row" data-open="' + esc(x.key) + '"><div class="t"><div class="n">' + esc(x.name) + '<span class="sf-pill' + (x.audience === 'staff' ? ' staff' : '') + '">' + (x.audience === 'staff' ? 'Staff' : 'Families') + '</span>' +
      (x.text != null ? '<span class="sf-pill ed">Your wording</span>' : '') + (x.custom ? '<span class="sf-pill new">New</span>' : '') + (x.status === 'off' ? '<span class="sf-pill off">Off in the hub today</span>' : '') + (emo ? '<span class="sf-pill warn">Emoji</span>' : '') + '</div>' +
      '<div class="w">' + esc(x.trigger) + ' · ' + sg.n + ' characters, ' + sg.parts + ' text' + (sg.parts > 1 ? 's' : '') + '</div></div>' +
      '<label class="sf-sw" title="' + (isOn(x) ? 'On at go-live' : 'Off at go-live') + '"><input type="checkbox" data-sw="' + esc(x.key) + '"' + (isOn(x) ? ' checked' : '') + (S.canEdit ? '' : ' disabled') + '><i></i></label></div>';
    if (open) {
      h += '<div class="sf-det">' + (x.note ? '<p class="sf-meta">' + esc(x.note) + '</p>' : '') + '<div class="sf-msg">' + hl(t) + '</div>' +
        '<p class="sf-meta">Words in [brackets] are filled in for each family or person. ' + (sg.uni ? '<b style="color:#a3201b">Contains emoji or special characters, so each text holds only 70 characters and costs more.</b> ' : '') + sg.n + ' characters = ' + sg.parts + ' text' + (sg.parts > 1 ? 's' : '') + ' per send.</p>' +
        (S.canEdit ? '<textarea data-ed="' + esc(x.key) + '">' + esc(t) + '</textarea><p class="sf-meta" data-cnt="' + esc(x.key) + '"></p><div class="sf-btns"><button type="button" class="btn" data-save="' + esc(x.key) + '" style="width:auto;padding:8px 16px">Save wording</button>' +
          '<button type="button" class="chip" data-ai="' + esc(x.key) + '">' + (S.busy === x.key ? 'Thinking…' : 'Suggest better wording (AI)') + '</button>' + (x.text != null ? '<button type="button" class="chip" data-reset="' + esc(x.key) + '">Back to the hub\'s wording</button>' : '') + (x.custom ? '<button type="button" class="chip" data-rm="' + esc(x.key) + '">Remove</button>' : '') + '<span class="sf-meta" data-msg="' + esc(x.key) + '"></span></div>' : '') +
        (S.canEdit ? '<details class="sf-meta" style="margin-top:10px"><summary>Name, section, who and when</summary><div style="display:grid;gap:6px;margin-top:6px;max-width:560px">' +
          '<input data-mname="' + esc(x.key) + '" value="' + esc(x.name) + '" placeholder="Name" style="' + INP + '">' + secSelect('data-msys="' + esc(x.key) + '"', x.system) +
          '<select data-maud="' + esc(x.key) + '" style="' + INP + '"><option value="families"' + (x.audience === 'families' ? ' selected' : '') + '>To families</option><option value="staff"' + (x.audience === 'staff' ? ' selected' : '') + '>To staff</option></select>' +
          '<input data-mtrig="' + esc(x.key) + '" value="' + esc(x.trigger) + '" placeholder="When it\'s sent" style="' + INP + '"><button type="button" class="chip" data-meta="' + esc(x.key) + '" style="justify-self:start">Save details</button></div></details>' : '') +
        (x.ai ? '<div class="sf-ai"><b>AI suggestion</b><div class="sf-msg" style="background:#fff">' + hl(x.ai.text) + '</div><div class="sf-meta">' + esc(x.ai.why) + '</div>' + (S.canEdit ? '<button type="button" class="chip" data-use="' + esc(x.key) + '" data-t="' + esc(x.ai.text) + '">Use this</button>' : '') +
          (x.ai.alts || []).map(function (a) { return '<div class="alt"><div class="sf-msg" style="background:#fff">' + hl(a) + '</div>' + (S.canEdit ? '<button type="button" class="chip" data-use="' + esc(x.key) + '" data-t="' + esc(a) + '">Use this</button>' : '') + '</div>'; }).join('') + '</div>' : '') +
        (x.text != null ? '<details class="sf-meta"><summary>The hub\'s wording today</summary><div class="sf-msg">' + hl(x.hub_text) + '</div></details>' : '') + '</div>';
    }
    return h;
  }

  function wire() {
    var q = S.el.querySelector('#sfQ'); if (q) q.oninput = function () { S.q = q.value; var p = q.selectionStart; draw(); var n = S.el.querySelector('#sfQ'); n.focus(); n.setSelectionRange(p, p); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-who]'), function (b) { b.onclick = function () { S.who = b.dataset.who; draw(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-open]'), function (r) { r.onclick = function (e) { if (e.target.closest('.sf-sw')) return; S.open = S.open === r.dataset.open ? '' : r.dataset.open; draw(); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-sw]'), function (c) { c.onchange = function () { var x = find(c.dataset.sw); x.want_on = c.checked; API({ op: 'toggle', key: x.key, on: c.checked }).then(function (r) { if (!r || !r.ok) { alert((r && r.error) || 'Not saved.'); load(); } else draw(); }); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-ed]'), function (t) { var c = S.el.querySelector('[data-cnt="' + t.dataset.ed + '"]'); var up = function () { var g = segs(t.value); c.innerHTML = g.n + ' characters = ' + g.parts + ' text' + (g.parts > 1 ? 's' : '') + (EMOJI.test(t.value) ? ' · <b style="color:#a3201b">has emoji</b>' : ''); }; t.oninput = up; up(); });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-save]'), function (b) { b.onclick = function () { var k = b.dataset.save, t = S.el.querySelector('[data-ed="' + k + '"]').value, m = S.el.querySelector('[data-msg="' + k + '"]'); m.textContent = 'Saving…';
      API({ op: 'save', key: k, text: t }).then(function (r) { if (r && r.ok) { var x = find(k); x.text = t.trim() === x.hub_text ? null : t.trim(); draw(); } else m.textContent = (r && r.error) || 'Not saved.'; }); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-reset]'), function (b) { b.onclick = function () { API({ op: 'reset', key: b.dataset.reset }).then(function () { find(b.dataset.reset).text = null; draw(); }); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-rm]'), function (b) { b.onclick = function () { if (!confirm('Remove this added text?')) return; API({ op: 'remove', key: b.dataset.rm }).then(function () { load(); }); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-ai]'), function (b) { b.onclick = function () { var k = b.dataset.ai, t = S.el.querySelector('[data-ed="' + k + '"]'); S.busy = k; draw();
      API({ op: 'ai', key: k, text: t ? t.value : '' }).then(function (r) { S.busy = ''; if (r && r.ok) find(k).ai = r.ai; else alert((r && r.error) || 'The AI didn\'t answer. Try again.'); draw(); }).catch(function () { S.busy = ''; draw(); }); }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-use]'), function (b) { b.onclick = function () { var t = S.el.querySelector('[data-ed="' + b.dataset.use + '"]'); if (t) { t.value = b.dataset.t; t.oninput(); t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-add]'), function (b) { b.onclick = function () { S.adding = b.dataset.add; S.draft = {}; draw(); var f = S.el.querySelector('#sfAdd'); if (f) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); }; });
    var sel = S.el.querySelector('#sfSys'), n2 = S.el.querySelector('#sfNSys2'); if (sel) sel.onchange = function () { n2.style.display = sel.value === '__new' ? '' : 'none'; if (sel.value === '__new') n2.focus(); };
    var tx = S.el.querySelector('#sfText'), cn = S.el.querySelector('#sfCnt'); if (tx) { tx.oninput = function () { var g = segs(tx.value); cn.innerHTML = g.n + ' characters = ' + g.parts + ' text' + (g.parts > 1 ? 's' : '') + (EMOJI.test(tx.value) ? ' · <b style="color:#a3201b">has emoji</b>' : ''); }; tx.oninput(); }
    var ac = S.el.querySelector('#sfAddCancel'); if (ac) ac.onclick = function () { S.adding = null; draw(); };
    var as = S.el.querySelector('#sfAddSave'); if (as) as.onclick = function () {
      var sys = S.adding === '__new' ? S.el.querySelector('#sfNSys').value : (sel.value === '__new' ? n2.value : sel.value), m = S.el.querySelector('#sfAddMsg');
      var body = { op: 'add', system: sys, audience: S.el.querySelector('#sfAud').value, name: S.el.querySelector('#sfName').value, trigger: S.el.querySelector('#sfTrig').value, text: tx.value };
      if (!String(sys).trim()) { m.textContent = 'Name the section.'; return; } as.disabled = true; m.textContent = 'Adding…';
      API(body).then(function (r) { if (r && r.ok) { S.adding = null; S.open = r.key; load(); } else { as.disabled = false; m.textContent = (r && r.error) || 'Not added.'; } }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-msys]'), function (se) { se.onchange = function () { if (se.value === '__new') { var v = prompt('New section name'); if (v && v.trim()) { se.insertAdjacentHTML('beforeend', '<option selected>' + esc(v.trim()) + '</option>'); } else se.value = find(se.dataset.msys).system; } }; });
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-meta]'), function (b) { b.onclick = function () { var k = b.dataset.meta, q = function (a) { return S.el.querySelector('[' + a + '="' + k + '"]').value; };
      API({ op: 'meta', key: k, name: q('data-mname'), system: q('data-msys'), audience: q('data-maud'), trigger: q('data-mtrig') }).then(function (r) { if (r && r.ok) load(); else alert((r && r.error) || 'Not saved.'); }); }; });
    var rb = S.el.querySelector('#sfRec'); if (rb) rb.onclick = function () { S.busy = 'rec'; draw(); API({ op: 'recommend' }).then(function (r) { S.busy = ''; if (r && r.ok) { S.recs = r.recs; S.recsAt = new Date().toISOString(); } else alert((r && r.error) || 'The AI didn\'t answer. Try again.'); draw(); }).catch(function () { S.busy = ''; draw(); }); };
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-addrec]'), function (b) { b.onclick = function () { var r = S.recs[+b.dataset.addrec]; b.disabled = true; b.textContent = 'Adding…';
      API({ op: 'addrec', rec: r }).then(function (j) { if (j && j.ok) { S.recs.splice(+b.dataset.addrec, 1); S.open = j.key; load(); } else { b.disabled = false; b.textContent = 'Add to my SMS features'; alert((j && j.error) || 'Not added.'); } }); }; });
  }
  var INP = 'padding:8px 10px;border-radius:9px;border:1px solid var(--line,#ddd);font:inherit;background:var(--card,#fff);color:inherit';
  function systems() { var o = []; S.list.forEach(function (x) { if (o.indexOf(x.system) < 0) o.push(x.system); }); return o; }
  function secSelect(attr, val) { return '<select ' + attr + ' style="' + INP + '">' + systems().map(function (g) { return '<option' + (g === val ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '<option value="__new">New section…</option></select>'; }
  function addForm() {
    var isNew = S.adding === '__new', d = S.draft || {};
    return '<div class="sf-grp" id="sfAdd"><h3>' + (isNew ? 'New section and its first text' : 'Add a text') + '</h3><div style="padding:12px 16px;display:grid;gap:8px;max-width:640px">' +
      (isNew ? '<input id="sfNSys" placeholder="Section name, e.g. Uniform shop" value="' + esc(d.sys || '') + '" style="' + INP + '">' : secSelect('id="sfSys"', S.adding || systems()[0])) +
      '<input id="sfNSys2" placeholder="New section name" style="' + INP + ';display:none">' +
      '<select id="sfAud" style="' + INP + '"><option value="families">To families</option><option value="staff">To staff</option></select>' +
      '<input id="sfName" placeholder="Name, e.g. Uniform ready to collect" value="' + esc(d.name || '') + '" style="' + INP + '">' +
      '<input id="sfTrig" placeholder="When it\'s sent, e.g. When the uniform arrives" value="' + esc(d.trig || '') + '" style="' + INP + '">' +
      '<textarea id="sfText" placeholder="The message. Use [first], [child], [school] or [link] for the parts filled in for each family." style="min-height:110px;padding:10px;border-radius:10px;border:1px solid var(--line,#ddd);font:inherit">' + esc(d.text || '') + '</textarea><span class="sf-meta" id="sfCnt"></span>' +
      '<div class="sf-btns"><button type="button" class="btn" id="sfAddSave" style="width:auto;padding:8px 16px">Add it (starts switched off)</button><button type="button" class="chip" id="sfAddCancel">Cancel</button><span class="sf-meta" id="sfAddMsg"></span></div></div></div>';
  }
  function find(k) { return S.list.filter(function (x) { return x.key === k; })[0]; }

  window.AMA_SMSF = { open: function (el) { S.el = el; el.innerHTML = '<h2 class="sec">SMS features</h2><p class="note">Loading…</p>'; load(); } };
  var t0 = document.getElementById('tabSmsf'); if (t0 && !t0.hidden && !t0.querySelector('.sf-wrap')) window.AMA_SMSF.open(t0);
})();
