#!/usr/bin/env python3
"""12 Dec 2026 (Mark: "build this entire system and component in the OS so its native to the OS"): ONE-OFF. Makes site/mgmt.js,
AMA OS's own management dashboard, from the hub's renderer (HubUi #mgmt) in AMA OS colours. After this run site/mgmt.js is AMA OS's
own file: edit it there; do not run this again (it would overwrite AMA OS's changes)."""
import re, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'apps-script/HubUi.html').read_text()
L = src.split('\n')
ms = next(i for i, l in enumerate(L) if 'Management dashboard (#mgmt)' in l)
me = next(i for i in range(ms, len(L)) if L[i].startswith('function route(){'))
blk = '\n'.join(L[ms:me]).replace('document.getElementById(', '$(')
cls = set()
for c in re.findall(r'class=\\?["\']([^"\'\\]+)', blk): cls.update(c.split())
allcss = re.sub(r'/\*.*?\*/', '', '\n'.join(re.findall(r'<style>(.*?)</style>', src, re.S)), flags=re.S)
BARE = re.compile(r'^\s*\.[a-z]{1,3}\s*$')
def want(sel): return (any(re.search(r'\.' + re.escape(c) + r'(?![\w-])', sel) for c in cls) or 'hbMg' in sel) and not all(BARE.match(x) for x in sel.split(','))
css = '\n'.join(m.group(0) for m in re.finditer(r'([^{}@]+)\{([^{}]*)\}', allcss) if want(m.group(1)))
for mm in re.finditer(r'@media([^{]+)\{((?:[^{}]*\{[^{}]*\})+)\s*\}', allcss):
    inner = [r.group(0) for r in re.finditer(r'([^{}]+)\{([^{}]*)\}', mm.group(2)) if want(r.group(1))]
    if inner: css += '\n@media' + mm.group(1) + '{' + ''.join(inner) + '}'
# The hub draws on a dark page; AMA OS is light. Same layout, AMA OS colours.
MAP = [('rgba(255,255,255,.08)', 'rgba(16,40,25,.08)'), ('rgba(255,255,255,.04)', 'rgba(16,40,25,.04)'), ('rgba(255,255,255,.1)', 'rgba(16,40,25,.1)'),
       ('rgba(255,210,0,.04)', 'rgba(255,210,0,.10)'), ('rgba(0,0,0,.7)', 'rgba(10,30,20,.45)'),
       ('#0d1511', '#ffffff'), ('#141e18', '#f7f9f8'), ('#0f1712', '#f7f9f8'), ('#070a08', '#f3f5f4'), ('#26332a', '#e1e7e3'), ('#2c3b33', '#e1e7e3'),
       ('#3a4a40', '#cdd8d1'), ('#1d3326', '#e1e7e3'), ('#e8efe9', '#15241b'), ('#9fb3a6', '#566a5e'), ('#8fa697', '#566a5e'), ('#6f8a79', '#77897e'),
       ('#6fd39a', '#1B7A3D'), ('#7bd88f', '#1B7A3D'), ('#8fe3a8', '#1B7A3D'), ('#ff8f7a', '#c0392b'), ('#ff6b5e', '#c0392b'), ('#8fb8ff', '#1d4f91'),
       ('#ffd27a', '#8a6d00')]
def light(t):
    for a, b in MAP: t = t.replace(a, b)
    t = re.sub(r'color:\s*#fff(?![0-9a-fA-F])', 'color:#15241b', t)
    t = re.sub(r'(?<![-\w])color:\s*#ffd200', 'color:#8a6d00', t)
    return t
blk, css = light(blk), light(css)
VARS = '--bg:#f3f5f4;--panel:#ffffff;--panel2:#f7f9f8;--line:#e1e7e3;--line2:#cdd8d1;--gold:#ffd200;--ink:#15241b;--mute:#566a5e;--dim:#77897e;--green:#1B7A3D'
out = '''/* AMA OS management dashboard (12 Dec 2026, Mark: "build this entire system and component in the OS so its native to the OS").
   Started from the hub's dashboard (#mgmt) so every section, number and tap-through is kept; it is AMA OS's own file from here on.
   Numbers come from AMA OS (kind 'mgmt' and friends through window.AMAOS_HUBACT). Drawn inside its own shadow root so AMA OS's page
   styles and these never clash. Opened by AMA OS's Management dashboard screen: window.AMA_MGMT_NATIVE(element). */
(function(){
var MGCSS = ''' + json.dumps(css + '\n:host{display:block} *{box-sizing:border-box} button,select{font:inherit} table{border-collapse:collapse}') + ''', ROOT = null;
function $(i){ return (ROOT && ROOT.getElementById(i)) || document.getElementById(i); }
function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function user(){ return window.AMA_HUB_USER || (window.AMAOS_ME ? window.AMAOS_ME() : {}); }
try {
''' + blk + '''
} catch (e) { console.warn('management dashboard failed to load', e); }
window.AMA_MGMT_NATIVE = function(el){
  var host = el.querySelector('.mg-host');
  if (!host) { el.innerHTML = ''; host = document.createElement('div'); host.className = 'mg-host'; el.appendChild(host); ROOT = host.attachShadow({ mode: 'open' });
    ROOT.innerHTML = '<style>' + MGCSS + '</style><div class="hb" id="hbMgmt" style="''' + VARS + ''';color:var(--ink);font-family:inherit"><div id="hbMgBody"><div class="hb-empty">Loading...</div></div></div>'; }
  else ROOT = host.shadowRoot;
  renderMgmt();
};
})();
'''
(ROOT / 'site/mgmt.js').write_text(out)
print('site/mgmt.js', len(out) // 1024, 'KB')
