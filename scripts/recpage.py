#!/usr/bin/env python3
"""8 Dec 2026 (Mark): build site/recommend/index.html, the staff recommendation tool running inside AMA OS.

It is the GHL /staff-recommend page's own code, unchanged (pages/rec/*.js and its form markup), so every price, promotion,
EFC link, referral and special-rate rule stays exactly as it is today. Only the edges change:
  - sign-in: the AMA OS session instead of the hub PIN gate (block 6)
  - hub calls (AMA_HUB_POST): through AMA OS
  - the hidden GHL intake form: a stand-in with the same fields; "Agree & send" posts those fields to AMA OS (act recsend),
    which saves them on the GHL contact and puts the contact into the same GHL workflow the form starts
    ("Enrolment 2026 - 1. Recommendation to Joining Link"), so the same joining-link text and email go out. One owner.
  - the hub's extra code (block 33 loader) is included directly from apps-script/Code.gs (recPageJs_, recBlackFridayJs_).
Run: python3 scripts/recpage.py
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
markup = (ROOT / 'pages/staff-recommend-markup.html').read_text()
theme = (ROOT / 'pages/staff-recommend-theme.css').read_text()  # the GHL page's own CSS for this tool
fields = json.loads((ROOT / 'pages/staff-recommend-fields.json').read_text())
blocks = sorted((ROOT / 'pages/rec').glob('rec-blocks-*.js'))
code = (ROOT / 'apps-script/Code.gs').read_text()

def fn_src(name):
    i = code.index('function ' + name + '(')
    j = code.index('\n}\n', i) + 2
    return code[i:j]

hub_js = '(' + fn_src('recPageJs_') + ')({});\n(' + fn_src('recBlackFridayJs_') + ')();'

# the stand-in intake form: same data-q names the page code fills in
inputs = []
for q, fid in fields.items():
    if q == 'referral':
        inputs.append('<input type="radio" data-q="referral" value="Yes"><input type="radio" data-q="referral" value="No">')
    elif q in ('recommendation_summary', 'why_-_problem_identified'):
        inputs.append(f'<textarea data-q="{q}"></textarea>')
    else:
        inputs.append(f'<input type="text" data-q="{q}">')
intake = ('<div id="amaIntake" class="form-builder--item" style="display:none" aria-hidden="true">' + ''.join(inputs) +
          '<button type="button" id="amaIntakeSubmit">Submit</button></div>')

head = '''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Recommendation - AMA OS</title>
<link rel="icon" type="image/png" href="https://assets.cdn.filesafe.space/mJHWOMMUzCTf7U6UVESA/media/6abcae596c64b8e488a7587f.png">
<style>body{margin:0;background:#f4f6f8}#amaOsBar{max-width:760px;margin:0 auto;padding:12px 16px 0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;display:flex;justify-content:space-between;align-items:center;color:#5b6670}
#amaOsBar a{color:#1B7A3D;font-weight:600;text-decoration:none}#amaOsWait{max-width:520px;margin:80px auto;padding:0 16px;font:16px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;text-align:center;color:#333}</style>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js"></script><script src="/config.js"></script>
<style>''' + theme + '''</style></head><body>'''

boot = r'''<div id="amaOsWait">Loading…</div>
<div id="amaOsApp" hidden><div id="amaOsBar"><a href="/">‹ Back to AMA OS</a><span id="amaOsWho"></span></div>
''' + markup.replace('href="/admin">Back</a>', 'href="/">Back</a>') + intake + r'''</div>
<script>
/* AMA OS edge: sign-in, hub calls and sending. Everything else below is the recommendation page's own code. */
(function () {
  var C = window.AMAOS_CONFIG || {}, sb = supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true } });
  var FIELDS = ''' + json.dumps(fields) + r''';
  function api(fn, body) { return sb.auth.getSession().then(function (r) { var s = r.data && r.data.session; if (!s) throw new Error('signin');
    return fetch(C.supabaseUrl + '/functions/v1/' + fn, { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token, apikey: C.supabaseAnonKey, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (x) { return x.json(); }); }); }
  window.AMAOS_API = api;
  // the page code calls the hub with AMA_HUB_POST (e.g. reclog): AMA OS runs it through the hub as this staff member
  window.AMA_HUB_POST = function (b) { return api('amaos-dash', { act: 'hub', body: b || {} }).then(function (j) { return j; }); };
  // "Agree & send": the page fills the intake fields, then clicks Submit. AMA OS sends them to GHL (same workflow as the GHL form).
  document.getElementById('amaIntakeSubmit').addEventListener('click', function () {
    var out = {};
    Object.keys(FIELDS).forEach(function (q) {
      if (q === 'referral') { var r = document.querySelector('#amaIntake [data-q="referral"]:checked'); if (r) out[q] = r.value; return; }
      var el = document.querySelector('#amaIntake [data-q="' + q + '"]'); if (el && String(el.value || '').trim() !== '') out[q] = el.value;
    });
    api('amaos-dash', { act: 'recsend', fields: out }).then(function (j) {
      if (j && j.ok) { if (j.warn) { var d = document.getElementById('doneMsg'); if (d) d.textContent += ' ' + j.warn; } return; }
      var e2 = document.getElementById('err2'), s3 = document.getElementById('step3'), s2 = document.getElementById('step2'), b = document.getElementById('agree');
      if (s3) s3.classList.add('hide'); if (s2) s2.classList.remove('hide'); if (b) { b.disabled = false; b.textContent = 'Agree & send'; }
      if (e2) { e2.textContent = 'Not sent: ' + ((j && j.error) || 'AMA OS could not reach GHL') + '. Nothing went to the family. Try again, or tell the office before the family leaves.'; e2.classList.remove('hide'); }
    }).catch(function () { var e2 = document.getElementById('err2'); if (e2) { e2.textContent = 'Not sent: no connection. Nothing went to the family. Try again.'; e2.classList.remove('hide'); } document.getElementById('step3').classList.add('hide'); document.getElementById('step2').classList.remove('hide'); });
  });
  window.__amaOsReady = sb.auth.getSession().then(function (r) {
    if (!r.data || !r.data.session) { location.href = '/?next=recommend'; return Promise.reject('signin'); }
    return api('amaos-me', {});
  }).then(function (me) {
    if (!me || !me.name) throw new Error('signin');
    var first = String(me.name).trim().split(/\s+/)[0].toLowerCase();
    if (!me.recOn) { document.getElementById('amaOsWait').innerHTML = 'The recommendation tool in AMA OS is not switched on for you yet. Keep using the hub one for now.<br><br><a href="/">Back to AMA OS</a>'; throw new Error('off'); }
    // the page code reads the signed-in name from the hub session (special rates for Mark, Sarah and Busra; who recommended)
    try { localStorage.setItem('amaHubSession', JSON.stringify({ name: me.name, token: 'amaos', exp: Date.now() + 12 * 3600e3 })); } catch (e) {}
    document.getElementById('amaOsWho').textContent = me.name;
    document.getElementById('amaOsWait').hidden = true; document.getElementById('amaOsApp').hidden = false;
    var st = document.getElementById('staff'); if (st && st.tagName === 'SELECT') { var f = String(me.name).split(' ')[0]; [].some.call(st.options, function (o) { if (o.value.split(' ')[0].toLowerCase() === f.toLowerCase()) { st.value = o.value; return true; } }); }
  });
})();
</script>
'''

# run the page code only once AMA OS has signed the person in: each block becomes a real script (so they share globals, as on GHL)
run = '<script>window.__amaOsReady.then(function(){var B=' + json.dumps([b.read_text() for b in blocks] + [hub_js]) + ', N=' + json.dumps([b.name for b in blocks] + ['hub js']) + ';' + \
    'B.forEach(function(src,i){var s=document.createElement("script");s.textContent=src+"\\n//# sourceURL="+N[i];document.body.appendChild(s);});' + \
    'window.dispatchEvent(new Event("load"));}).catch(function(){});</script>'
FF_SNIP = '<script>/* 11 Dec 2026 (Mark: "it\'s not prefilling"): the fact finding from the trial booking fills Why, Why now, How important, Timeframe and Decision maker */\n(function () { var ff = null; try { ff = JSON.parse(localStorage.getItem(\'ama_rec_ff\') || \'null\'); } catch (e) {} if (!ff || !ff.ts || Date.now() - ff.ts > 18e5) return;\n  try { localStorage.removeItem(\'ama_rec_ff\'); } catch (e) {}\n  var set = function (id, v) { var e = document.getElementById(id); if (!e || !v || String(e.value || \'\').trim()) return; v = String(v).trim();\n    if (e.tagName === \'SELECT\') { var o = [].filter.call(e.options, function (x) { return x.value.toLowerCase() === v.toLowerCase() || x.text.toLowerCase() === v.toLowerCase(); })[0]; if (!o) return; e.value = o.value; } else e.value = v;\n    e.dispatchEvent(new Event(\'input\', { bubbles: true })); e.dispatchEvent(new Event(\'change\', { bubbles: true })); };\n  window.__amaOsReady.then(function () { setTimeout(function () {\n    set(\'why\', [ff.whyCat, ff.why].filter(Boolean).join(\' - \')); set(\'whynow\', ff.whyNow); set(\'score\', String(ff.score || \'\').replace(/\\D.*$/, \'\')); set(\'tf\', ff.tf); set(\'dm\', ff.dm);\n  }, 900); }).catch(function () {});\n})();</script>'  # 11 Dec 2026: fact finding prefill
REF_SNIP = '<script>/* 11 Dec 2026 (Mark): the referral. Filled in from the trial\'s fact finding ("Referred by"), and a lookup of AMA members as you type.\n   The page rebuilds the referral row, so this works on whichever box is there (no fixed element). */\n(function () {\n  var ref = \'\'; try { var ff = JSON.parse(sessionStorage.getItem(\'ama_rec_ref\') || \'null\'); if (ff && Date.now() - ff.ts < 18e5) ref = String(ff.ref || \'\').trim(); } catch (e) {}\n  if (/^(no|none|n\\/a|na|-)$/i.test(ref)) ref = \'\';\n  var touched = false, dl = document.createElement(\'datalist\'); dl.id = \'amaRefList\'; document.body.appendChild(dl);\n  var hintOf = function (inp) { var h = inp.parentNode.querySelector(\'.amaRefHint\'); if (!h) { h = document.createElement(\'div\'); h.className = \'amaRefHint\'; h.style.cssText = \'font-size:12px;color:#5a6b62;margin-top:4px\'; h.textContent = \'Start typing a member’s name to look them up.\'; inp.parentNode.appendChild(h); } return h; };\n  var prep = function (inp) { if (inp.getAttribute(\'list\') !== \'amaRefList\') { inp.setAttribute(\'list\', \'amaRefList\'); inp.setAttribute(\'autocomplete\', \'off\'); hintOf(inp); } };\n  window.__amaOsReady.then(function () {\n    var n = 0, iv = setInterval(function () { var inp = document.getElementById(\'refName\'), yn = document.getElementById(\'refYN\'); if (++n > 60) clearInterval(iv); if (!inp || !yn) return; prep(inp);\n      if (ref && !touched && !inp.value) { if (yn.value !== \'Yes\') { yn.value = \'Yes\'; yn.dispatchEvent(new Event(\'change\', { bubbles: true })); } inp.value = ref; inp.dispatchEvent(new Event(\'input\', { bubbles: true })); } }, 500);\n  }).catch(function () {});\n  document.addEventListener(\'change\', function (e) { if (e.isTrusted && e.target && (e.target.id === \'refYN\' || e.target.id === \'refName\')) touched = true; }, true);\n  document.addEventListener(\'focusin\', function (e) { if (e.target && e.target.id === \'refName\') prep(e.target); }, true);\n  var t = 0, last = \'\';\n  document.addEventListener(\'input\', function (e) { var inp = e.target; if (!inp || inp.id !== \'refName\') return; if (e.isTrusted) touched = true; prep(inp);\n    var q = inp.value.trim(); clearTimeout(t); if (q.length < 3 || q === last) return;\n    t = setTimeout(function () { last = q; (window.AMA_HUB_POST ? window.AMA_HUB_POST({ kind: \'famsearch\', q: q }) : Promise.resolve(null)).then(function (r) {\n      var w = q.toLowerCase().split(/\\s+/)[0], names = []; ((r && r.items) || []).forEach(function (f) { (f.names || []).forEach(function (n) { if (n && n.toLowerCase().indexOf(w) > -1 && names.indexOf(n) < 0) names.push(n); }); });\n      dl.innerHTML = names.slice(0, 12).map(function (n) { return \'<option value="\' + String(n).replace(/"/g, \'&quot;\') + \'">\'; }).join(\'\');\n      var cur = document.getElementById(\'refName\'); if (cur) hintOf(cur).textContent = names.length ? names.length + \' match\' + (names.length === 1 ? \'\' : \'es\') + \': pick one from the list.\' : \'No AMA family found with that name. Check the spelling.\';\n    }).catch(function () {}); }, 350); }, true);\n})();</script>'  # 11 Dec 2026: referral prefill and member lookup
SMART_SNIP = '<script>' + (ROOT / 'scripts/rec_smart.js').read_text() + '</script>'  # 11 Dec 2026: smart recommendations (Gold / Kickstarter; 1 Per Week last, with a reason)
out = head + boot + run + FF_SNIP + REF_SNIP + SMART_SNIP + '</body></html>'
(ROOT / 'site/recommend/index.html').write_text(out)
print('site/recommend/index.html', len(out), 'bytes,', len(blocks), 'page blocks')
