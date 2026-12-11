#!/usr/bin/env python3
"""12 Dec 2026 (Mark: "where is executive meeting section built for the monday meeting?"): ONE-OFF. Makes site/exec.js, AMA OS's own
Executive meeting and Year to date pages, from the hub's (HubUi), in AMA OS colours. After this run site/exec.js is AMA OS's own file:
edit it there; do not run this again (it would overwrite AMA OS's changes)."""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
L = (ROOT / 'apps-script/HubUi.html').read_text().split('\n')
s = next(i for i, l in enumerate(L) if 'EXECUTIVE MEETING page (Monday 12pm)' in l)
e = next(i for i in range(s, len(L)) if L[i].startswith('  setInterval(function(){') and i > s + 150)  # the hub dashboard tile hook: not used in AMA OS
end = next(i for i in range(e, len(L)) if L[i].startswith('})();'))
blk = '\n'.join(L[s:e])
MAP = [('rgba(3,6,4,.86)', 'rgba(10,30,20,.45)'), ('#0d1511', '#ffffff'), ('#0b120e', '#f7f9f8'), ('#0f1712', '#ffffff'), ('#243f2e', '#e1e7e3'),
       ('#1d3326', '#e1e7e3'), ('#2c3b33', '#cdd8d1'), ('#e8efe9', '#15241b'), ('#8fa697', '#566a5e'), ('#9fb3a6', '#566a5e'), ('#7ed79a', '#1B7A3D'),
       ('#6fd39a', '#1B7A3D'), ('#ff8f7a', '#c0392b'), ('#ff6b5e', '#c0392b'), ('#8fb8ff', '#1d4f91')]
for a, b in MAP: blk = blk.replace(a, b)
blk = blk.replace(".ex-box h3{margin:22px 0 6px;font-size:15px;color:#ffd200", ".ex-box h3{margin:22px 0 6px;font-size:15px;color:#1B7A3D")
blk = blk.replace("color:#ffd200", "color:#8a6d00").replace("background:#ffd200;color:#ffffff", "background:#ffd200;color:#15241b")
blk = blk.replace("location.hash === '#exec') history.replaceState(null, '', '#mgmt')", "false) {}")
out = '''/* AMA OS Executive meeting and Year to date (12 Dec 2026, Mark). Started from the hub's pages so every section is kept; AMA OS's own
   file from here on (scripts/execnative.py made it once). Notes and actions are saved by AMA OS (amaos-dash kinds execget, execnote,
   execaction). Opened from the menu: window.AMA_EXEC_OPEN() and window.AMA_YTD_OPEN(). Start meeting and the AI notes: site/meeting.js. */
''' + blk + '''
  window.AMA_EXEC_OPEN = function(meeting){ loadExec(meeting); };
  window.AMA_YTD_OPEN = function(){ loadYtd(); };
  window.AMA_EXEC_REDRAW = function(){ if (E) loadExec(E.meeting); };
  window.AMA_EXEC_STATE = function(){ return E; };
})();
'''
(ROOT / 'site/exec.js').write_text(out)
print('site/exec.js', len(out) // 1024, 'KB')
