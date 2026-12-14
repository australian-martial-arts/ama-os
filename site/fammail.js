/* Family emails (14 Dec 2026, Mark: "build it"): write or load an email, choose the schools and age groups, send yourself a test, then send.
   One version for everyone, or each school its own. {{contact.first_name}} becomes each family's first name. Sent through GHL from info@
   in the background; the progress and anyone it couldn't reach show below. Mark and Tate only.
   14 Dec 2026 (Mark: "look at what mailchimp does ... all the main features"): saved emails, scheduled sends, A/B subject tests, open and
   click reports by school, resend to families who didn't open, an unsubscribe link in every email and the unsubscribed list. */
(function () {
  var S = ['Marrickville', 'Sydenham', 'Concord', 'Auburn', 'Sylvania'];
  var V = { subject: '', subjectB: '', ab: false, abPct: 20, abHours: 3, mode: 'each', html: {}, pick: {}, ages: {}, aud: null, cur: 'Marrickville', did: '', dname: '', drafts: [], when: 'now', at: '', phone: false, sup: null, brief: '', facts: '', ai: null };
  S.forEach(function (s) { V.pick[s] = true; });
  var TEMPLATES = { xmas26: { name: 'Christmas break 2026 (each school its own)', subject: 'Christmas break at AMA [school]', each: true } };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', Object.assign({ act: 'fammail' }, b)); }
  function all(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function key() { return V.mode === 'one' ? '*' : V.cur; }
  function when(t) { return new Date(t).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  function pc(a, b) { return b ? Math.round(100 * a / b) + '%' : '–'; }
  function agesOn() { var G = (V.aud && V.aud.groups) || []; var on = G.filter(function (g) { return V.ages[g]; }); return on.length === 0 || on.length === G.length ? [] : on; }
  function inAges(f) { var G = (V.aud && V.aud.groups) || [], on = agesOn().map(function (g) { return G.indexOf(g); }); return !on.length || f[1].some(function (i) { return on.indexOf(i) >= 0; }); }
  function count() { if (!V.aud) return 0; return (V.aud.fams || []).filter(function (f) { return V.pick[S[f[0]]] && inAges(f); }).length; }
  function schoolCount(s) { if (!V.aud) return '…'; return (V.aud.fams || []).filter(function (f) { return S[f[0]] === s && inAges(f); }).length; }
  function ready() { var sch = S.filter(function (s) { return V.pick[s]; }); return V.subject.trim() && (!V.ab || V.subjectB.trim()) && sch.length && (V.mode === 'one' ? !!V.html['*'] : sch.every(function (s) { return !!V.html[s]; })); }
  function htmlOut() { var o = {}; if (V.mode === 'one') o['*'] = V.html['*']; else S.forEach(function (s) { if (V.pick[s] && V.html[s]) o[s] = V.html[s]; }); return o; }
  function sendAt() { if (V.when !== 'later' || !V.at) return 0; var t = new Date(V.at).getTime(); return t > Date.now() ? t : 0; }
  function opt(v, cur, label) { return '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + label + '</option>'; }

  function draw() {
    var el = $('tabFam'); if (!el) return;
    var a = V.aud, n = count();
    var h = '<h2 class="sec">Family emails</h2><p class="note">Email AMA families from AMA OS. Each family is under the school their children trained at most over the last 4 weeks. Sent from the info@ mailbox, so it shows as from info@ and replies land in the info@ inbox here. It goes out 100 at a time, a batch about every 5 to 10 minutes (up to 1,500 a day; a bigger send carries on the next morning). Every email gets an unsubscribe link at the bottom; anyone who unsubscribes is skipped from then on.</p>';
    // 1. the email
    h += '<div class="box"><b>1. The email</b><p style="margin:8px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label class="note">Start from <select id="fmTpl"><option value="">A blank email</option><optgroup label="Templates">' +
      Object.keys(TEMPLATES).map(function (k) { return opt('t:' + k, '', esc(TEMPLATES[k].name)); }).join('') + '</optgroup>' +
      (V.drafts.length ? '<optgroup label="Saved emails">' + V.drafts.map(function (d) { return opt('d:' + d.id, V.did ? 'd:' + V.did : '', esc(d.name) + ' (' + esc(new Date(d.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) + ')'); }).join('') + '</optgroup>' : '') + '</select></label>' +
      '<button type="button" class="chip" id="fmSave">' + (V.did ? 'Save changes' : 'Save this email') + '</button>' + (V.did ? '<button type="button" class="chip" id="fmSaveNew">Save as new</button><button type="button" class="chip" id="fmArch">Archive</button>' : '') + '<span id="fmSaveMsg" class="tsum"></span></p>';
    if (V.did) h += '<p class="note" style="margin:0 0 8px">Editing saved email: <b>' + esc(V.dname) + '</b></p>';
    // 14 Dec 2026 (Mark): "ask for an email design ... to match our branding": Claude designs it in AMA's look, or changes the one here
    var cur = V.html[key()], busy = V.ai && V.ai.busy;
    h += '<div style="background:var(--mint,#E4F1E8);border-radius:10px;padding:12px;margin:8px 0 12px"><b class="note" style="color:var(--ink)">' + (cur ? 'Change this email with AI' : 'Design it with AI') + '</b>' +
      '<p class="note" style="margin:4px 0 6px">' + (cur ? 'Say what to change, for example "shorter", "add a Book now button to the website", "make it about Sylvania only".' : 'Say what the email is about and who it\'s for. It comes back in AMA\'s look (the same as the Christmas emails), ready to check and test.') + '</p>' +
      '<textarea id="fmBrief" rows="3" style="width:100%" placeholder="' + (cur ? 'What to change' : 'e.g. Grading is on Sat 7 Feb at Marrickville. Tell families to book a spot, wear full uniform, arrive 20 minutes early.') + '">' + esc(V.brief) + '</textarea>' +
      (cur ? '' : '<textarea id="fmFacts" rows="2" style="width:100%;margin-top:6px" placeholder="Facts to use exactly (optional): dates, times, prices, links">' + esc(V.facts) + '</textarea>') +
      '<p style="margin:6px 0 0"><button type="button" class="btn" id="fmAi" style="width:auto"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Working on it…' : cur ? 'Change it' : 'Design it') + '</button>' +
      (cur && !busy ? ' <button type="button" class="link" id="fmAiNew">Start a new design instead</button>' : '') + ' <span id="fmAiMsg" class="tsum">' + esc((V.ai && V.ai.msg) || '') + '</span></p></div>';
    h += '<p><label class="note">Subject (write [school] for the school name)<br><input id="fmSubj" style="width:100%;max-width:520px" value="' + esc(V.subject) + '"></label></p>';
    h += '<p class="note"><label><input type="checkbox" id="fmAb"' + (V.ab ? ' checked' : '') + '> Try a second subject (A/B test)</label></p>';
    if (V.ab) h += '<div style="margin:0 0 10px 22px"><p><label class="note">Subject B<br><input id="fmSubjB" style="width:100%;max-width:520px" value="' + esc(V.subjectB) + '"></label></p>' +
      '<p class="note">Test on <select id="fmAbPct">' + opt(10, V.abPct, '10%') + opt(20, V.abPct, '20%') + opt(30, V.abPct, '30%') + opt(50, V.abPct, '50%') + opt(100, V.abPct, 'everyone (half and half)') + '</select>' +
      (V.abPct < 100 ? ' of the families, half A and half B. After <select id="fmAbH">' + opt(2, V.abHours, '2 hours') + opt(3, V.abHours, '3 hours') + opt(4, V.abHours, '4 hours') + opt(6, V.abHours, '6 hours') + opt(12, V.abHours, '12 hours') + '</select> the subject more families opened goes to everyone else.' : '. Half get A, half get B; the report shows which more families opened.') + '</p></div>';
    h += '<p class="note"><label><input type="radio" name="fmMode" value="one"' + (V.mode === 'one' ? ' checked' : '') + '> One email for everyone</label> &nbsp; <label><input type="radio" name="fmMode" value="each"' + (V.mode === 'each' ? ' checked' : '') + '> Each school its own version</label></p>';
    if (V.mode === 'each') h += '<div class="seg" style="margin:6px 0">' + S.map(function (s) { return '<button type="button" class="chip' + (V.cur === s ? ' on' : '') + '" data-cur="' + s + '">' + s + (V.html[s] ? ' ✓' : '') + '</button>'; }).join(' ') + '</div>';
    h += '<p class="note" style="margin:6px 0">' + (V.mode === 'each' ? esc(V.cur) + "'s version" : 'The email') + ': paste the HTML, or <label style="text-decoration:underline;cursor:pointer">choose an .html file<input type="file" id="fmFile" accept=".html,.htm,text/html" hidden></label></p>';
    h += '<textarea id="fmHtml" rows="5" style="width:100%;font:12px ui-monospace,monospace" placeholder="Paste the email HTML here">' + esc(V.html[key()] || '') + '</textarea>';
    h += '<details class="note" style="margin:6px 0"><summary>Personalising</summary><div style="margin:6px 0 0">In the email: <code>{{contact.first_name}}</code> the parent\'s first name, <code>{{school}}</code> their school. In the subject: <code>[school]</code>. The unsubscribe line is added at the bottom; to put it somewhere else, use <code>{{unsubscribe}}</code> as a link address. Links are counted when families tap them.</div></details>';
    h += '<p class="seg" style="margin:8px 0 6px"><button type="button" class="chip' + (V.phone ? '' : ' on') + '" data-ph="0">Computer</button> <button type="button" class="chip' + (V.phone ? ' on' : '') + '" data-ph="1">Phone</button></p>';
    h += '<div style="border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#E9E6DE;padding:' + (V.phone ? '12px 0' : '0') + '"><iframe id="fmPrev" title="Preview" style="width:' + (V.phone ? '375px;max-width:100%;margin:0 auto;border-radius:18px;box-shadow:0 2px 12px rgba(0,0,0,.15)' : '100%') + ';height:560px;border:0;display:block;background:#fff" sandbox=""></iframe></div></div>';
    // 2. who
    h += '<div class="box"><b>2. Who it goes to</b><p class="note" style="margin:6px 0">' + (a ? 'List made ' + esc(a.listAt ? new Date(a.listAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '') + ', ' + a.total + ' families with an email' +
      (a.unsub ? ', ' + a.unsub + ' unsubscribed (skipped)' : '') + (a.looking ? '. Still finding ' + a.looking + ' new families in GHL.' : '.') : 'Loading…') + ' <button type="button" class="link" id="fmRefresh">Refresh the list</button> <span id="fmRefMsg" class="tsum"></span></p>';
    h += S.map(function (s) { return '<label style="display:inline-block;margin:4px 14px 4px 0"><input type="checkbox" data-pick="' + s + '"' + (V.pick[s] ? ' checked' : '') + '> ' + s + ' <span class="note">(' + schoolCount(s) + ')</span></label>'; }).join('') +
      '<p class="note" style="margin:12px 0 4px"><b>Age groups</b> (none ticked = every age; a family counts if any of their children is in a ticked group)</p>' +
      ((a && a.groups) || []).map(function (g) { return '<label style="display:inline-block;margin:4px 14px 4px 0"><input type="checkbox" data-age="' + esc(g) + '"' + (V.ages[g] ? ' checked' : '') + '> ' + esc(g) + '</label>'; }).join('') +
      '<p style="margin:8px 0 0"><button type="button" class="link" id="fmAll">Everyone</button></p>' +
      '<details id="fmSupD" style="margin-top:10px"><summary class="note">Unsubscribed families</summary><div id="fmSup" class="note">Loading…</div></details></div>';
    // 3. send
    var at = sendAt();
    h += '<div class="box"><b>3. Check, then send</b><p class="note" style="margin:6px 0">A test goes to your own email first, one for each version' + (V.ab ? ' and subject' : '') + ', marked [TEST].</p><p><button type="button" class="btn" id="fmTest" style="width:auto"' + (ready() ? '' : ' disabled') + '>Send me a test</button> <span id="fmTestMsg" class="tsum"></span></p>';
    h += '<p class="note"><label><input type="radio" name="fmWhen" value="now"' + (V.when === 'now' ? ' checked' : '') + '> Send now</label> &nbsp; <label><input type="radio" name="fmWhen" value="later"' + (V.when === 'later' ? ' checked' : '') + '> Send later</label>' +
      (V.when === 'later' ? ' <input type="datetime-local" id="fmAt" value="' + esc(V.at) + '">' : '') + '</p>';
    h += '<p><button type="button" class="btn" id="fmSend" style="width:auto;background:var(--ink);color:#fff"' + (ready() && n && (V.when === 'now' || at) ? '' : ' disabled') + '>' + sendLabel(n) + '</button> <span id="fmMsg" class="tsum"></span></p></div>';
    h += '<div class="box"><b>Sends and reports</b><p class="note" style="margin:4px 0 0">Opens are a guide: some mail apps open every email by themselves and some block the counting picture. Clicks are the surer sign.</p><div id="fmJobs"><p class="note">Loading…</p></div></div>';
    el.innerHTML = h; wire(); prev(); jobs();
  }
  function sendLabel(n) { var at = sendAt(); return V.when === 'later' ? (at ? 'Schedule for ' + n + ' families, ' + when(at) : 'Pick a time') : 'Send to ' + n + ' families'; }
  var FOOT = '<div style="text-align:center;font:12px/1.5 Arial,sans-serif;color:#8a8a8a;padding:14px 12px 26px">You are getting this because your family trains at Australian Martial Arts Academy SCHOOL.<br><u>Unsubscribe from these emails</u></div>';
  function prev() { var f = $('fmPrev'); if (!f) return; var s = V.mode === 'each' ? V.cur : 'Marrickville', x = V.html[key()];
    if (!x) { f.srcdoc = '<p style="font:14px system-ui;padding:20px;color:#777">The preview shows here.</p>'; return; }
    x = x.replace(/\{\{\s*contact\.first_name\s*\}\}/g, 'Sarah').replace(/\{\{\s*school\s*\}\}/g, s);
    if (!/\{\{\s*unsubscribe\s*\}\}/.test(x)) { var ft = FOOT.replace('SCHOOL', s); x = /<\/body>/i.test(x) ? x.replace(/<\/body>(?![\s\S]*<\/body>)/i, ft + '</body>') : x + ft; }
    f.srcdoc = x; }
  function draftBody() { return { subject: V.subject, subjectB: V.ab ? V.subjectB : '', mode: V.mode, html: htmlOut(), pick: V.pick, ages: V.ages }; }
  function loadDrafts(then) { api({ op: 'drafts' }).then(function (j) { if (j && j.ok) { V.drafts = j.drafts; if (then) then(); else draw(); } }).catch(function () {}); }
  function save(asNew) { var m = $('fmSaveMsg'), name = asNew || !V.did ? prompt('Name for this email', V.dname || V.subject.replace(/\[school\]/gi, '').trim()) : V.dname; if (!name) return;
    m.textContent = 'Saving…'; api(Object.assign({ op: 'save', name: name, did: asNew ? '' : V.did }, draftBody())).then(function (j) { if (!j.ok) { m.textContent = j.error || 'Not saved.'; m.style.color = 'var(--err)'; return; }
      V.did = j.id; V.dname = name; loadDrafts(function () { draw(); var k = $('fmSaveMsg'); if (k) { k.textContent = 'Saved'; k.style.color = 'var(--ok)'; } }); }).catch(function () { m.textContent = 'Not saved.'; }); }
  function wire() {
    $('fmSubj').oninput = function () { V.subject = this.value; tick(); };
    $('fmBrief').oninput = function () { V.brief = this.value; };
    if ($('fmFacts')) $('fmFacts').oninput = function () { V.facts = this.value; };
    if ($('fmAiNew')) $('fmAiNew').onclick = function () { if (!confirm('Clear this email and design a new one?')) return; V.html[key()] = ''; V.brief = ''; draw(); };
    $('fmAi').onclick = function () { var b = V.brief.trim(), k0 = key(), cur = V.html[k0] || ''; if (b.length < 8) { $('fmAiMsg').textContent = 'Say a bit more about the email.'; return; }
      V.ai = { busy: true, msg: cur ? 'Changing it… (about a minute)' : 'Designing… (a minute or two)' }; draw();
      api({ op: 'design', brief: b, facts: V.facts, html: cur }).then(function (j) { if (!j.ok) { V.ai = { msg: j.error || 'Not started.' }; draw(); return; }
        var t0 = Date.now(); (function poll() { api({ op: 'designget', id: j.id }).then(function (d) {
          if (d.ok && d.st === 'working' && Date.now() - t0 < 400000) { setTimeout(poll, 4000); return; }
          if (!d.ok || d.st !== 'done') { V.ai = { msg: (d && d.error) || 'It didn\'t work. Try again.' }; draw(); return; }
          V.html[k0] = d.html; if (!V.subject.trim() && d.subject) V.subject = d.subject; V.brief = ''; V.ai = { msg: 'Done. ' + (d.note || '') + ' Check it below, then send yourself a test.' }; draw();
        }).catch(function () { setTimeout(poll, 6000); }); })(); }).catch(function () { V.ai = { msg: 'Not started.' }; draw(); }); };
    if ($('fmSubjB')) $('fmSubjB').oninput = function () { V.subjectB = this.value; tick(); };
    $('fmAb').onchange = function () { V.ab = this.checked; draw(); };
    if ($('fmAbPct')) $('fmAbPct').onchange = function () { V.abPct = Number(this.value); draw(); };
    if ($('fmAbH')) $('fmAbH').onchange = function () { V.abHours = Number(this.value); };
    $('fmHtml').oninput = function () { V.html[key()] = this.value; prev(); tick(); };
    all('[name=fmMode]', function (r) { r.onchange = function () { V.mode = r.value; draw(); }; });
    all('[name=fmWhen]', function (r) { r.onchange = function () { V.when = r.value; draw(); }; });
    if ($('fmAt')) $('fmAt').onchange = function () { V.at = this.value; tick(); };
    all('[data-cur]', function (b) { b.onclick = function () { V.cur = b.dataset.cur; draw(); }; });
    all('[data-ph]', function (b) { b.onclick = function () { V.phone = b.dataset.ph === '1'; draw(); }; });
    all('[data-pick]', function (c) { c.onchange = function () { V.pick[c.dataset.pick] = c.checked; draw(); }; });
    all('[data-age]', function (c) { c.onchange = function () { V.ages[c.dataset.age] = c.checked; draw(); }; });
    $('fmAll').onclick = function () { S.forEach(function (s) { V.pick[s] = true; }); V.ages = {}; draw(); };
    $('fmFile').onchange = function () { var f = this.files && this.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { V.html[key()] = String(r.result || ''); draw(); }; r.readAsText(f); };
    $('fmSave').onclick = function () { save(false); };
    if ($('fmSaveNew')) $('fmSaveNew').onclick = function () { save(true); };
    if ($('fmArch')) $('fmArch').onclick = function () { if (!confirm('Archive "' + V.dname + '"? It comes off the saved list (it isn\'t deleted).')) return;
      api({ op: 'archive', id: V.did }).then(function () { V.did = ''; V.dname = ''; loadDrafts(); }); };
    $('fmTpl').onchange = function () { var v = this.value; if (!v) { V.did = ''; V.dname = ''; V.html = {}; V.subject = ''; V.subjectB = ''; V.ab = false; draw(); return; }
      if (v.indexOf('t:') === 0) { var k = v.slice(2), t = TEMPLATES[k]; V.did = ''; V.dname = ''; V.subject = t.subject; V.mode = t.each ? 'each' : 'one'; V.html = {};
        Promise.all(S.map(function (s) { return fetch('fammail/' + k + '-' + s.toLowerCase() + '.html', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (x) { if (x) V.html[s] = x; }); })).then(draw); return; }
      api({ op: 'draft', id: v.slice(2) }).then(function (j) { if (!j.ok) return; var d = j.draft; V.did = d.id; V.dname = d.name; V.subject = d.subject || ''; V.subjectB = d.subjectB || ''; V.ab = !!d.subjectB; V.mode = d.mode === 'each' ? 'each' : 'one';
        V.html = d.html || {}; if (d.pick) V.pick = d.pick; V.ages = d.ages || {}; if (V.mode === 'each' && !V.html[V.cur]) V.cur = S.filter(function (s) { return V.html[s]; })[0] || V.cur; draw(); }); };
    $('fmRefresh').onclick = function () { if (!confirm('Rebuild the family list from the last 4 weeks of sign-ins? It takes a minute or two.')) return; var m = $('fmRefMsg'); m.textContent = 'Rebuilding…';
      api({ op: 'refresh' }).then(function (j) { m.textContent = j.ok ? j.families + ' families' + (j.left ? '; finding ' + j.left + ' more in GHL over the next few minutes' : '') : (j.error || 'Not done.'); m.style.color = j.ok ? 'var(--ok)' : 'var(--err)'; if (j.ok) audience(); }).catch(function () { m.textContent = 'Still working; check back in a few minutes.'; }); };
    $('fmSupD').ontoggle = function () { if (this.open) sup(); };
    $('fmTest').onclick = function () { var b = this, m = $('fmTestMsg'); b.disabled = true; m.textContent = 'Sending…';
      api({ op: 'test', subject: V.subject, subjectB: V.ab ? V.subjectB : '', html: htmlOut() }).then(function (j) { b.disabled = false; m.textContent = j.ok ? 'Sent to ' + j.to + ': ' + j.out.join(', ') : (j.error || 'Not sent.'); m.style.color = j.ok ? 'var(--ok)' : 'var(--err)'; }).catch(function () { b.disabled = false; m.textContent = 'Not sent.'; }); };
    $('fmSend').onclick = function () { var n = count(), sch = S.filter(function (s) { return V.pick[s]; }), at = sendAt();
      if (!confirm((at ? 'Schedule' : 'Send') + ' "' + V.subject + '"' + (V.ab ? ' (A/B with "' + V.subjectB + '")' : '') + ' to ' + n + ' families (' + sch.join(', ') + (agesOn().length ? '; ' + agesOn().join(', ') : '') + ')' + (at ? ' for ' + when(at) : '') + '? ' + (at ? 'You can cancel it before then.' : 'This can\'t be undone once it has gone.'))) return;
      var b = this, m = $('fmMsg'); b.disabled = true; m.textContent = 'Starting…';
      api({ op: 'send', subject: V.subject, subjectB: V.ab ? V.subjectB : '', abPct: V.abPct, abHours: V.abHours, html: htmlOut(), schools: sch, groups: agesOn(), expect: n, sendAt: at }).then(function (j) {
        m.textContent = j.ok ? (j.sendAt ? 'Scheduled for ' + when(j.sendAt) + ' (' + j.count + ' families).' : 'Sending to ' + j.count + ' families. It goes out 100 at a time over the next hour or two; the report is below.') : (j.error || 'Not sent.');
        m.style.color = j.ok ? 'var(--ok)' : 'var(--err)'; if (!j.ok) b.disabled = false; jobs(); }).catch(function () { b.disabled = false; m.textContent = 'Not sent.'; }); };
  }
  function tick() { var t = $('fmTest'), s = $('fmSend'), n = count(); if (t) t.disabled = !ready(); if (s) { s.disabled = !(ready() && n && (V.when === 'now' || sendAt())); s.textContent = sendLabel(n); } }
  function sup() { api({ op: 'suppressed' }).then(function (j) { var el = $('fmSup'); if (!el || !j.ok) return;
    el.innerHTML = (j.list.length ? j.list.map(function (x) { return '<div>' + esc(x.email) + ' · ' + esc(x.why === 'unsubscribed' ? 'unsubscribed from the email link' : 'added by ' + x.by) + ' · ' + esc(new Date(x.at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })) + '</div>'; }).join('') : '<div>Nobody yet.</div>') +
      '<p style="margin:8px 0 0">A family asked to come off? <input id="fmSupE" placeholder="their email" style="max-width:240px"> <button type="button" class="chip" id="fmSupA">Add</button></p>';
    $('fmSupA').onclick = function () { var e = $('fmSupE').value.trim(); if (!e) return; api({ op: 'suppress', email: e }).then(function (k) { if (k.ok) { sup(); audience(); } else alert(k.error || 'Not added.'); }); }; }).catch(function () {}); }
  function stat(lbl, v, sub) { return '<span style="display:inline-block;margin:6px 18px 2px 0"><b style="font-size:18px">' + v + '</b> <span class="note">' + lbl + (sub ? ' (' + sub + ')' : '') + '</span></span>'; }
  function jobs() { api({ op: 'status' }).then(function (j) { var el = $('fmJobs'); if (!el || !j.ok) return;
    el.innerHTML = j.jobs.length ? j.jobs.map(function (x) {
      var sched = x.sendAt && !x.started && !x.stopped, state = x.done ? 'finished' : x.stopped ? (sched ? 'cancelled' : 'stopped') : sched ? 'scheduled for ' + when(x.sendAt) : x.ab && x.ab.waitUntil ? 'test group sent; the rest go ' + when(x.ab.waitUntil) : x.paused ? x.paused : 'sending';
      var h = '<div style="padding:10px 0;border-top:1px solid var(--line)"><b>' + esc(x.subject) + '</b>' + (x.of ? ' <span class="note">(resend)</span>' : '') + '<br><span class="note">' + esc(when(x.at)) + ', ' + esc(x.by) + ' · ' + esc(state) + '</span>' +
        (!x.done && !x.stopped ? ' <button type="button" class="chip" data-stop="' + x.id + '" data-sched="' + (sched ? 1 : '') + '">' + (sched ? 'Cancel' : 'Stop') + '</button>' : '') + '<div>' +
        stat('sent', x.sent + (x.sent < x.total ? ' of ' + x.total : '')) + stat('opened', x.opened, pc(x.opened, x.sent)) + stat('clicked', x.clicked, pc(x.clicked, x.sent)) + (x.unsub ? stat('unsubscribed', x.unsub) : '') + (x.failed ? stat('not sent', x.failed) : '') + '</div>';
      if (x.ab) { var c = x.ab.counts; h += '<div class="note" style="margin:4px 0">A/B: <b>A</b> "' + esc(x.ab.a) + '" opened by ' + c.a.opened + ' of ' + c.a.sent + ' (' + pc(c.a.opened, c.a.sent) + ') · <b>B</b> "' + esc(x.ab.b) + '" ' + c.b.opened + ' of ' + c.b.sent + ' (' + pc(c.b.opened, c.b.sent) + ')' +
        (x.ab.winner ? ' · <b>' + x.ab.winner.toUpperCase() + ' won</b> and went to the rest' : '') + '</div>'; }
      h += '<details><summary class="note">By school</summary><table class="note" style="border-collapse:collapse;margin:4px 0"><tr><th style="text-align:left;padding:2px 12px 2px 0">School</th><th style="padding:2px 10px">Sent</th><th style="padding:2px 10px">Opened</th><th style="padding:2px 10px">Clicked</th></tr>' +
        Object.keys(x.schools).map(function (s) { var r = x.schools[s]; return '<tr><td style="padding:2px 12px 2px 0">' + esc(s) + '</td><td style="text-align:center">' + r.sent + '</td><td style="text-align:center">' + pc(r.opened, r.sent) + '</td><td style="text-align:center">' + pc(r.clicked, r.sent) + '</td></tr>'; }).join('') + '</table></details>';
      if (x.links.length) h += '<details><summary class="note">Links tapped</summary>' + x.links.map(function (l) { return '<div class="note">' + l.n + ' · ' + esc(l.u.replace(/^https?:\/\//, '').slice(0, 70)) + '</div>'; }).join('') + '</details>';
      if (x.notSent.length) h += '<details><summary class="note">Not sent</summary>' + x.notSent.map(function (f) { return '<div class="note">' + esc(f.email) + ' (' + esc(f.school) + '): ' + esc(f.why) + '</div>'; }).join('') + '</details>';
      if (x.done && x.sent) h += '<p style="margin:6px 0 0"><button type="button" class="link" data-resend="' + x.id + '">Send again to families who didn\'t open it</button></p>';
      return h + '</div>'; }).join('') : '<p class="note">No family emails sent from AMA OS yet.</p>';
    all('#fmJobs [data-stop]', function (b) { b.onclick = function () { if (!confirm(b.dataset.sched ? 'Cancel this scheduled email? Nobody will get it.' : 'Stop this send? Families not reached yet won\'t get it.')) return; api({ op: 'stop', id: b.dataset.stop }).then(jobs); }; });
    all('#fmJobs [data-resend]', function (b) { b.onclick = function () { api({ op: 'resendcount', id: b.dataset.resend }).then(function (k) { if (!k.ok) { alert(k.error || 'Not available.'); return; }
      if (!k.count) { alert('Everyone on that send has opened it.'); return; }
      var subj = prompt(k.count + ' families haven\'t opened it. Subject for the resend (you can change it):', k.subject); if (!subj) return;
      if (!confirm('Send "' + subj + '" to those ' + k.count + ' families now?')) return;
      api({ op: 'resend', id: b.dataset.resend, subject: subj, expect: k.count }).then(function (r) { if (!r.ok) alert(r.error || 'Not sent.'); jobs(); }); }); }; });
    if (j.jobs.some(function (x) { return !x.done && !x.stopped && !(x.sendAt && !x.started); })) setTimeout(function () { if ($('fmJobs')) jobs(); }, 20000); }).catch(function () {}); }
  function audience() { api({ op: 'audience' }).then(function (j) { if (j && j.ok) { V.aud = j; draw(); } }).catch(function () {}); }
  window.AMA_FAMMAIL_OPEN = function () { draw(); audience(); loadDrafts(); };
})();
