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
  function jump(k){ if (document.querySelector('#tabExec.rm')) return; var t = document.getElementById(k); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } // the meeting room shows the section itself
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
        '<span style="margin-left:auto"></span><button type="button" class="ex-gh" id="mtPrev">Back</button><button type="button" class="ex-go" id="mtNext">' + (r.i < r.agenda.length - 1 ? 'Next: ' + esc(r.agenda[r.i + 1].l) : 'Last section') + '</button><button type="button" class="ex-gh" id="mtEnd">End meeting</button><button type="button" class="ex-gh" id="mtCancel" title="Throw this run away (a test): nothing is saved">Cancel</button></div>' +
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
    P({ kind: 'meetget', meeting: m }).then(function(j){ if (!j || !j.ok || mk() !== m) return; M = j; RES = j.row && j.row.ai || null; var lr = run(); if (lr && !(j.row && j.row.started_at)) lsSet('run:' + m, null); /* 12 Dec 2026: a run cancelled or reset elsewhere */ draw(); }).catch(function(){}); }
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
    if (id === 'mtCancel') { if (!confirm('Cancel this run? The timer and section times are thrown away (use it for a test run). Notes, decisions and actions you typed stay.')) return; lsSet('run:' + mk(), null); P({ kind: 'meetstart', meeting: mk(), reset: true }); draw(); return; }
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
/* 12 Dec 2026 (Mark: "can i have all those suggestions?"): before the meeting (who has written their update, who is here), the AI brief
   with the numbers week on week, decisions to bring back, the agenda pinned at the top, and screen mode for the TV. */
