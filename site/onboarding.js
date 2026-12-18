/* 9 Dec 2026 (Mark): Staff Onboarding in AMA OS. Rebuilt from the GHL "Staff Onboarding 2026" course: the same content, laid out as
   short animated cards, with a knowledge check in every lesson, "what would you do?" judgement calls, a listen button, a sign-off at
   the end of each module and a signed, dated completion (kept against the staff member, with a certificate).
   Preview: Mark and Tate first. Content: content/staff-onboarding.txt (scripts/onboarding.py). */
(function () {
  var LOGO = 'https://assets.cdn.filesafe.space/mJHWOMMUzCTf7U6UVESA/media/6abcae596c64b8e488a7587f.png';
  var S = { d: null, el: null, view: 'home', m: 0, l: 0, ack: {}, answered: {}, preview: false, cid: 'staff', paths: null };
  var ST = function () { return S.cid === 'staff'; }, TT = function () { return (S.d && S.d.course && S.d.course.title) || 'Staff Onboarding'; }; // 14 Dec 2026: training paths use the same screens
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var call = function (b) { return window.AMAOS_API({ act: 'onb' }, Object.assign({ course: S.cid }, b)); };
  var HUE = [205, 150, 0, 28, 270, 45, 340], ICON = ['🏯', '🥋', '🛡️', '⛑️', '💬', '⭐', '🚀'];

  var css = document.createElement('style');
  css.textContent = [
    '#tabOnb{--ob-ink:var(--ink);max-width:880px}',
    '#tabOnb .ob-hero{position:relative;overflow:hidden;border-radius:22px;padding:26px 24px;color:#fff;background:linear-gradient(135deg,#0d5c2e 0%,#138a43 55%,#f2c200 160%);margin:0 0 18px;box-shadow:0 10px 30px rgba(13,92,46,.25)}',
    '#tabOnb .ob-hero h2{font:800 30px/1.1 inherit;margin:8px 0 6px;color:#fff}',
    '#tabOnb .ob-hero p{margin:0;opacity:.92;font-size:15px;max-width:520px}',
    '#tabOnb .ob-hero img{width:64px;height:64px;border-radius:50%;background:#fff;padding:3px;box-shadow:0 4px 14px rgba(0,0,0,.25)}',
    '#tabOnb .ob-ring{position:absolute;right:22px;top:22px;width:92px;height:92px}',
    '#tabOnb .ob-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 20px/1 inherit}',
    '#tabOnb .ob-mods{display:grid;gap:12px}',
    '#tabOnb .ob-mod{display:flex;gap:14px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:14px 16px;cursor:pointer;text-align:left;width:100%;font:inherit;color:var(--ink);transition:transform .15s,box-shadow .15s;animation:obUp .45s both}',
    '#tabOnb .ob-mod:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.08)}',
    '#tabOnb .ob-mod[disabled]{opacity:.55;cursor:default;transform:none;box-shadow:none}',
    '#tabOnb .ob-ic{flex:0 0 52px;height:52px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:26px}',
    '#tabOnb .ob-mod b{display:block;font-size:16px}',
    '#tabOnb .ob-mod small{color:var(--ink-2);font-size:13px}',
    '#tabOnb .ob-st{margin-left:auto;font:700 12px/1 inherit;padding:6px 10px;border-radius:999px;white-space:nowrap}',
    '#tabOnb .ob-top{display:flex;align-items:center;gap:10px;margin:0 0 12px;flex-wrap:wrap}',
    '#tabOnb .ob-back{border:0;background:none;color:var(--ink-2);font:600 14px/1 inherit;cursor:pointer;padding:0}',
    '#tabOnb .ob-dots{display:flex;gap:6px;margin-left:auto}',
    '#tabOnb .ob-dots i{width:9px;height:9px;border-radius:50%;background:var(--line-2);transition:all .3s}',
    '#tabOnb .ob-dots i.on{width:22px;border-radius:6px}',
    '#tabOnb .ob-card{background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:24px;box-shadow:0 6px 24px rgba(0,0,0,.05)}',
    '#tabOnb .ob-card h3{font:800 24px/1.2 inherit;margin:0 0 14px}',
    '#tabOnb .ob-k{font:700 12px/1.2 inherit;letter-spacing:.08em;text-transform:uppercase;margin:0 0 6px}',
    '#tabOnb .ob-b{animation:obUp .5s both;margin:0 0 14px}',
    '#tabOnb .ob-b p{margin:0;font-size:16px;line-height:1.6}',
    '#tabOnb .ob-h{font:700 17px/1.3 inherit;margin:18px 0 8px}',
    '#tabOnb .ob-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:7px}',
    '#tabOnb .ob-list li{display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.45}',
    '#tabOnb .ob-list li:before{content:"";flex:0 0 8px;height:8px;border-radius:50%;margin-top:7px;background:var(--obh)}',
    '#tabOnb .ob-lh{font-weight:700;font-size:15px}',
    '#tabOnb .ob-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}',
    '#tabOnb .ob-is,#tabOnb .ob-not{border-radius:16px;padding:14px 16px}',
    '#tabOnb .ob-is{background:#e8f6ec;border:1px solid #b8e2c4;color:#0f3d20}',
    '#tabOnb .ob-not{background:#fdeceb;border:1px solid #f3c3bf;color:#5c1612}',
    '#tabOnb .ob-is li:before,#tabOnb .ob-not li:before{display:none}',
    '#tabOnb .ob-is li span,#tabOnb .ob-not li span{flex:0 0 20px;font-weight:800}',
    '#tabOnb .ob-steps{counter-reset:s;list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px}',
    '#tabOnb .ob-steps li{counter-increment:s;display:flex;gap:12px;align-items:center;background:var(--panel-2);border-radius:12px;padding:10px 12px;font-size:15px}',
    '#tabOnb .ob-steps li:before{content:counter(s);flex:0 0 28px;height:28px;border-radius:50%;background:var(--obh);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px}',
    '#tabOnb .ob-mind{position:relative;border-radius:18px;padding:20px 22px 20px 56px;color:#fff;background:linear-gradient(135deg,var(--obh),var(--obh2));font:700 19px/1.35 inherit}',
    '#tabOnb .ob-mind:before{content:"“";position:absolute;left:16px;top:4px;font:800 60px/1 Georgia,serif;opacity:.5}',
    '#tabOnb .ob-mind small{display:block;font:700 11px/1 inherit;letter-spacing:.1em;text-transform:uppercase;opacity:.8;margin:0 0 6px}',
    '#tabOnb .ob-rule{border-radius:14px;padding:14px 16px;background:#fff6d6;border:1px solid #f0d670;color:#4a3a00;font:700 16px/1.4 inherit;display:flex;gap:10px}',
    '#tabOnb .ob-quote{display:grid;gap:8px}',
    '#tabOnb .ob-quote div{background:var(--panel-2);border-radius:16px 16px 16px 4px;padding:12px 14px;font:600 15px/1.4 inherit;max-width:520px}',
    '#tabOnb .ob-role{border:1px solid var(--line);border-left:5px solid var(--obh);border-radius:14px;padding:12px 14px}',
    '#tabOnb .ob-chk label{display:flex;gap:10px;align-items:center;padding:7px 0;font-size:15px;cursor:pointer}',
    '#tabOnb .ob-chk input{width:20px;height:20px;accent-color:var(--obh)}',
    '#tabOnb details.ob-inj{border:1px solid var(--line);border-radius:14px;margin:0 0 8px;overflow:hidden}',
    '#tabOnb details.ob-inj summary{padding:12px 14px;font:700 15px/1.2 inherit;cursor:pointer}',
    '#tabOnb .ob-inj dl{margin:0;padding:0 14px 12px;display:grid;grid-template-columns:110px 1fr;gap:6px 10px;font-size:14px}',
    '#tabOnb .ob-inj dt{font-weight:700;color:var(--ink-2)}',
    '#tabOnb .ob-q{border:2px solid var(--line);border-radius:18px;padding:16px}',
    '#tabOnb .ob-q .ob-k{color:var(--obh)}',
    '#tabOnb .ob-q p.qq{font:700 17px/1.35 inherit;margin:0 0 12px}',
    '#tabOnb .ob-opt{display:block;width:100%;text-align:left;border:1.5px solid var(--line-2);background:var(--panel);color:var(--ink);border-radius:12px;padding:12px 14px;margin:0 0 8px;font:600 15px/1.35 inherit;cursor:pointer;transition:all .15s}',
    '#tabOnb .ob-opt:hover{border-color:var(--obh)}',
    '#tabOnb .ob-opt.right{background:#e8f6ec;border-color:#1b7a3d;color:#0f3d20}',
    '#tabOnb .ob-opt.wrong{background:#fdeceb;border-color:#c0392b;color:#5c1612;animation:obShake .35s}',
    '#tabOnb .ob-why{font-size:14px;margin:6px 0 0;padding:10px 12px;border-radius:10px;background:var(--panel-2)}',
    '#tabOnb .ob-q.done{border-color:#1b7a3d}',
    '#tabOnb .ob-nav{display:flex;gap:10px;justify-content:space-between;align-items:center;margin:16px 0 0}',
    '#tabOnb .ob-btn{border:0;border-radius:12px;padding:13px 20px;font:700 15px/1 inherit;cursor:pointer;background:var(--obh);color:#fff}',
    '#tabOnb .ob-btn[disabled]{opacity:.4;cursor:default}',
    '#tabOnb .ob-btn.ghost{background:none;color:var(--ink-2);border:1px solid var(--line)}',
    '#tabOnb .ob-listen{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:999px;padding:7px 12px;font:600 13px/1 inherit;cursor:pointer}',
    '#tabOnb .ob-ack label{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border:1px solid var(--line);border-radius:12px;margin:0 0 8px;cursor:pointer;font-size:15px;line-height:1.4;transition:background .2s}',
    '#tabOnb .ob-ack label.on{background:#e8f6ec;border-color:#b8e2c4}',
    '#tabOnb .ob-ack input{width:22px;height:22px;flex:0 0 22px;accent-color:#1b7a3d}',
    '#tabOnb .ob-done{text-align:center;padding:30px 20px}',
    '#tabOnb .ob-done .big{font-size:64px;animation:obPop .6s both}',
    '#tabOnb .ob-cert{border:3px solid #138a43;border-radius:18px;padding:34px 26px;text-align:center;background:linear-gradient(180deg,#fff,#f4fbf6);color:#0f3d20}',
    '#tabOnb .ob-cert h3{font:800 28px/1.2 Georgia,serif;margin:12px 0}',
    '#tabOnb .ob-in{width:100%;box-sizing:border-box;border:1.5px solid var(--line-2);border-radius:12px;padding:13px 14px;font:600 17px/1.2 inherit;background:var(--panel);color:var(--ink)}',
    '#tabOnb .ob-team td,#tabOnb .ob-team th{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;font-size:14px}',
    '#tabOnb .ob-sort{border:2px dashed var(--line-2);border-radius:18px;padding:16px}',
    '#tabOnb .ob-si{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:12px;background:var(--panel-2);margin:0 0 6px;transition:background .3s}',
    '#tabOnb .ob-si span{flex:1;font-size:15px}',
    '#tabOnb .ob-si button{border:1.5px solid var(--line-2);background:var(--panel);border-radius:10px;padding:7px 10px;font:700 13px/1 inherit;cursor:pointer;color:var(--ink)}',
    '#tabOnb .ob-si.ok{background:#e8f6ec}#tabOnb .ob-si.ok button{opacity:.35;cursor:default}#tabOnb .ob-si.ok button.pick{opacity:1;border-color:#1b7a3d;background:#1b7a3d;color:#fff}',
    '#tabOnb .ob-si.bad{animation:obShake .35s;background:#fdeceb}',
    '#tabOnb .ob-sortdone{font-weight:700;color:#1b7a3d;margin:8px 0 0}',
    '#tabOnb .ob-conf{position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden}',
    '#tabOnb .ob-conf i{position:absolute;top:-20px;width:10px;height:14px;border-radius:2px;animation:obFall 1.6s ease-in forwards}',
    '@keyframes obUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
    '@keyframes obShake{0%,100%{transform:none}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}',
    '@keyframes obPop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.15)}100%{transform:scale(1);opacity:1}}',
    '@keyframes obFall{to{transform:translateY(105vh) rotate(540deg);opacity:.7}}',
    '@media print{body *{visibility:hidden}#tabOnb .ob-cert,#tabOnb .ob-cert *{visibility:visible}#tabOnb .ob-cert{position:fixed;inset:20px}}',
    '@media (prefers-reduced-motion:reduce){#tabOnb *{animation:none!important;transition:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  var done = function (k) { return !!(S.d && S.d.done && S.d.done[k]); };
  var mark = function (k, tries) { if (done(k)) return; S.d.done[k] = { at: new Date().toISOString() }; call({ op: 'mark', item: k, tries: tries || 1 }); };
  var mods = function () { return (S.d && S.d.course && S.d.course.modules) || []; };
  var modDone = function (i) { return done('m' + (i + 1) + 'ack'); };
  var unlocked = function (i) { return S.preview || i === 0 || modDone(i - 1) || modDone(i); };
  var theme = function (i) { var h = HUE[i % HUE.length]; return '--obh:hsl(' + h + ',62%,36%);--obh2:hsl(' + ((h + 30) % 360) + ',62%,46%)'; };
  function confetti() { var c = document.createElement('div'); c.className = 'ob-conf'; var cols = ['#138a43', '#f2c200', '#1f6fd1', '#e8483b', '#8e44ad']; for (var i = 0; i < 60; i++) { var x = document.createElement('i'); x.style.left = Math.random() * 100 + '%'; x.style.background = cols[i % cols.length]; x.style.animationDelay = (Math.random() * .5) + 's'; c.appendChild(x); } S.el.appendChild(c); setTimeout(function () { c.remove(); }, 2400); }
  function ring(pct) { var r = 40, C = 2 * Math.PI * r; return '<div class="ob-ring"><svg viewBox="0 0 92 92" width="92" height="92"><circle cx="46" cy="46" r="' + r + '" stroke="rgba(255,255,255,.25)" stroke-width="8" fill="none"/><circle cx="46" cy="46" r="' + r + '" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + (C * (1 - pct)) + '" transform="rotate(-90 46 46)" style="transition:stroke-dashoffset 1s"/></svg><b>' + Math.round(pct * 100) + '%</b></div>'; }
  function say(text) { try { if (!window.speechSynthesis) return; speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(text); u.lang = 'en-AU'; u.rate = 1; speechSynthesis.speak(u); } catch (e) {} }
  function stopSay() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} }

  function home() {
    stopSay(); S.view = 'home';
    var M = mods(), n = M.length, d = M.filter(function (_, i) { return modDone(i); }).length, signed = S.d.signed;
    var h = '<div class="ob-hero">' + ring(signed ? 1 : n ? d / (n + 1) : 0) + '<img src="' + LOGO + '" alt=""><h2>' + esc(TT()) + '</h2><p>' + (ST() ? 'Welcome to AMA. ' : esc(S.d.course.blurb || '') + ' ') + n + ' short modules, about ' + M.reduce(function (t, m) { return t + m.mins; }, 0) + ' minutes in all. Each lesson ends with a quick check, and you sign off each module as you go.</p></div>';
    if (S.paths && !S.d.admin) h += '<p class="note" style="margin:-6px 0 12px"><a href="#" id="obPaths">← All training</a></p>';
    if (S.d.admin) h += '<p class="note" style="margin:-6px 0 12px">' + (S.paths ? '<a href="#" id="obPaths">← All training</a> · ' : '') + '<b>Preview</b>: ' + (ST() || S.d.course.live ? 'only Mark and Tate see this for now.' : 'this path is not switched on for staff yet.') + ' <label style="margin-left:8px"><input type="checkbox" id="obPrev"' + (S.preview ? ' checked' : '') + '> Open every module (preview)</label> · <a href="#" id="obTeam">Who has done it</a></p>';
    var fd = function (x) { return new Date(x).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }); };
    if (signed) h += '<div class="ob-card" style="margin:0 0 14px;display:flex;gap:14px;align-items:center"><div style="font-size:36px">🏅</div><div><b>Completed and signed</b><br><span class="note" style="margin:0">' + esc(signed.typed_name) + ' · ' + fd(signed.signed_at) + (S.d.due ? ' · due again by ' + fd(S.d.due) : '') + '</span></div><button class="ob-btn" id="obCert" style="margin-left:auto">Certificate</button></div>';
    else if (S.d.renew) h += '<div class="ob-card" style="margin:0 0 14px;display:flex;gap:14px;align-items:center;border-color:' + (S.d.overdue ? '#c0392b' : '#f0d670') + '"><div style="font-size:36px">🔁</div><div><b>' + (S.d.overdue ? 'Your yearly refresher is overdue' : 'Your yearly refresher is due') + '</b><br><span class="note" style="margin:0">Every staff member completes Staff Onboarding every year. ' + (S.d.overdue ? 'It was due ' : 'Due by ') + fd(S.d.due) + '. Last signed ' + fd(S.d.last.signed_at) + '.</span></div></div>';
    h += '<div class="ob-mods">' + M.map(function (m, i) {
      var st = modDone(i) ? '<span class="ob-st" style="background:#e8f6ec;color:#1b7a3d">✓ Done</span>' : unlocked(i) ? (M[i].lessons.some(function (_, j) { return done('m' + (i + 1) + 'l' + (j + 1)); }) ? '<span class="ob-st" style="background:#fff6d6;color:#7a5c00">In progress</span>' : '<span class="ob-st" style="background:var(--panel-2)">Start</span>') : '<span class="ob-st" style="background:var(--panel-2)">🔒 Locked</span>';
      return '<button class="ob-mod" data-m="' + i + '"' + (unlocked(i) ? '' : ' disabled') + ' style="animation-delay:' + (i * 0.05) + 's;' + theme(i) + '"><span class="ob-ic" style="background:hsl(' + HUE[i % HUE.length] + ',62%,92%)">' + ICON[i % ICON.length] + '</span><span><b>' + (i + 1) + '. ' + esc(m.title) + '</b><small>' + esc(m.tag) + ' · ' + m.mins + ' min</small></span>' + st + '</button>';
    }).join('') + '</div>';
    if (d === n && n && !signed) h += '<div class="ob-card" style="margin:16px 0 0"><h3>Final sign-off</h3><p>You’ve finished every module. Type your full name to sign your completion. It’s recorded with today’s date.</p><input class="ob-in" id="obName" placeholder="Your full name" value=""><div class="ob-nav"><span></span><button class="ob-btn" id="obSign">Sign and finish</button></div><p id="obErr" class="msg err" hidden></p></div>';
    S.el.innerHTML = h;
    S.el.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { if (b.disabled) return; S.m = Number(b.getAttribute('data-m')); var L = mods()[S.m].lessons; S.l = 0; for (var j = 0; j < L.length; j++) { if (!done('m' + (S.m + 1) + 'l' + (j + 1))) { S.l = j; break; } if (j === L.length - 1) S.l = modDone(S.m) ? 0 : L.length; } lesson(); }; });
    var pv = S.el.querySelector('#obPrev'); if (pv) pv.onchange = function () { S.preview = pv.checked; home(); };
    var tm = S.el.querySelector('#obTeam'); if (tm) tm.onclick = function (e) { e.preventDefault(); team(); };
    var pa = S.el.querySelector('#obPaths'); if (pa) pa.onclick = function (e) { e.preventDefault(); paths(); };
    var ce = S.el.querySelector('#obCert'); if (ce) ce.onclick = cert;
    var sg = S.el.querySelector('#obSign'); if (sg) sg.onclick = function () { var v = S.el.querySelector('#obName').value.trim(), er = S.el.querySelector('#obErr'); sg.disabled = true; call({ op: 'sign', typed: v }).then(function (j) { if (!j || !j.ok) { er.hidden = false; er.textContent = (j && j.error) || 'Not saved. Try again.'; sg.disabled = false; return; } S.d.signed = { typed_name: v, signed_at: new Date().toISOString(), version: S.d.course.version }; confetti(); cert(); }); };
  }

  function block(b, key, i) {
    var dl = ' style="animation-delay:' + (Math.min(i, 10) * 0.06) + 's"', li = function (a) { return a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join(''); };
    switch (b.k) {
      case 'p': return '<div class="ob-b"' + dl + '><p>' + esc(b.t) + '</p></div>';
      case 'h': return '<div class="ob-b ob-h"' + dl + '>' + esc(b.t) + '</div>';
      case 'l': return '<div class="ob-b"' + dl + '><div class="ob-lh">' + esc(b.h) + '</div><ul class="ob-list">' + li(b.items) + '</ul></div>';
      case 'steps': return '<div class="ob-b"' + dl + '><div class="ob-lh">' + esc(b.h) + '</div><ol class="ob-steps">' + li(b.items) + '</ol></div>';
      case 'roles': return '<div class="ob-b ob-role"' + dl + '><div class="ob-lh">' + esc(b.h) + '</div><ul class="ob-list">' + li(b.items) + '</ul></div>';
      case 'is': case 'isnot': return '<div class="ob-b ' + (b.k === 'is' ? 'ob-is' : 'ob-not') + '"' + dl + '><div class="ob-lh">' + (b.k === 'is' ? '✓ Yes' : '✕ No') + '</div><ul class="ob-list">' + b.items.map(function (x) { return '<li><span>' + (b.k === 'is' ? '✓' : '✕') + '</span>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
      case 'quote': return '<div class="ob-b"' + dl + '><div class="ob-lh" style="margin:0 0 8px">Words that work</div><div class="ob-quote">' + b.items.map(function (x) { return '<div>“' + esc(x) + '”</div>'; }).join('') + '</div></div>';
      case 'rule': return '<div class="ob-b ob-rule"' + dl + '><span>⚑</span><span>' + esc(b.t) + '</span></div>';
      case 'mind': return '<div class="ob-b ob-mind"' + dl + '><small>Staff mindset</small>' + esc(b.t) + '</div>';
      case 'check': return '<div class="ob-b ob-role ob-chk"' + dl + '><div class="ob-lh">☑ ' + esc(b.h) + '</div>' + b.items.map(function (x) { return '<label><input type="checkbox">' + esc(x) + '</label>'; }).join('') + '</div>';
      case 'inj': return '<details class="ob-b ob-inj"' + dl + '><summary>🩹 ' + esc(b.h) + '</summary><dl><dt>Looks like</dt><dd>' + esc(b.looks) + '</dd><dt>Do</dt><dd>' + esc(b.do) + '</dd><dt>Don’t</dt><dd>' + esc(b.dont) + '</dd><dt>Escalate if</dt><dd>' + esc(b.esc) + '</dd></dl></details>';
      case 'q': case 's':
        var ok = done(key) || S.answered[key];
        var scn = b.k === 's' && window.AMA_ONB_SCENES && window.AMA_ONB_SCENES.has(b.q);
        return '<div class="ob-b ob-q' + (ok ? ' done' : '') + '" data-q="' + key + '"' + (scn ? ' data-scene="' + esc(b.q) + '"' : '') + dl + '>' + (scn ? '<div class="ob-scene"></div>' : '') + '<p class="ob-k">' + (b.k === 'q' ? 'Quick check' : 'What would you do?') + '</p><p class="qq">' + esc(b.q) + '</p>' + shuffle(b.opts, key).map(function (o, j) { return '<button class="ob-opt' + (ok && o.ok ? ' right' : '') + '" data-ok="' + (o.ok ? 1 : 0) + '"' + (ok ? ' disabled' : '') + '>' + esc(o.t) + '</button>'; }).join('') + '<p class="ob-why"' + (ok ? '' : ' hidden') + '>' + esc(b.why) + '</p></div>';
    }
    return '';
  }
  function shuffle(a, seed) { var h = 0; for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0; var b = a.slice(); for (var j = b.length - 1; j > 0; j--) { h = (h * 1103515245 + 12345) >>> 0; var k = h % (j + 1), t = b[j]; b[j] = b[k]; b[k] = t; } return b; }

  function lesson() {
    stopSay(); S.view = 'lesson';
    var M = mods()[S.m], L = M.lessons, mi = S.m + 1;
    if (S.l >= L.length) return ack();
    var x = L[S.l], qn = 0, h = '<div style="' + theme(S.m) + '"><div class="ob-top"><button class="ob-back">← All modules</button><span class="note" style="margin:0">Module ' + mi + ' · ' + esc(M.title) + '</span><div class="ob-dots">' + L.map(function (_, j) { return '<i class="' + (j === S.l ? 'on' : '') + '" style="' + (j <= S.l || done('m' + mi + 'l' + (j + 1)) ? 'background:var(--obh)' : '') + '"></i>'; }).join('') + '<i style="' + (modDone(S.m) ? 'background:var(--obh)' : '') + '"></i></div></div>';
    h += '<div class="ob-card"><p class="ob-k" style="color:var(--obh)">Lesson ' + (S.l + 1) + ' of ' + L.length + '</p><div style="display:flex;gap:10px;align-items:flex-start;justify-content:space-between"><h3>' + esc(x.title) + '</h3><button class="ob-listen" id="obSay">🔊 Listen</button></div>';
    var hasIntro = window.AMA_ONB_SCENES && window.AMA_ONB_SCENES.hasIntro && window.AMA_ONB_SCENES.hasIntro(x.title); if (hasIntro) h += '<div class="ob-intro" style="margin:4px 0 14px"></div>'; // 9 Dec 2026: short animated opener
    var need = [];
    var bIs = x.blocks.filter(function (b) { return b.k === 'is'; })[0], bNot = x.blocks.filter(function (b) { return b.k === 'isnot'; })[0], sortDone = false;
    x.blocks.forEach(function (b, i) { var key = '';
      if (bIs && bNot && (b === bIs || b === bNot)) { if (b === bNot) return; // 9 Dec 2026: the Yes / No lists become a quick sorting game first
        var all = shuffle(bIs.items.map(function (t) { return { t: t, ok: 1 }; }).concat(bNot.items.map(function (t) { return { t: t, ok: 0 }; })), x.title);
        h += '<div class="ob-b ob-sort"><p class="ob-k" style="color:var(--obh)">Sort it</p><p class="qq" style="font:700 17px/1.35 inherit;margin:0 0 10px">Yes or no? Tap the right one for each.</p>' + all.map(function (o, j) { return '<div class="ob-si" data-ok="' + o.ok + '"><span>' + esc(o.t) + '</span><button data-v="1">✓ Yes</button><button data-v="0">✕ No</button></div>'; }).join('') + '<p class="ob-sortdone" hidden>✓ All sorted. Here’s the full list.</p></div><div class="ob-sortres" hidden><div class="ob-two">' + block(bIs, '', i) + block(bNot, '', i) + '</div></div>';
        return; } if (b.k === 'q' || b.k === 's') { qn++; key = 'm' + mi + (b.k === 'q' ? 'q' : 's') + (S.l + 1) + (b.k === 's' ? '_' + qn : ''); key = key.replace(/_/, ''); need.push(key); } h += block(b, key, i); });
    var last = S.l === L.length - 1;
    h += '<div class="ob-nav"><button class="ob-btn ghost" id="obPrevL"' + (S.l ? '' : ' style="visibility:hidden"') + '>← Back</button><button class="ob-btn" id="obNext">' + (last ? 'Finish module →' : 'Next lesson →') + '</button></div></div></div>';
    S.el.innerHTML = h; window.scrollTo(0, 0); if (hasIntro) window.AMA_ONB_SCENES.mount(S.el.querySelector('.ob-intro'), x.title, { intro: true });
    var nx = S.el.querySelector('#obNext'), refresh = function () { var left = need.filter(function (k) { return !(done(k) || S.answered[k]); }).length; nx.disabled = left > 0; nx.title = left ? 'Answer the question' + (left > 1 ? 's' : '') + ' above to continue' : ''; };
    refresh();
    S.el.querySelectorAll('[data-q]').forEach(function (q) {
      var key = q.getAttribute('data-q'), tries = 0, sq = q.getAttribute('data-scene'), scene = sq ? window.AMA_ONB_SCENES.mount(q.querySelector('.ob-scene'), sq) : null;
      q.querySelectorAll('.ob-opt').forEach(function (o) { o.onclick = function () {
        if (o.disabled) return; tries++;
        if (o.getAttribute('data-ok') === '1') { o.classList.add('right'); q.classList.add('done'); q.querySelectorAll('.ob-opt').forEach(function (z) { z.disabled = true; }); q.querySelector('.ob-why').hidden = false; S.answered[key] = 1; mark(key, tries); refresh(); if (scene) scene.good(); }
        else { o.classList.remove('wrong'); void o.offsetWidth; o.classList.add('wrong'); o.disabled = true; var w = q.querySelector('.ob-why'); w.hidden = false; w.textContent = 'Not quite. Have another go.'; }
      }; });
    });
    var sortEl = S.el.querySelector('.ob-sort');
    if (sortEl) { var left = sortEl.querySelectorAll('.ob-si').length;
      sortEl.querySelectorAll('.ob-si button').forEach(function (bt) { bt.onclick = function () { var row = bt.closest('.ob-si'); if (row.classList.contains('ok')) return;
        if (bt.getAttribute('data-v') === row.getAttribute('data-ok')) { row.classList.add('ok'); bt.classList.add('pick'); left--; if (!left) { sortEl.querySelector('.ob-sortdone').hidden = false; S.el.querySelector('.ob-sortres').hidden = false; } }
        else { row.classList.remove('bad'); void row.offsetWidth; row.classList.add('bad'); } }; }); }
    S.el.querySelector('#obSay').onclick = function () { var t = [x.title].concat(x.blocks.map(function (b) { return b.t || ((b.h ? b.h + '. ' : '') + (b.items || []).join('. ')) || (b.q ? b.q : ''); })).join('. '); say(t); };
    S.el.querySelector('.ob-back').onclick = home;
    S.el.querySelector('#obPrevL').onclick = function () { S.l--; lesson(); };
    nx.onclick = function () { if (nx.disabled) return; mark('m' + mi + 'l' + (S.l + 1)); S.l++; lesson(); };
  }

  function ack() {
    stopSay(); var M = mods()[S.m], mi = S.m + 1, isDone = modDone(S.m);
    var h = '<div style="' + theme(S.m) + '"><div class="ob-top"><button class="ob-back">← All modules</button><span class="note" style="margin:0">Module ' + mi + ' · ' + esc(M.title) + '</span></div><div class="ob-card ob-ack"><p class="ob-k" style="color:var(--obh)">Module ' + mi + ' sign-off</p><h3>' + (isDone ? 'Signed ✓' : 'Before you finish') + '</h3><p style="margin:0 0 14px">' + (isDone ? 'You signed this module.' : 'Tick each statement to confirm it, then sign off the module.') + '</p>';
    h += M.ack.map(function (a, i) { return '<label class="' + (isDone ? 'on' : '') + '"><input type="checkbox" data-a="' + i + '"' + (isDone ? ' checked disabled' : '') + '><span>' + esc(a) + '</span></label>'; }).join('');
    h += '<div class="ob-nav"><button class="ob-btn ghost" id="obBackL">← Back</button><button class="ob-btn" id="obAck"' + (isDone ? '' : ' disabled') + '>' + (isDone ? 'Back to modules' : 'Sign off module ' + mi) + '</button></div></div></div>';
    S.el.innerHTML = h; window.scrollTo(0, 0);
    var btn = S.el.querySelector('#obAck'), boxes = S.el.querySelectorAll('[data-a]');
    boxes.forEach(function (c) { c.onchange = function () { c.closest('label').classList.toggle('on', c.checked); btn.disabled = [].some.call(boxes, function (z) { return !z.checked; }); }; });
    S.el.querySelector('.ob-back').onclick = home;
    S.el.querySelector('#obBackL').onclick = function () { S.l = M.lessons.length - 1; lesson(); };
    btn.onclick = function () { if (btn.disabled) return; if (isDone) return home(); mark('m' + mi + 'ack'); finished(); };
  }
  function finished() {
    var mi = S.m + 1, all = mods().length, next = mi < all;
    S.el.innerHTML = '<div class="ob-card ob-done" style="' + theme(S.m) + '"><div class="big">' + (next ? '🎉' : '🏆') + '</div><h3>Module ' + mi + ' complete</h3><p>' + (next ? 'Nice work. Next up: ' + esc(mods()[S.m + 1].title) + '.' : 'That’s every module. One last step: sign your completion.') + '</p><div class="ob-nav" style="justify-content:center"><button class="ob-btn ghost" id="obHome">All modules</button>' + (next ? '<button class="ob-btn" id="obGo">Start module ' + (mi + 1) + ' →</button>' : '<button class="ob-btn" id="obGo">Sign off →</button>') + '</div></div>';
    confetti();
    S.el.querySelector('#obHome').onclick = home;
    S.el.querySelector('#obGo').onclick = function () { if (next) { S.m++; S.l = 0; lesson(); } else home(); };
  }
  function cert() {
    var s = S.d.signed; if (!s) return home();
    S.el.innerHTML = '<div class="ob-top"><button class="ob-back">← ' + esc(TT()) + '</button><button class="ob-btn ghost" id="obPrint" style="margin-left:auto">Print or save as PDF</button></div><div class="ob-cert"><img src="' + LOGO + '" alt="" style="width:84px;height:84px"><p style="letter-spacing:.14em;text-transform:uppercase;font-weight:700;margin:14px 0 0">Australian Martial Arts Academy</p><h3>Certificate of Completion</h3><p style="margin:0">This certifies that</p><p style="font:800 30px/1.3 Georgia,serif;margin:10px 0">' + esc(s.typed_name) + '</p><p style="margin:0 0 18px">' + (ST() ? 'has completed AMA Staff Onboarding, including Child Safety and Duty of Care,<br>and signed each module’s commitments.' : 'has completed the AMA ' + esc(TT()) + '<br>and signed each module’s commitments.') + '</p><p style="margin:0"><b>' + new Date(s.signed_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) + '</b> · Version ' + esc(s.version || '') + '</p>' + (ST() ? '<p class="note" style="margin:18px 0 0">Valid for 12 months. Yearly refresher due ' + new Date(new Date(s.signed_at).getTime() + 365 * 864e5).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }) + '</p>' : '') + '</div>';
    S.el.querySelector('.ob-back').onclick = home; S.el.querySelector('#obPrint').onclick = function () { window.print(); };
  }
  function team() {
    S.el.innerHTML = '<div class="ob-top"><button class="ob-back">← ' + esc(TT()) + '</button></div><div class="ob-card"><h3>Who has done it</h3><p class="note">Loading…</p></div>';
    S.el.querySelector('.ob-back').onclick = home;
    call({ op: 'team' }).then(function (j) {
      var n = mods().length, t = (j && j.team) || [];
      S.el.querySelector('.ob-card').innerHTML = '<h3>Who has done it</h3><p class="note">' + (ST() ? 'Every staff member signs Staff Onboarding once a year. ' : esc(TT()) + ' is for ' + esc(S.d.course.who || 'staff') + '. ') + t.filter(function (r) { return r.alerts > 0; }).length + ' of ' + t.length + ' have AMA OS alerts on.</p><table class="ob-team" style="width:100%;border-collapse:collapse"><tr><th>Staff member</th><th>Alerts</th><th>Status</th><th>Signed</th><th>Due again</th><th>Last activity</th></tr>' + t.map(function (r) { var now = Date.now(), due = r.due ? new Date(r.due).getTime() : 0, st = !r.signed ? (r.last ? 'In progress' : 'Not started') : now > due ? '<b style="color:#c0392b">Overdue</b>' : now > due - 30 * 864e5 ? '<b style="color:#7a5c00">Due soon</b>' : '<span style="color:#1b7a3d">✓ Current</span>'; return '<tr><td>' + esc(r.name) + '</td><td>' + (r.alerts > 0 ? '<span style="color:#1b7a3d">✓ On</span>' : '<span style="color:#c0392b">Off</span>') + '</td><td>' + st + '</td><td>' + (r.signed ? new Date(r.signed).toLocaleDateString('en-AU') : '') + '</td><td>' + (r.due ? new Date(r.due).toLocaleDateString('en-AU') : '') + '</td><td>' + (r.last ? new Date(r.last).toLocaleDateString('en-AU') : '') + '</td></tr>'; }).join('') + '</table>';
    });
  }
  // 14 Dec 2026: training paths. Every course this person can see, their progress in each, and for managers the whole team against
  // every course. Mark and Tate also see the paths still being written and switch a path on for staff.
  function paths() {
    stopSay(); S.view = 'paths'; S.el.innerHTML = '<p class="note">Loading training…</p>';
    call({ op: 'paths' }).then(function (j) {
      if (!j || !j.ok) { S.el.innerHTML = '<p class="msg err">' + esc((j && j.error) || 'Could not load training.') + '</p>'; return; }
      S.paths = j; var fd = function (x) { return new Date(x).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); };
      var h = '<div class="ob-hero"><img src="' + LOGO + '" alt=""><h2>Training</h2><p>Your courses at AMA. Each one has short lessons, a quick check in every lesson, a sign-off for each module and a certificate at the end.</p></div>';
      if (j.admin || window.AMA_RP) h += '<p class="note" style="margin:-6px 0 12px">' + (j.admin ? '<a href="#" id="obMatrix">Who has done what (the whole team)</a>' : '') + (window.AMA_RP ? (j.admin ? ' · ' : '') + '<a href="#" id="obRP">Practise a call (AI parent)</a>' : '') + '</p>'; // 18 Dec 2026: call practice for everyone
      h += '<div class="ob-mods">' + j.list.map(function (c, i) {
        var st = c.signed ? '<span class="ob-st" style="background:#e8f6ec;color:#1b7a3d">✓ Done ' + fd(c.signed) + '</span>' : c.done ? '<span class="ob-st" style="background:#fff6d6;color:#7a5c00">' + c.done + ' of ' + c.modules + '</span>' : '<span class="ob-st" style="background:var(--panel-2)">Start</span>';
        return '<button class="ob-mod" data-c="' + esc(c.id) + '" style="animation-delay:' + (i * 0.05) + 's;' + theme(i) + '"><span class="ob-ic" style="background:hsl(' + HUE[i % HUE.length] + ',62%,92%)">' + ICON[i % ICON.length] + '</span><span><b>' + esc(c.title) + '</b><small>' + esc(c.who) + ' · ' + c.modules + ' modules · about ' + c.mins + ' min' + (c.live ? '' : ' · <b>not on for staff yet</b>') + '</small></span>' + st + '</button>';
      }).join('') + '</div>';
      if (j.building) {
        var have = {}; j.list.forEach(function (c) { have[c.id] = c; });
        h += '<div class="ob-card" style="margin:16px 0 0"><h3>Training paths (preview for Mark and Tate)</h3><p class="note">Written from the AMA Playbook, one module at a time. A path appears above once every module is written. Switch one on and staff with access to Training see it.</p>' + j.building.map(function (p) {
          var d = p.modules.filter(function (m) { return m.st === 'done'; }).length, e = p.modules.filter(function (m) { return m.st === 'err'; }), c = have[p.id];
          return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)"><b style="min-width:220px">' + esc(p.title) + '</b><span class="note" style="margin:0">' + d + ' of ' + p.modules.length + ' modules written' + (e.length ? ' · ' + e.length + ' to retry' : '') + '</span>' + (c ? '<label style="margin-left:auto"><input type="checkbox" data-live="' + esc(p.id) + '"' + (c.live ? ' checked' : '') + '> On for staff</label>' : '') + '</div>';
        }).join('') + '</div>';
      }
      S.el.innerHTML = h; window.scrollTo(0, 0);
      S.el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { openCourse(b.getAttribute('data-c')); }; });
      S.el.querySelectorAll('[data-live]').forEach(function (b) { b.onchange = function () { var on = b.checked, keep = S.cid; S.cid = b.getAttribute('data-live'); call({ op: 'live', on: on }).then(function (x) { S.cid = keep; if (!x || !x.ok) { b.checked = !on; alert((x && x.error) || 'Not changed.'); } else paths(); }); }; });
      var mx = S.el.querySelector('#obMatrix'); if (mx) mx.onclick = function (e) { e.preventDefault(); matrix(); };
      var rp = S.el.querySelector('#obRP'); if (rp) rp.onclick = function (e) { e.preventDefault(); window.AMA_RP.open(S.el, paths); };
    });
  }
  function matrix() {
    S.el.innerHTML = '<div class="ob-top"><button class="ob-back">← Training</button></div><div class="ob-card"><h3>Who has done what</h3><p class="note">Loading…</p></div>';
    S.el.querySelector('.ob-back').onclick = paths;
    call({ op: 'matrix' }).then(function (j) {
      if (!j || !j.ok) { S.el.querySelector('.ob-card').innerHTML = '<p class="msg err">' + esc((j && j.error) || 'Could not load.') + '</p>'; return; }
      var cell = function (x, c) { if (x.signed) return '<span style="color:#1b7a3d">✓ ' + new Date(x.signed).toLocaleDateString('en-AU') + '</span>'; if (x.done) return '<span style="color:#7a5c00">' + Math.min(x.done, c.modules) + '/' + c.modules + '</span>'; return '<span style="opacity:.45">–</span>'; };
      S.el.querySelector('.ob-card').innerHTML = '<h3>Who has done what</h3><p class="note">Every active staff member against every course. ✓ signed (date), a number is modules done so far.</p><div style="overflow-x:auto"><table class="ob-team" style="width:100%;border-collapse:collapse"><tr><th>Staff member</th>' + j.courses.map(function (c) { return '<th>' + esc(c.title) + (c.live ? '' : ' <small>(preview)</small>') + '</th>'; }).join('') + '</tr>' + j.staff.map(function (s) { return '<tr><td>' + esc(s.name) + (s.role ? '<br><small class="note" style="margin:0">' + esc(s.role) + '</small>' : '') + '</td>' + j.courses.map(function (c) { return '<td>' + cell(s.c[c.id] || {}, c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    });
  }
  function openCourse(cid) {
    S.cid = cid; S.preview = false; S.el.innerHTML = '<p class="note">Loading…</p>';
    call({ op: 'get' }).then(function (j) {
      if (!j || !j.ok || !j.course) { S.el.innerHTML = '<p class="msg err">' + esc((j && j.error) || 'Could not load the course.') + '</p>'; return; }
      S.d = j; home();
    });
  }
  window.AMA_ONB = {
    open: function (el) {
      S.el = el; S.cid = 'staff';
      if (window.AMA_RP_NEXT && window.AMA_RP) { var nx = window.AMA_RP_NEXT; window.AMA_RP_NEXT = ''; window.AMA_RP.open(el, paths, nx); return; } // 14 Dec 2026: Practise this call, from a call script
      el.innerHTML = '<p class="note">Loading training…</p>';
      call({ op: 'paths' }).then(function (j) {
        // Only Staff Onboarding (the usual case for staff until a path is switched on): straight into it, as before.
        if (j && j.ok && (j.list.length > 1 || j.building)) { paths(); return; }
        S.paths = null; openCourse('staff');
      }, function () { openCourse('staff'); });
    }
  };
})();
