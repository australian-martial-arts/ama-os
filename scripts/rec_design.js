/* 11 Dec 2026 (Mark: "finish the staff recommendation tool"): the new design from the joining-journey canvas, on Mark's and Tate's
   logins first. Nothing about the numbers, links or sending changes: this layer only shows the page differently.
   - Each member's membership is a row of cards (Gold, Kickstarter, Unlimited, plus Gold + where offered) with the weekly price and
     today's uniform. 1 Per Week is a small link under the cards ("not recommended, needs a reason"). The cards drive the same box as before.
   - "The offer": a running weekly total that follows the screen while staff choose (third member onwards 25% off, as the page works it out).
   - "Show the family": on the numbers screen, a clean full-screen view for the tablet, without staff-only parts (fees panel, notes). */
(function () {
  var ON_FOR = ['mark', 'tate'];
  (window.__amaOsReady || Promise.resolve()).then(function () { var who = ''; try { who = String((JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).name || '').trim().split(/\s+/)[0].toLowerCase(); } catch (e) {}
  if (ON_FOR.indexOf(who) < 0 && ON_FOR.indexOf('*') < 0 && !(function () { try { return !!(JSON.parse(localStorage.getItem('amaHubSession') || 'null') || {}).mgmt; } catch (e) { return false; } })()) return;
  var G = '#00563A', Y = '#FAEC1E';
  var css = document.createElement('style');
  css.textContent =
    '.amaCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px}' +
    '.amaCard{position:relative;text-align:left;font:inherit;cursor:pointer;background:#fff;color:#10241b;border:2px solid #dfe8e2;border-radius:14px;padding:14px 14px 12px;transition:border-color .12s}' +
    '.amaCard:hover{border-color:' + G + '}.amaCard b{display:block;font-size:16px}.amaCard small{display:block;font-size:12.5px;color:#5a6b62}' +
    '.amaCard .pr{font-weight:700;font-size:21px;margin-top:6px}.amaCard .pr span{font-size:12.5px;font-weight:500}' +
    '.amaCard.on{background:' + G + ';border-color:' + G + ';color:#fff}.amaCard.on small{color:#cfe5d8}' +
    '.amaCard .bdg{position:absolute;top:-10px;left:12px;background:' + Y + ';color:#10241b;font-size:10.5px;font-weight:700;letter-spacing:.04em;border-radius:999px;padding:2px 9px}' +
    '.amaW{font-size:12.5px;color:#5a6b62;margin-top:8px}.amaW button{font:inherit;background:none;border:0;padding:0;color:' + G + ';text-decoration:underline;cursor:pointer}' +
    '.stu select.mem.amaHid{position:absolute;opacity:0;pointer-events:none;height:0;width:0}' +
    '#amaOffer{position:sticky;bottom:10px;z-index:20;margin:14px 0;background:#fff;border:2px solid ' + G + ';border-radius:16px;padding:14px 18px;box-shadow:0 6px 24px rgba(0,40,25,.12);font-size:14px}' +
    '#amaOffer .h{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#5a6b62}' +
    '#amaOffer .ln{display:flex;justify-content:space-between;margin-top:4px}#amaOffer .tt{display:flex;justify-content:space-between;align-items:baseline;margin-top:8px;padding-top:8px;border-top:1px solid #dfe8e2;font-weight:700;font-size:18px}' +
    '#amaOffer .sub{font-size:12px;color:#5a6b62}' +
    '#amaShow{display:block;width:100%;margin:10px 0;padding:12px;border-radius:12px;border:2px solid ' + G + ';background:#fff;color:' + G + ';font:600 15px inherit;cursor:pointer}' +
    'body.amaPresent #amaOsBar,body.amaPresent header,body.amaPresent #amaFees,body.amaPresent #back,body.amaPresent #agree,body.amaPresent #err2,body.amaPresent #amaShow,body.amaPresent .amaStaffOnly{display:none!important}' +
    'body.amaPresent{background:#fff}body.amaPresent #step2{max-width:820px;margin:0 auto;font-size:118%}' +
    '#amaShowX{display:none}body.amaPresent #amaShowX{display:block;position:fixed;top:12px;right:12px;z-index:50;padding:8px 14px;border-radius:999px;border:1px solid #ccd;background:#fff;font:500 13px inherit;cursor:pointer}';
  document.head.appendChild(css);
  var NAMES = { G: ['Gold', '3 classes a week'], K: ['Kickstarter', '2 classes a week'], U: ['Unlimited', 'Any class, any day'], P: ['Gold +', '4 classes a week'], W: ['1 Per Week', '1 class a week'] };
  var UNI = { G: 65, K: 130, W: 130, U: 0, P: 65 };
  var ORDER = ['G', 'K', 'P', 'U'];
  function rateOf(sel, code) { var o = [].filter.call(sel.options, function (x) { return x.value === code; })[0]; var m = o && o.text.match(/\$\s?(\d+(?:\.\d+)?)/); return m ? +m[1] : null; }
  function uniText(code) { var u = UNI[code]; return u ? 'Uniform $' + u : 'Uniform included'; }
  function cards(row) {
    var sel = row.querySelector('select.mem'); if (!sel) return;
    sel.classList.add('amaHid');
    var box = row.querySelector('.amaCards'); if (!box) { box = document.createElement('div'); box.className = 'amaCards'; sel.parentNode.insertBefore(box, sel.nextSibling); }
    var w = row.querySelector('.amaW'); if (!w) { w = document.createElement('div'); w.className = 'amaW'; box.parentNode.insertBefore(w, box.nextSibling); }
    var p = window.__amaSmartPick ? window.__amaSmartPick(row) : null, sug = p && p.code;
    var codes = ORDER.filter(function (c) { return rateOf(sel, c) != null; }), cur = sel.value;
    var h = codes.map(function (c) { var r = rateOf(sel, c);
      return '<button type="button" class="amaCard' + (cur === c ? ' on' : '') + '" data-c="' + c + '">' + (c === sug ? '<span class="bdg">SUGGESTED</span>' : '') +
        '<b>' + NAMES[c][0] + '</b><small>' + NAMES[c][1] + '</small><div class="pr">$' + r + '<span>/wk</span></div><small>' + uniText(c) + '</small></button>'; }).join('');
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
    var wr = rateOf(sel, 'W'), wh = wr == null ? '' : cur === 'W' ? '<b>1 Per Week ($' + wr + '/wk) chosen.</b> Not recommended, so a reason is needed below.' : 'Other option: <button type="button" data-c="W">1 Per Week</button> (not recommended, needs a reason)';
    if (w.dataset.h !== wh) { w.innerHTML = wh; w.dataset.h = wh; }
  }
  function choose(row, c) { var sel = row.querySelector('select.mem'); if (!sel) return; sel.value = c; sel.dispatchEvent(new Event('change', { bubbles: true })); draw(); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.amaCards [data-c], .amaW [data-c]'); if (!b) return; e.preventDefault(); choose(b.closest('.stu'), b.dataset.c); });
  function offer() {
    var rows = [].slice.call(document.querySelectorAll('.stu')), st = document.getElementById('students'); if (!st) return;
    var box = document.getElementById('amaOffer'); if (!box) { box = document.createElement('div'); box.id = 'amaOffer'; var c = document.getElementById('calc'); c.parentNode.insertBefore(box, c); }
    var items = rows.map(function (r, i) { var sel = r.querySelector('select.mem'), c = sel && sel.value, nm = ((r.querySelector('.snm') || {}).value || '').trim() || 'Member ' + (i + 1);
      return { nm: nm.split(/\s+/)[0], c: c, rate: c ? rateOf(sel, c) || 0 : 0 }; });
    var chosen = items.filter(function (x) { return x.c; }), off = {}, n = chosen.length - 2;
    chosen.slice().sort(function (a, b) { return a.rate - b.rate; }).slice(0, Math.max(0, n)).forEach(function (x) { off[items.indexOf(x)] = 1; });
    var tot = 0, h = '<div class="h">The offer</div>' + items.map(function (x, i) { if (!x.c) return '<div class="ln" style="color:#5a6b62"><span>' + x.nm + '</span><span>choose a membership</span></div>';
      var v = off[i] ? x.rate * 0.75 : x.rate; tot += v; return '<div class="ln"><span>' + x.nm + ' · ' + NAMES[x.c][0] + (off[i] ? ' (25% off)' : '') + '</span><span>$' + v.toFixed(2) + '</span></div>'; }).join('') +
      '<div class="tt"><span>Each week</span><span>$' + tot.toFixed(2) + '</span></div><div class="sub">Direct debit, paid in advance. Tap See the numbers for what is due today.</div>';
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
  }
  function present() {
    var q = document.querySelector('#step2 .quote'); if (!q || document.getElementById('amaShow')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'amaShow'; b.textContent = 'Show the family (tablet view)';
    q.parentNode.insertBefore(b, q);
    var x = document.createElement('button'); x.type = 'button'; x.id = 'amaShowX'; x.textContent = 'Back to staff view'; document.body.appendChild(x);
    b.onclick = function () { document.body.classList.add('amaPresent'); window.scrollTo(0, 0); try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } catch (e) {} };
    x.onclick = function () { document.body.classList.remove('amaPresent'); try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} };
  }
  function draw() { document.querySelectorAll('.stu').forEach(cards); offer(); present(); }
  var q = 0; function soon() { clearTimeout(q); q = setTimeout(draw, 150); }
  document.addEventListener('change', soon, true); document.addEventListener('input', soon, true);
  new MutationObserver(function (m) { if (m.some(function (r) { return r.target && r.target.id === 'students'; })) soon(); }).observe(document.body, { childList: true, subtree: true });
  draw(); setTimeout(draw, 800);
  }).catch(function () {});
})();
