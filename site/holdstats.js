/* Holds dashboard (17 Dec 2026, Tate: "a hold Mady logs but Sarah does counts as Sarah's; Sarah sees how many she does compared with
   Mady, and how many Mady starts and she finishes"). For Sarah, Mark and Tate. Each hold counts for the person who did it: "Done by"
   (picked on the hold form, or changed here), else whoever approved it, else whoever put it into EFC, else whoever logged it.
   Server: amaos-dash act hub kinds holdstats and holddoneby (_shared/holdstats.ts). */
(function () {
  var V = { d: null, p: 'm30', busy: false, err: '', show: 40 };
  var PEOPLE = ['Sarah', 'Mady', 'Bianca', 'Busra', 'Mark', 'Tate'];
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function nice(d) { var x = new Date(d + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }); }
  var PER = [['wk', 'This week'], ['mo', 'This month'], ['m30', 'Last 30 days'], ['m90', 'Last 3 months'], ['yr', 'This year']];
  function fromOf(p) { var d = new Date();
    if (p === 'wk') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }
    if (p === 'mo') return ymd(new Date(d.getFullYear(), d.getMonth(), 1));
    if (p === 'yr') return ymd(new Date(d.getFullYear(), 0, 1));
    d.setDate(d.getDate() - (p === 'm90' ? 90 : 30)); return ymd(d); }
  function call(b) { return window.AMAOS_HUBACT ? window.AMAOS_HUBACT(b) : Promise.reject(new Error('Not signed in')); }
  function css() { if ($('hsCss')) return; var s = document.createElement('style'); s.id = 'hsCss';
    s.textContent = '#tabHolds .hs-people{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;margin:12px 0}' +
      '#tabHolds .hs-p{border:1px solid var(--line,#e1e7e3);border-radius:14px;padding:12px 14px;background:var(--card,#fff)}#tabHolds .hs-p b{font-size:15px}' +
      '#tabHolds .hs-n{font-size:30px;font-weight:800;line-height:1.1;margin:4px 0}#tabHolds .hs-p small{display:block;color:var(--muted,#566a5e);line-height:1.5}' +
      '#tabHolds table{border-collapse:collapse;width:100%;font-size:13px}#tabHolds th,#tabHolds td{border-bottom:1px solid var(--line,#e1e7e3);padding:6px 8px;text-align:left;vertical-align:top}' +
      '#tabHolds th{color:var(--muted,#566a5e);font-weight:600}#tabHolds td.n,#tabHolds th.n{text-align:right}#tabHolds .hs-hand{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}' +
      '#tabHolds .hs-hand span{border:1px solid var(--line,#e1e7e3);border-radius:999px;padding:5px 12px;font-size:13px}#tabHolds select{font:inherit;padding:3px 6px;border-radius:8px}' +
      '#tabHolds .hs-how{color:var(--muted,#566a5e);font-size:12px}#tabHolds .hs-wrap{overflow-x:auto}';
    document.head.appendChild(s); }
  function draw() {
    var el = $('tabHolds'); if (!el) return; css(); var d = V.d;
    var h = '<h2 class="sec">Holds dashboard</h2><div class="chips">' + PER.map(function (p) { return '<button type="button" class="chip" data-hp="' + p[0] + '" aria-pressed="' + (V.p === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>';
    if (V.err) h += '<p class="msg err">' + esc(V.err) + '</p>';
    if (!d) { el.innerHTML = h + '<p class="note">Loading the holds\u2026</p>'; wire(el); return; }
    h += '<p class="tsum">' + d.total + ' hold' + (d.total === 1 ? '' : 's') + ' logged ' + esc(nice(d.from)) + ' to ' + esc(nice(d.to)) + '. ' + esc(d.rule) + '</p>';
    h += '<div class="hs-people">' + d.people.map(function (p) {
      return '<div class="hs-p"><b>' + esc(p.name) + '</b><div class="hs-n">' + p.done + '</div><small>holds done</small><small>' + p.started + ' logged' +
        (p.finishedFor ? ' \u00b7 finished ' + p.finishedFor + ' someone else logged' : '') + (p.handedOn ? ' \u00b7 ' + p.handedOn + ' finished by someone else' : '') + '</small>' +
        (p.approved || p.efc ? '<small>' + [p.approved ? p.approved + ' approved' : '', p.efc ? p.efc + ' put into EFC' : ''].filter(Boolean).join(' \u00b7 ') + '</small>' : '') + '</div>'; }).join('') + '</div>';
    h += '<h3>Logged by one person, done by another</h3>' + (d.handoffs.length ? '<div class="hs-hand">' + d.handoffs.map(function (x) { return '<span>' + esc(x.started) + ' logged, <b>' + esc(x.finished) + '</b> did it: <b>' + x.n + '</b></span>'; }).join('') + '</div>' : '<p class="note">None in this period.</p>');
    h += '<h3>Each person</h3><div class="hs-wrap"><table><tr><th>Person</th><th class="n">Holds done</th><th class="n">Logged</th><th class="n">Done for someone else</th><th class="n">Logged, done by someone else</th><th class="n">Approved</th><th class="n">Put into EFC</th></tr>' +
      d.people.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td class="n"><b>' + p.done + '</b></td><td class="n">' + p.started + '</td><td class="n">' + p.finishedFor + '</td><td class="n">' + p.handedOn + '</td><td class="n">' + p.approved + '</td><td class="n">' + p.efc + '</td></tr>'; }).join('') + '</table></div>';
    h += '<h3>The holds</h3><p class="tsum">Change \u201cDone by\u201d when someone else dealt with the family. Leave it blank to go by the rule above.</p><div class="hs-wrap"><table><tr><th>Logged</th><th>Hold</th><th>Logged by</th><th>Approved</th><th>Into EFC</th><th>Done by</th><th>Counts for</th></tr>' +
      d.items.slice(0, V.show).map(function (x) {
        return '<tr><td>' + esc(nice(x.day)) + '</td><td>' + esc(x.id) + ' ' + esc(x.holder) + '<div class="hs-how">' + esc([x.school, x.status].filter(Boolean).join(' \u00b7 ')) + '</div></td><td>' + esc(x.taken || '\u2014') + '</td><td>' + esc(x.approved || '\u2014') + '</td><td>' + esc(x.efc || '\u2014') + '</td>' +
          '<td><select data-hd="' + esc(x.id) + '"><option value="">\u2014</option>' + PEOPLE.concat(x.doneBy && PEOPLE.indexOf(x.doneBy) < 0 ? [x.doneBy] : []).map(function (n) { return '<option' + (x.doneBy === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></td>' +
          '<td><b>' + esc(x.by || '\u2014') + '</b><div class="hs-how">' + esc(x.how) + '</div></td></tr>'; }).join('') + '</table></div>' +
      (d.items.length > V.show ? '<p><button type="button" class="chip" id="hsMore">Show all ' + d.items.length + '</button></p>' : '');
    el.innerHTML = h; wire(el);
  }
  function wire(el) {
    Array.prototype.forEach.call(el.querySelectorAll('[data-hp]'), function (b) { b.onclick = function () { V.p = b.dataset.hp; V.d = null; V.show = 40; draw(); load(); }; });
    var m = $('hsMore'); if (m) m.onclick = function () { V.show = 9999; draw(); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-hd]'), function (sel) { sel.onchange = function () { sel.disabled = true;
      call({ kind: 'holddoneby', id: sel.dataset.hd, who: sel.value }).then(function (r) { if (!r || !r.ok) { V.err = (r && r.error) || 'Could not save that.'; draw(); return; } V.err = ''; load(); }, function (e) { V.err = String((e && e.message) || e); draw(); }); }; });
  }
  function load() { if (V.busy) return; V.busy = true; var p = V.p;
    call({ kind: 'holdstats', from: fromOf(p) }).then(function (r) { V.busy = false; if (p !== V.p) return load(); if (!r || !r.ok) { V.err = (r && r.error) || 'Could not load the holds.'; draw(); return; } V.err = ''; V.d = r; draw(); },
      function (e) { V.busy = false; V.err = String((e && e.message) || e); draw(); }); }
  window.AMA_HOLDS_OPEN = function () { V.d = null; V.err = ''; draw(); load(); };
})();
