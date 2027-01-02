/* 2 Jan 2027 (Tate): adding someone to a family that already trains. Their members come in from EFC with the rates they're on now (which must add up to
   what EFC takes), then staff cancel the old payment in EFC, and only when EFC says it's cancelled can this be sent (recsend.ts asks EFC again).
   Mark's and Tate's logins first (ON_FOR; the server has the same list, _shared/recexist.ts). Everyone else keeps the office message. */
(function () {
  var ON_FOR = ['mark', 'tate'], L = null, key = '', busy = false, err = '';
  function $(id) { return document.getElementById(id); }
  function who() { try { return String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) { return ''; } }
  function on() { return (ON_FOR.indexOf(who()) >= 0 || ON_FOR.indexOf('*') >= 0) && $('exist') && $('exist').value === 'Yes'; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function usd(n) { return '$' + Number(n).toFixed(2); }
  function day(d) { return new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  function now() { return $('ph').value.replace(/\D/g, '').slice(-9) + '|' + $('loc').value; }
  function rows() { return [].slice.call(document.querySelectorAll('#students .stu')); }
  function set(e, v) { if (!e || e.value === v) return; e.value = v; ['input', 'change'].forEach(function (n) { e.dispatchEvent(new Event(n, { bubbles: true })); }); }
  function same(a, b) { var f = function (x) { return String(x).trim().toLowerCase().split(/\s+/)[0]; }; return !!f(a) && f(a) === f(b); }
  function kidAt(i) { var r = rows()[i], n = r && r.querySelector('.snm') ? r.querySelector('.snm').value : ''; return on() && L ? L.kids.filter(function (k) { return same(k.name, n); })[0] || null : null; }
  function sum() { return L ? L.kids.reduce(function (a, k) { return a + (Number(k.week) || 0); }, 0) : 0; }
  function adds() { return !!L && L.kids.every(function (k) { return Number(k.week) >= 0 && k.week !== ''; }) && Math.abs(sum() - L.week) < 0.05; }
  // the page's pricing (rec-blocks-36) asks this for each member: no joining or uniform again, and the rate they're on while their membership stays the same
  window.amaNow = function (i, code) { var k = kidAt(i); if (!k) return null; if (k.tier && k.tier === code) return { rate: Number(k.week) > 0 ? Number(k.week) : null }; return { rate: Number(toOf(k, code)) > 0 ? Number(toOf(k, code)) : null, moved: true }; };
  // 2 Jan 2027 (Tate): someone changing membership keeps the prices from when they joined, never today's. What staff type wins
  function then(k, code) { return window.AMA_THEN ? window.AMA_THEN(k, code, L && L.rungs) : null; }
  function toOf(k, code) { if (k.to && k.to[code] !== undefined) return k.to[code]; var t = then(k, code); return t ? t.week : ''; }
  function why() {
    if (!on()) return ''; if (!L || key !== now()) return 'Find this family in EFC first (under Existing family).';
    if (!adds()) return 'What each member pays now must add up to ' + usd(L.week) + ' a week (under Existing family).';
    var out = L.kids.filter(function (k) { return !rows().some(function (r) { return same(r.querySelector('.snm').value, k.name); }); });
    if (out.length) return out.map(function (k) { return k.name; }).join(' and ') + ' trains now, so they need to be on this recommendation too.';
    var np = rows().filter(function (r, i) { var k = kidAt(i), m = r.querySelector('.mem').value; return k && m && m !== k.tier && !(Number(toOf(k, m)) > 0); });
    if (np.length) return 'Put in the new weekly price for ' + np.map(function (r) { return r.querySelector('.snm').value.trim(); }).join(' and ') + '. They keep the prices from when they joined, not today\u2019s.';
    if (!L.pays.length) return 'EFC shows no payment for this family, on or just cancelled. Find who pays first (under Existing family).';
    return L.clear ? '' : 'Cancel the old payment in EFC, then press "I\u2019ve cancelled it, check".'; }
  window.amaExistWhy = why;
  // 2 Jan 2027 (Tate): staff only, never on anything the family gets: in the existing family step and on the sent screen
  var DDR = '<div class="exDdr" style="border-radius:10px;padding:12px 14px;margin:10px 0;background:#9b1c1c;color:#fff;font-weight:700;font-size:16px">MUST COMPLETE DDR IN PERSON!</div>';
  function sentNote() { var s = $('step3'); if (!s) return; var n = s.querySelector('.exDdr'); if (!on()) { if (n) n.remove(); return; } if (!n) { var m = $('doneMsg'); (m || s).insertAdjacentHTML(m ? 'afterend' : 'beforeend', DDR); } }

  // changing how many are joining rebuilds the members, so what's typed is put back
  var keep = null;
  function read(r) { var v = function (c) { var e = r.querySelector(c); return e ? e.value : ''; }; return { name: v('.snm'), dob: v('.sdob'), age: v('.sage'), mem: v('.mem'), art: v('.art') }; }
  function write(list) { var n = 0; (function go() { var R = rows(); if (n++ < 20 && (R.length < 1 || !R[0].querySelector('.sdob'))) return setTimeout(go, 100);
    list.forEach(function (x, i) { var r = R[i]; if (!r) return; set(r.querySelector('.snm'), x.name); if (x.dob) set(r.querySelector('.sdob'), x.dob); else set(r.querySelector('.sage'), x.age || ''); if (x.mem) set(r.querySelector('.mem'), x.mem); if (x.art) set(r.querySelector('.art'), x.art); }); draw(); })(); }
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'cnt' && on() && L) { keep = rows().map(read); setTimeout(function () { write(keep); }, 150); } }, true);
  function fill() {
    var cur = rows().map(read).filter(function (x) { return x.name.trim() && !L.kids.some(function (k) { return same(k.name, x.name); }); });
    var list = L.kids.map(function (k) { return { name: k.name, dob: k.dob, mem: k.tier }; }).concat(cur), want = Math.max(list.length, L.kids.length + 1);
    if (L.kids.length > 4) return; $('cnt').value = String(Math.min(4, want)); $('cnt').dispatchEvent(new Event('change', { bubbles: true })); setTimeout(function () { write(list); }, 200); }

  function draw() {
    var w = $('existNameRow'); if (!w) return; var b = $('amaEx'); if (!b) { b = document.createElement('div'); b.id = 'amaEx'; b.style.cssText = 'margin-top:12px;font-size:14px;line-height:1.5'; w.parentNode.appendChild(b); }
    sentNote(); if (!on()) { b.innerHTML = ''; return; }
    var btn = function (id, t, main) { return '<button type="button" id="' + id + '" style="font:inherit;font-weight:600;padding:10px 16px;border-radius:10px;cursor:pointer;margin:4px 8px 4px 0;color:#16261b;border:1px solid ' + (main ? '#e0b800;background:#ffd200' : '#c9d3cc;background:#fff') + '"' + (busy ? ' disabled' : '') + '>' + t + '</button>'; };
    var box = function (c, t) { return '<div style="border-radius:10px;padding:10px 12px;margin:8px 0;' + (c === 'ok' ? 'background:#e8f5ec;color:#14532d' : c === 'no' ? 'background:#fdecea;color:#7f1d1d' : 'background:#fff7d6;color:#4a3b00') + '">' + t + '</div>'; };
    if (!L || key !== now()) { b.innerHTML = '<p style="margin:0 0 6px">This recommendation will replace what the family pays now, so everyone goes on it together.</p>' + btn('exFind', busy ? 'Looking in EFC\u2026' : 'Find them in EFC', 1) + (err ? box('no', esc(err)) : '<div style="font-size:13px;color:#55645b">Uses the mobile, the location and the member\u2019s name above.</div>'); }
    else {
      var every = { week: 'a week', twoWeeks: 'a fortnight', fourWeeks: 'every 4 weeks', month: 'a month', year: 'a year' };
      var h = '<b>Current members</b>' + L.kids.map(function (k) { return '<div>' + esc(k.name) + ' \u00b7 ' + (k.since ? (k.since > today() ? 'starts ' : 'started ') + esc(day(k.since).replace(/^\w+,? /, '')) : 'no start date in EFC') + '</div>'; }).join('') + '<div style="margin-top:10px"><b>New members joining</b></div><div id="exNew"></div><div style="margin-top:14px"></div><b>1. What they pay now</b>' + (L.pays.length ? L.pays.map(function (p) { return '<div>' + esc(p.label) + ': ' + usd(p.amount) + ' ' + every[p.freq] + ' (' + esc(p.who) + ')</div>'; }).join('') : '<div>No payment in EFC in the last 45 days.</div>');
      h += '<div style="margin:8px 0 2px;color:#55645b;font-size:13px">' + (L.kids.some(function (k) { return k.guess; }) ? 'EFC only has one total, so this split is a guess. Correct it: ' : 'Each member\u2019s share. Correct any that are wrong: ') + 'it must add up to ' + usd(L.week) + ' a week.</div>';
      h += L.kids.map(function (k, i) { return '<div style="display:flex;gap:10px;align-items:center;margin:6px 0"><label for="exW' + i + '" style="flex:1;font-weight:500;margin:0">' + esc(k.name) + (k.what ? '<span style="display:block;font-weight:400;font-size:12.5px;color:#55645b">' + esc(k.what) + '</span>' : '') + '</label><span>$</span><input id="exW' + i + '" class="exW" data-i="' + i + '" inputmode="decimal" value="' + esc(typeof k.week === 'number' ? k.week.toFixed(2) : k.week) + '" style="width:92px"><span>/wk</span></div>'; }).join('') + '<div id="exSum"></div>';
      if (L.kids.length > 4) h += box('no', 'This form takes up to 4 people and this family has ' + L.kids.length + '. Ask Tate before cancelling anything.');
      h += '<div style="margin-top:12px"><b>2. Cancel it in EFC</b></div>';
      if (!L.pays.length) h += box('no', 'EFC shows no payment for this family, on or just cancelled, so this can\u2019t be sent. The payment may be on another profile: type a current member\u2019s full name in the box above and find them again.');
      else if (L.clear) { h += box('ok', 'EFC says the old payment is cancelled.' + (L.until ? ' It runs to ' + esc(day(L.until)) + '.' : ''));
        var st = [L.next, L.until].filter(Boolean).sort().pop(), ld = $('amaLaterDate'), lc = $('amaLaterChk'); if (st && lc && ld) h += lc.checked && ld.value === st ? '<div>The new payment starts ' + esc(day(st)) + ', when the old one was next due.</div>' : '<div>Their next payment was due ' + esc(day(st)) + '.</div>' + btn('exStart', 'Start the new one then', 1);
        else if (!st) h += '<div>EFC doesn\u2019t show when they were next due. Check their last payment in EFC and pick the start day yourself, so no week is charged twice.</div>'; }
      else h += box('no', 'Still on in EFC. Work out the price below and agree it with the family first, then open ' + esc(L.pays.filter(function (p) { return p.on; }).map(function (p) { return p.who; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(' and ')) + ' in EFC and cancel the payment above. Don\u2019t cancel the membership or profile.') + L.pays.map(function (p, i) { return p.on && L.pays.findIndex(function (x) { return x.on && x.mid === p.mid; }) === i ? btn('exOpen' + i, p.url ? 'Open ' + esc(p.who) + ' in EFC' : 'Open EFC and copy \u201c' + esc(p.who) + '\u201d') : ''; }).join('') + btn('exChk', busy ? 'Asking EFC\u2026' : 'I\u2019ve cancelled it, check', 1);
      if (err) h += box('no', esc(err)); b.innerHTML = h; tot(); } b.insertAdjacentHTML('afterbegin', DDR); tags();
    var on1 = function (id, f) { if ($(id)) $(id).onclick = f; };
    on1('exFind', function () { look(true); }); on1('exChk', function () { look(false); });
    if (L) L.pays.forEach(function (p, i) { on1('exOpen' + i, function () { if (!p.url) try { navigator.clipboard.writeText(p.who).catch(function () {}); } catch (e) {} window.open(p.url || 'https://app.efcaquila.net', '_blank', 'noopener'); }); });
    on1('exStart', function () { var s = [L.next, L.until].filter(Boolean).sort().pop(); if (!$('amaLaterChk').checked) $('amaLaterChk').click(); setTimeout(function () { set($('amaLaterDate'), s); draw(); }, 60); });
    [].forEach.call(b.querySelectorAll('.exW'), function (x) { x.oninput = function () { var v = x.value.replace(/[^0-9.]/g, ''); L.kids[+x.dataset.i].week = v === '' || isNaN(+v) ? '' : +v; tot(); tags(); }; });
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  // who is new, kept in step with the names typed, and the same label on each person's box
  function tags() {
    var ok = on() && L && key === now(), fresh = [];
    rows().forEach(function (r, i) { var n = r.querySelector('.snm'), m = r.querySelector('.mem'), t = r.querySelector('.exTag'); if (!ok) { if (t) t.remove(); moveBox(r, null, m); return; }
      var k = kidAt(i), nm = n ? n.value.trim() : ''; if (!t) { t = document.createElement('div'); t.className = 'exTag'; t.style.cssText = 'display:inline-block;border-radius:8px;padding:3px 10px;margin:0 0 8px;font-size:13px;font-weight:600'; r.insertBefore(t, r.firstChild); }
      var tx = k ? 'Current member' + (k.since ? ', since ' + day(k.since).replace(/^\w+,? /, '') : '') + (Number(k.week) > 0 && m && m.value ? (m.value === k.tier ? ' \u00b7 stays on ' + usd(k.week) + ' a week' : ' \u00b7 pays ' + usd(k.week) + ' a week now, changing to ' + (Number(toOf(k, m.value)) > 0 ? usd(toOf(k, m.value)) + ' a week' : 'a price you need to add')) + ', no uniform or joining fee' : '') : 'New member'; if (t.textContent !== tx) t.textContent = tx; t.style.background = k ? '#e6ebe8' : '#ffd200'; t.style.color = '#16261b';
      moveBox(r, k, m);
      if (!k) fresh.push(esc(nm || 'Name not typed yet') + (m && m.value && typeof TIERS !== 'undefined' && TIERS[m.value] ? ' \u00b7 ' + esc(TIERS[m.value].name) : '')); });
    var o = $('exNew'); if (o) o.innerHTML = fresh.length ? fresh.map(function (x) { return '<div>' + x + '</div>'; }).join('') : '<div>Nobody new: this only changes what the family pays.</div>'; }
  // changing membership: the new weekly price, from the sheet they joined on, for staff to check
  function moveBox(r, k, m) { var o = r.querySelector('.exTo'), code = m && m.value; if (!k || !code || code === k.tier) { if (o) o.remove(); return; }
    var id = k.id + code; if (o && o.dataset.k === id) { var x = o.querySelector('input'); if (document.activeElement !== x) { x.value = show(toOf(k, code)); o.querySelector('small').textContent = hint(k, code); } return; }
    if (o) o.remove(); o = document.createElement('div'); o.className = 'exTo'; o.dataset.k = id; o.style.cssText = 'margin-top:10px';
    o.innerHTML = '<label style="font-weight:500">New ' + esc(TIERS[code].name) + ' price a week ($)</label><input inputmode="decimal" style="max-width:110px"><small style="display:block;color:#55645b"></small>'; r.appendChild(o);
    var i = o.querySelector('input'); i.value = show(toOf(k, code)); o.querySelector('small').textContent = hint(k, code);
    i.oninput = function () { var v = i.value.replace(/[^0-9.]/g, ''); k.to = k.to || {}; k.to[code] = v === '' || isNaN(+v) ? '' : +v; o.querySelector('small').textContent = hint(k, code); tags(); }; }
  function show(v) { return typeof v === 'number' ? v.toFixed(2) : v; }
  function hint(k, code) { if (k.to && k.to[code] !== undefined) return 'The price you typed.'; return window.AMA_THEN_SAY ? window.AMA_THEN_SAY(then(k, code)) : ''; }
  // another member's name typed: find the family again with it
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'existName' && (L || err)) { L = null; err = ''; draw(); } });
  document.addEventListener('input', function (e) { if (e.target && e.target.closest && e.target.closest('#students')) tags(); });
  function tot() { var o = $('exSum'); if (!o) return; var d = sum() - L.week; o.style.cssText = 'font-size:13px;font-weight:600;color:' + (adds() ? '#14532d' : '#9b1c1c'); o.textContent = adds() ? 'Adds up to ' + usd(L.week) + ' a week.' : 'Adds up to ' + usd(sum()) + ', ' + usd(Math.abs(d)) + (d > 0 ? ' too much.' : ' short.'); }
  function look(first) {
    if (busy) return; busy = true; err = ''; draw(); var k = now(), old = L && key === k ? L : null;
    window.AMAOS_API('amaos-dash', { act: 'recexist', phone: $('ph').value, school: $('loc').value, name: $('existName').value }).then(function (r) { busy = false; if (k !== now()) return draw();
      if (!r || !r.ok) { err = (r && r.error) || 'Could not check EFC. Try again.'; if (!old) L = null; else old.clear = false; return draw(); }
      if (old) { r.kids.forEach(function (x) { old.kids.forEach(function (y) { if (y.id === x.id) { x.week = y.week; x.guess = y.guess; x.to = y.to; } }); }); } // what staff corrected stays
      L = r; key = k; if (!first && !r.clear) err = 'EFC still shows it as on. It can take a minute after you cancel it.'; if (!$('existName').value.trim() && r.kids[0]) $('existName').value = r.kids[0].name; if (first) fill(); draw(); },
      function () { busy = false; err = 'Could not reach AMA OS. Try again.'; if (old) old.clear = false; draw(); }); }
  // 2 Jan 2027 (Tate): "Add family member" on the family page opens this already on Yes, with the family found in EFC. Read before the page's own prefill clears it
  var ask = null; try { ask = JSON.parse(localStorage.getItem('ama_rec_prefill') || 'null'); } catch (e) {} if (!ask || !ask.ex || !ask.phone || Date.now() - ask.ts > 18e5) ask = null;
  var tries = 0; function start() { if (!ask || tries++ > 60) return; var go = $('exist') && $('ph') && rows().length && rows()[0].querySelector('.sdob') && typeof window.AMAOS_API === 'function' && $('ph').value.replace(/\D/g, '').slice(-9) === String(ask.phone).replace(/\D/g, '').slice(-9);
    if (!go) return setTimeout(start, 250); set($('exist'), 'Yes'); if (!on()) return; set($('existName'), ask.ex); var c = $('exist').closest('.card'); if (c) c.scrollIntoView({ block: 'start' }); if ($('loc').value) look(true); }
  setTimeout(start, 250);
  // nothing is sent until it's all right (registered before the page's own steps, so nothing is logged either)
  document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('#agree'); if (!a || !on()) return; var w = why(); sentNote(); if (!w) return;
    e.stopImmediatePropagation(); e.preventDefault(); var o = $('err2'); if (o) { o.textContent = w; o.classList.remove('hide'); } }, true);
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'calc' && on()) [90, 950].forEach(function (n) { setTimeout(function () { var m = $('manual'); if (!on() || !m) return; m.classList.remove('hide');
    m.innerHTML = '<strong>Existing family.</strong> This replaces what they pay now' + (L ? ' (' + usd(L.week) + ' a week)' : '') + '. They get the joining form, then their own payment link for the new amount.'; }, n); }); });
  document.addEventListener('change', function (e) { var id = e.target && e.target.id; if (['exist', 'ph', 'loc', 'amaLaterChk', 'amaLaterDate'].indexOf(id) >= 0) { if (id !== 'amaLaterChk' && id !== 'amaLaterDate') err = ''; setTimeout(draw, 0); } else if (e.target && e.target.closest && e.target.closest('#students')) setTimeout(tags, 0); });
})();
