/* 14 Dec 2026 (Mark's list). Preview on Mark's and Tate's logins first.
   1. Opening and wrap-up checklists in My Day (the Playbook's Opening the school and Closing the school steps), ticked per school per day.
   2. Ask AMA OS: the Ask button (bottom right) answers "how do I…" from the Playbook and the team help guide, with a button to the screen. */
(function () {
  function on() { var m = window.AMAOS_ME && window.AMAOS_ME(); return !!(m && m.name); } // 15 Dec 2026 (Mark): everyone with My Day (the server decides)
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', b); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  var C = { d: null, list: '', school: '' };
  function drawChk(b) {
    var d = C.d; if (!d || !d.ok) { b.remove(); return; }
    var L = d.lists.filter(function (x) { return x.id === C.list; })[0], T = (d.ticks[C.school + '|' + C.list]) || {}, n = Object.keys(T).length;
    var h = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><b>' + esc(L.t) + '</b><span><select id="dcSch">' + d.schools.map(function (s) { return '<option' + (s === C.school ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select> ' +
      d.lists.map(function (x) { return '<button type="button" class="chip" data-dl="' + x.id + '"' + (x.id === C.list ? ' aria-pressed="true"' : '') + '>' + (x.id === 'open' ? 'Opening' : 'Wrap-up') + '</button>'; }).join('') + '</span></div>';
    h += '<p class="tsum" style="margin:4px 0 6px">' + esc(L.when) + ' · ' + n + ' of ' + L.items.length + ' done' + (n === L.items.length ? ' ✓' : '') + '</p>';
    h += L.items.map(function (it, i) { var t = T[i]; return '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;' + (t ? 'opacity:.65' : '') + '"><input type="checkbox" data-di="' + i + '"' + (t ? ' checked' : '') + ' style="margin-top:3px"><span>' + esc(it) + (t ? ' <small class="note">' + new Date(t).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) + '</small>' : '') + '</span></label>'; }).join('');
    b.innerHTML = h;
    b.querySelector('#dcSch').onchange = function (e) { C.school = e.target.value; ls('amaos_dc_school', C.school); drawChk(b); };
    Array.prototype.forEach.call(b.querySelectorAll('[data-dl]'), function (x) { x.onclick = function () { C.list = x.getAttribute('data-dl'); drawChk(b); }; });
    Array.prototype.forEach.call(b.querySelectorAll('[data-di]'), function (x) { x.onchange = function () {
      var i = x.getAttribute('data-di'), k = C.school + '|' + C.list; (d.ticks[k] = d.ticks[k] || {}); if (x.checked) d.ticks[k][i] = Date.now(); else delete d.ticks[k][i]; drawChk(b); // instant; saved behind
      api({ act: 'daychk', op: 'tick', list: C.list, school: C.school, i: Number(i), on: x.checked }).then(function (r) { if (r && r.ok) C.d.ticks = r.ticks; });
    }; });
  }
  window.AMA_DAYCHK = function (el) {
    if (!on()) return;
    var b = el.querySelector('#dayChk'); if (!b) { b = document.createElement('div'); b.id = 'dayChk'; b.className = 'box'; b.style.cssText = 'margin:12px 0;border-left:5px solid #FFD200';
      var c = el.querySelector('#dayCoach'); if (c) c.insertAdjacentElement('afterend', b); else { var c0 = el.querySelector('.chips'); if (c0 && c0.parentNode === el) c0.insertAdjacentElement('afterend', b); else el.insertBefore(b, el.firstChild); } }
    if (!C.list) C.list = new Date().getHours() < 14 ? 'open' : 'close';
    if (!C.school) C.school = ls('amaos_dc_school') || 'Marrickville';
    if (C.d) drawChk(b); else b.innerHTML = '<b>Checklist</b><p class="note" style="margin:6px 0 0">Loading…</p>';
    api({ act: 'daychk', op: 'get' }).then(function (j) { if (!b.isConnected) return; if (!j || !j.ok) { b.remove(); return; } C.d = j; drawChk(b); }, function () { b.remove(); });
  };

  // ---- Ask AMA OS
  var A = { open: false, hist: [], busy: false };
  function panel() {
    var p = document.getElementById('askP'); if (!p) { p = document.createElement('div'); p.id = 'askP'; document.body.appendChild(p); }
    if (!A.open) { p.hidden = true; return; } p.hidden = false;
    var h = '<div class="ask-h"><b>Ask AMA OS</b><button type="button" class="link" id="askX">Close</button></div><div class="ask-log" id="askLog">';
    if (!A.hist.length) h += '<p class="note">Ask how to do anything at AMA: "How do I put a family on hold?", "What do I say when a parent says it\'s too expensive?", "What\'s the closing routine?". Answers come from the AMA Playbook and the team guide.</p>';
    h += A.hist.map(function (m) { return '<div class="ask-b ' + m.r + '">' + esc(m.t).replace(/\n/g, '<br>') + (m.go && m.go.length ? '<div class="chips" style="margin:6px 0 0">' + m.go.map(function (g) { return '<button type="button" class="chip" data-ago="' + esc(g.id) + '">Open ' + esc(g.l) + '</button>'; }).join('') + '</div>' : '') + (m.from && m.from.length ? '<small>From: ' + esc(m.from.join(' · ')) + '</small>' : '') + '</div>'; }).join('');
    if (A.busy) h += '<div class="ask-b ai">…</div>';
    h += '</div><div class="ask-in"><textarea id="askQ" rows="2" placeholder="Ask a question…"></textarea><button type="button" class="btn" id="askGo" style="width:auto;padding:9px 16px"' + (A.busy ? ' disabled' : '') + '>Ask</button></div>';
    p.innerHTML = h; var lg = p.querySelector('#askLog'); lg.scrollTop = lg.scrollHeight;
    p.querySelector('#askX').onclick = function () { A.open = false; panel(); };
    Array.prototype.forEach.call(p.querySelectorAll('[data-ago]'), function (x) { x.onclick = function () { A.open = false; panel(); if (window.AMAOS_GO) window.AMAOS_GO(x.getAttribute('data-ago')); }; });
    var q = p.querySelector('#askQ'), go = function () { var v = q.value.trim(); if (!v || A.busy) return; ask(v); };
    p.querySelector('#askGo').onclick = go; q.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }; q.focus();
  }
  function ask(v) {
    var S = (window.AMA_SCREENS && window.AMA_SCREENS()) || [], names = {}; S.forEach(function (x) { names[x.id] = x.l; });
    var hist = A.hist.map(function (m) { return { r: m.r === 'me' ? 'me' : 'ai', t: m.t }; });
    A.hist.push({ r: 'me', t: v }); A.busy = true; panel();
    api({ act: 'ask', q: v, screens: S, hist: hist }).then(function (j) {
      A.busy = false; if (!j || !j.ok) { A.hist.push({ r: 'ai', t: (j && j.error) || 'Not available just now.' }); panel(); return; }
      A.hist.push({ r: 'ai', t: j.answer, go: (j.go || []).map(function (g) { return { id: g, l: names[g] || g }; }), from: j.from }); panel();
    }, function () { A.busy = false; A.hist.push({ r: 'ai', t: 'Not available just now.' }); panel(); });
  }
  function button() {
    if (document.getElementById('askB') || !on()) return;
    var b = document.createElement('button'); b.id = 'askB'; b.type = 'button'; b.textContent = 'Ask'; b.title = 'Ask AMA OS'; b.onclick = function () { A.open = !A.open; panel(); };
    document.body.appendChild(b);
  }
  var tries = 0, t = setInterval(function () { var m = window.AMAOS_ME && window.AMAOS_ME(); if (m && m.name) { button(); clearInterval(t); } else if (++tries > 600) clearInterval(t); }, 1000);
  var st = document.createElement('style');
  st.textContent = '#askB{position:fixed;right:18px;bottom:18px;z-index:900;border:0;border-radius:24px;padding:11px 18px;font:700 15px system-ui;background:#0B6A35;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}#askP{position:fixed;right:18px;bottom:70px;z-index:901;width:min(420px,calc(100vw - 36px));max-height:70vh;display:flex;flex-direction:column;background:var(--card,#fff);color:inherit;border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);padding:12px}#askP[hidden]{display:none}.ask-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.ask-log{overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:8px;min-height:120px}.ask-b{padding:8px 12px;border-radius:12px;line-height:1.45;font-size:14px}.ask-b.me{background:#e3f2e8;align-self:flex-end;max-width:85%}.ask-b.ai{background:var(--panel-2,#f3f3f3);align-self:flex-start;max-width:95%}.ask-b small{display:block;opacity:.6;margin-top:4px;font-size:11px}.ask-in{display:flex;gap:8px;margin-top:8px;align-items:flex-end}.ask-in textarea{flex:1;box-sizing:border-box;font:inherit;padding:8px;border-radius:10px;border:1px solid var(--line,#ccc)}';
  document.head.appendChild(st);
})();
