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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&family=Public+Sans:wght@400;500;600;700&display=swap"></noscript>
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
    // 29 Dec 2026 (Tate): the uniform and joining fees on their own (the page's own figures, promotion and special rate applied), so the
    // family's EFC link charges them as the sign-up fee and the first week as its own payment ("due today" can be out of step with weekly)
    try { if (typeof state !== 'undefined' && state && state.codes && typeof TIERS !== 'undefined') { var fees = state.codes.reduce(function (s, c) { return s + (TIERS[c] ? Number(TIERS[c].uniform || 0) + Number(TIERS[c].joining || 0) : 0); }, 0);
      fees = Math.max(0, fees + (Number(window.SP_FEE_DELTA) || 0)); // a member's special joining or uniform
      if (isFinite(fees) && out.joining_link_params) { out.joining_link_params += '&f=' + fees.toFixed(2);
        var ex = window.__amaExtra && Number(window.__amaExtra.delta) || 0; out.joining_link_params += '&x=' + ex.toFixed(2); } } /* referral discounts and management's one-offs */ } catch (e) {}
    // and each member's martial art (scripts/rec_art.js), so AMA OS enrols each child on the right EFC program and class group
    try { if (window.amaArts && out.joining_link_params) { var ar = window.amaArts(); if (ar.some(Boolean)) out.joining_link_params += '&a=' + ar.join(','); } } catch (e) {}
    // and how often they pay (scripts/rec_art.js): fortnightly is fq=2
    try { if (window.amaEveryVal && window.amaEveryVal() === '2' && out.joining_link_params) out.joining_link_params += '&fq=2'; } catch (e) {}
    try { if (window.amaFromVal && window.amaFromVal() === 'c' && out.joining_link_params) out.joining_link_params += '&pm=c'; } catch (e) {}
    // and "Start at a later date": the day, so the link's first payment falls on it
    try { var lc = document.getElementById('amaLaterChk'), ld = document.getElementById('amaLaterDate');
      if (lc && lc.checked && ld && /^\d{4}-\d{2}-\d{2}$/.test(ld.value) && out.joining_link_params) out.joining_link_params += '&ls=' + ld.value; } catch (e) {}
    // 29 Dec 2026 (Tate): once sent, the screen shows only the sent message (the recommendation above it goes)
    var onlyDone = function (on) {
      if (!on) { [].forEach.call(document.querySelectorAll('[data-ama-sent-hid]'), function (x) { x.style.display = ''; x.removeAttribute('data-ama-sent-hid'); }); return; }
      var n = document.getElementById('step3'); // hide everything beside the sent message (and its parents), but keep the header bar
      while (n && n.parentNode && n !== document.body) { [].forEach.call(n.parentNode.children, function (x) {
        if (x === n || /^(SCRIPT|STYLE|HEADER|LINK)$/.test(x.tagName) || x.id === 'amaOsBar' || x.querySelector('header') || x.style.display === 'none') return;
        x.style.display = 'none'; x.setAttribute('data-ama-sent-hid', '1'); }); n = n.parentNode; }
      window.scrollTo(0, 0); };
    setTimeout(function () { var s3 = document.getElementById('step3'); if (s3 && !s3.classList.contains('hide')) onlyDone(true); }, 0);
    api('amaos-dash', { act: 'recsend', fields: out }).then(function (j) {
      if (j && j.ok) { if (j.warn) { var d = document.getElementById('doneMsg'); if (d) d.textContent += ' ' + j.warn; } return; }
      var e2 = document.getElementById('err2'), s3 = document.getElementById('step3'), s2 = document.getElementById('step2'), b = document.getElementById('agree');
      onlyDone(false); if (s3) s3.classList.add('hide'); if (s2) s2.classList.remove('hide'); if (b) { b.disabled = false; b.textContent = 'Agree & send'; }
      if (e2) { e2.textContent = 'Not sent: ' + ((j && j.error) || 'AMA OS could not reach GHL') + '. Nothing went to the family. Try again, or tell the office before the family leaves.'; e2.classList.remove('hide'); }
    }).catch(function () { onlyDone(false); var e2 = document.getElementById('err2'); if (e2) { e2.textContent = 'Not sent: no connection. Nothing went to the family. Try again.'; e2.classList.remove('hide'); } document.getElementById('step3').classList.add('hide'); document.getElementById('step2').classList.remove('hide'); });
  });
  window.__amaOsReady = sb.auth.getSession().then(function (r) {
    if (!r.data || !r.data.session) { location.href = '/?next=recommend'; return Promise.reject('signin'); }
    return api('amaos-me', {});
  }).then(function (me) {
    if (!me || !me.name) throw new Error('signin');
    var first = String(me.name).trim().split(/\s+/)[0].toLowerCase();
    if (!me.recOn) { document.getElementById('amaOsWait').innerHTML = 'The recommendation tool in AMA OS is not switched on for you yet. Keep using the hub one for now.<br><br><a href="/">Back to AMA OS</a>'; throw new Error('off'); }
    // the page code reads the signed-in name from the hub session (special rates for Mark, Sarah and Busra; who recommended)
    try { localStorage.setItem('amaHubSession', JSON.stringify({ name: me.name, token: 'amaos', exp: Date.now() + 12 * 3600e3, mgmt: me.role === 'owner' || (me.perms || []).indexOf('mgmt') >= 0 || (me.perms || []).indexOf('admin') >= 0 })); } catch (e) {}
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
REF_SNIP = '<script>' + (ROOT / 'scripts/rec_ref.js').read_text() + '</script>'  # 11 Dec 2026: referral prefill and member lookup (per student)
MGMT_SNIP = '<script>' + (ROOT / 'scripts/rec_mgmt.js').read_text() + '</script>'  # 11 Dec 2026: management fee boxes in one folded panel
SMART_SNIP = '<script>' + (ROOT / 'scripts/rec_smart.js').read_text() + '</script>'  # 11 Dec 2026: smart recommendations (Gold / Kickstarter; 1 Per Week last, with a reason)
DESIGN_SNIP = '<script>' + (ROOT / 'scripts/rec_design.js').read_text() + '</script>'
ART_SNIP = '<script>' + (ROOT / 'scripts/rec_art.js').read_text() + '</script>'  # 29 Dec 2026: each member's martial art, for enrolling in EFC
PAYNOTE_SNIP = '<script>' + (ROOT / 'scripts/rec_paynote.js').read_text() + '</script>'  # 29 Dec 2026: special rate note, the family's own payment link  # 11 Dec 2026: the new design (cards, running offer, Show the family)
# 11 Dec 2026 (Mark): every manager and owner can adjust fees (was Mark, Sarah and Busra by name)
_m = "var MGMT = /^(mark|sarah|busra)\\\\b/i.test(me);"
assert _m in run, "MGMT line not found"
run = run.replace(_m, "var MGMT = /^(mark|sarah|busra)\\\\b/i.test(me) || !!(ss && ss.mgmt);")
EXIST_SNIP = '<script src="/oldrates.js"></script><script>' + (ROOT / 'scripts/rec_exist.js').read_text() + '</script>'  # 2 Jan 2027: a family that already trains; first, so it can stop a send
out = head + EXIST_SNIP + boot + run + FF_SNIP + REF_SNIP + SMART_SNIP + MGMT_SNIP + DESIGN_SNIP + PAYNOTE_SNIP + ART_SNIP + '</body></html>'
(ROOT / 'site/recommend/index.html').write_text(out)
print('site/recommend/index.html', len(out), 'bytes,', len(blocks), 'page blocks')
