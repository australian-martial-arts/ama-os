"""Turns content/staff-onboarding.txt into the Staff Onboarding course (JSON) and its migration seed.
Format: '# Module | minutes | tagline' , '## Lesson', then lines 'kind: ...'. Lists use ' ~ ' between items.
q:/s: 'question | *right | wrong | wrong :: why'. Run: python3 scripts/onboarding.py supabase/migrations/00NN_staff_onboarding_update.sql (a new file for each change)"""
import json, re, sys
src = open('content/staff-onboarding.txt', encoding='utf-8').read().split('\n')
mods, m, l = [], None, None
def items(s): return [x.strip() for x in s.split(' ~ ') if x.strip()]
for raw in src:
    line = raw.rstrip()
    if not line.strip(): continue
    if line.startswith('# '):
        parts = [x.strip() for x in line[2:].split('|')]
        m = {'title': parts[0], 'mins': int(parts[1]), 'tag': parts[2], 'key': parts[3] if len(parts) > 3 else '', 'lessons': [], 'ack': []}
        mods.append(m); l = None; continue
    if line.startswith('## '):
        l = {'title': line[3:].strip(), 'blocks': []}; m['lessons'].append(l); continue
    k, _, v = line.partition(': '); v = v.strip()
    if k == 'ack': m['ack'] = items(v); continue
    if k in ('q', 's'):
        body, _, why = v.partition(' :: '); ps = [x.strip() for x in body.split(' | ')]
        opts = [{'t': o.lstrip('*').strip(), 'ok': o.startswith('*')} for o in ps[1:]]
        assert sum(o['ok'] for o in opts) == 1, line
        l['blocks'].append({'k': k, 'q': ps[0], 'opts': opts, 'why': why.strip()}); continue
    if k in ('l', 'steps', 'roles', 'check'):
        h, _, it = v.partition(' | '); l['blocks'].append({'k': k, 'h': h.strip(), 'items': items(it)}); continue
    if k in ('is', 'isnot', 'quote'): l['blocks'].append({'k': k, 'items': items(v)}); continue
    if k == 'inj':
        ps = [x.strip() for x in v.split(' | ')]; l['blocks'].append({'k': 'inj', 'h': ps[0], 'looks': ps[1], 'do': ps[2], 'dont': ps[3], 'esc': ps[4]}); continue
    if k in ('p', 'h', 'mind', 'rule'): l['blocks'].append({'k': k, 't': v}); continue
    sys.exit('unknown line: ' + line)
course = {'title': 'Staff Onboarding', 'version': '2027.1', 'modules': mods}
js = json.dumps(course, ensure_ascii=False)
assert '$ob$' not in js
out = sys.argv[1] if len(sys.argv) > 1 else ''
if out:  # a content update: a new migration that only replaces the course
    open(out, 'w').write('-- Staff Onboarding content update, made by scripts/onboarding.py from content/staff-onboarding.txt.\n'
        "insert into ama_os.onb_course (id, data) values ('staff', $ob$" + js + "$ob$::jsonb)\non conflict (id) do update set data = excluded.data, updated_at = now();\n")
    print('wrote', out); sys.exit(0)
open('supabase/migrations/0040_staff_onboarding.sql', 'w').write(
"""-- 9 Dec 2026 (Mark): the Staff Onboarding course, rebuilt in AMA OS from the GHL "Staff Onboarding 2026" course (content kept, re-laid out
-- with checks, judgement calls and sign-offs). Made by scripts/onboarding.py from content/staff-onboarding.txt.
create table if not exists ama_os.onb_course (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists ama_os.onb_progress (
  email text not null, name text not null default '', item text not null, -- 'm1l3' lesson read, 'm1q3' check passed, 'm1ack' module signed
  at timestamptz not null default now(), tries int not null default 1, primary key (email, item));
create table if not exists ama_os.onb_signoff (
  id bigserial primary key, email text not null, name text not null, typed_name text not null, version text not null,
  statements jsonb not null default '[]'::jsonb, signed_at timestamptz not null default now());
revoke all on ama_os.onb_course, ama_os.onb_progress, ama_os.onb_signoff from public;
insert into ama_os.onb_course (id, data) values ('staff', $ob$""" + js + """$ob$::jsonb)
on conflict (id) do update set data = excluded.data, updated_at = now();
""")
print(len(mods), sum(len(x['lessons']) for x in mods), sum(1 for x in mods for y in x['lessons'] for b in y['blocks'] if b['k'] == 'q'), sum(1 for x in mods for y in x['lessons'] for b in y['blocks'] if b['k'] == 's'), len(js))
