/* 12 Dec 2026 (Mark): "Start meeting" on the Monday executive meeting page (site/exec.js).
   - Agenda and timer: last week's open actions first, then each section of the page, time on each, saved at the end.
   - Summary AI (Mark records the meeting in the iPhone app): paste its transcript or add its PDF; Claude (amaos-dash kind meetai) turns it
     into notes by section, decisions, actions with owners and due dates, updates on open actions, and a follow-up email draft.
     Nothing goes on the meeting page until it's ticked. Actions added this way send the owner a push.
   - Audio (optional): uploaded straight to a private store, kept 30 days.
   - Search past meetings and the decisions log.
   Mark and Tate first (preview). */
(function(){
  var M = null, RES = null, OPEN = false, TIMER = null;
  function P(b){ return window.AMA_HUB_POST(b); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function me(){ return String((window.AMA_HUB_USER || {}).name || '').toLowerCase().split(' ')[0]; }
  function allowed(){ return ['mark', 'tate'].indexOf(me()) > -1; }
  function E(){ return window.AMA_EXEC_STATE ? window.AMA_EXEC_STATE() : null; }
  function mk(){ var e = E(); return e ? e.meeting : ''; }
  function lsGet(k){ try { return JSON.parse(localStorage.getItem('amaosMeet:' + k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v){ try { if (v == null) localStorage.removeItem('amaosMeet:' + k); else localStorage.setItem('amaosMeet:' + k, JSON.stringify(v)); } catch (e) { } }
  function mmss(s){ s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function css(){
    if (document.getElementById('mtCss')) return; var s = document.createElement('style'); s.id = 'mtCss';
    s.textContent = '#mtPanel{border:1px solid #ffd200;border-radius:14px;background:#fffdf3;padding:12px 14px;margin:6px 0 12px}#mtPanel.run{position:sticky;top:8px;z-index:5;box-shadow:0 6px 18px rgba(16,40,25,.12)}#mtPanel .mt-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '#mtPanel .mt-live{font-weight:700;color:#c0392b}#mtPanel .mt-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#c0392b;margin-right:6px;animation:mtb 1.2s infinite}@keyframes mtb{50%{opacity:.3}}' +
      '#mtPanel .mt-big{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}#mtPanel .mt-sec{font-weight:700}#mtPanel .mt-agenda{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}' +
      '#mtPanel .mt-agenda span{font-size:12px;padding:2px 8px;border-radius:999px;border:1px solid #e1e7e3;background:#fff}#mtPanel .mt-agenda span.on{background:#ffd200;border-color:#ffd200;font-weight:700}#mtPanel .mt-agenda span.done{color:#566a5e;text-decoration:line-through}' +
      '#mtPanel .mt-tabs{display:flex;gap:6px;margin:10px 0 6px}#mtPanel .mt-tabs button{padding:6px 12px;border-radius:999px;border:1px solid #cdd8d1;background:#fff;font:inherit;font-size:13px;cursor:pointer}#mtPanel .mt-tabs button.on{background:#15241b;color:#fff;border-color:#15241b}' +
      '#mtPanel .mt-item{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid #eef2ef}#mtPanel .mt-item input[type=checkbox]{margin-top:4px;width:16px;height:16px}#mtPanel .mt-item .mt-t{white-space:pre-wrap;flex:1}' +
      '#mtPanel .mt-added{color:#1B7A3D;font-size:12px;font-weight:700}#mtPanel h4{margin:14px 0 4px;font-size:13px;letter-spacing:.05em;text-transform:uppercase;color:#1B7A3D}#mtPanel .mt-act{display:grid;grid-template-columns:22px 1fr 110px 140px;gap:6px;align-items:start;padding:5px 0;border-bottom:1px solid #eef2ef}' +
      '#mtPanel .mt-act input[type=text],#mtPanel .mt-act select,#mtPanel .mt-act input[type=date]{width:100%;margin:0}@media(max-width:640px){#mtPanel .mt-act{grid-template-columns:22px 1fr}#mtPanel .mt-act>*:nth-child(n+3){grid-column:2}}' +
      '#mtPanel .mt-hit{padding:6px 0;border-bottom:1px solid #eef2ef}#mtPanel .mt-k{font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:#eef2ef;margin-right:6px}#mtPanel progress{width:100%}';
    document.head.appendChild(s);
  }
  /* ---------- agenda and timer ---------- */
  function agenda(){
    var links = [].slice.call(document.querySelectorAll('#exWrap .ex-nav a[data-exjump]')).map(function(a){ return { k: a.getAttribute('data-exjump'), l: a.textContent.trim() }; });
    var act = links.filter(function(x){ return x.k === 'exA'; }), rest = links.filter(function(x){ return x.k !== 'exA' && x.k !== 'exS'; });
    return (act.length ? [{ k: 'exA', l: "Last week's actions" }] : []).concat(rest).concat(links.filter(function(x){ return x.k === 'exS'; }));
  }
  function run(){ return lsGet('run:' + mk()); }
  function tick(){ var r = run(), el = document.getElementById('mtClock'), se = document.getElementById('mtSecClock'); if (!r || !el) return; var now = Date.now();
    el.textContent = mmss((now - r.start) / 1000); if (se) se.textContent = mmss((now - r.secStart) / 1000); }
  function jump(k){ var t = document.getElementById(k); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function startMeeting(){
    var A = agenda(); if (!A.length) return;
    if (!confirm('Starting the meeting.\n\nIf you are recording in Summary AI, check everyone in the room is OK with being recorded before you start it.')) return;
    var now = Date.now(); lsSet('run:' + mk(), { start: now, secStart: now, i: 0, agenda: A, times: {} });
    P({ kind: 'meetstart', meeting: mk() }); jump(A[0].k); draw();
  }
  function nextSec(d){ var r = run(); if (!r) return; var now = Date.now(), cur = r.agenda[r.i]; r.times[cur.k] = (r.times[cur.k] || 0) + (now - r.secStart) / 1000;
    r.i = Math.min(Math.max(0, r.i + d), r.agenda.length - 1); r.secStart = now; lsSet('run:' + mk(), r); jump(r.agenda[r.i].k); draw(); }
  function endMeeting(){ var r = run(); if (!r) return; if (!confirm('End the meeting and save the times?')) return; var now = Date.now(), cur = r.agenda[r.i]; r.times[cur.k] = (r.times[cur.k] || 0) + (now - r.secStart) / 1000;
    var timing = r.agenda.map(function(a){ return { k: a.k, l: a.l, secs: r.times[a.k] || 0 }; }).concat([{ k: 'total', l: 'Whole meeting', secs: (now - r.start) / 1000 }]);
    P({ kind: 'meettiming', meeting: mk(), timing: timing }).then(function(){ if (M) M.row = Object.assign(M.row || {}, { timing: timing }); draw(); });
    lsSet('run:' + mk(), null); OPEN = true; draw(); }
  /* ---------- Summary AI to notes ---------- */
  function sections(){ return [].slice.call(document.querySelectorAll('#exWrap textarea[data-exsec]')).map(function(t){ var c = t.closest('.ex-card'), b = c && c.querySelector('b'); return { k: t.getAttribute('data-exsec'), l: b ? b.textContent.trim() : t.getAttribute('data-exsec') }; }); }
  function secLabel(k){ var x = sections().filter(function(s){ return s.k === k; })[0]; return x ? x.l : k; }
  function fileB64(f){ return new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok(String(r.result).split(',')[1] || ''); }; r.onerror = no; r.readAsDataURL(f); }); }
  function makeNotes(){
    var st = document.getElementById('mtSt'), tx = document.getElementById('mtText'), pf = document.getElementById('mtPdf'), f = pf && pf.files && pf.files[0];
    var body = { kind: 'meetai', meeting: mk(), sections: sections() };
    var go = function(){ if (st) st.innerHTML = 'Reading the meeting and writing the notes… (about a minute)'; document.getElementById('mtGo').disabled = true;
      P(body).then(function(j){ document.getElementById('mtGo').disabled = false; if (!j || !j.ok) { st.innerHTML = '<span class="ex-bad">' + esc((j && j.error) || 'It didn\'t work. Try again.') + '</span>'; return; }
        RES = j.ai; lsSet('added:' + mk(), {}); if (M) { M.row = M.row || {}; M.row.ai = j.ai; M.row.tlen = j.tlen; } draw(); }).catch(function(e){ document.getElementById('mtGo').disabled = false; st.innerHTML = '<span class="ex-bad">' + esc(e && e.message || e) + '</span>'; }); };
    if (f) { if (!/pdf$/i.test(f.name) && f.type !== 'application/pdf') { if (/\.txt$/i.test(f.name)) { f.text().then(function(t){ body.text = t; go(); }); return; } st.innerHTML = '<span class="ex-bad">Choose the PDF (or a .txt) from Summary AI.</span>'; return; }
      fileB64(f).then(function(b){ body.pdf = b; go(); }); return; }
    var t = tx ? tx.value.trim() : ''; if (t) body.text = t; else if (!(M && M.row && M.row.tlen)) { st.innerHTML = '<span class="ex-bad">Paste the transcript or choose the PDF first.</span>'; return; }
    go();
  }
  function added(){ return lsGet('added:' + mk()) || {}; }
  function markAdded(k){ var a = added(); a[k] = 1; lsSet('added:' + mk(), a); }
  function appendNote(sec, text){
    var t = document.querySelector('#exWrap textarea[data-exsec="' + sec.replace(/"/g, '') + '"]');
    if (!t) return P({ kind: 'execnote', meeting: mk(), section: sec, text: text });
    t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + text; t.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); return Promise.resolve({ ok: true });
  }
  function apply(){
    if (!RES) return; var st = document.getElementById('mtApplySt'), jobs = [], n = 0;
    [].forEach.call(document.querySelectorAll('#mtPanel [data-mtsec]:checked'), function(c){ var i = +c.getAttribute('data-mtsec'), x = RES.sections[i]; jobs.push(function(){ return appendNote(x.k, x.text).then(function(){ markAdded('s' + i); n++; }); }); });
    var dec = [].map.call(document.querySelectorAll('#mtPanel [data-mtdec]:checked'), function(c){ var i = +c.getAttribute('data-mtdec'); markAdded('d' + i); return '- ' + RES.decisions[i]; });
    if (dec.length) jobs.push(function(){ return appendNote('meeting:decisions', dec.join('\n')).then(function(){ n += dec.length; }); });
    [].forEach.call(document.querySelectorAll('#mtPanel [data-mtact]:checked'), function(c){ var i = +c.getAttribute('data-mtact'), row = c.closest('.mt-act');
      var a = { action: row.querySelector('[data-f=action]').value.trim(), owner: row.querySelector('[data-f=owner]').value, due: row.querySelector('[data-f=due]').value };
      jobs.push(function(){ return P({ kind: 'execaction', op: 'add', meeting: mk(), action: a.action, owner: a.owner, due: a.due }).then(function(j){ if (j && j.ok) { markAdded('a' + i); n++; if (a.owner) P({ kind: 'meetpush', owner: a.owner, action: a.action, due: a.due }); } }); }); });
    [].forEach.call(document.querySelectorAll('#mtPanel [data-mtupd]:checked'), function(c){ var i = +c.getAttribute('data-mtupd'), u = RES.updates[i];
      jobs.push(function(){ return P({ kind: 'execaction', op: 'status', id: u.id, status: u.status }).then(function(){ return u.note ? P({ kind: 'execaction', op: 'note', id: u.id, notes: u.note }) : null; }).then(function(){ markAdded('u' + i); n++; }); }); });
    if (!jobs.length) { st.textContent = 'Tick what you want added first.'; return; }
    st.textContent = 'Adding…'; var p = Promise.resolve(); jobs.forEach(function(f){ p = p.then(f); });
    p.then(function(){ st.innerHTML = '<span class="ex-ok">Added ' + n + '.</span>'; if (window.AMA_EXEC_REDRAW) setTimeout(window.AMA_EXEC_REDRAW, 600); setTimeout(draw, 900); }).catch(function(){ st.innerHTML = '<span class="ex-bad">Some didn\'t save. Check and try again.</span>'; });
  }
  function team(){ var e = E(); return (e && e.people ? e.people.map(function(p){ return p.name; }) : ['Mark', 'Hakan', 'Sarah', 'Busra', 'Phu', 'Ridvan', 'Laurie']).concat(['Tate']); }
  function review(){
    var r = RES, ad = added(), h = ''; if (!r) return '';
    var ck = function(attr, i, key){ return ad[key] ? '<span class="mt-added">Added</span>' : '<input type="checkbox" ' + attr + '="' + i + '" checked>'; };
    if (r.summary) h += '<h4>Summary</h4><p style="margin:0">' + esc(r.summary) + '</p>';
    if ((r.decisions || []).length) h += '<h4>Decisions</h4>' + r.decisions.map(function(d, i){ return '<label class="mt-item">' + ck('data-mtdec', i, 'd' + i) + '<span class="mt-t">' + esc(d) + '</span></label>'; }).join('');
    if ((r.actions || []).length) { var T = team(); h += '<h4>New actions</h4><div class="ex-mini">Change anything before adding. The owner gets a push on their phone.</div>' + r.actions.map(function(a, i){
      return '<div class="mt-act">' + ck('data-mtact', i, 'a' + i) + '<div><input type="text" data-f="action" value="' + esc(a.action) + '">' + (a.quote ? '<div class="ex-mini">“' + esc(a.quote) + '”</div>' : '') + '</div><select data-f="owner"><option value="">Owner</option>' + T.map(function(n){ return '<option' + (n === a.owner ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select><input type="date" data-f="due" value="' + esc(a.due || '') + '"></div>'; }).join(''); }
    if ((r.updates || []).length) { var e = E(), byId = {}; ((e && e.actions) || []).forEach(function(a){ byId[a.id] = a; });
      h += '<h4>Open actions talked about</h4>' + r.updates.map(function(u, i){ var a = byId[u.id]; if (!a) return ''; return '<label class="mt-item">' + ck('data-mtupd', i, 'u' + i) + '<span class="mt-t"><b>' + esc(a.action) + '</b> (' + esc(a.owner || 'no owner') + ')\nMark as <b>' + esc(u.status) + '</b>' + (u.note ? ': ' + esc(u.note) : '') + '</span></label>'; }).join(''); }
    if ((r.sections || []).length) h += '<h4>Notes for each section</h4>' + r.sections.map(function(x, i){ return '<label class="mt-item">' + ck('data-mtsec', i, 's' + i) + '<span class="mt-t"><b>' + esc(secLabel(x.k)) + '</b>\n' + esc(x.text) + '</span></label>'; }).join('');
    h += '<div class="mt-row" style="margin-top:10px"><button type="button" class="ex-go" id="mtApply">Add the ticked items to the meeting</button><span class="ex-mini" id="mtApplySt"></span></div>';
    if ((r.questions || []).length) h += '<h4>Left open</h4><ul style="margin:0 0 0 18px;padding:0">' + r.questions.map(function(q){ return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>';
    if (r.email) h += '<h4>Follow-up email (draft)</h4><input type="text" id="mtSubj" value="' + esc(r.email.subject || '') + '" style="width:100%"><textarea id="mtEmail" style="min-height:180px">' + esc(r.email.text || '') + '</textarea>' +
      '<div class="mt-row"><button type="button" class="ex-gh" id="mtCopy">Copy</button>' + (me() === 'mark' ? '<button type="button" class="ex-gh" id="mtWho">Check who gets it</button><button type="button" class="ex-go" id="mtSend">Send to the team</button>' : '') + '<span class="ex-mini" id="mtMailSt">Nothing is sent until you press Send.</span></div>';
    return h;
  }
  /* ---------- search and decisions log ---------- */
  function searchBox(){ return '<h4>Search past meetings</h4><div class="mt-row"><input type="text" id="mtQ" placeholder="e.g. Christmas roster, uniforms, Sylvania" style="flex:1;min-width:200px"><button type="button" class="ex-gh" id="mtFind">Search</button><button type="button" class="ex-gh" id="mtDecLog">Decisions log</button></div><div id="mtHits"></div>'; }
  function day(m){ var p = String(m).split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : m; }
  function hits(list, empty){ var b = document.getElementById('mtHits'); if (!b) return; b.innerHTML = list.length ? list.map(function(x){ return '<div class="mt-hit"><span class="mt-k">' + esc(x.kind || 'Decisions') + '</span><b>' + esc(day(x.meeting)) + '</b>' + (x.where ? ' <span class="ex-mini">' + esc(x.where) + '</span>' : '') + '<div style="white-space:pre-wrap">' + esc(x.text) + '</div></div>'; }).join('') : '<p class="ex-mini">' + empty + '</p>'; }
  /* ---------- panel ---------- */
  function draw(){
    var box = document.querySelector('#exWrap .ex-box'), body = box && box.querySelector('.ex-body'); if (!box || !body || !allowed() || !E()) return;
    css(); var p = document.getElementById('mtPanel'); if (!p) { p = document.createElement('div'); p.id = 'mtPanel'; box.insertBefore(p, body); }
    var r = run(), h = ''; p.classList.toggle('run', !!r);
    if (r) { var cur = r.agenda[r.i];
      h += '<div class="mt-row"><span class="mt-live"><span class="mt-dot"></span>Meeting running</span><span class="mt-big" id="mtClock">0:00</span><span class="ex-mini">Now:</span><span class="mt-sec">' + esc(cur.l) + '</span><span class="mt-big" id="mtSecClock" style="font-size:16px">0:00</span>' +
        '<span style="margin-left:auto"></span><button type="button" class="ex-gh" id="mtPrev">Back</button><button type="button" class="ex-go" id="mtNext">' + (r.i < r.agenda.length - 1 ? 'Next: ' + esc(r.agenda[r.i + 1].l) : 'Last section') + '</button><button type="button" class="ex-gh" id="mtEnd">End meeting</button></div>' +
        '<div class="mt-agenda">' + r.agenda.map(function(a, i){ return '<span class="' + (i === r.i ? 'on' : i < r.i ? 'done' : '') + '">' + esc(a.l) + (r.times[a.k] ? ' ' + mmss(r.times[a.k]) : '') + '</span>'; }).join('') + '</div>';
    } else {
      var tm = M && M.row && M.row.timing && M.row.timing.length ? M.row.timing : null;
      h += '<div class="mt-row"><button type="button" class="ex-go" id="mtStart">Start meeting</button><span class="ex-mini">Runs the agenda with a timer: last week\'s actions first, then each section.</span><span style="margin-left:auto"></span><button type="button" class="ex-gh" id="mtToggle">' + (OPEN ? 'Hide' : 'Meeting notes from Summary AI') + '</button></div>';
      if (tm) h += '<div class="mt-agenda">' + tm.map(function(a){ return '<span>' + esc(a.l) + ' ' + mmss(a.secs) + '</span>'; }).join('') + '</div>';
    }
    if (OPEN || RES) {
      var row = M && M.row;
      h += '<h4>From Summary AI</h4><div class="ex-mini">After the meeting, open the recording in Summary AI and either share its PDF here or copy the transcript and paste it below.' + (row && row.tlen ? ' A transcript is already saved for this meeting (' + Math.round(row.tlen / 1000) + 'k characters); make the notes again any time.' : '') + '</div>' +
        '<textarea id="mtText" placeholder="Paste the transcript here" style="min-height:110px"></textarea><div class="mt-row"><label class="ex-mini">or the PDF / text file: <input type="file" id="mtPdf" accept="application/pdf,.pdf,.txt,text/plain"></label></div>' +
        '<div class="mt-row"><button type="button" class="ex-go" id="mtGo">' + (RES ? 'Make the notes again' : 'Make the notes') + '</button><span class="ex-mini" id="mtSt"></span></div>' +
        '<h4>Audio (optional, kept 30 days)</h4>' + (M && M.audio ? '<audio controls preload="none" src="' + esc(M.audio) + '" style="width:100%"></audio>' : '') +
        '<div class="mt-row"><label class="ex-mini">Add the recording: <input type="file" id="mtAudio" accept="audio/*,.m4a,.mp3,.wav,.caf"></label><span class="ex-mini" id="mtAudSt"></span></div>' +
        review() + searchBox();
    }
    p.innerHTML = h; tick();
  }
  function load(){ var m = mk(); if (!m || !allowed()) return; if (M && M.meeting === m) { draw(); return; }
    M = { meeting: m }; RES = null; draw();
    P({ kind: 'meetget', meeting: m }).then(function(j){ if (!j || !j.ok || mk() !== m) return; M = j; RES = j.row && j.row.ai || null; draw(); }).catch(function(){}); }
  function uploadAudio(f){
    var st = document.getElementById('mtAudSt'); st.textContent = 'Getting ready…';
    P({ kind: 'meetaudio', meeting: mk(), name: f.name }).then(function(j){ if (!j || !j.ok) { st.innerHTML = '<span class="ex-bad">' + esc((j && j.error) || 'Couldn\'t upload') + '</span>'; return; }
      var x = new XMLHttpRequest(); x.open('PUT', j.url); x.setRequestHeader('content-type', f.type || 'audio/mp4'); x.setRequestHeader('x-upsert', 'true');
      x.upload.onprogress = function(e){ if (e.lengthComputable) st.textContent = 'Uploading ' + Math.round(e.loaded / e.total * 100) + '%'; };
      x.onload = function(){ if (x.status < 300) { st.innerHTML = '<span class="ex-ok">Saved. Kept for 30 days.</span>'; M = null; load(); } else st.innerHTML = '<span class="ex-bad">Upload failed (' + x.status + ')</span>'; };
      x.onerror = function(){ st.innerHTML = '<span class="ex-bad">Upload failed</span>'; }; x.send(f); }); }
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest || !t.closest('#mtPanel')) return; var id = t.id;
    if (id === 'mtStart') return startMeeting();
    if (id === 'mtNext') return nextSec(1);
    if (id === 'mtPrev') return nextSec(-1);
    if (id === 'mtEnd') return endMeeting();
    if (id === 'mtToggle') { OPEN = !OPEN; return draw(); }
    if (id === 'mtGo') return makeNotes();
    if (id === 'mtApply') return apply();
    if (id === 'mtCopy') { var tx = document.getElementById('mtSubj').value + '\n\n' + document.getElementById('mtEmail').value; try { navigator.clipboard.writeText(tx); document.getElementById('mtMailSt').textContent = 'Copied.'; } catch (x) { } return; }
    if (id === 'mtWho' || id === 'mtSend') { var sj = document.getElementById('mtSubj').value.trim(), bd = document.getElementById('mtEmail').value.trim(), ms = document.getElementById('mtMailSt'), dry = id === 'mtWho';
      if (!dry && !confirm('Send this email to the executive team now?\n\nSubject: ' + sj)) return; ms.textContent = dry ? 'Checking…' : 'Sending…';
      P({ kind: 'execemail', subject: sj, text: bd, dry: dry }).then(function(j){ ms.innerHTML = j && j.ok ? (j.results || []).map(function(r){ return esc(r.name) + ': ' + esc(r.result); }).join(' · ') : '<span class="ex-bad">' + esc((j && j.error) || 'Not sent') + '</span>'; }); return; }
    if (id === 'mtFind') { var q = document.getElementById('mtQ').value.trim(); if (!q) return; document.getElementById('mtHits').innerHTML = '<p class="ex-mini">Searching…</p>';
      P({ kind: 'meetsearch', q: q }).then(function(j){ hits((j && j.hits) || [], 'Nothing found for that.'); }); return; }
    if (id === 'mtDecLog') { document.getElementById('mtHits').innerHTML = '<p class="ex-mini">Loading…</p>'; P({ kind: 'meetdecisions' }).then(function(j){ hits(((j && j.items) || []).map(function(x){ return { kind: 'Decisions', meeting: x.meeting, where: x.by, text: x.text }; }), 'No decisions written yet.'); }); return; }
  });
  document.addEventListener('keydown', function(e){ if (e.target && e.target.id === 'mtQ' && e.key === 'Enter') { var b = document.getElementById('mtFind'); if (b) b.click(); } });
  document.addEventListener('change', function(e){ if (e.target && e.target.id === 'mtAudio' && e.target.files && e.target.files[0]) uploadAudio(e.target.files[0]); });
  /* the meeting page redraws itself often; keep the panel in place and the clocks running */
  setInterval(function(){ try { var w = document.getElementById('exWrap'), pg = document.getElementById('tabExec'); if (!w || w.style.display === 'none' || (pg && pg.hidden)) return; if (!document.getElementById('mtPanel') || (M && M.meeting !== mk())) load(); else if (!M) load(); tick(); } catch (e) { } }, 1000);
})();
/* a push for a new action opens AMA OS at #/exec: open the meeting page once signed in */
(function(){ var tries = 0, t = setInterval(function(){ if (++tries > 60) return clearInterval(t); if (!/^#\/?exec$/.test(location.hash)) return clearInterval(t);
  if (window.AMA_HUB_USER && window.AMA_HUB_USER.name && window.AMA_EXEC_OPEN && window.AMA_HUB_POST) { clearInterval(t); window.AMA_EXEC_OPEN(); } }, 1000); })();
