/* Call practice (14 Dec 2026, Mark's list: "AI role-play calls"). Pick a call, Claude plays the parent, type or speak your side, then
   Finish for a score against the AMA Playbook checklist for that call. Practice only: nothing goes to any family. Preview: Mark and Tate. */
(function () {
  var V = { el: null, back: null, list: null, id: '', turns: [], busy: false, voice: true, level: 'normal', t: '', you: '' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', Object.assign({ act: 'roleplay' }, b)); }
  function say(t) { try { if (!V.voice || !window.speechSynthesis) return; speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.lang = 'en-AU'; speechSynthesis.speak(u); } catch (e) {} }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function pick() {
    var h = '<div class="ob-top">' + (V.back ? '<button class="ob-back" id="rpBack">← Training</button>' : '') + '</div><div class="ob-card"><h3>Practise a call</h3><p class="note">Claude plays the parent. Type or tap the microphone to speak your side, like a real call. When you\'re done, tap Finish for your score against the AMA Playbook. Practice only: nothing goes to any family.</p>';
    h += '<label class="note" style="display:block;margin:6px 0 10px">How hard? <select id="rpLevel"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label><div class="rp-list">';
    h += (V.list || []).map(function (s) { return '<button class="rp-sc" data-s="' + esc(s.id) + '"><b>' + esc(s.t) + '</b><small>' + esc(s.you) + '</small></button>'; }).join('') + '</div><p class="note" style="margin-top:12px"><a href="#" id="rpHist">My practice scores</a></p></div>';
    V.el.innerHTML = h; bindTop();
    V.el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { start(b.getAttribute('data-s')); }; });
    V.el.querySelector('#rpLevel').value = V.level; V.el.querySelector('#rpLevel').onchange = function (e) { V.level = e.target.value; };
    V.el.querySelector('#rpHist').onclick = function (e) { e.preventDefault(); hist(); };
  }
  function bindTop() { var b = V.el.querySelector('#rpBack'); if (b) b.onclick = function () { try { speechSynthesis.cancel(); } catch (e) {} V.back(); }; }
  function start(id) {
    V.el.innerHTML = '<p class="note">Ringing…</p>';
    api({ op: 'start', scen: id, level: V.level }).then(function (x) {
      if (!x || !x.ok) { V.el.innerHTML = '<p class="msg err">' + esc((x && x.error) || 'Could not start.') + '</p>'; return; }
      V.id = x.id; V.t = x.t; V.you = x.you; V.turns = [{ r: 'parent', t: x.parent }]; call(); say(x.parent);
    });
  }
  function call() {
    var h = '<div class="ob-top"><button class="ob-back" id="rpPick">← Pick another call</button><label class="note" style="margin-left:auto"><input type="checkbox" id="rpVoice"' + (V.voice ? ' checked' : '') + '> Read the parent out loud</label></div>';
    h += '<div class="ob-card"><h3>' + esc(V.t) + '</h3><p class="note">' + esc(V.you) + '</p><div class="rp-log" id="rpLog">' + V.turns.map(function (t) { return '<div class="rp-b ' + (t.r === 'staff' ? 'me' : 'them') + '"><small>' + (t.r === 'staff' ? 'You' : 'Parent') + '</small>' + esc(t.t) + '</div>'; }).join('') + (V.busy ? '<div class="rp-b them"><small>Parent</small>…</div>' : '') + '</div>';
    h += '<div class="rp-in"><textarea id="rpTxt" rows="2" placeholder="What you say…"' + (V.busy ? ' disabled' : '') + '></textarea>' + (SR ? '<button class="ob-btn ghost" id="rpMic" title="Speak">🎤</button>' : '') + '<button class="ob-btn" id="rpSend"' + (V.busy ? ' disabled' : '') + '>Say it</button></div>';
    h += '<div class="ob-nav"><span class="note" style="margin:0">' + V.turns.filter(function (t) { return t.r === 'staff'; }).length + ' things said</span><button class="ob-btn" id="rpEnd">Finish and score my call</button></div></div>';
    V.el.innerHTML = h;
    var lg = V.el.querySelector('#rpLog'); lg.scrollTop = lg.scrollHeight;
    V.el.querySelector('#rpPick').onclick = function () { try { speechSynthesis.cancel(); } catch (e) {} pick(); };
    V.el.querySelector('#rpVoice').onchange = function (e) { V.voice = e.target.checked; if (!V.voice) try { speechSynthesis.cancel(); } catch (er) {} };
    var tx = V.el.querySelector('#rpTxt'), go = function () { var v = tx.value.trim(); if (!v || V.busy) return; send(v); };
    V.el.querySelector('#rpSend').onclick = go; tx.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } };
    if (!V.busy) tx.focus();
    var mic = V.el.querySelector('#rpMic'); if (mic) mic.onclick = function () {
      try { speechSynthesis.cancel(); var r = new SR(); r.lang = 'en-AU'; r.interimResults = true; mic.textContent = '●'; mic.style.color = '#c0392b';
        r.onresult = function (e) { var s = ''; for (var i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; tx.value = s; };
        r.onend = function () { mic.textContent = '🎤'; mic.style.color = ''; if (tx.value.trim()) go(); }; r.start(); } catch (e) { mic.disabled = true; }
    };
    V.el.querySelector('#rpEnd').onclick = end;
  }
  function send(v) {
    V.turns.push({ r: 'staff', t: v }); V.busy = true; call();
    api({ op: 'say', id: V.id, text: v }).then(function (x) {
      V.busy = false; if (!x || !x.ok) { V.turns.push({ r: 'parent', t: '(' + ((x && x.error) || 'The line dropped out. Say it again.') + ')' }); call(); return; }
      V.turns.push({ r: 'parent', t: x.parent }); call(); say(x.parent);
    }, function () { V.busy = false; call(); });
  }
  function end() {
    try { speechSynthesis.cancel(); } catch (e) {}
    var b = V.el.querySelector('#rpEnd'); b.disabled = true; b.textContent = 'Scoring…';
    api({ op: 'end', id: V.id }).then(function (x) {
      if (!x || !x.ok) { b.disabled = false; b.textContent = 'Finish and score my call'; alert((x && x.error) || 'Could not score it.'); return; }
      var s = x.score, col = s.score >= 80 ? '#1b7a3d' : s.score >= 60 ? '#7a5c00' : '#c0392b';
      var h = '<div class="ob-top"><button class="ob-back" id="rpPick">← Practise another call</button></div><div class="ob-card"><h3>' + esc(V.t) + '</h3><div class="rp-score" style="color:' + col + '">' + s.score + '<small>/100</small></div><p>' + esc(s.summary || '') + '</p>';
      h += '<h4>Playbook checklist</h4><ul class="rp-ck">' + (s.checks || []).map(function (c) { return '<li class="' + (c.done ? 'ok' : 'no') + '"><b>' + (c.done ? '✓' : '✗') + '</b> ' + esc(c.item) + (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
      h += '<h4>What went well</h4><ul>' + (s.well || []).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul><h4>What to change</h4><ul>' + (s.change || []).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>';
      if (s.line) h += '<div class="ob-mind" style="margin-top:10px">' + esc(s.line) + '</div>';
      h += '<details style="margin-top:12px"><summary>The call</summary><div class="rp-log">' + V.turns.map(function (t) { return '<div class="rp-b ' + (t.r === 'staff' ? 'me' : 'them') + '"><small>' + (t.r === 'staff' ? 'You' : 'Parent') + '</small>' + esc(t.t) + '</div>'; }).join('') + '</div></details></div>';
      V.el.innerHTML = h; V.el.querySelector('#rpPick').onclick = pick; window.scrollTo(0, 0);
    });
  }
  function hist() {
    V.el.innerHTML = '<p class="note">Loading…</p>';
    api({ op: 'history' }).then(function (x) {
      var names = {}; (V.list || []).forEach(function (s) { names[s.id] = s.t; });
      V.el.innerHTML = '<div class="ob-top"><button class="ob-back" id="rpPick">← Practise a call</button></div><div class="ob-card"><h3>My practice scores</h3>' + ((x && x.list && x.list.length) ? '<table class="ob-team" style="width:100%;border-collapse:collapse"><tr><th>When</th><th>Call</th><th>Level</th><th>Score</th></tr>' + x.list.map(function (r) { return '<tr><td>' + new Date(r.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '</td><td>' + esc(names[r.scen] || r.scen) + '</td><td>' + esc(r.level) + '</td><td><b>' + r.score + '</b></td></tr>'; }).join('') + '</table>' : '<p class="note">No practice calls yet.</p>') + '</div>';
      V.el.querySelector('#rpPick').onclick = pick;
    });
  }
  window.AMA_RP = { open: function (el, back, scen) { V.el = el; V.back = back; el.innerHTML = '<p class="note">Loading…</p>'; api({ op: 'list' }).then(function (x) { if (!x || !x.ok) { el.innerHTML = '<p class="msg err">' + esc((x && x.error) || 'Could not load.') + '</p>'; return; } V.list = x.list; if (scen) start(scen); else pick(); }); } };
  var st = document.createElement('style');
  st.textContent = '.rp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}.rp-sc{text-align:left;border:1px solid var(--line,#ddd);border-radius:12px;padding:10px 12px;background:var(--card,#fff);cursor:pointer;font:inherit;color:inherit}.rp-sc small{display:block;opacity:.7;margin-top:3px}.rp-sc:hover{border-color:#0B6A35}.rp-log{max-height:52vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin:10px 0}.rp-b{max-width:80%;padding:8px 12px;border-radius:14px;line-height:1.4}.rp-b small{display:block;font-size:11px;opacity:.6}.rp-b.them{background:var(--panel-2,#f1f1f1);align-self:flex-start}.rp-b.me{background:#e3f2e8;align-self:flex-end}.rp-in{display:flex;gap:8px;align-items:flex-end}.rp-in textarea{flex:1;box-sizing:border-box;font:inherit;padding:8px;border-radius:10px;border:1px solid var(--line,#ccc)}.rp-score{font:800 54px/1 system-ui;margin:6px 0}.rp-score small{font-size:18px;opacity:.6}.rp-ck{list-style:none;padding:0}.rp-ck li{padding:4px 0}.rp-ck li.ok b{color:#1b7a3d}.rp-ck li.no b{color:#c0392b}.rp-ck small{display:block;opacity:.7;margin-left:18px}';
  document.head.appendChild(st);
})();
