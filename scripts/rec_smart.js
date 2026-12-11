/* 11 Dec 2026 (Mark): smart recommendations. From what we know about the person (age, how important this is, how soon they want
   results, why they came in), each member's membership starts on Gold (3 classes a week) or Kickstarter (2 a week), or Unlimited for a
   very keen teen or adult. 1 Per Week stays available but sits last, marked not recommended, and needs a reason (added to the notes).
   Staff can always change the pick; once they do, the tool stops changing it. Prices, EFC links and promotions are untouched. */
(function () {
  // 11 Dec 2026 (Mark): open to every manager and owner (mgmt flag); preview was Mark's and Tate's logins first (Mark's rule for anything staff will see); add names here to switch it on for others
  var ON_FOR = ['mark', 'tate'];
  (window.__amaOsReady || Promise.resolve()).then(function () { var who = ''; try { who = String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
  if (ON_FOR.indexOf(who) < 0 && ON_FOR.indexOf('*') < 0 && !(function () { try { return !!(JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).mgmt; } catch (e) { return false; } })()) return;
  var CLASSES = { W: '1 class a week', K: '2 classes a week', G: '3 classes a week', P: '4 classes a week', U: 'unlimited classes' };
  var STRONG = /\b(confiden|bull|focus|disciplin|fitness|weight|anxi|self[ -]?defen|behavio|adhd|autis|social|respect|resilien|energy|health|stress|strong)\w*/i;
  var $ = function (id) { return document.getElementById(id); };
  var val = function (id) { var e = $(id); return e ? String(e.value || '').trim() : ''; };
  var touched = new WeakSet(), reasons = new WeakMap(), self = false;
  function pick(age) {
    var score = parseInt(val('score'), 10), tf = val('tf'), text = [val('why'), val('whynow'), val('g1')].join(' ');
    var why = [], pts = 0;
    if (!isNaN(score)) { if (score >= 7) { pts += 2; why.push('importance ' + score + '/10'); } else if (score <= 4) { pts -= 1; why.push('importance only ' + score + '/10'); } if (score >= 9) pts += 1; }
    if (/^(4|8) weeks$/.test(tf)) { pts += 1; why.push('wants results in ' + tf); }
    var m = text.match(STRONG); if (m) { pts += 1; why.push('goal: ' + m[0].toLowerCase()); }
    var a = parseInt(age, 10);
    if (!isNaN(a) && a >= 13 && score >= 9 && /^(4|8) weeks$/.test(tf)) return { code: 'U', why: why };
    if (isNaN(score) && !m && !tf) return { code: 'G', why: ['no fact finding yet, so Gold'] };
    if (!isNaN(a) && a < 5 && pts < 3) return { code: 'K', why: why.concat(['age ' + a]) };
    return { code: pts >= 2 ? 'G' : 'K', why: why };
  }
  window.__amaSmartPick = function (row) { return pick(((row.querySelector('.sage') || {}).value) || ''); }; // 11 Dec 2026: for the membership cards (rec_design.js)
  function hint(sel) {
    var h = sel.parentNode.querySelector('.amaSmart');
    if (!h) { h = document.createElement('div'); h.className = 'amaSmart'; h.style.cssText = 'font-size:12.5px;color:#00563A;margin-top:6px;line-height:1.45'; sel.parentNode.appendChild(h); }
    return h;
  }
  function reasonBox(sel) {
    var r = sel.parentNode.querySelector('.amaOneWk');
    if (!r) {
      r = document.createElement('div'); r.className = 'amaOneWk'; r.style.cssText = 'margin-top:8px';
      r.innerHTML = '<div style="font-size:12.5px;color:#b3261e;font-weight:600;margin-bottom:4px">1 Per Week is not recommended: students on one class a week progress slowly and are the most likely to stop. Why is it right for this family?</div><input class="amaOneWkWhy" placeholder="Reason (goes in the notes)" style="width:100%">';
      sel.parentNode.appendChild(r);
      r.querySelector('input').addEventListener('input', function (e) { reasons.set(sel, e.target.value.trim()); });
    }
    return r;
  }
  function dress(sel) {
    var w = [].filter.call(sel.options, function (o) { return o.value === 'W'; })[0];
    if (w) { if (sel.options[sel.options.length - 1] !== w) sel.appendChild(w); if (!/not recommended/.test(w.text)) w.text = w.text + ' (not recommended)'; }
    var g = [].filter.call(sel.options, function (o) { return o.value === 'G'; })[0], first = sel.options[1];
    if (g && first && first !== g) sel.insertBefore(g, first);
    if (g && !/recommended/i.test(g.text)) g.text = g.text + ' (recommended)';
  }
  function run() {
    document.querySelectorAll('.stu').forEach(function (row) {
      var sel = row.querySelector('select.mem'); if (!sel) return;
      dress(sel);
      var age = (row.querySelector('.sage') || {}).value || '', p = pick(age), h = hint(sel);
      if (!touched.has(sel) && sel.value !== p.code && [].some.call(sel.options, function (o) { return o.value === p.code; })) {
        sel.value = p.code; self = true; try { sel.dispatchEvent(new Event('change', { bubbles: true })); } finally { self = false; }
      }
      var c = sel.value, t = '';
      if (c && c !== 'W') t = '<b>' + CLASSES[c].replace(/^./, function (x) { return x.toUpperCase(); }) + '.</b> ';
      if (c === p.code) t += 'Suggested from the fact finding' + (p.why.length ? ' (' + p.why.join(', ') + ')' : '') + '.';
      else if (c && c !== 'W') t += 'The fact finding suggests ' + ({ G: 'Gold (3 a week)', K: 'Kickstarter (2 a week)', U: 'Unlimited', P: 'Gold +' })[p.code] + '.';
      if (c === 'K') t += ' Gold is only a few dollars more a week for a third class, and its uniform costs less today.';
      if (h.innerHTML !== t) h.innerHTML = t;
      var rb = sel.parentNode.querySelector('.amaOneWk');
      if (c === 'W') { var b2 = reasonBox(sel); if (b2.style.display) b2.style.display = ''; } else if (rb && rb.style.display !== 'none') rb.style.display = 'none';
    });
  }
  var q = 0; function soon() { clearTimeout(q); q = setTimeout(run, 120); }
  document.addEventListener('change', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('mem') && !self) touched.add(t); soon(); }, true);
  document.addEventListener('input', function (e) { var t = e.target; if (t && /^(why|whynow|g1|score|tf)$/.test(t.id || '') || (t && t.classList && t.classList.contains('sage'))) soon(); }, true);
  // 1 Per Week needs a reason; the reasons go into the notes before the numbers are worked out
  function guard(e) {
    var missing = false, add = [];
    document.querySelectorAll('.stu').forEach(function (row, i) {
      var sel = row.querySelector('select.mem'); if (!sel || sel.value !== 'W') return;
      var r = reasons.get(sel) || ''; if (r.length < 4) { missing = true; reasonBox(sel).querySelector('input').focus(); return; }
      add.push('1 Per Week for ' + (((row.querySelector('.snm') || {}).value || '').trim() || 'member ' + (i + 1)) + ': ' + r);
    });
    if (missing) { e.preventDefault(); e.stopImmediatePropagation(); var er = $('err1'); if (er) { er.textContent = 'Please give a reason for 1 Per Week, or choose Gold or Kickstarter.'; er.classList.remove('hide'); } return; }
    var n = $('notes'); if (n && add.length) { var cur = n.value.split('\n').filter(function (l) { return !/^1 Per Week for /.test(l); }); n.value = cur.concat(add).join('\n').trim(); n.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('#calc'); if (b) guard(e); }, true);
  var n = 0, iv = setInterval(function () { run(); if (++n > 40) clearInterval(iv); }, 500);
  new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
  }).catch(function () {});
})();
