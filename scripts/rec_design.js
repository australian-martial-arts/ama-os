/* 11 Dec 2026 (Mark: "can you make this the new standard"): the recommendation tool in the design Mark chose on the joining-journey
   canvas (Staff 1 Recommend, Staff 2 Adjust fees, Staff 3 Show the family). One screen: the trial summary at the top (details fold away
   under "Change"), each member's membership as cards, and the offer on the right with the real numbers (worked out by the page's own
   sums, the same ones that are sent), plus Show the family and Agree and send. Nothing about the numbers, links or sending changes:
   this layer drives the page's own fields and buttons. Every manager and owner first (mgmt flag), then everyone once Mark says. */
(function () {
  var ON_FOR = ['mark', 'tate'];
  (window.__amaOsReady || Promise.resolve()).then(function () { var who = ''; try { who = String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
  if (ON_FOR.indexOf(who) < 0 && ON_FOR.indexOf('*') < 0 && !(function () { try { return !!(JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).mgmt; } catch (e) { return false; } })()) return;
  var $ = function (id) { return document.getElementById(id); };
  var val = function (id) { var e = $(id); return e ? String(e.value || '').trim() : ''; };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var G = '#1f5a3d', Y = '#FAEC1E';
  document.body.classList.add('amaNew');
  var css = document.createElement('style');
  css.textContent =
    'body.amaNew{background:#F4F6F4}body.amaNew .amawrap{background:#F4F6F4;font-family:Poppins,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}' +
    'body.amaNew .amawrap .wrap{max-width:1240px}body.amaNew #amaOsBar{max-width:1240px}' +
    '#amaGrid{display:grid;grid-template-columns:minmax(0,1fr) 390px;gap:24px;align-items:start}#amaRight{position:sticky;top:12px;display:flex;flex-direction:column;gap:12px}' +
    '@media (max-width:980px){#amaGrid{grid-template-columns:minmax(0,1fr)}#amaRight{position:static}}' +
    'body.amaNew .amawrap #step1.hide{display:block!important}body.amaNew #back,body.amaNew #calc,body.amaNew #step2 .quote h3{display:none!important}' +
    'body.amaNew .amawrap .card{border-radius:16px;border:1px solid #dfe8e2;box-shadow:none}' +
    '#amaSum{background:#fff;border:1px solid #dfe8e2;border-radius:16px;padding:16px 20px;margin-bottom:16px}' +
    '#amaSum .h,.amaH{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5a6b62}' +
    '#amaSum .chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#amaSum .chips span{background:#E4F1E8;border-radius:999px;padding:5px 12px;font-size:13.5px}' +
    '#amaSum .chips span.miss{background:#FFF3D6;color:#7a5a00}#amaSum .ft{font-size:13px;color:#5a6b62;margin-top:10px}#amaSum .ft button{font:inherit;background:none;border:0;padding:0;color:' + G + ';text-decoration:underline;cursor:pointer}' +
    '#amaDet{margin-bottom:16px}#amaDet>summary{list-style:none;cursor:pointer;display:none}#amaDet[open]{display:block}' +
    '.amaCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:14px}' +
    '.amaCard{position:relative;text-align:left;font:inherit;cursor:pointer;background:#fff;color:#10241b;border:2px solid #dfe8e2;border-radius:14px;padding:14px 14px 12px;transition:border-color .12s}' +
    '.amaCard:hover{border-color:' + G + '}.amaCard b{display:block;font-size:16px}.amaCard small{display:block;font-size:12.5px;color:#5a6b62}' +
    '.amaCard .pr{font-weight:700;font-size:21px;margin-top:6px}.amaCard .pr span{font-size:12.5px;font-weight:500}' +
    '.amaCard.on{background:' + G + ';border-color:' + G + ';color:#fff}.amaCard.on small{color:#cfe5d8}' +
    '.amaCard .bdg{position:absolute;top:-10px;left:12px;background:' + Y + ';color:#10241b;font-size:10.5px;font-weight:700;letter-spacing:.04em;border-radius:999px;padding:2px 9px}' +
    '.amaW{font-size:12.5px;color:#5a6b62;margin-top:8px}.amaW button{font:inherit;background:none;border:0;padding:0;color:' + G + ';text-decoration:underline;cursor:pointer}' +
    '.stu select.mem.amaHid{position:absolute;opacity:0;pointer-events:none;height:0;width:0}.stu .amaSmart{display:none}' +
    '.amaBox{background:#fff;border:1px solid #dfe8e2;border-radius:16px;padding:18px 20px;font-size:14px}' +
    '.amaBox .ln{display:flex;justify-content:space-between;gap:10px;margin-top:6px}.amaBox .tt{display:flex;justify-content:space-between;align-items:baseline;margin-top:10px;padding-top:10px;border-top:1px solid #dfe8e2;font-weight:700;font-size:18px}' +
    '.amaBox .sub{font-size:12.5px;color:#5a6b62}.amaBox .need{margin-top:12px;background:#FFF3D6;border-radius:10px;padding:10px 12px;font-size:13px;color:#5c4400}' +
    'body.amaNew #step2 .quote{border:1px solid #dfe8e2;border-radius:16px}body.amaNew #step2 .qbody{padding:18px 20px}' +
    'body.amaNew #step2 .tot .v{font-size:20px}body.amaNew #step2 .btns{display:block;margin-top:12px}' +
    'body.amaNew #agree{width:100%;border-radius:12px;padding:14px;font-weight:700}' +
    '#amaShow{display:block;width:100%;margin:12px 0 0;padding:13px;border-radius:12px;border:2px solid ' + G + ';background:#fff;color:' + G + ';font:600 15px inherit;cursor:pointer}' +
    '#amaSendNote{font-size:12.5px;color:#5a6b62;text-align:center;margin-top:8px}' +
    'body.amaNew.amaSent #amaRight,body.amaNew.amaSent #step1{display:none!important}body.amaNew.amaSent #amaGrid{display:block}' +
    '#amaFam{position:fixed;inset:0;z-index:100;background:#fff;overflow:auto;font-family:Poppins,-apple-system,"Segoe UI",Arial,sans-serif;color:#10241b}' +
    '#amaFam .in{max-width:980px;margin:0 auto;padding:36px 24px 60px}#amaFam .k{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:' + G + '}' +
    '#amaFam h1{font-size:34px;margin:6px 0 6px;color:' + G + '}#amaFam .lead{color:#5a6b62;font-size:16px;margin:0 0 22px}' +
    '#amaFam .plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}' +
    '#amaFam .pl{position:relative;border:1.5px solid #dfe8e2;border-radius:16px;padding:20px}#amaFam .pl.rec{border:2px solid ' + G + '}' +
    '#amaFam .pl .bdg{position:absolute;top:-11px;left:16px;background:' + Y + ';font-size:11px;font-weight:700;letter-spacing:.04em;border-radius:999px;padding:2px 10px}' +
    '#amaFam .pl small{color:#5a6b62}#amaFam .pl h3{margin:4px 0 8px;font-size:22px;color:' + G + '}#amaFam .pl p{margin:0 0 12px;color:#33453b;line-height:1.5}' +
    '#amaFam .tags span{display:inline-block;background:#E4F1E8;border-radius:999px;padding:4px 11px;font-size:13px;margin:0 6px 6px 0}' +
    '#amaFam .money{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:18px}' +
    '#amaFam .wk{background:' + G + ';color:#fff;border-radius:16px;padding:22px}#amaFam .td{background:#F2F5F2;border-radius:16px;padding:22px}' +
    '#amaFam .big{font-size:44px;font-weight:700;line-height:1.1}#amaFam .wk .s{color:#d6eadc;font-size:14px}#amaFam .td .s{color:#5a6b62;font-size:14px}' +
    '#amaFam .steps{display:flex;flex-wrap:wrap;gap:10px 18px;margin-top:22px;font-size:15px;align-items:center}#amaFam .steps b{display:inline-flex;width:24px;height:24px;border-radius:50%;background:' + Y + ';align-items:center;justify-content:center;font-size:13px;margin-right:6px}' +
    '#amaFamX{position:fixed;top:14px;right:16px;z-index:101;padding:8px 16px;border-radius:999px;border:1px solid #ccd6cf;background:#fff;font:500 14px inherit;cursor:pointer}';
  document.head.appendChild(css);

  var NAMES = { G: ['Gold', '3 classes a week'], K: ['Kickstarter', '2 classes a week'], U: ['Unlimited', 'Any class, any day'], P: ['Gold +', '4 classes a week'], W: ['1 Per Week', '1 class a week'] };
  var EACH = { G: '3 classes each week', K: '2 classes each week', U: 'Any class, any day', P: '4 classes each week', W: '1 class each week' };
  var WHY = { G: 'Three classes a week is where we see change fastest: kids build the habit, make friends in class and move up belts sooner.',
    K: 'Two classes a week builds steady skills and confidence, and keeps them moving forward.',
    U: 'Train as often as you like, in any class, on any day.', P: 'Four classes a week for the fastest progress.', W: 'One class a week.' };
  var UNI = { G: 65, K: 130, W: 130, U: 0, P: 65 };
  var ORDER = ['G', 'K', 'P', 'U'];
  function rateOf(sel, code) { var o = [].filter.call(sel.options, function (x) { return x.value === code && !x.hidden && !x.disabled; })[0]; var m = o && o.text.match(/\$\s?(\d+(?:\.\d+)?)/); return m ? +m[1] : null; }
  function uniText(code) { if (val('promoSel')) return 'Uniform: see the offer'; var u = UNI[code]; return u ? 'Uniform $' + u : 'Uniform included'; } // a promotion can change uniform prices
  function students() { return [].slice.call(document.querySelectorAll('.stu')).map(function (r, i) { var sel = r.querySelector('select.mem');
    return { row: r, sel: sel, c: sel ? sel.value : '', nm: ((r.querySelector('.snm') || {}).value || '').trim(), age: ((r.querySelector('.sage') || {}).value || '').trim(), i: i }; }); }

  // ---- Layout: the two columns, the summary card, the details folded away under "Change"
  function layout() {
    var s1 = $('step1'), s2 = $('step2'); if (!s1 || !s2) return false;
    if (!$('amaGrid')) {
      var grid = document.createElement('div'); grid.id = 'amaGrid'; s1.parentNode.insertBefore(grid, s1);
      var right = document.createElement('div'); right.id = 'amaRight';
      grid.appendChild(s1); grid.appendChild(right);
      var box = document.createElement('div'); box.id = 'amaOffer'; box.className = 'amaBox'; right.appendChild(box); right.appendChild(s2);
      var sum = document.createElement('div'); sum.id = 'amaSum'; s1.insertBefore(sum, s1.firstChild);
      var det = document.createElement('details'); det.id = 'amaDet'; det.innerHTML = '<summary></summary>'; s1.insertBefore(det, sum.nextSibling);
      [].forEach.call(s1.querySelectorAll('.card'), function (c) { var h = c.querySelector('h2'); if (h && /^0[12]$/.test(h.getAttribute('data-n') || '')) det.appendChild(c); });
      if (!val('fn') || !val('why')) det.open = true;
      var sh = document.createElement('button'); sh.type = 'button'; sh.id = 'amaShow'; sh.textContent = 'Show the family'; s2.appendChild(sh);
      var ag = $('agree'); if (ag) { ag.textContent = 'Agree and send joining link'; var n = document.createElement('div'); n.id = 'amaSendNote'; ag.parentNode.insertBefore(n, ag.nextSibling); }
      sh.onclick = showFamily;
    }
    return true;
  }
  function summary() {
    var b = $('amaSum'); if (!b) return;
    var chips = students().map(function (x) { return '<span>' + esc((x.nm || 'Member ' + (x.i + 1)) + (x.age ? ', ' + x.age : '')) + '</span>'; });
    var why = val('why'); chips.push(why ? '<span>Why: ' + esc(why.length > 60 ? why.slice(0, 57) + '…' : why) + '</span>' : '<span class="miss">Why: not filled in</span>');
    chips.push(val('whynow') ? '<span>Why now: ' + esc(val('whynow').slice(0, 40)) + '</span>' : '<span class="miss">Why now: not filled in</span>');
    chips.push(val('score') ? '<span>Importance ' + esc(val('score')) + '/10</span>' : '<span class="miss">Importance: not set</span>');
    chips.push(val('tf') ? '<span>Results in ' + esc(val('tf')) + '</span>' : '<span class="miss">Timeframe: not set</span>');
    [].forEach.call(document.querySelectorAll('.amaRefBy'), function (r) { if (r.value.trim()) chips.push('<span>Referred by ' + esc(r.value.trim()) + '</span>'); });
    var who = [val('fn'), val('ln')].filter(Boolean).join(' ');
    var h = '<div class="h">From the trial and fact finding' + (who ? ' · ' + esc(who) : '') + (val('loc') ? ' · ' + esc(val('loc')) : '') + '</div><div class="chips">' + chips.join('') + '</div>' +
      '<div class="ft">' + ($('amaDet') && $('amaDet').open ? 'Family and fact finding are open below. <button type="button" data-amadet="0">Fold them away</button>' : 'Filled in from the trial booking. <button type="button" data-amadet="1">Change</button>') + '</div>';
    if (b.dataset.h !== h) { b.innerHTML = h; b.dataset.h = h; }
  }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-amadet]'); if (!t) return; var d = $('amaDet'); if (d) d.open = t.dataset.amadet === '1'; draw(); });

  // ---- Membership cards per member
  function cards(x) {
    var row = x.row, sel = x.sel; if (!sel) return;
    sel.classList.add('amaHid');
    var box = row.querySelector('.amaCards'); if (!box) { box = document.createElement('div'); box.className = 'amaCards'; sel.parentNode.insertBefore(box, sel.nextSibling); }
    var w = row.querySelector('.amaW'); if (!w) { w = document.createElement('div'); w.className = 'amaW'; box.parentNode.insertBefore(w, box.nextSibling); }
    var p = window.__amaSmartPick ? window.__amaSmartPick(row) : null, sug = p && p.code;
    var codes = ORDER.filter(function (c) { return rateOf(sel, c) != null; }), cur = sel.value;
    var h = codes.map(function (c) { var r = rateOf(sel, c);
      return '<button type="button" class="amaCard' + (cur === c ? ' on' : '') + '" data-c="' + c + '">' + (c === sug ? '<span class="bdg">SUGGESTED</span>' : '') +
        '<b>' + NAMES[c][0] + '</b><small>' + NAMES[c][1] + '</small><div class="pr">$' + r + '<span>/wk</span></div><small>' + uniText(c) + '</small></button>'; }).join('');
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
    var wr = rateOf(sel, 'W'), tip = cur === 'K' && rateOf(sel, 'G') != null && !val('promoSel') ? '<div style="color:' + G + ';font-weight:500;margin-bottom:4px">Tip: Gold is $' + (rateOf(sel, 'G') - rateOf(sel, 'K')) + ' more a week for a third class, and its uniform is $' + (UNI.K - UNI.G) + ' cheaper today.</div>' : '';
    var why = p && p.why && p.why.length ? '<div style="margin-bottom:4px">Suggested from: ' + esc(p.why.join(', ')) + '</div>' : '';
    var wh = tip + why + (wr == null ? '' : cur === 'W' ? '<b>1 Per Week ($' + wr + '/wk) chosen.</b> Not recommended, so a reason is needed below.' : 'Other option: <button type="button" data-c="W">1 Per Week</button> (not recommended, needs a reason)');
    if (w.dataset.h !== wh) { w.innerHTML = wh; w.dataset.h = wh; }
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.amaCards [data-c], .amaW [data-c]'); if (!b) return; e.preventDefault();
    var row = b.closest('.stu'), sel = row && row.querySelector('select.mem'); if (!sel) return; sel.value = b.dataset.c; sel.dispatchEvent(new Event('change', { bubbles: true })); draw(); });

  // ---- What is still needed (the page's own list), and the numbers worked out by the page itself as soon as nothing is missing
  function missing() {
    var m = [];
    if (!val('fn')) m.push('first name'); if (!val('ph')) m.push('mobile'); if (!val('em')) m.push('email'); if (!val('loc')) m.push('location');
    if (!val('staff')) m.push('staff member'); if (!val('why')) m.push('why'); if (!val('whynow')) m.push('why now'); if (!val('score')) m.push('importance score'); if (!val('tf')) m.push('timeframe');
    if (students().some(function (x) { return !x.c; })) m.push('a membership for every member');
    [].forEach.call(document.querySelectorAll('.amaOneWkWhy'), function (r) { if (r.offsetParent && r.value.trim().length < 4) m.push('a reason for 1 Per Week'); });
    return m;
  }
  var lastSig = '', calcing = false;
  function sig() { return [].map.call(document.querySelectorAll('#step1 input, #step1 select, #step1 textarea'), function (e) { return e.type === 'checkbox' ? e.checked : e.value; }).join('\u0001'); }
  function work() {
    var s2 = $('step2'), m = missing(); if (!s2) return;
    if (m.length) { if (!s2.classList.contains('hide')) s2.classList.add('hide'); lastSig = ''; return m; }
    var g = sig(); if (g === lastSig && !s2.classList.contains('hide')) return m;
    lastSig = g; calcing = true; var st = window.scrollTo; window.scrollTo = function () {};
    try { $('calc').click(); } finally { window.scrollTo = st; calcing = false; }
    var e1 = $('err1'); if (e1 && !e1.classList.contains('hide')) { s2.classList.add('hide'); lastSig = ''; }
    return m;
  }
  function offer(m) {
    var box = $('amaOffer'); if (!box) return;
    var ready = $('step2') && !$('step2').classList.contains('hide');
    if (ready) { if (box.style.display !== 'none') box.style.display = 'none'; var n = $('amaSendNote'); if (n) { var t = 'Sends a text and an email to ' + (val('fn') || 'the family') + (val('ph') ? ' (' + val('ph') + ')' : '') + '.'; if (n.textContent !== t) n.textContent = t; } return; }
    box.style.display = '';
    var items = students(), chosen = items.filter(function (x) { return x.c; }), off = {}, k = chosen.length - 2;
    chosen.slice().sort(function (a, b) { return (rateOf(a.sel, a.c) || 0) - (rateOf(b.sel, b.c) || 0); }).slice(0, Math.max(0, k)).forEach(function (x) { off[x.i] = 1; });
    var tot = 0, h = '<div class="amaH">The offer</div>' + items.map(function (x) { var nm = (x.nm || 'Member ' + (x.i + 1)).split(/\s+/)[0];
      if (!x.c) return '<div class="ln" style="color:#5a6b62"><span>' + esc(nm) + '</span><span>choose a membership</span></div>';
      var r = rateOf(x.sel, x.c) || 0, v = off[x.i] ? r * 0.75 : r; tot += v; return '<div class="ln"><span>' + esc(nm) + ' · ' + NAMES[x.c][0] + (off[x.i] ? ' (25% off)' : '') + '</span><span>$' + v.toFixed(2) + '</span></div>'; }).join('') +
      '<div class="tt"><span>Each week</span><span>$' + tot.toFixed(2) + '</span></div><div class="sub">Direct debit, paid in advance</div>' +
      (m && m.length ? '<div class="need"><b>To see what’s due today and send:</b> ' + esc(m.join(', ')) + '.</div>' : '');
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
  }

  // ---- Show the family: the plan, the weekly amount and what's due today, without anything staff-only
  function showFamily() {
    if ($('amaFam')) return;
    var st = students(), names = st.map(function (x) { return (x.nm || 'Member ' + (x.i + 1)).split(/\s+/)[0]; });
    var who = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    var plans = st.map(function (x, i) { var p = window.__amaSmartPick ? window.__amaSmartPick(x.row) : null, rec = p && p.code === x.c;
      return '<div class="pl' + (rec ? ' rec' : '') + '">' + (rec ? '<span class="bdg">OUR RECOMMENDATION</span>' : '') + '<small>' + esc(names[i] + (x.age ? ', ' + x.age : '')) + '</small>' +
        '<h3>' + esc(NAMES[x.c] ? NAMES[x.c][0] + ' · ' + NAMES[x.c][1] : '') + '</h3><p>' + esc(WHY[x.c] || '') + '</p><div class="tags"><span>' + esc(EACH[x.c] || '') + '</span><span>' + esc(uniText(x.c)) + '</span></div></div>'; }).join('');
    var wk = ($('wktot') || {}).textContent || '', td = ($('uptot') || {}).textContent || '', why = val('why'), tf = val('tf');
    var d = document.createElement('div'); d.id = 'amaFam';
    d.innerHTML = '<div class="in"><div class="k">Australian Martial Arts' + (val('loc') ? ' · ' + esc(val('loc')) : '') + '</div>' +
      '<h1>' + esc(val('fn') || 'Here') + ', here’s the plan for ' + esc(who) + '</h1>' +
      '<p class="lead">' + (why ? 'You told us: ' + esc((why.length > 140 ? why.slice(0, 137) + '…' : why).replace(/([^.!?…])$/, '$1.')) : '') + (tf && !/no fixed/i.test(tf) ? (why ? ' ' : '') + 'You’d like to see a change within ' + esc(tf) + '.' : '') + '</p>' +
      '<div class="plans">' + plans + '</div>' +
      '<div class="money"><div class="wk"><div class="s">Each week, by direct debit</div><div class="big">' + esc(wk) + '</div><div class="s">Paid in advance. 30 days’ notice to stop.</div></div>' +
      '<div class="td"><div class="s">To get started today</div><div class="big">' + esc(td === 'Nothing' ? '$0.00' : td) + '</div><div class="s">' + esc(($('upsub') || {}).textContent || 'Joining fees and uniforms.') + '</div></div></div>' +
      '<div class="steps"><span><b>1</b>We text you a link now</span><span>→</span><span><b>2</b>2-minute joining form</span><span>→</span><span><b>3</b>Set up payments</span><span>→</span><span><b>4</b>First class</span></div></div>';
    var x = document.createElement('button'); x.type = 'button'; x.id = 'amaFamX'; x.textContent = 'Back to staff view';
    x.onclick = function () { d.remove(); x.remove(); try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} };
    document.body.appendChild(d); document.body.appendChild(x);
    try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } catch (e) {}
  }

  function draw() {
    if (!layout()) return;
    var s3 = $('step3'), sent = s3 && !s3.classList.contains('hide'); document.body.classList.toggle('amaSent', !!sent);
    students().forEach(cards); summary();
    var m = sent ? [] : work(); offer(m || []);
  }
  var q = 0; function soon() { if (calcing) return; clearTimeout(q); q = setTimeout(draw, 500); }
  document.addEventListener('change', soon, true); document.addEventListener('input', function (e) { if (e.target && e.target.id === 'notes' && calcing) return; soon(); }, true);
  new MutationObserver(function (m) { if (m.some(function (r) { return r.target && (r.target.id === 'students' || r.target.id === 'step3'); })) soon(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  draw(); setTimeout(draw, 900); setTimeout(draw, 2500);
  }).catch(function () {});
})();
