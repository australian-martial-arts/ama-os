-- 8 Dec 2026 (Tate): AMA OS permissions, the same idea as the Toolkit's app_permissions. One row per staff login (ama_os.staff.email)
-- and permission; 'admin' means every permission. Replaces the first-name lists in the app and the edge functions. Edited on the
-- Automations screen (Staff access) by anyone with 'access'. Filled from those lists so nobody's access changes on the day.
create table if not exists ama_os.permissions (
  email   text not null,
  perm    text not null check (perm in ('admin','hub','pay','mgmt','reports','updates','moves','evcal','recsend','trialrm',
                                        'printboss','hubreqboss','access','diag')),
  set_by  text,
  set_at  timestamptz not null default now(),
  primary key (email, perm));
create index if not exists permissions_email on ama_os.permissions (email);
revoke all on ama_os.permissions from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on ama_os.permissions from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on ama_os.permissions from authenticated'; end if;
end $$;

-- Today's access, by first name (every staff row with that first name, so a second login keeps the same access).
-- hub: Mark and Tate always, plus the people Mark switched on (settings 'hub_open'), never Bianca.
insert into ama_os.permissions (email, perm, set_by)
select s.email, x.perm, 'from the old lists'
from ama_os.staff s
join (values
  ('admin',      array['mark','tate']),
  ('hub',        array['mark','tate']),
  ('pay',        array['mark','sarah','hakan','ridvan','busra','tate']),
  ('mgmt',       array['mark','sarah','hakan','ridvan','tate']),
  ('reports',    array['mark','sarah','hakan','ridvan','tate','busra','laurie','phu']),
  ('updates',    array['mark','hakan','sarah','busra','ridvan','tate']),
  ('moves',      array['mark','tate']),
  ('evcal',      array['mark','tate','laurie']),
  ('recsend',    array['mark','tate','sarah']),
  ('trialrm',    array['mark','mady','bianca','sarah','busra']),
  ('printboss',  array['mark','laurie','tate']),
  ('hubreqboss', array['mark','tate']),
  ('access',     array['mark','tate']),
  ('diag',       array['mark','tate'])
) as x(perm, firsts) on lower(split_part(trim(s.name), ' ', 1)) = any (x.firsts)
on conflict do nothing;

insert into ama_os.permissions (email, perm, set_by)
select s.email, 'hub', 'from hub_open'
from ama_os.staff s, ama_os.settings t
where t.key = 'hub_open'
  and lower(split_part(trim(s.name), ' ', 1)) = any (string_to_array(replace(t.value, ' ', ''), ','))
  and lower(split_part(trim(s.name), ' ', 1)) <> 'bianca'
on conflict do nothing;
