/* 2 Jan 2027 (Tate): the membership change form for a family already in EFC. Everyone comes in with what they pay now (which must add up to EFC), staff pick
   who changes, the price comes from the sheet they joined on (oldrates.js), the old payment is cancelled in EFC, and only then can it be sent: the server
   asks EFC again (mcflow.ts, mcplan.ts). Mark's and Tate's logins first (MC_DDR_FOR in index.html); everyone else keeps the form that was there.
   x: { box, pre, esc, hubAct, api, ddr, done } */
window.AMAOS_MCFAM = function (x) {
  var box = x.box, pre = x.pre || {}, esc = x.esc, T = { W: '1 class a week', K: 'Kickstarter', G: 'Gold', P: 'Gold +', U: 'Unlimited' }, F = null, L = null, K = [], busy = false, err = '', seq = 0;
  var D = { start: '', bill: 'a week', why: '' }, EV = { week: 'a week', twoWeeks: 'a fortnight', fourWeeks: 'every 4 weeks', month: 'a month', year: 'a year' };
  var $ = function (id) { return box.querySelector('#' + id); }, all = function (q) { return Array.prototype.slice.call(box.querySelectorAll(q)); };
  var usd = function (n) { return '$' + Number(n).toFixed(2); }, num = function (v) { v = String(v).replace(/[^0-9.]/g, ''); return v === '' || isNaN(+v) ? '' : +v; }, show = function (v) { return typeof v === 'number' ? v.toFixed(2) : v; };
  var day = function (d) { return new Date(d + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
  var today = function () { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  var msg = function (c, t) { return '<p class="msg ' + c + '" style="margin:8px 0">' + t + '</p>'; };
  box.innerHTML = '<div class="box hf">' + x.ddr + '<div class="hf-step"><h3><span>1</span>Find the family in EFC</h3><input id="mfFind" type="search" autocomplete="off" placeholder="Student or parent name, mobile, or paste the EFC profile link"><p class="tsum" id="mfMsg" style="margin:6px 0 0"></p><div id="mfRes"></div></div><div id="mfBody"></div>' +
    '<div class="hf-foot"><div id="mfPrev" class="hf-terms">Find the family first.</div><button type="button" class="btn" id="mfGo">Show the text</button> <button type="button" class="chip" id="mfX">Close</button><p class="msg" id="mfErr"></p></div></div>';
  $('mfX').onclick = function () { seq++; box.innerHTML = ''; };

  var find = function (q, auto) { var my = ++seq, m = $('mfMsg'); if (q.length < 3) { $('mfRes').innerHTML = ''; m.textContent = ''; return; } m.textContent = 'Looking in EFC…';
    x.hubAct({ kind: 'holdefc', q: q }).then(function (r) { if (my !== seq) return; if (!r || !r.ok) { m.textContent = (r && r.error) || 'Could not look in EFC. Try again.'; return; }
      var it = r.items || []; m.textContent = it.length ? 'Tap the family.' : 'No one in EFC matches. Check the spelling.'; if (auto && it.length === 1) return use(it[0]);
      $('mfRes').innerHTML = it.map(function (f, i) { return '<button type="button" class="hf-r" data-r="' + i + '"><b>' + esc((f.first + ' ' + f.last).trim() || '(no parent name)') + '</b> <span class="tsum">' + esc(f.school) + ' · ' + esc(f.mobile || 'no mobile') + '</span><br>' + esc(f.students.map(function (k) { return k.name; }).join(', ')) + '</button>'; }).join('');
      all('[data-r]').forEach(function (b) { b.onclick = function () { use(it[+b.dataset.r]); }; }); }); };
  function use(f) { F = { first: f.first, holder: (f.first + ' ' + f.last).trim(), mobile: f.mobile, email: f.email, school: f.school, name: ((f.students.filter(function (k) { return k.picked; })[0] || f.students[0] || {}).name) || '' }; L = null; K = []; D.start = ''; err = ''; $('mfRes').innerHTML = ''; $('mfMsg').textContent = ''; look(true); }
  function look(first) { if (busy) return; busy = true; err = ''; draw(); var fam = F;
    x.api('amaos-dash', { act: 'recexist', phone: F.mobile, school: F.school, name: F.name }).then(function (r) { busy = false; if (fam !== F) return;
      if (!r || !r.ok) { err = (r && r.error) || 'Could not check EFC. Try again.'; if (L) L.clear = false; return draw(); }
      K = r.kids.map(function (k) { var o = K.filter(function (y) { return y.id === k.id; })[0]; return o || { id: k.id, name: k.name, since: k.since, what: k.what, guess: k.guess, tier: k.tier, week: k.week, next: '', to: '', typed: false }; });
      L = r; if (!D.start) D.start = [r.next, r.until, today()].filter(Boolean).sort().pop(); if (!first && !r.clear) err = 'EFC still shows it as on. It can take a minute after you cancel it.'; draw();
    }, function () { busy = false; if (L) L.clear = false; err = 'Could not reach AMA OS. Try again.'; draw(); }); }

  // the new price: theirs from the sheet they joined on, until staff type one
  function price(k) { if (!k.next || k.typed) return; var t = k.next === 'O' ? null : window.AMA_THEN ? window.AMA_THEN(k, k.next, L.rungs) : null; k.to = t ? t.week : ''; k.then = t; }
  function hint(k) { return k.typed ? 'The price you typed.' : /bbc|black belt/i.test(k.what || '') ? 'They pay for Black Belt Club too, so type the new total.' : window.AMA_THEN_SAY ? window.AMA_THEN_SAY(k.then) : ''; }
  var was = function () { return K.reduce(function (a, k) { return a + (Number(k.week) || 0); }, 0); }, adds = function () { return Math.abs(was() - L.week) < 0.05 && K.every(function (k) { return k.week !== ''; }); };
  function totals() { if (!$('mfSum')) return; var d = was() - L.week, w = K.reduce(function (a, k) { return a + (Number(k.next ? k.to : k.week) || 0); }, 0), missing = K.some(function (k) { return k.next && !(Number(k.to) > 0); });
    $('mfSum').className = 'msg ' + (adds() ? 'ok' : 'err'); $('mfSum').textContent = adds() ? 'Adds up to ' + usd(L.week) + ' a week, the same as EFC.' : 'Adds up to ' + usd(was()) + ', ' + usd(Math.abs(d)) + (d > 0 ? ' too much.' : ' short.');
    $('mfNew').innerHTML = !K.some(function (k) { return k.next; }) ? 'Pick a new membership above.' : missing ? 'Add the new price above.' : '<b>New family payment: ' + usd(w) + ' a week</b>' + (D.bill === 'a fortnight' ? ', taken as ' + usd(w * 2) + ' a fortnight' : '') + '. They pay ' + usd(L.week) + ' now.';
    K.forEach(function (k, i) { var h = $('mfH' + i), p = $('mfT' + i); if (h) h.textContent = hint(k); if (p && document.activeElement !== p) p.value = show(k.to); }); }
  function sel(id, v, opts) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; }
  var opts = function () { return Object.keys(T).filter(function (k) { return k !== 'P' || F.school === 'Auburn'; }).map(function (k) { return [k, T[k]]; }); }; // Gold + is Auburn's only

  function draw() { var b = $('mfBody'); if (!b) return; stale();
    if (!F) { b.innerHTML = ''; return; } var head = '<div class="hf-step"><div class="hf-fam" style="margin:0"><div class="hf-fh"><b>' + esc(F.holder || 'No parent name in EFC') + '</b><span class="chip">' + esc(F.school) + '</span></div><p class="tsum">' + esc(F.mobile || 'no mobile') + '</p></div>';
    if (!L) { b.innerHTML = head + (busy ? '<p class="note">Reading what they pay from EFC…</p>' : msg('err', esc(err)) + '<button type="button" class="chip" id="mfAgain">Try again</button>') + '</div>'; if ($('mfAgain')) $('mfAgain').onclick = function () { look(true); }; return; }
    var h = head + '</div><div class="hf-step"><h3><span>2</span>Who changes</h3><p class="tsum">EFC takes ' + (L.pays.length ? L.pays.map(function (p) { return esc(p.label) + ': ' + usd(p.amount) + ' ' + (EV[p.freq] || esc(p.freq)) + ' (' + esc(p.who) + ')'; }).join('<br>') : 'nothing we can see') + '</p>' +
      (K.some(function (k) { return k.guess; }) ? '<p class="hf-warn">EFC only has one total, so each person’s share below is a guess. Correct it first.</p>' : '') +
      K.map(function (k, i) { return '<div class="hf-fam mfK"><b>' + esc(k.name) + '</b> <span class="tsum">' + (k.since ? (k.since > today() ? 'starts ' : 'since ') + esc(day(k.since).replace(/^\w+,? /, '')) : 'no start date in EFC') + (k.what ? ' · ' + esc(k.what) : '') + '</span>' +
        '<div class="hf-2"><div><label class="hf-l" for="mfC' + i + '">On now</label>' + sel('mfC' + i, k.tier, [['', 'Pick']].concat(opts())) + '</div><div><label class="hf-l" for="mfW' + i + '">Pays now, a week ($)</label><input id="mfW' + i + '" inputmode="decimal" value="' + esc(show(k.week)) + '"></div></div>' +
        '<div class="hf-2"><div><label class="hf-l" for="mfN' + i + '">Changing to</label>' + sel('mfN' + i, k.next, [['', 'No change']].concat(opts().filter(function (o) { return o[0] !== k.tier; }), [['O', 'Something else']])) + '</div>' +
        (k.next ? '<div><label class="hf-l" for="mfT' + i + '">New price, a week ($)</label><input id="mfT' + i + '" inputmode="decimal" value="' + esc(show(k.to)) + '"><p class="tsum" id="mfH' + i + '" style="margin:4px 0 0"></p></div>' : '') + '</div>' +
        (k.next === 'O' ? '<label class="hf-l" for="mfO' + i + '">New membership, as the family will see it</label><input id="mfO' + i + '" maxlength="60" value="' + esc(k.other || '') + '">' : '') + '</div>'; }).join('') + '<p id="mfSum"></p><p id="mfNew"></p></div>' +
      '<div class="hf-step"><h3><span>3</span>When it starts</h3><div class="hf-2"><div><label class="hf-l" for="mfS">New membership and first payment</label><input id="mfS" type="date" min="' + today() + '" value="' + esc(D.start) + '"><p class="tsum" style="margin:4px 0 0">' + (L.next ? 'Their next payment ' + (L.clear ? 'was' : 'is') + ' due ' + esc(day(L.next)) + '.' : 'EFC doesn’t show when they’re next due. Check their last payment in EFC so no week is charged twice.') + '</p></div><div><label class="hf-l" for="mfB">Taken</label>' + sel('mfB', D.bill, [['a week', 'Weekly'], ['a fortnight', 'Fortnightly']]) + '</div></div><label class="hf-l" for="mfY">Why they are changing (for us, not sent)</label><input id="mfY" value="' + esc(D.why) + '"></div>' +
      '<div class="hf-step"><h3><span>4</span>Cancel the old payment in EFC</h3>';
    var on = L.pays.filter(function (p) { return p.on; }), first = on.filter(function (p, i) { return on.findIndex(function (y) { return y.mid === p.mid; }) === i; });
    h += !L.pays.length ? msg('err', 'EFC shows no payment for this family, on or just cancelled, so this can’t be sent. The payment may be on another profile: search for the person who pays.') : L.clear ? msg('ok', 'EFC says the old payment is cancelled.' + (L.until ? ' It runs to ' + esc(day(L.until)) + '.' : '')) :
      '<p class="hf-warn">Still on in EFC. Agree the new price with the family first, then cancel the payment only. Don’t cancel the membership or profile.</p>' + first.map(function (p, i) { return '<button type="button" class="chip mfOpen" data-i="' + i + '">Open ' + esc(p.who) + ' in EFC</button> '; }).join('') + '<button type="button" class="btn" id="mfChk" style="width:auto;padding:9px 16px;margin-top:8px"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Checking EFC…' : 'I’ve cancelled it, check') + '</button>';
    b.innerHTML = h + (err ? msg('err', esc(err)) : '') + '</div>'; totals();
    K.forEach(function (k, i) {
      $('mfC' + i).onchange = function () { k.tier = this.value; if (k.next === k.tier) k.next = ''; price(k); draw(); }; $('mfN' + i).onchange = function () { k.next = this.value; k.typed = false; price(k); draw(); };
      $('mfW' + i).oninput = function () { k.week = num(this.value); price(k); stale(); totals(); }; if ($('mfT' + i)) $('mfT' + i).oninput = function () { k.to = num(this.value); k.typed = k.to !== ''; stale(); totals(); }; if ($('mfO' + i)) $('mfO' + i).oninput = function () { k.other = this.value; stale(); }; });
    $('mfS').onchange = function () { D.start = this.value; stale(); }; $('mfB').onchange = function () { D.bill = this.value; stale(); totals(); }; $('mfY').oninput = function () { D.why = this.value; stale(); };
    all('.mfOpen').forEach(function (o) { o.onclick = function () { window.open(first[+o.dataset.i].url || 'https://app.efcaquila.net', '_blank', 'noopener'); }; }); if ($('mfChk')) $('mfChk').onclick = function () { look(false); }; }
  // anything changed after the text was shown: show it again before it can go
  function stale() { var p = $('mfPrev'); if (!p) return; p.className = 'hf-terms'; p.textContent = F ? 'Tap Show the text to see exactly what the family gets.' : 'Find the family first.'; $('mfErr').textContent = ''; }
  function why() { if (!F || !L) return 'Find the family in EFC first.'; if (!adds()) return 'What each person pays now must add up to ' + usd(L.week) + ' a week.'; if (K.some(function (k) { return k.next === 'O' && !String(k.other || '').trim(); })) return 'Type the new membership.'; if (!D.start) return 'Pick the day it starts.'; return ''; }
  var bad = function (t) { $('mfErr').className = 'msg err'; $('mfErr').textContent = t; };
  $('mfGo').onclick = function () { stale(); var w = why(); if (w) return bad(w);
    var o = { kind: 'mcstart', first: F.first, holder: F.holder, mobile: F.mobile, email: F.email, school: F.school, starts: D.start, billing: D.bill, reason: D.why, who: K.map(function (k) { return { id: k.id, name: k.name, cur: T[k.tier] || '', now: k.week, next: !k.next ? '' : k.next === 'O' ? k.other : T[k.next], to: k.to }; }) };
    $('mfErr').className = 'msg'; $('mfErr').textContent = 'Checking…'; var at = JSON.stringify(o);
    x.hubAct(o).then(function (r) { if (!$('mfErr')) return; if (!r || !r.ok) return bad((r && r.error) || 'Not ready.'); $('mfErr').textContent = ''; var p = $('mfPrev'); p.className = 'hf-terms in';
      p.innerHTML = 'This text goes to <b>' + esc(o.mobile) + '</b>:<div class="hf-say" style="white-space:pre-wrap;margin-top:8px">' + esc(r.preview) + '</div><p class="tsum" style="margin:8px 0 0">When they open it, the price to sign is: <b>' + esc(r.price) + '</b></p>' +
        (!r.live ? msg('err', 'Membership change texts aren’t switched to AMA OS yet (Settings → Automations), so it can’t be sent yet.') : !L.clear ? msg('err', 'It can’t be sent until EFC shows the old payment cancelled (step 4).') : '<button type="button" class="btn" id="mfSend" style="width:auto;padding:9px 18px;margin-top:10px">Send it</button>');
      if ($('mfSend')) $('mfSend').onclick = function () { var sb = this; sb.disabled = true; sb.textContent = 'Checking EFC and sending…'; var q = JSON.parse(at); q.send = true; q.id = r.id;
        x.hubAct(q).then(function (r2) { if (r2 && r2.ok) return x.done(r2); sb.disabled = false; sb.textContent = 'Send it'; bad((r2 && r2.error) || 'Not sent.'); }, function () { sb.disabled = false; sb.textContent = 'Send it'; bad('Could not reach AMA OS. Check the list below before trying again.'); }); }; }); };
  var ft; $('mfFind').oninput = function () { clearTimeout(ft); var q = this.value.trim(); ft = setTimeout(function () { find(q); }, 350); };
  if (pre.mcMobile) { $('mfFind').value = pre.mcMobile; find(pre.mcMobile, true); } else setTimeout(function () { var f = $('mfFind'); if (f) f.focus(); }, 50);
};
