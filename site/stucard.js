/* 12 Dec 2026 (Mark: "when i click on whina i cant see the details for her"): tap a student on a family's page to open their record.
   What the family page already knows shows at once; the full record (EFC, attendance, belt progress, holds, cancellations, every sheet
   row about them) comes from the hub's student card (kind 'stucard', managers only, read only), as on the hub's dashboard. */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function css() {
    if (document.getElementById('scCss')) return;
    var s = document.createElement('style'); s.id = 'scCss';
    // 27 Dec 2026 (Tate: "ugly"): one calm record: name and belt up top, a progress bar to the next belt, plain rows (no boxes, no capitals), contact buttons
    s.textContent = '#famWrap .fv-kid[data-stuname]{cursor:pointer}#famWrap .fv-kid[data-stuname]:focus-visible{outline:2px solid var(--gold);outline-offset:2px}' +
      '.sc-wrap{position:fixed;inset:0;z-index:9000;background:rgba(10,14,12,.4);display:flex;justify-content:flex-end}' +
      '.sc-box{background:var(--bg);color:var(--ink);width:min(520px,100%);height:100%;overflow:auto;padding:0 24px 40px;box-shadow:-8px 0 30px rgba(0,0,0,.16);font-size:14px;line-height:1.5}' +
      '.sc-top{display:flex;gap:4px;align-items:center;position:sticky;top:0;background:var(--bg);padding:16px 0 8px;z-index:1}.sc-top .sp{flex:1}' +
      '.sc-ib{width:36px;height:36px;border:0;border-radius:8px;background:none;color:var(--ink-3);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.sc-ib:hover{background:var(--panel-2);color:var(--ink)}.sc-ib svg{width:18px;height:18px}' +
      '.sc-ib.spin svg{animation:scspin 1s linear infinite}@keyframes scspin{to{transform:rotate(360deg)}}' +
      '.sc-id{display:flex;gap:14px;align-items:center;margin:4px 0 20px}.sc-av{width:52px;height:52px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:600;color:#fff;background:var(--belt,#8a8f8c)}' +
      '.sc-id h2{margin:0;font-size:22px;font-weight:600;line-height:1.2}.sc-id p{margin:2px 0 0;color:var(--ink-3);font-size:13px}' +
      '.sc-belt{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:0 0 20px;background:var(--panel)}' +
      '.sc-belt .r{display:flex;align-items:center;gap:8px;font-weight:600}.sc-belt .sw{width:22px;height:8px;border-radius:2px;background:var(--c);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.sc-belt .ar{color:var(--ink-3);font-weight:400}' +
      '.sc-bar{height:6px;border-radius:3px;background:var(--panel-2);margin:12px 0 6px;overflow:hidden}.sc-bar i{display:block;height:100%;border-radius:3px;background:var(--gold,#1B7A3D)}' +
      '.sc-belt .m{color:var(--ink-3);font-size:13px;font-variant-numeric:tabular-nums}.sc-belt .m b{color:var(--ink);font-weight:600}' +
      '.sc-acts{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px}.sc-act{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:8px;padding:7px 12px;color:var(--ink);text-decoration:none;font-size:13px;background:var(--panel);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sc-act:hover{background:var(--panel-2)}.sc-act svg{width:16px;height:16px;flex:none;color:var(--ink-3)}' +
      '.sc-h{margin:24px 0 4px;font-size:13px;color:var(--ink-3);font-weight:500}' +
      '.sc-dl{margin:0}.sc-dl div{display:grid;grid-template-columns:140px 1fr;gap:12px;padding:9px 0;border-top:1px solid var(--line)}.sc-dl div:first-child{border-top:0}.sc-dl dt{color:var(--ink-3)}.sc-dl dd{margin:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}' +
      '.sc-sub{color:var(--ink-3);font-size:13px;margin:8px 0}.sc-load{color:var(--ink-3);font-size:13px;margin:16px 0}' +
      '.sc-tl{margin:4px 0 0}.sc-tl div{display:grid;grid-template-columns:100px 1fr;gap:12px;padding:6px 0}.sc-tl span{color:var(--ink-3);font-variant-numeric:tabular-nums}' +
      '.sc-box details{border-top:1px solid var(--line);padding:10px 0}.sc-box details:last-of-type{border-bottom:1px solid var(--line)}.sc-box summary{cursor:pointer;font-weight:500}.sc-box summary span{color:var(--ink-3);font-weight:400}' +
      '.sc-kv{width:100%;border-collapse:collapse;margin:8px 0 4px;font-size:13px}.sc-kv td{border-top:1px solid var(--line);padding:5px 6px;vertical-align:top;overflow-wrap:anywhere}.sc-kv td:first-child{color:var(--ink-3);width:38%}' +
      '.sc-fam{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.sc-fam button{background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:4px 12px;cursor:pointer;font:inherit;font-size:13px;color:var(--ink)}.sc-fam button:hover{background:var(--panel-2)}' +
      '@media (max-width:520px){.sc-box{padding:0 16px 32px}.sc-dl div{grid-template-columns:120px 1fr}}';
    document.head.appendChild(s);
  }
  var IC = { x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    re: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/></svg>',
    ph: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    ml: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    us: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>' };
  function beltC(b) { b = String(b || '').toLowerCase(); var C = [['black', '#111'], ['brown', '#7a4a21'], ['red', '#c0392b'], ['purple', '#7d3cff'], ['blue', '#2563eb'], ['green', '#1B7A3D'], ['orange', '#f08a24'], ['yellow', '#f5c400'], ['grey', '#8a8f8c'], ['gray', '#8a8f8c'], ['white', '#e8e8e4']];
    for (var i = 0; i < C.length; i++) if (b.indexOf(C[i][0]) > -1) return C[i][1]; return '#8a8f8c'; }
  function initials(n) { return String(n || '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function dl(rows) { rows = rows.filter(function (r) { return r[1]; }); return rows.length ? '<dl class="sc-dl">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' : ''; }
  function hv(have, k) { var x = (have || []).filter(function (t) { return t[0] === k; })[0]; return x ? x[1] : ''; }
  var cache = {}, ME = function () { return window.AMAOS_ME || {}; };
  function close() { var w = document.getElementById('scWrap'); if (w) w.remove(); }
  function open(name, school, have, fresh) {
    css(); close();
    var w = document.createElement('div'); w.id = 'scWrap'; w.className = 'sc-wrap';
    w.__have = have || []; w.__name = name;
    w.innerHTML = '<div class="sc-box" role="dialog" aria-label="' + esc(name) + '"><div class="sc-top"><span class="sp"></span><button type="button" class="sc-ib' + (fresh ? ' spin' : '') + '" data-a="fresh" title="Refresh" aria-label="Refresh">' + IC.re + '</button><button type="button" class="sc-ib" data-a="x" title="Close (Esc)" aria-label="Close">' + IC.x + '</button></div>' +
      '<div id="scBody"></div></div>';
    document.body.appendChild(w);
    w.addEventListener('click', function (e) { if (e.target === w) close(); var a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') close(); else if (a.dataset.a === 'fresh') open(name, school, have, true); else if (a.dataset.a === 'fam') open(a.dataset.n, school, null); });
    var k = name.toLowerCase(); w.__k = k;
    draw(null);
    if (cache[k] && !fresh) { draw(cache[k]); return; }
    if (warming[k] && !fresh) return; // already on its way; drawn when it lands
    if (!window.AMAOS_HUBACT) { draw({ ok: false, error: 'Still starting. Try again in a moment.' }); return; }
    window.AMAOS_HUBACT({ kind: 'stucard', name: name, school: school || '', fresh: !!fresh }).then(function (j) {
      if (j && j.ok) cache[k] = j; if (document.getElementById('scWrap') === w) draw(j || { ok: false });
    }).catch(function () { draw({ ok: false, error: 'Could not load. Check your connection and try again.' }); });
  }
  // j null = still loading: what the family page already knows. Then the full record, merged with it (each fact once).
  function draw(j) {
    var b = document.getElementById('scBody'), w = document.getElementById('scWrap'); if (!b || !w) return;
    var sp = w.querySelector('[data-a="fresh"]'); if (sp && j) sp.classList.remove('spin');
    var have = w.__have, full = j && j.ok && j.found, f = full ? (j.facts || {}) : {}, c = f.contact || {};
    var prog = hv(have, 'Programme'), belt = f.Belt || String(prog).split(' · ')[0], next = f['Next belt'] || '';
    var subl = [prog || belt, (f.Age || hv(have, 'Age')) ? 'age ' + (f.Age || hv(have, 'Age')) : '', f.school || ''].filter(Boolean).join(' · ');
    var h = '<div class="sc-id"><div class="sc-av" style="--belt:' + beltC(belt) + '">' + esc(initials(w.__name)) + '</div><div><h2>' + esc(w.__name) + '</h2>' + (subl ? '<p>' + esc(subl) + '</p>' : '') + '</div></div>';
    if (full && belt) {
      var since = Number(f['Classes since belt']) || 0, need = Number(f['Classes needed']) || 0, pct = need ? Math.min(100, Math.round(since / need * 100)) : 0;
      h += '<div class="sc-belt"><div class="r"><span class="sw" style="--c:' + beltC(belt) + '"></span>' + esc(belt) + (next ? '<span class="ar">to</span><span class="sw" style="--c:' + beltC(next) + '"></span>' + esc(next) : '') + '</div>' +
        (need ? (since >= need * 2 ? '<div class="m" style="margin-top:8px">' : '<div class="sc-bar"><i style="width:' + pct + '%"></i></div><div class="m">') + (need && since >= need * 2 ? '<b>EFC may be missing a grading</b> · ' + since + ' classes since the last belt in EFC. If they\u2019ve graded since, update their belt in EFC.' : since >= need ? '<b>Ready for grading</b> · ' + since + ' classes since their last belt, ' + need + ' needed' : '<b>' + since + ' of ' + need + '</b> classes towards ' + esc(next || 'the next belt')) + '</div>'
          : since ? '<div class="m" style="margin-top:6px">' + since + ' classes since their last belt</div>' : '') +
        (f['Last graded'] ? '<div class="m">Last graded ' + esc(f['Last graded']) + '</div>' : '') + '</div>';
    }
    if (full && (c.Parent || c.Mobile || c.Email)) h += '<div class="sc-acts">' + (c.Parent ? '<span class="sc-act">' + IC.us + esc(c.Parent) + '</span>' : '') +
      (c.Mobile ? '<a class="sc-act" href="tel:' + esc(String(c.Mobile).replace(/[^\d+]/g, '')) + '">' + IC.ph + esc(c.Mobile) + '</a>' : '') +
      (c.Email ? '<a class="sc-act" href="mailto:' + esc(c.Email) + '">' + IC.ml + esc(String(c.Email).toLowerCase()) + '</a>' : '') + '</div>';
    var status = f.Cancellation ? 'Cancelling: ' + f.Cancellation : (f.Hold ? 'On hold: ' + f.Hold : '');
    h += dl([['Status', status], ['Usual classes', f['Usual classes'] || hv(have, 'Classes')], ['Sessions a week', f['Sessions per week']], ['Last class', f['Last attended'] || hv(have, 'Last class')],
      ['Classes last month', f['Classes last month']], ['Package', hv(have, 'Package')], ['Next payment', hv(have, 'Next payment')], ['Joined', hv(have, 'Joined')],
      ['EFC groups', f['EFC groups']], ['EFC reference', f.Reference], ['Suburb', c.Suburb]]);
    if (!j) h += '<p class="sc-load">Loading their full record…</p>';
    else if (!j.ok) h += '<p class="sc-sub">' + esc(/management only/i.test(j.error || '') ? 'The full record is for managers.' : (j.error || 'Could not load this student.')) + '</p>';
    else if (!j.found) h += '<p class="sc-sub">Nothing else on file matches "' + esc(j.name) + '". They may be under a different spelling, or only in EFC.</p>';
    if (full) {
      if (j.family && j.family.length) h += '<div class="sc-h">Family</div><div class="sc-fam">' + j.family.map(function (n) { return '<button type="button" data-a="fam" data-n="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
      if (j.timeline && j.timeline.length) h += '<div class="sc-h">Timeline</div><div class="sc-tl">' + j.timeline.map(function (t) { return '<div><span>' + esc(t.d) + '</span>' + esc(t.what) + '</div>'; }).join('') + '</div>';
      if (j.sections && j.sections.length) {
        h += '<div class="sc-h">Records</div>';
        j.sections.forEach(function (s) {
          h += '<details><summary>' + esc(s.tab) + ' <span>' + s.rows.length + '</span></summary>' + s.rows.slice().reverse().map(function (kv) {
            return '<table class="sc-kv">' + kv.map(function (p) { var v = String(p[1]); return '<tr><td>' + esc(p[0]) + '</td><td>' + (/^https?:\/\//.test(v) ? '<a href="' + esc(v) + '" target="_blank" rel="noopener">Open</a>' : esc(v).replace(/\n/g, '<br>')) + '</td></tr>'; }).join('') + '</table>';
          }).join('') + '</details>';
        });
      }
      if (j.noMoney) h += '<p class="sc-sub">Money details are hidden.</p>';
      if (j.at) h += '<p class="sc-sub" style="margin-top:20px">As at ' + esc(j.at) + '</p>';
    }
    b.innerHTML = h;
  }
  document.addEventListener('click', function (e) {
    var k = e.target && e.target.closest ? e.target.closest('#famWrap .fv-kid[data-stuname]') : null; if (!k || e.target.closest('a,button')) return;
    e.preventDefault();
    var have = []; try { have = JSON.parse(k.getAttribute('data-stuhave') || '[]'); } catch (x) {}
    open(k.getAttribute('data-stuname'), k.getAttribute('data-stuschool') || '', have);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('#famWrap .fv-kid[data-stuname]')) { e.preventDefault(); e.target.click(); }
  });
  // 12 Dec 2026 (Mark: "took 7-10 seconds"): each student's record is fetched in the background as soon as their family page opens
  // (and kept for this visit), so tapping the card shows it at once.
  var warming = {};
  function warm(name, school) {
    var k = name.toLowerCase(); if (cache[k] || warming[k] || !window.AMAOS_HUBACT) return;
    warming[k] = window.AMAOS_HUBACT({ kind: 'stucard', name: name, school: school || '' }).then(function (j) {
      if (j && j.ok) { cache[k] = j; var w = document.getElementById('scWrap'); if (w && w.__k === k) draw(j); } else if (j && /management only/i.test(j.error || '')) cache[k] = j;
    }).catch(function () {}).then(function () { delete warming[k]; });
  }
  setInterval(function () { Array.prototype.forEach.call(document.querySelectorAll('#famWrap .fv-kid[data-stuname]:not([data-warm])'), function (k) { k.setAttribute('data-warm', '1'); warm(k.getAttribute('data-stuname'), k.getAttribute('data-stuschool')); }); }, 800);
  window.AMA_STUCARD = function (n, s) { open(n, s || '', null); };
})();
