/* Family emails (14 Dec 2026, Mark: "build it"): write or load an email, choose the schools, send yourself a test, then send.
   One version for everyone, or each school its own. {{contact.first_name}} becomes each family's first name. Sent through GHL in the
   background (unsubscribes respected, replies go to GHL); the progress and anyone it couldn't reach show below. Mark and Tate only. */
(function () {
  var S = ['Marrickville', 'Sydenham', 'Concord', 'Auburn', 'Sylvania'];
  var V = { subject: '', mode: 'each', html: {}, pick: {}, ages: {}, aud: null, cur: 'Marrickville', status: null };
  S.forEach(function (s) { V.pick[s] = true; });
  var TEMPLATES = { xmas26: { name: 'Christmas break 2026 (each school its own)', subject: 'Christmas break at AMA [school]', each: true } };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', Object.assign({ act: 'fammail' }, b)); }
  function key() { return V.mode === 'one' ? '*' : V.cur; }
  function agesOn() { var G = (V.aud && V.aud.groups) || []; var on = G.filter(function (g) { return V.ages[g]; }); return on.length === 0 || on.length === G.length ? [] : on; }
  function count() { if (!V.aud) return 0; var G = V.aud.groups || [], on = agesOn().map(function (g) { return G.indexOf(g); });
    return (V.aud.fams || []).filter(function (f) { return V.pick[S[f[0]]] && (!on.length || f[1].some(function (i) { return on.indexOf(i) >= 0; })); }).length; }
  function schoolCount(s) { if (!V.aud) return '…'; var G = V.aud.groups || [], on = agesOn().map(function (g) { return G.indexOf(g); });
    return (V.aud.fams || []).filter(function (f) { return S[f[0]] === s && (!on.length || f[1].some(function (i) { return on.indexOf(i) >= 0; })); }).length; }
  function ready() { var sch = S.filter(function (s) { return V.pick[s]; }); return V.subject.trim() && sch.length && (V.mode === 'one' ? !!V.html['*'] : sch.every(function (s) { return !!V.html[s]; })); }
  function htmlOut() { var o = {}; if (V.mode === 'one') o['*'] = V.html['*']; else S.forEach(function (s) { if (V.pick[s] && V.html[s]) o[s] = V.html[s]; }); return o; }
  function draw() {
    var el = $('tabFam'); if (!el) return;
    var a = V.aud, n = count(), h = '<h2 class="sec">Family emails</h2><p class="note">Email AMA families from AMA OS. Each family is under the school their children trained at most over the last 4 weeks. Sent through GHL: anyone unsubscribed is skipped and replies go to GHL.</p>';
    h += '<div class="box"><b>1. The email</b><p style="margin:8px 0"><label class="note">Start from <select id="fmTpl"><option value="">A blank email</option>' + Object.keys(TEMPLATES).map(function (k) { return '<option value="' + k + '">' + esc(TEMPLATES[k].name) + '</option>'; }).join('') + '</select></label></p>';
    h += '<p><label class="note">Subject (write [school] for the school name)<br><input id="fmSubj" style="width:100%;max-width:520px" value="' + esc(V.subject) + '"></label></p>';
    h += '<p class="note"><label><input type="radio" name="fmMode" value="one"' + (V.mode === 'one' ? ' checked' : '') + '> One email for everyone</label> &nbsp; <label><input type="radio" name="fmMode" value="each"' + (V.mode === 'each' ? ' checked' : '') + '> Each school its own version</label></p>';
    if (V.mode === 'each') h += '<div class="seg" style="margin:6px 0">' + S.map(function (s) { return '<button type="button" class="chip' + (V.cur === s ? ' on' : '') + '" data-cur="' + s + '">' + s + (V.html[s] ? ' ✓' : '') + '</button>'; }).join(' ') + '</div>';
    h += '<p class="note" style="margin:6px 0">' + (V.mode === 'each' ? esc(V.cur) + "'s version" : 'The email') + ': paste the HTML, or <label style="text-decoration:underline;cursor:pointer">choose an .html file<input type="file" id="fmFile" accept=".html,.htm,text/html" hidden></label></p>';
    h += '<textarea id="fmHtml" rows="5" style="width:100%;font:12px ui-monospace,monospace" placeholder="Paste the email HTML here">' + esc(V.html[key()] || '') + '</textarea>';
    h += '<div style="margin-top:10px;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#E9E6DE"><iframe id="fmPrev" title="Preview" style="width:100%;height:520px;border:0;display:block" sandbox=""></iframe></div></div>';
    h += '<div class="box"><b>2. Who it goes to</b><p class="note" style="margin:6px 0">' + (a ? 'List made ' + esc(a.listAt ? new Date(a.listAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '') + ', ' + a.total + ' families with an email.' : 'Loading…') + '</p>';
    h += S.map(function (s) { return '<label style="display:inline-block;margin:4px 14px 4px 0"><input type="checkbox" data-pick="' + s + '"' + (V.pick[s] ? ' checked' : '') + '> ' + s + ' <span class="note">(' + schoolCount(s) + ')</span></label>'; }).join('') +
      '<p class="note" style="margin:12px 0 4px"><b>Age groups</b> (none ticked = every age; a family counts if any of their children is in a ticked group)</p>' +
      ((a && a.groups) || []).map(function (g) { return '<label style="display:inline-block;margin:4px 14px 4px 0"><input type="checkbox" data-age="' + esc(g) + '"' + (V.ages[g] ? ' checked' : '') + '> ' + esc(g) + '</label>'; }).join('') +
      '<p style="margin:8px 0 0"><button type="button" class="link" id="fmAll">Everyone</button></p></div>';
    h += '<div class="box"><b>3. Check, then send</b><p class="note" style="margin:6px 0">A test goes to your own email first, one for each version, marked [TEST].</p><p><button type="button" class="btn" id="fmTest" style="width:auto"' + (ready() ? '' : ' disabled') + '>Send me a test</button> <span id="fmTestMsg" class="tsum"></span></p>';
    h += '<p><button type="button" class="btn" id="fmSend" style="width:auto;background:var(--ink);color:#fff"' + (ready() && n ? '' : ' disabled') + '>Send to ' + n + ' families</button> <span id="fmMsg" class="tsum"></span></p></div>';
    h += '<div class="box"><b>Sends</b><div id="fmJobs"><p class="note">Loading…</p></div></div>';
    el.innerHTML = h; wire(); prev(); jobs();
  }
  function prev() { var f = $('fmPrev'); if (f) f.srcdoc = (V.html[key()] || '<p style="font:14px system-ui;padding:20px;color:#777">The preview shows here.</p>').replace(/\{\{\s*contact\.first_name\s*\}\}/g, 'Sarah'); }
  function wire() {
    $('fmSubj').oninput = function () { V.subject = this.value; tick(); };
    $('fmHtml').oninput = function () { V.html[key()] = this.value; prev(); tick(); };
    Array.prototype.forEach.call(document.querySelectorAll('[name=fmMode]'), function (r) { r.onchange = function () { V.mode = r.value; draw(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cur]'), function (b) { b.onclick = function () { V.cur = b.dataset.cur; draw(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pick]'), function (c) { c.onchange = function () { V.pick[c.dataset.pick] = c.checked; draw(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-age]'), function (c) { c.onchange = function () { V.ages[c.dataset.age] = c.checked; draw(); }; });
    $('fmAll').onclick = function () { S.forEach(function (s) { V.pick[s] = true; }); V.ages = {}; draw(); };
    $('fmFile').onchange = function () { var f = this.files && this.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { V.html[key()] = String(r.result || ''); draw(); }; r.readAsText(f); };
    $('fmTpl').onchange = function () { var k = this.value, t = TEMPLATES[k]; if (!t) return; V.subject = t.subject; V.mode = t.each ? 'each' : 'one';
      Promise.all(S.map(function (s) { return fetch('fammail/' + k + '-' + s.toLowerCase() + '.html', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (x) { if (x) V.html[s] = x; }); })).then(draw); };
    $('fmTest').onclick = function () { var b = this, m = $('fmTestMsg'); b.disabled = true; m.textContent = 'Sending…';
      api({ op: 'test', subject: V.subject, html: htmlOut() }).then(function (j) { b.disabled = false; m.textContent = j.ok ? 'Sent to ' + j.to + ': ' + j.out.join(', ') : (j.error || 'Not sent.'); m.style.color = j.ok ? 'var(--ok)' : 'var(--err)'; }).catch(function () { b.disabled = false; m.textContent = 'Not sent.'; }); };
    $('fmSend').onclick = function () { var n = count(), sch = S.filter(function (s) { return V.pick[s]; });
      if (!confirm('Send "' + V.subject + '" to ' + n + ' families (' + sch.join(', ') + (agesOn().length ? '; ' + agesOn().join(', ') : '') + ')? This can\'t be undone once it has gone.')) return;
      var b = this, m = $('fmMsg'); b.disabled = true; m.textContent = 'Starting…';
      api({ op: 'send', subject: V.subject, html: htmlOut(), schools: sch, groups: agesOn(), expect: n }).then(function (j) { m.textContent = j.ok ? 'Sending to ' + j.count + ' families. It goes out over the next half hour; progress below.' : (j.error || 'Not sent.'); m.style.color = j.ok ? 'var(--ok)' : 'var(--err)'; if (!j.ok) b.disabled = false; jobs(); }).catch(function () { b.disabled = false; m.textContent = 'Not sent.'; }); };
  }
  function tick() { var t = $('fmTest'), s = $('fmSend'), n = count(); if (t) t.disabled = !ready(); if (s) { s.disabled = !(ready() && n); s.textContent = 'Send to ' + n + ' families'; } }
  function jobs() { api({ op: 'status' }).then(function (j) { var el = $('fmJobs'); if (!el || !j.ok) return;
    el.innerHTML = j.jobs.length ? j.jobs.map(function (x) { return '<div style="padding:8px 0;border-top:1px solid var(--line)"><b>' + esc(x.subject) + '</b> <span class="note">' + esc(new Date(x.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + ', ' + esc(x.by) + '</span><br>' +
      x.sent + ' of ' + x.total + ' sent' + (x.failed ? ', ' + x.failed + ' not sent' : '') + (x.done ? ' · finished' : x.stopped ? ' · stopped' : ' · sending') +
      (!x.done && !x.stopped ? ' <button type="button" class="chip" data-stop="' + x.id + '">Stop</button>' : '') +
      (x.notSent.length ? '<details><summary class="note">Not sent</summary>' + x.notSent.map(function (f) { return '<div class="note">' + esc(f.email) + ' (' + esc(f.school) + '): ' + esc(f.why) + '</div>'; }).join('') + '</details>' : '') + '</div>'; }).join('') : '<p class="note">No family emails sent from AMA OS yet.</p>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-stop]'), function (b) { b.onclick = function () { if (!confirm('Stop this send? Families not reached yet won\'t get it.')) return; api({ op: 'stop', id: b.dataset.stop }).then(jobs); }; });
    if (j.jobs.some(function (x) { return !x.done && !x.stopped; })) setTimeout(function () { if ($('fmJobs')) jobs(); }, 20000); }).catch(function () {}); }
  window.AMA_FAMMAIL_OPEN = function () { draw(); api({ op: 'audience' }).then(function (j) { if (j && j.ok) { V.aud = j; draw(); } }).catch(function () {}); };
})();
