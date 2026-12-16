/* 16 Dec 2026 (Hakan, via Mark: "an AMA incident protocol and an incident form"). Three tabs:
   - What to do: AMA's incident protocol, step by step (a draft for Mark and Hakan to check before staff see it).
   - Log an incident: the form, made for a phone straight after class (photos too). Mark, Hakan and Sarah get an AMA OS alert.
   - Incidents: everyone sees what they logged; management see every incident, review it, add notes and close it.
   Nothing is sent to families from here. Records are never deleted (a wrong one is marked void with the reason). */
(function () {
  var API = function (b) { return window.AMAOS_API({ act: 'incidents' }, b); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TZ = 'Australia/Sydney', S = { el: null, tab: 'log', list: null, mgmt: false, kinds: [], schools: [], files: [], open: null, filter: 'open' };
  var SEV = { minor: 'Minor', moderate: 'Moderate', serious: 'Serious' }, WHO = { student: 'Student', parent: 'Parent or carer', staff: 'Staff member', visitor: 'Visitor' };
  var STAT = { open: 'Open', reviewed: 'Reviewed', closed: 'Closed', void: 'Void' };
  function call(b) { return Promise.resolve(API(b)).then(function (r) { if (!r || r.ok === false) throw new Error((r && r.error) || 'Something went wrong.'); return r; }); }
  function toast(t, bad) { var d = document.createElement('div'); d.className = 'tm-toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 3500); }
  function fail(e) { toast(String((e && e.message) || e), true); }
  function when(v) { return v ? new Date(v).toLocaleString('en-AU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function localNow() { var d = new Date(), p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d), o = {}; p.forEach(function (x) { o[x.type] = x.value; }); return o.year + '-' + o.month + '-' + o.day + 'T' + (o.hour === '24' ? '00' : o.hour) + ':' + o.minute; }
  function sydIso(local) { if (!local) return ''; var guess = new Date(local + ':00Z'), off = new Date(guess.toLocaleString('en-US', { timeZone: TZ })) - new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' })); return new Date(guess.getTime() - off).toISOString(); }

  var CSS = '' +
    '.inc{max-width:780px}.inc *{box-sizing:border-box}.inc-tabs{margin:0 0 14px}.inc-sos{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px;border-radius:12px;background:var(--hot-bg);border:1px solid var(--hot-line);font-size:14px;margin-bottom:14px}.inc-sos b{font-size:15px}.inc-sos a{margin-left:auto;color:var(--ink);font-weight:700}' +
    '.inc .box.hf{padding:0;overflow:visible}.inc .hf-step h3+.hf-l{margin-top:0}.inc .hf-pick button{min-height:0;padding:10px 12px}.inc .hf-pick button[aria-pressed=true].sv{border-color:#c0392b;box-shadow:inset 0 0 0 1px #c0392b}.inc .hf-pick.sm{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}' +
    '.inc .hf-ck{margin:10px 0 0;font-size:15px}.inc .hf-ck input{width:20px;height:20px;flex:none}.inc .hf-warn{font-size:14px;line-height:1.5}.inc .hf-warn.bad{background:var(--hot-bg);border-color:var(--hot-line)}.inc .hf-foot{display:flex;gap:14px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line)}.inc .hf-foot .hf-ck{margin:0;flex:1;min-width:220px}' +
    '.inc-ph{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.inc-ph span{position:relative}.inc-ph img{width:84px;height:84px;object-fit:cover;border-radius:10px;border:1px solid var(--line)}.inc-ph button{position:absolute;top:-6px;right:-6px;border-radius:50%;width:22px;height:22px;border:0;background:#14241b;color:#fff;cursor:pointer}' +
    '.inc-go{background:var(--gold);color:#111;border:0;border-radius:12px;padding:11px 18px;font:inherit;font-weight:700;cursor:pointer}.inc-go.sec{background:var(--panel);color:var(--ink);border:1px solid var(--line-2)}.inc-go:disabled{opacity:.6}.inc-in{width:100%;font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;background:var(--panel-2);color:var(--ink)}.inc-yn{display:flex;gap:8px;align-items:center;font-size:14px}.inc-warn{background:var(--hot-bg);border:1px solid var(--hot-line);border-radius:10px;padding:10px 12px;font-size:14px}' +
    '.inc-seg{display:flex;flex-wrap:wrap;gap:6px}.inc-seg button{border:1px solid var(--line-2);background:var(--panel);border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;color:var(--ink)}.inc-seg button.on{background:var(--chip-on);border-color:var(--chip-on);color:#111}' +
    '.inc-row{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:11px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;background:var(--panel);cursor:pointer}.inc-row:hover{background:var(--panel-2)}.inc-row small{color:var(--ink-3)}' +
    '.inc-dot{width:12px;height:12px;border-radius:50%}.inc-p{font-size:12px;font-weight:800;border-radius:10px;padding:2px 8px;margin-left:6px;white-space:nowrap}.inc-p.cs{background:#c0392b;color:#fff}.inc-p.sv{background:#fde5e1;color:#a5301f}.inc-p.open{background:#fff1c2;color:#7a5a00}.inc-p.reviewed{background:#e3eefc;color:#1d4f91}.inc-p.closed{background:#e2f3e8;color:#1b6b39}.inc-p.void{background:var(--panel-2);color:var(--ink-3)}' +
    '.inc-proto ol{padding-left:22px;line-height:1.6}.inc-proto li{margin-bottom:10px}.inc-proto h3{margin:18px 0 6px}.inc-proto .box{border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:10px 0;background:var(--panel)}.inc-proto .call{display:grid;grid-template-columns:auto 1fr;gap:6px 14px}.inc-proto .call b{white-space:nowrap}' +
    '.inc-dl{display:grid;grid-template-columns:200px 1fr;gap:6px 14px;margin:0}.inc-dl dt{color:var(--ink-3);font-size:14px}.inc-dl dd{margin:0;white-space:pre-wrap}@media(max-width:620px){.inc-dl{grid-template-columns:1fr}.inc-dl dd{margin-bottom:6px}}' +
    '.inc-log{border-left:3px solid var(--line);padding-left:12px;display:grid;gap:8px;font-size:14px}.inc-log small{color:var(--ink-3)}' +
    '.tm-mod{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:200;display:grid;place-items:center;padding:16px}.tm-mb{background:var(--panel);color:var(--ink);border-radius:14px;width:min(560px,100%);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3)}.tm-mb header{display:flex;align-items:center;padding:16px 18px 8px}.tm-mb header h3{margin:0;flex:1;font-size:19px}.tm-mb .bd2{padding:8px 18px 18px;overflow:auto;display:grid;gap:14px}' +
    '.tm-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#14241b;color:#fff;padding:10px 16px;border-radius:10px;z-index:400;font-size:14px}.tm-toast.bad{background:#a5301f}.tm-lb{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:300;display:grid;place-items:center;cursor:zoom-out}.tm-lb img{max-width:94vw;max-height:90vh}';
  function css() { if (document.getElementById('incCss')) return; var st = document.createElement('style'); st.id = 'incCss'; st.textContent = CSS; document.head.appendChild(st); }

  function open(el) { css(); S.el = el; var m = /[?&]i=(\d+)/.exec(location.hash); if (m) { S.tab = 'list'; S.openId = +m[1]; } draw(); load(); }
  function load() { return call({ op: 'list' }).then(function (r) { S.list = r.list; S.mgmt = r.mgmt; S.kinds = r.kinds; S.schools = r.schools; if (S.tab !== 'log') draw(); else drawTabs(); if (S.openId) { detail(S.openId); S.openId = 0; } }).catch(fail); }
  function drawTabs() { var t = S.el.querySelector('.inc-tabs'); if (!t) return;
    var open = (S.list || []).filter(function (x) { return x.status === 'open'; }).length;
    t.innerHTML = [['proto', 'What to do'], ['log', 'Log an incident'], ['list', (S.mgmt ? 'All incidents' : 'My incidents') + (S.mgmt && open ? ' (' + open + ' open)' : '')]].map(function (x) { return '<button class="chip" data-tab="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + x[1] + '</button>'; }).join('');
    t.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.getAttribute('data-tab'); draw(); }; }); }
  function draw() {
    S.el.innerHTML = '<div class="inc"><h2 class="sec">Incidents</h2><div class="inc-tabs chips"></div><div class="inc-body"></div></div>'; drawTabs();
    var b = S.el.querySelector('.inc-body');
    if (S.tab === 'proto') b.innerHTML = protocol(); else if (S.tab === 'log') form(b); else listView(b);
    var go = b.querySelector('[data-golog]'); if (go) go.onclick = function () { S.tab = 'log'; draw(); };
  }

  // ---------- the protocol (draft, 16 Dec 2026, for Mark and Hakan to check)
  function protocol() {
    return '<div class="inc-proto"><p class="note"><b>Draft for Mark and Hakan to check.</b> This is AMA’s incident protocol. It follows the AMA Playbook (Incidents and injuries) and adds what the law asks of a workplace in NSW. It is a guide, not legal advice.</p>' +
      '<div class="box call"><b>Emergency</b><span>Call <b>000</b>. Then call Mark.</span><b>Child at risk</b><span>If a child is in danger now, call <b>000</b>. If you think a child is at risk of harm, call the Child Protection Helpline on <b>13 21 11</b>, then tell Mark or Hakan straight away.</span><b>Serious injury</b><span>SafeWork NSW on <b>13 10 50</b> (management makes this call).</span></div>' +
      '<h3>Straight away</h3><ol>' +
      '<li><b>Make it safe and look after the person first.</b> Stop the class or move the others away. Give first aid if you’re trained, or get the first aider on shift. Don’t move someone with a possible head, neck or back injury unless they’re in danger.</li>' +
      '<li><b>Call 000 if it’s serious:</b> knocked out (even briefly), trouble breathing, heavy bleeding, a suspected broken bone, a head knock with vomiting, confusion or a bad headache, a seizure, or a severe allergic reaction. Then call Mark.</li>' +
      '<li><b>Keep the other students safe and supervised.</b> Another instructor takes the class or the class stops. Never leave children alone.</li>' +
      '<li><b>Don’t clean up or move things after a serious incident</b> (unless it’s needed to help someone or to stop more harm). SafeWork NSW may need the scene as it was.</li></ol>' +
      '<h3>The same day</h3><ol start="5">' +
      '<li><b>Tell the parent or carer yourself,</b> in person at pick-up or by phone, before they leave or the same day. Say what happened, what you did, and what to watch for. Be calm and factual. Don’t guess at blame or promise anything.</li>' +
      '<li><b>Log it in AMA OS (Log an incident) before you finish your shift.</b> Write what you saw, in order, in plain words: what happened, when, who was there, what first aid you gave, and that you told the parent. Add photos of the area or equipment if they help (not of the child’s injury unless the parent agrees).</li>' +
      '<li><b>Mark, Hakan and Sarah get an alert</b> as soon as you log it. If it’s serious or a child safety concern, also call Mark.</li></ol>' +
      '<h3>Child safety concerns</h3><ol start="8">' +
      '<li>If a child tells you something worrying, or you see signs of harm: <b>listen, stay calm, don’t ask leading questions, don’t promise to keep it secret.</b> Write down their words as they said them.</li>' +
      '<li><b>Tell Mark or Hakan straight away</b> and log it as a <b>Child safety concern</b>. Don’t talk to the parent about it, and don’t investigate yourself. Management follow AMA’s child safe policy and make any report.</li>' +
      '<li>Keep it private. Only the people who need to know are told.</li></ol>' +
      '<h3>Management (Mark, Hakan, Sarah)</h3><ol start="11">' +
      '<li><b>Read every incident the same day.</b> Check the parent was told, and call the family if it’s anything more than minor.</li>' +
      '<li><b>Serious injury or dangerous incident:</b> notify SafeWork NSW straight away (13 10 50 or online). Notifiable means a death, a serious injury or illness (for example, needing to stay in hospital, a serious head or eye injury, a serious burn, a fracture, loss of consciousness after a knock), or a dangerous incident, even if no one was hurt. Keep the record for at least 5 years. Tick “notifiable” and add the reference.</li>' +
      '<li><b>Review it:</b> what caused it, and what changes so it doesn’t happen again (equipment, mats, class size, the drill, supervision). Write that in “To stop it happening again”, then mark it Reviewed, then Closed once done.</li>' +
      '<li>Records stay in AMA OS. They are never deleted. A wrong one is marked void with the reason.</li></ol></div>';
  }

  // ---------- the form
  var KD = { injury: 'Hurt in class or on site', illness: 'Felt unwell', behaviour: 'Fighting or unsafe behaviour', child_safety: 'Worried about a child', property: 'Equipment or the building', near_miss: 'Could have hurt someone', complaint: 'From a parent or member', other: 'Anything else' };
  var SD = { minor: 'First aid only, or none', moderate: 'Needs watching or a doctor', serious: 'Ambulance, hospital, or worse' };
  function seg(name, opts, val, danger, desc, cls) { return '<div class="hf-pick' + (cls ? ' ' + cls : '') + '" data-seg="' + name + '">' + Object.keys(opts).map(function (k) { return '<button type="button" data-v="' + k + '" aria-pressed="' + (k === val) + '"' + (danger && k === danger ? ' class="sv"' : '') + '>' + esc(opts[k]) + (desc && desc[k] ? '<small>' + esc(desc[k]) + '</small>' : '') + '</button>'; }).join('') + '</div>'; }
  function form(b, inc) {
    var f = inc || { happened_at: '', school: '', kind: 'injury', severity: 'minor', person_type: 'student' }; S.files = [];
    var kinds = {}; (S.kinds.length ? S.kinds : [['injury', 'Injury'], ['illness', 'Illness'], ['behaviour', 'Behaviour'], ['child_safety', 'Child safety concern'], ['property', 'Damage or property'], ['near_miss', 'Near miss'], ['complaint', 'Complaint'], ['other', 'Other']]).forEach(function (k) { kinds[k[0]] = k[1]; });
    var schools = S.schools.length ? S.schools : ['Auburn', 'Concord', 'Marrickville', 'Sydenham', 'Sylvania', 'Off site'];
    var step = function (n, t, body, extra) { return '<div class="hf-step"' + (extra || '') + '><h3><span>' + n + '</span>' + t + '</h3>' + body + '</div>'; };
    b.innerHTML = '<div class="inc-sos"><b>Emergency? Call 000 first, then Mark.</b><span>Log it here before the end of your shift. Mark, Hakan and Sarah are told as soon as you save.</span><a href="#" data-proto>What to do</a></div>' +
      '<form class="box hf" autocomplete="off">' +
      step(1, 'What happened', '<div class="hf-l">Type</div>' + seg('kind', kinds, f.kind, 'child_safety', KD) +
        '<p class="hf-warn bad" data-cs hidden><b>Child safety concern:</b> tell Mark or Hakan now, as well as logging it. Write the child’s words as they said them. Don’t talk to the parent about it.</p>' +
        '<div class="hf-2"><div><label class="hf-l">When</label><input type="datetime-local" name="happened_at" value="' + esc(f.happened_at ? '' : localNow()) + '" required></div><div><label class="hf-l">School</label><select name="school"><option value="">Pick the school</option>' + schools.map(function (x) { return '<option' + (x === f.school ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div></div>' +
        '<label class="hf-l">Class or activity</label><input name="class_name" placeholder="e.g. Little Dragons 4:30pm, sparring drill" value="' + esc(f.class_name || '') + '">' +
        '<div class="hf-l">How serious</div>' + seg('severity', SEV, f.severity, 'serious', SD, 'sm')) +
      step(2, 'Who', seg('person_type', WHO, f.person_type, '', null, 'sm') +
        '<div class="hf-2"><div><label class="hf-l">Their name</label><input name="person_name" value="' + esc(f.person_name || '') + '" required></div><div><label class="hf-l">Age (students)</label><input name="person_age" inputmode="numeric" value="' + esc(f.person_age || '') + '"></div></div>' +
        '<label class="hf-l">Who saw it</label><input name="witnesses" placeholder="Other staff or adults, by name" value="' + esc(f.witnesses || '') + '">') +
      step(3, 'In your words', '<label class="hf-l">What happened, in order</label><textarea name="what" rows="5" required placeholder="What they were doing, what happened, what you saw and heard">' + esc(f.what || '') + '</textarea>' +
        '<div data-inj><div class="hf-2"><div><label class="hf-l">The injury</label><input name="injury" placeholder="e.g. bump, graze, sore wrist" value="' + esc(f.injury || '') + '"></div><div><label class="hf-l">Part of the body</label><input name="body_part" placeholder="e.g. left wrist" value="' + esc(f.body_part || '') + '"></div></div>' +
        '<div class="hf-2"><div><label class="hf-l">First aid given</label><input name="first_aid" placeholder="e.g. ice pack 10 min, sat out" value="' + esc(f.first_aid || '') + '"></div><div><label class="hf-l">First aid by</label><input name="first_aid_by" value="' + esc(f.first_aid_by || '') + '"></div></div>' +
        '<label class="hf-ck"><input type="checkbox" name="ambulance"' + (f.ambulance ? ' checked' : '') + '> An ambulance was called</label><label class="hf-ck"><input type="checkbox" name="hospital"' + (f.hospital ? ' checked' : '') + '> They went to hospital or a doctor</label></div>') +
      step(4, 'The parent or carer', '<label class="hf-ck" style="margin-top:0"><input type="checkbox" name="parent_told"' + (f.parent_told ? ' checked' : '') + '> I’ve told the parent or carer</label>' +
        '<div data-pt><div class="hf-2"><div><label class="hf-l">How</label><select name="parent_told_how"><option value="">Pick</option><option>In person</option><option>Phone call</option></select></div><div><label class="hf-l">Who told them</label><input name="parent_told_by" value="' + esc(f.parent_told_by || (window.AMAOS_ME ? window.AMAOS_ME().name : '')) + '"></div></div>' +
        '<label class="hf-l">What they said (optional)</label><input name="parent_said" value="' + esc(f.parent_said || '') + '"></div><p class="hf-warn" data-pnt>Not told yet? Tell them today, then open it under My incidents and tick this.</p>') +
      step(5, 'Photos <small style="font-weight:400;color:var(--ink-3);font-size:13px">optional</small>', '<p class="tsum" style="margin:0">The area or the equipment, if it helps explain it. Only photograph a child’s injury if the parent agrees.</p><div class="inc-ph"></div><input type="file" accept="image/*" multiple data-ph hidden><button type="button" class="chip" data-addph style="margin-top:8px">Add photos</button>') +
      '<div class="hf-foot"><label class="hf-ck"><input type="checkbox" name="child_safety"' + (f.child_safety ? ' checked' : '') + '> This is a child safety concern</label><button type="submit" class="btn">Save and tell management</button></div></form>';
    var fm = b.querySelector('form'), segs = {};
    b.querySelector('[data-proto]').onclick = function (e) { e.preventDefault(); S.tab = 'proto'; draw(); };
    fm.querySelectorAll('[data-seg]').forEach(function (sg) { var n = sg.getAttribute('data-seg'), on = sg.querySelector('[aria-pressed=true]'); segs[n] = on ? on.getAttribute('data-v') : '';
      sg.querySelectorAll('button').forEach(function (bt) { bt.onclick = function () { sg.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); bt.setAttribute('aria-pressed', 'true'); segs[n] = bt.getAttribute('data-v'); sync(); }; }); });
    var sync = function () { var cs = segs.kind === 'child_safety'; b.querySelector('[data-cs]').hidden = !cs; if (cs) fm.child_safety.checked = true;
      b.querySelector('[data-inj]').hidden = !(segs.kind === 'injury' || segs.kind === 'illness' || segs.kind === 'near_miss' || segs.kind === 'other');
      var pt = fm.parent_told.checked; b.querySelector('[data-pt]').hidden = !pt; b.querySelector('[data-pnt]').hidden = pt || segs.kind === 'child_safety' || segs.person_type !== 'student'; };
    fm.parent_told.onchange = sync; sync();
    var ph = b.querySelector('[data-ph]'), drawPh = function () { b.querySelector('.inc-ph').innerHTML = S.files.map(function (x, i) { return '<span><img src="' + x.data + '" alt=""><button type="button" data-rm="' + i + '">×</button></span>'; }).join('');
      b.querySelectorAll('[data-rm]').forEach(function (x) { x.onclick = function () { S.files.splice(+x.getAttribute('data-rm'), 1); drawPh(); }; }); };
    b.querySelector('[data-addph]').onclick = function () { ph.click(); };
    ph.onchange = function () { Array.prototype.forEach.call(ph.files, function (f0) { shrink(f0).then(function (x) { S.files.push(x); drawPh(); }); }); ph.value = ''; };
    fm.onsubmit = function (e) { e.preventDefault(); var go = fm.querySelector('[type=submit]');
      var o = { kind: segs.kind, severity: segs.severity, person_type: segs.person_type, happened_at: sydIso(fm.happened_at.value) };
      ['school', 'class_name', 'person_name', 'person_age', 'witnesses', 'what', 'injury', 'body_part', 'first_aid', 'first_aid_by', 'parent_told_how', 'parent_told_by', 'parent_said'].forEach(function (k) { o[k] = fm[k].value; });
      ['ambulance', 'hospital', 'parent_told', 'child_safety'].forEach(function (k) { o[k] = fm[k].checked; }); if (o.parent_told) o.parent_told_at = new Date().toISOString();
      if (o.child_safety) o.kind = o.kind === 'injury' ? 'child_safety' : o.kind;
      go.disabled = true; go.textContent = 'Saving…';
      call({ op: 'add', f: o, files: S.files }).then(function (r) { S.files = []; b.innerHTML = '<div class="box"><h3 style="margin:0 0 6px">Saved: ' + esc(r.ref) + '</h3><p style="margin:0">Mark, Hakan and Sarah have been told. ' + (o.parent_told ? '' : '<b>Remember to tell the parent today</b>, then open it under My incidents and tick that you did. ') + 'Thank you.</p><p style="margin:10px 0 0"><button class="chip" data-again>Log another</button></p></div>';
        b.querySelector('[data-again]').onclick = function () { form(b); }; load(); })
        .catch(function (er) { go.disabled = false; go.textContent = 'Save and tell management'; fail(er); }); };
  }
  function shrink(file) { return new Promise(function (res) { var rd = new FileReader(); rd.onload = function () { var img = new Image(); img.onload = function () { var m = 1600, w = img.width, h = img.height, k = Math.min(1, m / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res({ name: (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82) }); };
      img.onerror = function () { res({ name: file.name, mime: file.type, data: String(rd.result) }); }; img.src = String(rd.result); }; rd.readAsDataURL(file); }); }

  // ---------- the list and one incident
  function listView(b) {
    if (!S.list) { b.innerHTML = '<p class="note">Loading…</p>'; return; }
    var fl = S.mgmt ? S.list.filter(function (x) { return S.filter === 'all' || (S.filter === 'open' ? x.status === 'open' : x.status === S.filter); }) : S.list;
    var kname = function (k) { var x = S.kinds.filter(function (y) { return y[0] === k; })[0]; return x ? x[1] : k; };
    b.innerHTML = (S.mgmt ? '<div class="chips">' + [['open', 'Open'], ['reviewed', 'Reviewed'], ['closed', 'Closed'], ['all', 'All']].map(function (x) { return '<button class="chip" data-fl="' + x[0] + '" aria-pressed="' + (S.filter === x[0]) + '">' + x[1] + ' ' + (x[0] === 'all' ? S.list.length : S.list.filter(function (y) { return y.status === x[0]; }).length) + '</button>'; }).join('') + '</div>' : '') +
      (fl.length ? fl.map(function (x) { return '<div class="inc-row" data-id="' + x.id + '"><span class="inc-dot" style="background:' + (x.child_safety ? '#c0392b' : x.severity === 'serious' ? '#e0533d' : x.severity === 'moderate' ? '#e3a008' : '#7fb08f') + '"></span><div><b>' + esc(x.person_name) + '</b> · ' + esc(kname(x.kind)) + (x.child_safety ? '<span class="inc-p cs">Child safety</span>' : '') + (x.severity === 'serious' ? '<span class="inc-p sv">Serious</span>' : '') + (!x.parent_told && x.person_type === 'student' && !x.child_safety ? '<span class="inc-p open">Parent not told yet</span>' : '') +
        '<br><small>' + esc(x.ref) + ' · ' + esc(x.school) + (x.class_name ? ' · ' + esc(x.class_name) : '') + ' · ' + esc(when(x.happened_at)) + ' · logged by ' + esc(x.reported_by) + '</small></div><span class="inc-p ' + x.status + '">' + STAT[x.status] + '</span></div>'; }).join('') : '<p class="note">' + (S.mgmt ? 'Nothing here.' : 'You haven’t logged any incidents.') + ' <a href="#" data-golog>Log an incident</a></p>');
    b.querySelectorAll('[data-fl]').forEach(function (x) { x.onclick = function () { S.filter = x.getAttribute('data-fl'); listView(b); }; });
    b.querySelectorAll('.inc-row').forEach(function (x) { x.onclick = function () { detail(+x.getAttribute('data-id')); }; });
    var gl = b.querySelector('[data-golog]'); if (gl) gl.onclick = function (e) { e.preventDefault(); S.tab = 'log'; draw(); };
  }
  function detail(id) {
    call({ op: 'get', id: id }).then(function (r) {
      var i = r.inc, L = r.labels, kname = (S.kinds.filter(function (y) { return y[0] === i.kind; })[0] || [0, i.kind])[1], yn = function (v) { return v ? 'Yes' : 'No'; };
      var rows = [['When', when(i.happened_at)], ['School', i.school], ['Class', i.class_name], ['Type', kname], ['How serious', SEV[i.severity]], ['Who', WHO[i.person_type] + ': ' + i.person_name + (i.person_age ? ' (' + i.person_age + ')' : '')],
        ['What happened', i.what], ['Injury', [i.injury, i.body_part].filter(Boolean).join(', ')], ['First aid', [i.first_aid, i.first_aid_by ? 'by ' + i.first_aid_by : ''].filter(Boolean).join(' ')], ['Ambulance called', i.ambulance ? 'Yes' : ''], ['Hospital or doctor', i.hospital ? 'Yes' : ''],
        ['Witnesses', i.witnesses], ['Parent told', i.parent_told ? 'Yes' + (i.parent_told_how ? ', ' + i.parent_told_how.toLowerCase() : '') + (i.parent_told_by ? ', by ' + i.parent_told_by : '') + (i.parent_told_at ? ', ' + when(i.parent_told_at) : '') : 'Not yet'], ['Parent said', i.parent_said],
        ['Child safety concern', i.child_safety ? 'Yes' : ''], ['Notifiable to SafeWork NSW', i.notifiable ? 'Yes' + (i.safework_ref ? ' (' + i.safework_ref + ')' : '') : ''], ['To stop it happening again', i.actions], ['Logged by', i.reported_by + ', ' + when(i.created_at)],
        ['Status', STAT[i.status] + (i.reviewed_by ? ' by ' + i.reviewed_by + ', ' + when(i.reviewed_at) : '') + (i.void_reason ? ': ' + i.void_reason : '')]].filter(function (x) { return x[1]; });
      var d = document.createElement('div'); d.className = 'tm-mod';
      d.innerHTML = '<div class="tm-mb" style="width:min(760px,100%)"><header><h3>' + esc(i.ref) + ' · ' + esc(i.person_name) + '</h3><button data-x style="background:none;border:0;font-size:22px;cursor:pointer;color:var(--ink)">×</button></header><div class="bd2">' +
        '<dl class="inc-dl">' + rows.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>' +
        (r.files.length ? '<div class="inc-ph">' + r.files.map(function (f) { return '<span><img data-f="' + f.id + '" alt="' + esc(f.name) + '" style="cursor:zoom-in"></span>'; }).join('') + '</div>' : '') +
        (i.canEdit ? '<details><summary style="cursor:pointer;font-weight:700">Change the details</summary><div data-edit style="margin-top:10px"></div></details>' : '') +
        (S.mgmt ? '<fieldset style="border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:grid;gap:8px"><legend style="font-weight:800">Management</legend><label class="inc-yn"><input type="checkbox" data-nt' + (i.notifiable ? ' checked' : '') + '> Notifiable to SafeWork NSW</label>' +
          '<label style="display:grid;gap:4px;font-size:13px;font-weight:600">SafeWork NSW reference<input class="inc-in" data-sw value="' + esc(i.safework_ref) + '"></label><label style="display:grid;gap:4px;font-size:13px;font-weight:600">To stop it happening again<textarea class="inc-in" rows="2" data-ac>' + esc(i.actions) + '</textarea></label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="inc-go sec" data-savem>Save</button>' + (i.status !== 'reviewed' && i.status !== 'void' ? '<button class="inc-go sec" data-st="reviewed">Mark reviewed</button>' : '') + (i.status !== 'closed' && i.status !== 'void' ? '<button class="inc-go" data-st="closed">Close the incident</button>' : '') + (i.status !== 'open' ? '<button class="inc-go sec" data-st="open">Open again</button>' : '') + (i.status !== 'void' ? '<button class="inc-go sec" data-st="void">Void</button>' : '') + '</div></fieldset>' : '') +
        '<div><b>History and notes</b><div class="inc-log" style="margin-top:6px">' + r.log.map(function (x) { return '<div>' + esc(x.what) + '<br><small>' + esc(x.by_name) + ', ' + esc(when(x.at)) + '</small></div>'; }).join('') + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><input class="inc-in" data-note placeholder="Add a note (a follow-up call, how they are now)"><button class="inc-go sec" data-addn>Add</button></div>' +
        '<div style="margin-top:8px"><input type="file" accept="image/*" multiple data-more hidden><button class="inc-go sec" data-morep>Add photos</button></div></div></div></div>';
      document.body.appendChild(d); var close = function () { d.remove(); }; d.querySelector('[data-x]').onclick = close; d.onclick = function (e) { if (e.target === d) close(); };
      d.querySelectorAll('img[data-f]').forEach(function (im) { call({ op: 'file', id: im.getAttribute('data-f') }).then(function (f) { im.src = 'data:' + f.mime + ';base64,' + f.data; im.onclick = function () { var lb = document.createElement('div'); lb.className = 'tm-lb'; lb.innerHTML = '<img src="' + im.src + '" alt="">'; lb.onclick = function () { lb.remove(); }; document.body.appendChild(lb); }; }).catch(function () {}); });
      var again = function () { close(); detail(id); load(); };
      d.querySelector('[data-addn]').onclick = function () { var t = d.querySelector('[data-note]').value.trim(); if (!t) return; call({ op: 'note', id: id, text: t }).then(again).catch(fail); };
      var mp = d.querySelector('[data-more]'); d.querySelector('[data-morep]').onclick = function () { mp.click(); };
      mp.onchange = function () { Promise.all(Array.prototype.map.call(mp.files, shrink)).then(function (fs) { return call({ op: 'photos', id: id, files: fs }); }).then(again).catch(fail); };
      var sm = d.querySelector('[data-savem]'); if (sm) sm.onclick = function () { call({ op: 'update', id: id, f: { notifiable: d.querySelector('[data-nt]').checked, safework_ref: d.querySelector('[data-sw]').value, actions: d.querySelector('[data-ac]').value } }).then(function () { toast('Saved.'); again(); }).catch(fail); };
      d.querySelectorAll('[data-st]').forEach(function (bt) { bt.onclick = function () { var st = bt.getAttribute('data-st'), reason = ''; if (st === 'void') { reason = prompt('Why is it void? (e.g. logged twice, wrong person)') || ''; if (!reason.trim()) return; }
        call({ op: 'status', id: id, status: st, reason: reason }).then(function () { toast(STAT[st] + '.'); again(); }).catch(fail); }; });
      var ed = d.querySelector('[data-edit]'); if (ed) { editForm(ed, i, again); }
    }).catch(fail);
  }
  function editForm(host, i, done) {
    var F = [['class_name', 'Class or activity'], ['person_name', 'Name'], ['person_age', 'Age'], ['witnesses', 'Witnesses'], ['what', 'What happened', 1], ['injury', 'Injury'], ['body_part', 'Part of the body'], ['first_aid', 'First aid', 1], ['first_aid_by', 'First aid by'], ['parent_told_how', 'Parent told how'], ['parent_told_by', 'Parent told by'], ['parent_said', 'Parent said']];
    host.innerHTML = '<div style="display:grid;gap:10px">' + F.map(function (x) { return '<label style="display:grid;gap:4px;font-size:13px;font-weight:600">' + x[1] + (x[2] ? '<textarea class="inc-in" rows="3" data-k="' + x[0] + '">' + esc(i[x[0]]) + '</textarea>' : '<input class="inc-in" data-k="' + x[0] + '" value="' + esc(i[x[0]]) + '">') + '</label>'; }).join('') +
      '<label class="inc-yn"><input type="checkbox" data-b="parent_told"' + (i.parent_told ? ' checked' : '') + '> Parent or carer told</label><label class="inc-yn"><input type="checkbox" data-b="ambulance"' + (i.ambulance ? ' checked' : '') + '> Ambulance called</label><label class="inc-yn"><input type="checkbox" data-b="hospital"' + (i.hospital ? ' checked' : '') + '> Hospital or doctor</label><label class="inc-yn"><input type="checkbox" data-b="child_safety"' + (i.child_safety ? ' checked' : '') + '> Child safety concern</label>' +
      '<button class="inc-go" data-save>Save changes</button></div>';
    host.querySelector('[data-save]').onclick = function () { var f = {}; host.querySelectorAll('[data-k]').forEach(function (x) { f[x.getAttribute('data-k')] = x.value; }); host.querySelectorAll('[data-b]').forEach(function (x) { f[x.getAttribute('data-b')] = x.checked; });
      if (f.parent_told && !i.parent_told) f.parent_told_at = new Date().toISOString(); call({ op: 'update', id: i.id, f: f }).then(function () { toast('Saved.'); done(); }).catch(fail); };
  }
  window.AMA_INCIDENTS = { open: open };
  var t0 = document.getElementById('tabInc'); if (t0 && !t0.hidden) open(t0);
})();
