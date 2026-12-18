/* 12 Dec 2026 (Mark: "when i click on whina i cant see the details for her"): tap a student on a family's page to open their record.
   What the family page already knows shows at once; the full record (EFC, attendance, belt progress, holds, cancellations, every sheet
   row about them) comes from the hub's student card (kind 'stucard', managers only, read only), as on the hub's dashboard. */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function css() {
    if (document.getElementById('scCss')) return;
    var s = document.createElement('style'); s.id = 'scCss';
    s.textContent = '#famWrap .fv-kid[data-stuname]{cursor:pointer}#famWrap .fv-kid[data-stuname]:focus-visible{outline:2px solid var(--gold);outline-offset:2px}' +
      '.sc-wrap{position:fixed;inset:0;z-index:9000;background:rgba(10,14,12,.45);display:flex;justify-content:flex-end}' +
      '.sc-box{background:var(--bg);color:var(--ink);width:min(560px,100%);height:100%;overflow:auto;padding:18px 18px 40px;box-shadow:-8px 0 30px rgba(0,0,0,.18);font-size:14px;line-height:1.45}' +
      '.sc-top{display:flex;gap:8px;align-items:center;position:sticky;top:-18px;background:var(--bg);padding:6px 0 10px;margin-top:-6px;z-index:1}.sc-top h2{flex:1;margin:0;font-size:20px}' +
      '.sc-btn{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:6px 12px;cursor:pointer;font:inherit}' +
      '.sc-sub{color:var(--ink-3);font-size:13px;margin:0 0 10px}.sc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0 12px}' +
      '.sc-f{background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:8px 10px;min-width:0;overflow-wrap:anywhere}.sc-f b{display:block;color:var(--ink-3);font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}' +
      '.sc-h{margin:16px 0 6px;font-size:12px;color:var(--ink-3);text-transform:uppercase;letter-spacing:.06em;font-weight:700}' +
      '.sc-tl{border-left:2px solid var(--line);margin-left:6px;padding-left:12px}.sc-tl div{margin:0 0 7px}.sc-tl span{color:var(--ink-3);display:inline-block;min-width:96px}' +
      '.sc-box details{background:var(--panel);border:1px solid var(--line);border-radius:10px;margin:6px 0;padding:6px 10px}.sc-box summary{cursor:pointer;font-weight:600}' +
      '.sc-kv{width:100%;border-collapse:collapse;margin:6px 0 4px}.sc-kv td{border-top:1px solid var(--line);padding:4px 6px;vertical-align:top;overflow-wrap:anywhere}.sc-kv td:first-child{color:var(--ink-3);width:36%}' +
      '.sc-fam{display:flex;flex-wrap:wrap;gap:6px}.sc-fam button{background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:3px 10px;cursor:pointer;font:inherit;color:var(--ink)}';
    document.head.appendChild(s);
  }
  var cache = {}, ME = function () { return window.AMAOS_ME || {}; };
  function close() { var w = document.getElementById('scWrap'); if (w) w.remove(); }
  function open(name, school, have, fresh) {
    css(); close();
    var w = document.createElement('div'); w.id = 'scWrap'; w.className = 'sc-wrap';
    w.innerHTML = '<div class="sc-box" role="dialog" aria-label="' + esc(name) + '"><div class="sc-top"><h2>' + esc(name) + '</h2><button type="button" class="sc-btn" data-a="fresh">Refresh</button><button type="button" class="sc-btn" data-a="x">Close</button></div>' +
      (have && have.length ? '<div class="sc-grid">' + have.map(function (t) { return '<div class="sc-f"><b>' + esc(t[0]) + '</b>' + esc(t[1]) + '</div>'; }).join('') + '</div>' : '') +
      '<div id="scBody"><p class="sc-sub">Loading their full record…</p></div></div>';
    document.body.appendChild(w);
    w.addEventListener('click', function (e) { if (e.target === w) close(); var a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') close(); else if (a.dataset.a === 'fresh') open(name, school, have, true); else if (a.dataset.a === 'fam') open(a.dataset.n, school, null); });
    var k = name.toLowerCase(); w.__k = k;
    if (cache[k] && !fresh) { draw(cache[k]); return; }
    if (warming[k] && !fresh) return; // already on its way; drawn when it lands
    if (!window.AMAOS_HUBACT) { draw({ ok: false, error: 'Still starting. Try again in a moment.' }); return; }
    window.AMAOS_HUBACT({ kind: 'stucard', name: name, school: school || '', fresh: !!fresh }).then(function (j) {
      if (j && j.ok) cache[k] = j; if (document.getElementById('scWrap') === w) draw(j || { ok: false });
    }).catch(function () { draw({ ok: false, error: 'Could not load. Check your connection and try again.' }); });
  }
  function draw(j) {
    var b = document.getElementById('scBody'); if (!b) return;
    if (!j.ok) { b.innerHTML = '<p class="sc-sub">' + esc(/management only/i.test(j.error || '') ? 'The full record is for managers. What the family page knows is above.' : (j.error || 'Could not load this student.')) + '</p>'; return; }
    if (!j.found) { b.innerHTML = '<p class="sc-sub">Nothing else on file matches "' + esc(j.name) + '". They may be listed under a different spelling, or only in EFC.</p>'; return; }
    var f = j.facts || {}, c = f.contact || {}, h = '';
    h += '<p class="sc-sub">' + esc([f.school, f.Reference ? 'EFC ' + f.Reference : '', f.Age ? 'age ' + f.Age : '', j.at ? 'as at ' + j.at : ''].filter(Boolean).join(' · ')) + '</p>';
    var tiles = [['Status', f.Cancellation ? 'Cancelling: ' + f.Cancellation : (f.Hold ? 'Hold: ' + f.Hold : '')], ['Classes', f['EFC groups']], ['Usual classes', f['Usual classes']], ['Sessions a week', f['Sessions per week']],
      ['Classes last month', f['Classes last month']], ['Last attended', f['Last attended']], ['Belt', f.Belt ? f.Belt + (f['Next belt'] ? ' → ' + f['Next belt'] : '') + (f['Last graded'] ? ', graded ' + f['Last graded'] : '') : ''],
      ['Classes since belt', f['Classes since belt'] ? f['Classes since belt'] + (f['Classes needed'] ? ' of ' + f['Classes needed'] : '') : ''],
      ['Parent', c.Parent], ['Mobile', c.Mobile ? '<a href="tel:' + esc(String(c.Mobile).replace(/[^\d+]/g, '')) + '">' + esc(c.Mobile) + '</a>' : '', true],
      ['Email', c.Email ? '<a href="mailto:' + esc(c.Email) + '">' + esc(c.Email) + '</a>' : '', true], ['Suburb', c.Suburb]];
    h += '<div class="sc-grid">' + tiles.filter(function (t) { return t[1]; }).map(function (t) { return '<div class="sc-f"><b>' + esc(t[0]) + '</b>' + (t[2] ? t[1] : esc(t[1])) + '</div>'; }).join('') + '</div>';
    if (j.family && j.family.length) h += '<div class="sc-h">Family</div><div class="sc-fam">' + j.family.map(function (n) { return '<button type="button" data-a="fam" data-n="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
    if (j.timeline && j.timeline.length) h += '<div class="sc-h">Timeline</div><div class="sc-tl">' + j.timeline.map(function (t) { return '<div><span>' + esc(t.d) + '</span>' + esc(t.what) + '</div>'; }).join('') + '</div>';
    if (j.sections && j.sections.length) {
      h += '<div class="sc-h">Records</div>';
      j.sections.forEach(function (s) {
        h += '<details><summary>' + esc(s.tab) + ' (' + s.rows.length + ')</summary>' + s.rows.slice().reverse().map(function (kv) {
          return '<table class="sc-kv">' + kv.map(function (p) { var v = String(p[1]); return '<tr><td>' + esc(p[0]) + '</td><td>' + (/^https?:\/\//.test(v) ? '<a href="' + esc(v) + '" target="_blank" rel="noopener">Open</a>' : esc(v).replace(/\n/g, '<br>')) + '</td></tr>'; }).join('') + '</table>';
        }).join('') + '</details>';
      });
    }
    if (j.noMoney) h += '<p class="sc-sub">Money details are hidden.</p>';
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