(function(){
  var X = null, BUSY = {};
  function P(b){ return window.AMA_HUB_POST(b); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function me(){ return String((window.AMA_HUB_USER || {}).name || '').toLowerCase().split(' ')[0]; }
  function E(){ return window.AMA_EXEC_STATE ? window.AMA_EXEC_STATE() : null; }
  function mk(){ var e = E(); return e ? e.meeting : ''; }
  function day(m){ var p = String(m).split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : m; }
  function css(){ if (document.getElementById('mtCss2')) return; var s = document.createElement('style'); s.id = 'mtCss2';
    s.textContent = '#tabExec .ex-nav{position:sticky;top:0;z-index:4;background:var(--bg,#f3f5f4);padding:6px 0;margin:0}#mtPanel.run~.ex-body .ex-nav{position:static}' +
      '#mtMore{margin:0 0 12px}#mtMore .mm-card{border:1px solid #e1e7e3;border-radius:14px;background:#fff;padding:12px 14px;margin:8px 0}#mtMore h4{margin:0 0 8px;font-size:13px;letter-spacing:.05em;text-transform:uppercase;color:#1B7A3D;display:flex;gap:8px;align-items:center}' +
      '#mtMore .mm-ppl{display:flex;flex-wrap:wrap;gap:6px}#mtMore .mm-p{border:1px solid #e1e7e3;border-radius:12px;padding:6px 10px;background:#f7f9f8;font-size:13px;cursor:pointer;text-align:left;font:inherit;font-size:13px}#mtMore .mm-p b{display:block}#mtMore .mm-p.here{border-color:#1B7A3D;background:#e9f5ec}#mtMore .mm-p.apology{border-color:#c9a227;background:#fff8db}' +
      '#mtMore .mm-ok{color:#1B7A3D}#mtMore .mm-no{color:#c0392b}#mtMore table{width:100%;border-collapse:collapse;font-size:13px}#mtMore th,#mtMore td{padding:5px 6px;border-bottom:1px solid #eef2ef;text-align:right}#mtMore th:first-child,#mtMore td:first-child{text-align:left}' +
      '#mtMore .up{color:#1B7A3D;font-weight:700}#mtMore .down{color:#c0392b;font-weight:700}#mtMore ul{margin:4px 0 8px 18px;padding:0}#mtMore .mm-k{font-size:12px;font-weight:700;color:#566a5e;margin-top:8px}#mtMore .mm-flag{font-size:11px;font-weight:700;border-radius:999px;padding:1px 7px;margin-left:6px}#mtMore .mm-flag.good{background:#e9f5ec;color:#1B7A3D}#mtMore .mm-flag.watch{background:#fdecea;color:#c0392b}' +
      '#mtShow{position:fixed;inset:0;z-index:10000;background:#fff;color:#15241b;display:flex;flex-direction:column;font-size:22px;line-height:1.45}#mtShow .sh-top{display:flex;align-items:center;gap:12px;padding:14px 24px;border-bottom:1px solid #e1e7e3;font-size:16px}#mtShow .sh-body{flex:1;overflow:auto;padding:24px 48px}#mtShow h3{font-size:34px;margin:0 0 16px;color:#1B7A3D}#mtShow table{font-size:20px;border-collapse:collapse;width:100%}#mtShow td,#mtShow th{padding:6px 10px;border-bottom:1px solid #eef2ef;text-align:left}#mtShow .ex-card{border:none;background:none;padding:0}#mtShow button,#mtShow select,#mtShow input{display:none}#mtShow .sh-txt{white-space:pre-wrap;background:#f7f9f8;border-radius:12px;padding:12px 16px;margin:8px 0}#mtShow .sh-top button{display:inline-block;padding:8px 14px;border-radius:999px;border:1px solid #cdd8d1;background:#fff;font:inherit;cursor:pointer}';
    document.head.appendChild(s); }
  function people(){ var e = E(); return e && e.people ? e.people : []; }
  function written(k){ var e = E(); var n = ((e && e.notes) || []).filter(function(x){ return x.section === 'person:' + k && String(x.text || '').trim(); })[0]; return n || null; }
  function brief(){
    var b = X && X.brief, w = (b && b.wow) || (X && X.wow) || [], h = '';
    if (w.length) h += '<div class="mm-k">The numbers, last 7 days' + (w[0].week ? ' (from ' + esc(w[0].week) + ')' : '') + '</div><table><tr><th></th><th>Last 7 days</th><th>7 days before</th><th>4-week average</th></tr>' + w.map(function(r){ var up = r.now > r.prev, dn = r.now < r.prev, good = (up && r.up !== false) || (dn && r.up === false);
      return '<tr><td>' + esc(r.label) + (r.flag ? '<span class="mm-flag ' + r.flag + '">' + (r.flag === 'good' ? 'well up' : 'watch') + '</span>' : '') + '</td><td><b>' + esc(r.now) + '</b> <span class="' + (up || dn ? (good ? 'up' : 'down') : '') + '">' + (up ? '▲' : dn ? '▼' : '') + '</span></td><td>' + esc(r.prev) + '</td><td>' + esc(r.avg4) + '</td></tr>'; }).join('') + '</table>';
    if (b) { var L = function(t, a){ return a && a.length ? '<div class="mm-k">' + t + '</div><ul>' + a.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; };
      h += (b.headline ? '<p style="margin:10px 0 4px;font-weight:600">' + esc(b.headline) + '</p>' : '') + L('Worth the meeting\'s time', b.discuss) + L('Needs a decision', b.decide) + L('At risk or slipping', b.risks) + L('On the numbers', b.numbers) + L('Updates missing', b.missing);
      h += '<div class="ex-mini">Brief made ' + esc(X.briefAt ? new Date(X.briefAt).toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'just now') + ' from the updates, actions and numbers.</div>'; }
    return '<div class="mm-card"><h4>Brief for this meeting <span style="margin-left:auto"></span><button type="button" class="ex-gh" data-mm="brief">' + (b ? 'Make it again' : 'Make the brief (AI)') + '</button></h4>' + (h || '<p class="ex-mini">The AI reads everyone\'s updates, the open actions and the numbers, then writes what\'s worth discussing, what needs deciding and what\'s at risk. Best made on Monday morning once updates are in.</p>') + '<span class="ex-mini" id="mmBriefSt"></span></div>';
  }
  function revisit(){
    var R = (X && X.revisit) || [], m = mk(), due = R.filter(function(r){ return !r.done_at && r.due <= m; }), mine = R.filter(function(r){ return r.meeting === m; });
    var row = function(r){ return '<div class="mt-item" data-rvid="' + r.id + '" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid #eef2ef"><span style="flex:1;min-width:200px">' + esc(r.text) + ' <span class="ex-mini">decided ' + esc(day(r.meeting)) + (r.due ? ', back on ' + esc(day(r.due)) : '') + '</span></span>' +
      (r.done_at ? '<span class="mm-ok">Dealt with</span>' : '<button type="button" class="ex-gh" data-mm="rvdone">Dealt with</button><input type="date" data-rvd style="margin:0"><button type="button" class="ex-gh" data-mm="rvlater">Bring back then</button>') + '</div>'; };
    return '<div class="mm-card"><h4>Decisions to bring back</h4>' + (due.length ? due.map(row).join('') : '<p class="ex-mini" style="margin:0 0 6px">Nothing due back at this meeting.</p>') +
      '<div class="mt-row" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><input type="text" id="mmRvT" placeholder="A decision to check on later, e.g. Trial the Saturday 8am class" style="flex:1;min-width:220px;margin:0"><input type="date" id="mmRvD" style="margin:0"><button type="button" class="ex-gh" data-mm="rvadd">Bring back on that day</button></div>' +
      (mine.filter(function(r){ return due.indexOf(r) < 0; }).length ? '<div class="ex-mini" style="margin-top:6px">Set at this meeting: ' + mine.filter(function(r){ return due.indexOf(r) < 0; }).map(function(r){ return esc(r.text) + ' (' + esc(day(r.due)) + ')'; }).join('; ') + '</div>' : '') + '</div>';
  }
  function before(){
    var A = (X && X.attendance) || {}, P0 = people(); if (!P0.length) return '';
    var n = P0.filter(function(p){ return written(p.k); }).length;
    return '<div class="mm-card"><h4>Before the meeting <span class="ex-mini" style="text-transform:none;letter-spacing:0;font-weight:400">' + n + ' of ' + P0.length + ' updates in. Tap a name to mark them here or an apology.</span><span style="margin-left:auto"></span><button type="button" class="ex-gh" data-mm="show">Screen mode</button></h4><div class="mm-ppl">' +
      P0.map(function(p){ var w = written(p.k), a = A[p.name] || ''; return '<button type="button" class="mm-p ' + a + '" data-mmp="' + esc(p.name) + '"><b>' + esc(p.title || p.name) + '</b>' + (w ? '<span class="mm-ok">Update in</span>' : '<span class="mm-no">No update yet</span>') + (a ? ' · ' + (a === 'here' ? 'Here' : 'Apology') : '') + '</button>'; }).join('') + '</div></div>';
  }
  function draw(){
    var p = document.getElementById('mtPanel'); if (!p || !E()) return; css();
    var box = document.getElementById('mtMore'); if (!box) { box = document.createElement('div'); box.id = 'mtMore'; p.parentNode.insertBefore(box, p.nextSibling); }
    box.innerHTML = before() + brief() + revisit();
  }
  function load(force){ var m = mk(); if (!m) return; if (X && X.meeting === m && !force) { if (!document.getElementById('mtMore')) draw(); return; }
    X = { meeting: m }; draw();
    P({ kind: 'meetget', meeting: m }).then(function(j){ if (!j || !j.ok || mk() !== m) return; X.attendance = j.attendance || {}; X.brief = j.brief; X.briefAt = j.briefAt; X.revisit = j.revisit || []; draw();
      if (!X.brief) P({ kind: 'meetbrief', meeting: m, wowOnly: true }).then(function(w){ if (w && w.ok && mk() === m) { X.wow = w.wow; draw(); } }); }); }
  /* screen mode: one section at a time, large, for the TV */
  var SH = { i: 0, secs: [] };
  function show(){
    var body = document.querySelector('#exWrap .ex-body'); if (!body) return;
    var hs = [].slice.call(body.querySelectorAll('h3[id]')); SH.secs = hs.map(function(h){ var c = document.createElement('div'); c.appendChild(h.cloneNode(true)); var n = h.nextElementSibling;
      while (n && !(n.tagName === 'H3' && n.id)) { var k = n.cloneNode(true); [].forEach.call(n.querySelectorAll('textarea'), function(t, i){ var d = document.createElement('div'); d.className = 'sh-txt'; d.textContent = t.value || '(nothing written)'; var tt = k.querySelectorAll('textarea')[i]; if (tt) tt.parentNode.replaceChild(d, tt); }); c.appendChild(k); n = n.nextElementSibling; }
      return { t: h.textContent, html: c.innerHTML }; });
    if (!SH.secs.length) return; SH.i = 0;
    var w = document.createElement('div'); w.id = 'mtShow'; document.body.appendChild(w); paint(); try { w.requestFullscreen && w.requestFullscreen(); } catch (e) { }
  }
  function paint(){ var w = document.getElementById('mtShow'); if (!w) return; var s = SH.secs[SH.i];
    w.innerHTML = '<div class="sh-top"><b>Executive meeting</b><span>' + (SH.i + 1) + ' of ' + SH.secs.length + '</span><span style="margin-left:auto"></span><button type="button" data-sh="-1">Back</button><button type="button" data-sh="1">Next</button><button type="button" data-sh="x">Close</button></div><div class="sh-body">' + s.html + '</div>'; }
  function shGo(d){ if (d === 'x') { var w = document.getElementById('mtShow'); if (w) w.remove(); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { } return; } SH.i = Math.max(0, Math.min(SH.secs.length - 1, SH.i + d)); paint(); }
  document.addEventListener('keydown', function(e){ if (!document.getElementById('mtShow')) return; if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); shGo(1); } else if (e.key === 'ArrowLeft') shGo(-1); else if (e.key === 'Escape') shGo('x'); });
  document.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return; var sh = t.closest('[data-sh]'); if (sh) { var v = sh.getAttribute('data-sh'); return shGo(v === 'x' ? 'x' : +v); }
    if (!t.closest('#mtMore')) return; var b = t.closest('[data-mm]'), pp = t.closest('[data-mmp]'), m = mk();
    if (pp) { var nm = pp.getAttribute('data-mmp'), A = X.attendance = X.attendance || {}, cur = A[nm] || ''; A[nm] = cur === '' ? 'here' : cur === 'here' ? 'apology' : ''; if (!A[nm]) delete A[nm]; draw(); P({ kind: 'meetattend', meeting: m, attendance: A }); return; }
    if (!b) return; var a = b.getAttribute('data-mm');
    if (a === 'show') return show();
    if (a === 'brief') { if (BUSY.brief) return; BUSY.brief = 1; var st = document.getElementById('mmBriefSt'); if (st) st.textContent = 'Writing the brief… (about 20 seconds)'; b.disabled = true;
      P({ kind: 'meetbrief', meeting: m, fresh: true }).then(function(j){ BUSY.brief = 0; if (j && j.ok) { X.brief = j.brief; X.briefAt = j.at; draw(); } else { b.disabled = false; if (st) st.innerHTML = '<span class="ex-bad">' + esc((j && j.error) || 'It didn\'t work. Try again.') + '</span>'; } }).catch(function(){ BUSY.brief = 0; b.disabled = false; }); return; }
    if (a === 'rvadd') { var tx = document.getElementById('mmRvT').value.trim(), dd = document.getElementById('mmRvD').value; if (!tx || !dd) { alert('Write the decision and choose the day to bring it back.'); return; }
      P({ kind: 'meetrevisit', op: 'add', meeting: m, text: tx, due: dd }).then(function(){ load(true); }); return; }
    var row = t.closest('[data-rvid]'); if (!row) return; var id = row.getAttribute('data-rvid');
    if (a === 'rvdone') P({ kind: 'meetrevisit', op: 'done', id: id }).then(function(){ load(true); });
    if (a === 'rvlater') { var d2 = row.querySelector('[data-rvd]').value; if (!d2) { alert('Choose the day to bring it back.'); return; } P({ kind: 'meetrevisit', op: 'later', id: id, due: d2 }).then(function(){ load(true); }); }
  });
  setInterval(function(){ try { var pg = document.getElementById('tabExec'); if (!pg || pg.hidden || ['mark', 'tate'].indexOf(me()) < 0) return; if (!document.getElementById('mtPanel')) return; load(false);
    var box = document.getElementById('mtMore'), p = document.getElementById('mtPanel'); if (box && p && box.previousElementSibling !== p) p.parentNode.insertBefore(box, p.nextSibling); } catch (e) { } }, 1200);
})();
