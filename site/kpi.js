/* Staff scorecards (14 Dec 2026, Mark: "You draft the targets"). Each person's week against the targets for their role, the last 4 weeks,
   what to do to hit each one and what they get. The targets are drafted from the last 13 weeks of real work; Mark edits them and the
   rewards here. Preview on Mark's and Tate's logins; staff see nothing until Mark switches it on. */
(function () {
  var V = { d: null, edit: false, role: '' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(b) { return window.AMAOS_API('amaos-dash', Object.assign({ act: 'kpi' }, b)); }
  function wk(d) { return new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }); }
  function card(c) {
    var p = c.of ? Math.round(100 * c.hit / c.of) : 0, col = p >= 100 ? '#0B6A35' : p >= 60 ? '#C98A00' : '#B3261E';
    var h = '<div class="kp-card"><div class="kp-top"><div><b>' + esc(c.name) + '</b><span class="kp-role">' + esc(c.role) + '</span></div><div class="kp-score" style="color:' + col + '">' + c.hit + ' of ' + c.of + '</div></div>';
    h += '<table class="kp-t"><tr><th>Measure</th><th>This week</th><th>Target</th><th>Last 4 weeks</th></tr>';
    c.rows.forEach(function (r) {
      var bar = Math.min(100, r.target ? Math.round(100 * r.now / r.target) : 100);
      h += '<tr><td>' + esc(r.m) + (r.hit ? '' : '<div class="kp-do">' + esc(r.do) + '</div>') + '</td><td><div class="kp-bar"><i style="width:' + bar + '%;background:' + (r.hit ? '#0B6A35' : '#C98A00') + '"></i></div>' + r.now + '</td><td>' + r.target + '</td><td class="kp-l">' + r.last.join(' · ') + '</td></tr>';
    });
    h += '</table>' + (c.reward ? '<p class="kp-rw"><b>What you get:</b> ' + esc(c.reward) + '</p>' : '') + '</div>';
    return h;
  }
  function editor(d) {
    var h = '<div class="kp-ed"><h3>Targets and rewards (drafted from the last 13 weeks)</h3><p class="note">Each target is the weekly number a strong team member in that role already reaches (the top quarter of the last 13 weeks). Change any number or reward, then Save. Rewards are suggestions for you to decide; nothing is paid from here.</p>';
    Object.keys(d.roles).forEach(function (role) {
      h += '<h4>' + esc(role) + '</h4><table class="kp-t"><tr><th>Measure</th><th>Weekly target</th><th>Based on</th></tr>';
      Object.keys(d.roles[role]).forEach(function (m) { var t = d.roles[role][m];
        h += '<tr><td>' + esc(m) + '</td><td><input type="number" min="0" max="500" class="kp-in" data-r="' + esc(role) + '" data-m="' + esc(m) + '" value="' + t.target + '"></td><td class="kp-l">' + esc(t.basis || '') + '</td></tr>'; });
      h += '</table><label class="kp-rwl">What they get<textarea class="kp-rwi" data-r="' + esc(role) + '" rows="2">' + esc(d.rewards[role] || '') + '</textarea></label>';
    });
    h += '<label class="kp-live"><input type="checkbox" id="kpLive"' + (d.live ? ' checked' : '') + '> Show scorecards to staff (leave off until you\'re happy)</label>';
    h += '<div class="kp-btns"><button class="btn" id="kpSave">Save</button><button class="btn ghost" id="kpRedraft">Draft again from the numbers</button><button class="btn ghost" id="kpCancel">Cancel</button></div></div>';
    return h;
  }
  function draw() {
    var el = $('tabKpi'); if (!el) return; var d = V.d;
    var h = '<h2 class="sec">Staff scorecards</h2><p class="note">Preview for Mark and Tate. Each person\'s week (Monday to now) against the targets for their role. Staff don\'t see this yet.</p>';
    if (!d) { el.innerHTML = h + '<p class="note">Loading…</p>'; return; }
    if (!d.ok) { el.innerHTML = h + '<p class="note">' + esc(d.error || 'Could not load.') + '</p>'; return; }
    h += '<div class="kp-bar2"><span>Week from ' + wk(d.week) + (d.by ? ' · targets saved by ' + esc(d.by) : ' · targets are drafts') + (d.live ? ' · <b>showing to staff</b>' : '') + '</span><button class="btn ghost" id="kpEdit">' + (V.edit ? 'Close targets' : 'Targets and rewards') + '</button></div>';
    if (V.edit) h += editor(d);
    var roles = []; d.cards.forEach(function (c) { if (roles.indexOf(c.role) < 0) roles.push(c.role); });
    h += '<div class="kp-f">' + ['', ...roles].map(function (r) { return '<button class="chip' + (V.role === r ? ' on' : '') + '" data-role="' + esc(r) + '">' + (r || 'Everyone') + '</button>'; }).join('') + '</div>';
    h += '<div class="kp-grid">' + d.cards.filter(function (c) { return !V.role || c.role === V.role; }).map(card).join('') + '</div>';
    el.innerHTML = h; bind(el);
  }
  function bind(el) {
    var e = $('kpEdit'); if (e) e.onclick = function () { V.edit = !V.edit; draw(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-role]'), function (b) { b.onclick = function () { V.role = b.getAttribute('data-role'); draw(); }; });
    var c = $('kpCancel'); if (c) c.onclick = function () { V.edit = false; draw(); };
    var r = $('kpRedraft'); if (r) r.onclick = function () { r.disabled = true; api({ op: 'draft' }).then(function (x) { if (x && x.ok) { V.d.roles = x.roles; draw(); } else r.disabled = false; }); };
    var s = $('kpSave'); if (s) s.onclick = function () {
      var roles = JSON.parse(JSON.stringify(V.d.roles)), rewards = Object.assign({}, V.d.rewards);
      Array.prototype.forEach.call(el.querySelectorAll('.kp-in'), function (i) { roles[i.getAttribute('data-r')][i.getAttribute('data-m')].target = Number(i.value) || 0; });
      Array.prototype.forEach.call(el.querySelectorAll('.kp-rwi'), function (i) { rewards[i.getAttribute('data-r')] = i.value.trim(); });
      s.disabled = true; s.textContent = 'Saving…';
      api({ op: 'save', roles: roles, rewards: rewards, live: $('kpLive').checked }).then(function (x) { if (x && x.ok) { V.edit = false; load(); } else { s.disabled = false; s.textContent = 'Save'; alert((x && x.error) || 'Not saved.'); } });
    };
  }
  function load() { api({ op: 'board' }).then(function (x) { V.d = x || { ok: false }; draw(); }, function (e) { V.d = { ok: false, error: String(e) }; draw(); }); }
  window.AMA_KPI_OPEN = function () { V.d = null; draw(); load(); };
  var st = document.createElement('style');
  st.textContent = '.kp-bar2{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0}.kp-f{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.kp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:12px}.kp-card{border:1px solid var(--line,#ddd);border-radius:12px;padding:12px;background:var(--card,#fff)}.kp-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.kp-role{display:block;font-size:12px;opacity:.7}.kp-score{font-weight:700;font-size:18px}.kp-t{width:100%;border-collapse:collapse;font-size:13px}.kp-t th{text-align:left;font-weight:600;opacity:.7;padding:4px 2px}.kp-t td{padding:5px 2px;border-top:1px solid var(--line,#eee);vertical-align:top}.kp-l{opacity:.7;font-size:12px}.kp-do{font-size:12px;opacity:.75;margin-top:2px}.kp-bar{height:5px;border-radius:3px;background:#eee;width:60px;margin-bottom:2px}.kp-bar i{display:block;height:100%;border-radius:3px}.kp-rw{font-size:13px;margin:8px 0 0}.kp-ed{border:1px solid var(--line,#ddd);border-radius:12px;padding:12px;margin:8px 0}.kp-in{width:70px}.kp-rwl{display:block;font-size:13px;margin:6px 0 10px}.kp-rwl textarea{width:100%;box-sizing:border-box}.kp-btns{display:flex;gap:8px;margin-top:8px}.kp-live{display:block;margin:8px 0}';
  document.head.appendChild(st);
})();
