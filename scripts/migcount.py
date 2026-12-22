#!/usr/bin/env python3
"""12 Dec 2026 (Mark: "has this been updated yet?"): counts the Moving to AMA OS numbers from the code itself and writes them into
supabase/functions/_shared/migration.ts. Run before each deploy: python3 scripts/migcount.py
  total   = every kind of request the hub answers (Code.gs doPost body.kind)
  native  = those AMA OS answers itself (amaos-dash handles the kind before passing to the hub)
  viaHub  = in AMA OS but the hub still does the work
  hubOnly = not in AMA OS at all"""
import re, pathlib, datetime
R = pathlib.Path(__file__).resolve().parent.parent
code = (R / 'apps-script/Code.gs').read_text(); idx = (R / 'supabase/functions/amaos-dash/index.ts').read_text()
hub = set(re.findall(r"body\.kind === '([a-z0-9]+)'", code))
HK = set(re.findall(r'"([a-z0-9]+)"', re.search(r'HUB_KINDS = \[(.*?)\];', idx).group(1)))
nat = set(re.findall(r'kind === "([a-z0-9]+)"', idx))
for m in re.findall(r'\[((?:"[a-z0-9]+",?\s*)+)\]\.includes\(kind\)', idx): nat |= set(re.findall(r'"([a-z0-9]+)"', m))
# 23 Dec 2026: an action no AMA OS screen calls any more (its screen was rebuilt, or only a public page or timer uses it) is not "in AMA OS":
# it counts with the hub-only ones, so viaHub is just the staff actions AMA OS really hands to the hub.
import glob
SITE = ''.join(open(f).read() for f in glob.glob(str(R / 'site/**/*.js'), recursive=True) + glob.glob(str(R / 'site/**/*.html'), recursive=True))
W3K = set(re.findall(r'^  ([a-z0-9]+): \{ run', (R / 'supabase/functions/_shared/wave3.ts').read_text(), re.M))
used = {k for k in HK if k in W3K or re.search(r"['\"]%s['\"]" % k, SITE)}
HK = {k for k in HK if k in used or k in nat}
native = len(HK & nat & hub); via = len((HK & hub) - nat); only = len(hub - HK)
p = R / 'supabase/functions/_shared/migration.ts'; s = p.read_text()
# 22 Dec 2026: the kinds AMA OS passes to the hub, so the bar can count the ones that have since switched over by themselves (w3chk)
vk = ', '.join('"%s"' % k for k in sorted((HK & hub) - nat))
s = re.sub(r'  viaKinds: \[[^\]]*\],\n', '', s); s = s.replace('  lists: {', '  viaKinds: [' + vk + '],\n  lists: {', 1)
s = re.sub(r'actions: \{ total: \d+, native: \d+, viaHub: \d+, hubOnly: \d+ \}', f'actions: {{ total: {len(hub)}, native: {native}, viaHub: {via}, hubOnly: {only} }}', s, count=1)
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=11))).strftime('%Y-%m-%dT%H:%M:00+11:00')
s = re.sub(r'at: "[0-9T:+\-]+"', f'at: "{now}"', s, count=1)
p.write_text(s); print(f'total {len(hub)} native {native} viaHub {via} hubOnly {only}')
