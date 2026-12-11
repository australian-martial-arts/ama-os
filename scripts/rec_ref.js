/* 11 Dec 2026 (Mark): the referral. Each student's "referred by" box (05 Referral, one line per student) looks up AMA members as you
   type, and the first student's box is filled from the trial's fact finding ("Referred by"). (The first version used the element id
   amaRefList, which the hub's referral code also uses for its own box, so the referral card came up empty. Now amaRefNames.) */
(function () {
  var ref = ''; try { var ff = JSON.parse(sessionStorage.getItem('ama_rec_ref') || 'null'); if (ff && Date.now() - ff.ts < 18e5) ref = String(ff.ref || '').trim(); } catch (e) {}
  if (/^(no|none|n\/a|na|-)$/i.test(ref)) ref = '';
  var touched = false, done = false, dl = document.createElement('datalist'); dl.id = 'amaRefNames'; document.body.appendChild(dl);
  var isBox = function (e) { return e && e.classList && e.classList.contains('amaRefBy'); };
  var hintOf = function (inp) { var h = inp.parentNode.querySelector('.amaRefHint'); if (!h) { h = document.createElement('div'); h.className = 'amaRefHint'; h.style.cssText = 'font-size:12px;color:#5a6b62;margin-top:4px'; h.textContent = 'Start typing a member’s name to look them up.'; inp.parentNode.appendChild(h); } return h; };
  var prep = function (inp) { if (inp.getAttribute('list') !== 'amaRefNames') { inp.setAttribute('list', 'amaRefNames'); inp.setAttribute('autocomplete', 'off'); hintOf(inp); } };
  (window.__amaOsReady || Promise.resolve()).then(function () {
    var n = 0, iv = setInterval(function () { var boxes = document.querySelectorAll('.amaRefBy'); if (++n > 80) clearInterval(iv); [].forEach.call(boxes, prep);
      if (ref && !done && !touched && boxes[0] && !boxes[0].value) { boxes[0].value = ref; boxes[0].dispatchEvent(new Event('input', { bubbles: true })); done = true; } }, 500);
  }).catch(function () {});
  document.addEventListener('focusin', function (e) { if (isBox(e.target)) prep(e.target); }, true);
  var t = 0, last = '';
  document.addEventListener('input', function (e) { var inp = e.target; if (!isBox(inp)) return; if (e.isTrusted) touched = true; prep(inp);
    var q = inp.value.trim(); clearTimeout(t); if (q.length < 3 || q === last) return;
    t = setTimeout(function () { last = q; (window.AMA_HUB_POST ? window.AMA_HUB_POST({ kind: 'famsearch', q: q }) : Promise.resolve(null)).then(function (r) {
      var w = q.toLowerCase().split(/\s+/)[0], names = []; ((r && r.items) || []).forEach(function (f) { (f.names || []).forEach(function (n) { if (n && n.toLowerCase().indexOf(w) > -1 && names.indexOf(n) < 0) names.push(n); }); });
      dl.innerHTML = names.slice(0, 12).map(function (n) { return '<option value="' + String(n).replace(/"/g, '&quot;') + '">'; }).join('');
      hintOf(inp).textContent = names.length ? names.length + ' match' + (names.length === 1 ? '' : 'es') + ': pick one from the list.' : 'No AMA family found with that name. Check the spelling.';
    }).catch(function () {}); }, 350); }, true);
})();
