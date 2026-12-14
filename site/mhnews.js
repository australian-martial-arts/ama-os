/* 15 Dec 2026 (Mark, 27 Nov request): Member Hub news cards, in Member Hub admin. Staff write a card for families (e.g. "Buddy week:
   bring a friend"), choose the schools and programmes and the dates it shows, and a button: bring a friend (their details come to the
   office as a Member Hub request, marked as a referral) or a link. A card stays a draft (seen only in staff preview and by test
   families) until Mark switches it on. Never deleted: archived. */
(function () {
  var V = { d: null, edit: null, api: null, busy: false };
  var SCH = ['Marrickville', 'Sydenham', 'Concord', 'Auburn', 'Sylvania'];
  var PROG = ['Little Dragons', 'Dragons', 'Ninjas', 'Teens', 'Adults', 'Kickboxing', 'BJJ', 'Black Belt Club'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function day(v) { return v ? String(v).slice(0, 10) : ''; }
  function nice(v) { return v ? new Date(day(v) + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : ''; }
  function draw(box) {
    var d = V.d, h = '<h3 class="sec">News cards</h3><p class="tsum" style="margin:0 0 6px">A card on the Member Hub home page for the families you choose. A card stays a draft (only staff preview and test families see it) until Mark switches it on.</p>';
    if (!d) { box.innerHTML = h + '<p class="note">Loading…</p>'; return; }
    if (!d.ok) { box.innerHTML = h + '<p class="msg err">' + esc(d.error || 'Could not load.') + '</p>'; return; }
    if (V.edit) h += form(V.edit);
    else h += '<div class="chips" style="margin:0 0 8px"><button type="button" class="btn" id="mnNew" style="width:auto;padding:9px 16px">New card</button><button type="button" class="chip" id="mnBuddy">Start from: Buddy week</button></div>';
    h += (d.news || []).length ? d.news.map(function (n) {
      var who = (n.schools && n.schools.length ? n.schools.join(', ') : 'All schools') + ' · ' + (n.programmes && n.programmes.length ? n.programmes.join(', ') : 'all programmes');
      return '<div class="box" style="margin:8px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + esc(n.title) + '</b><span class="chip" aria-pressed="' + (n.live ? 'true' : 'false') + '">' + (n.live ? 'On for families' : 'Draft') + '</span></div>' +
        '<p class="tsum" style="margin:4px 0">' + esc(who) + ' · ' + (n.starts ? 'from ' + nice(n.starts) : 'from now') + (n.ends ? ' to ' + nice(n.ends) : '') + ' · button: ' + (n.button === 'friend' ? 'bring a friend' : n.button === 'link' ? 'link' : 'none') + '</p>' +
        (n.body ? '<p style="margin:4px 0;white-space:pre-line">' + esc(n.body) + '</p>' : '') +
        '<div class="chips"><button type="button" class="chip" data-mne="' + n.id + '">Change</button><button type="button" class="chip" data-mna="' + n.id + '">Archive</button></div></div>';
    }).join('') : '<p class="note">No cards yet.</p>';
    box.innerHTML = h; bind(box);
  }
  function form(n) {
    var ck = function (list, sel, k) { return list.map(function (x) { return '<label style="margin-right:10px;white-space:nowrap"><input type="checkbox" data-' + k + '="' + esc(x) + '"' + ((sel || []).indexOf(x) > -1 ? ' checked' : '') + '> ' + esc(x) + '</label>'; }).join(''); };
    return '<div class="box" style="margin:0 0 10px;border-left:5px solid #FFD200">' +
      '<label>Title<input type="text" id="mnT" maxlength="80" value="' + esc(n.title || '') + '"></label>' +
      '<label>Message<textarea id="mnB" rows="4" maxlength="600">' + esc(n.body || '') + '</textarea></label>' +
      '<label>Picture link (optional, https://…)<input type="text" id="mnI" value="' + esc(n.img || '') + '"></label>' +
      '<p class="tsum" style="margin:8px 0 2px">Schools (none ticked = every school)</p><div>' + ck(SCH, n.schools, 'mns') + '</div>' +
      '<p class="tsum" style="margin:8px 0 2px">Programmes (none ticked = everyone)</p><div>' + ck(PROG, n.programmes, 'mnp') + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><label>Shows from<input type="date" id="mnS" value="' + esc(day(n.starts)) + '"></label><label>Until<input type="date" id="mnE" value="' + esc(day(n.ends)) + '"></label></div>' +
      '<label>Button<select id="mnK"><option value="friend"' + (n.button === 'friend' ? ' selected' : '') + '>Bring a friend (comes to the office as a referral)</option><option value="link"' + (n.button === 'link' ? ' selected' : '') + '>Open a link</option><option value="none"' + (n.button === 'none' || !n.button ? ' selected' : '') + '>No button</option></select></label>' +
      '<label>Button words (optional)<input type="text" id="mnL" maxlength="40" value="' + esc(n.label || '') + '"></label>' +
      '<label id="mnLinkW"' + (n.button === 'link' ? '' : ' hidden') + '>Link (https://…)<input type="text" id="mnU" value="' + esc(n.link || '') + '"></label>' +
      '<label style="display:block;margin:8px 0"><input type="checkbox" id="mnLive"' + (n.live ? ' checked' : '') + '> On for families (Mark only; leave off to keep it a draft)</label>' +
      '<p class="msg err" id="mnErr" hidden></p><div class="chips"><button type="button" class="btn" id="mnSave" style="width:auto;padding:9px 16px">Save</button><button type="button" class="chip" id="mnX">Cancel</button></div></div>';
  }
  function bind(box) {
    var q = function (s) { return box.querySelector(s); };
    if (q('#mnNew')) q('#mnNew').onclick = function () { V.edit = { button: 'friend' }; draw(box); };
    if (q('#mnBuddy')) q('#mnBuddy').onclick = function () { V.edit = { title: 'Buddy week: bring a friend', body: 'Bring a friend to class this week for free. They train with your child, meet our instructors and see what AMA is all about. Tap below and we’ll call them to book.', button: 'friend', label: 'Bring a friend' }; draw(box); };
    Array.prototype.forEach.call(box.querySelectorAll('[data-mne]'), function (b) { b.onclick = function () { V.edit = (V.d.news || []).filter(function (n) { return String(n.id) === b.getAttribute('data-mne'); })[0] || null; draw(box); }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-mna]'), function (b) { b.onclick = function () { b.disabled = true; b.textContent = 'Archiving…'; V.api({ act: 'newsarchive', id: Number(b.getAttribute('data-mna')) }).then(function () { load(box); }); }; });
    if (q('#mnK')) q('#mnK').onchange = function (e) { q('#mnLinkW').hidden = e.target.value !== 'link'; };
    if (q('#mnX')) q('#mnX').onclick = function () { V.edit = null; draw(box); };
    if (q('#mnSave')) q('#mnSave').onclick = function () {
      var b = q('#mnSave'), all = function (k) { return Array.prototype.filter.call(box.querySelectorAll('[data-' + k + ']'), function (i) { return i.checked; }).map(function (i) { return i.getAttribute('data-' + k); }); };
      var body = { act: 'newssave', id: V.edit.id || 0, title: q('#mnT').value, body: q('#mnB').value, img: q('#mnI').value.trim(), schools: all('mns'), programmes: all('mnp'), starts: q('#mnS').value, ends: q('#mnE').value, button: q('#mnK').value, label: q('#mnL').value, link: q('#mnU').value.trim(), live: q('#mnLive').checked };
      b.disabled = true; b.textContent = 'Saving…';
      V.api(body).then(function (j) { if (j && j.ok) { V.edit = null; load(box); } else { b.disabled = false; b.textContent = 'Save'; var e = q('#mnErr'); e.hidden = false; e.textContent = (j && j.error) || 'Not saved.'; } });
    };
  }
  function load(box) { V.api({ act: 'news' }).then(function (j) { V.d = j || { ok: false }; if (box.isConnected) draw(box); }); }
  window.AMA_MHNEWS = function (el, api) {
    V.api = api; var box = el.querySelector('#mhNews'); if (!box) { box = document.createElement('div'); box.id = 'mhNews'; box.style.marginTop = '18px'; el.appendChild(box); }
    if (V.d) draw(box); load(box);
  };
})();
