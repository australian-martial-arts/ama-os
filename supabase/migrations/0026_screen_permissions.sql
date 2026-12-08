-- 8 Dec 2026 (Tate): a permission for every screen in the menu ('s.<menu id>'), so each one can be switched on or off per person on
-- Staff access. Filled from what each person sees today (their hub role's menu, plus the old screen permissions), so nobody's menu
-- changes on the day. The old screen-only permissions (evcal, updates, moves, reports) become screen switches and are taken out.
-- Someone with no screen switches at all (a new staff member) gets their hub role's menu until one is set (effectivePerms in amaos.ts).
alter table ama_os.permissions drop constraint if exists permissions_perm_check;

with st as (
  select s.email, lower(coalesce(s.hub_role, '')) as hr, s.role,
         array(select perm from ama_os.permissions p where p.email = s.email) as pm
  from ama_os.staff s
), screens(id, gate) as (values
  ('myday', null), ('today', null), ('check', null), ('appr', null), ('family', null), ('book', null), ('trials', null), ('close', null),
  ('newmem', null), ('referrals', null), ('absent', null), ('requests', null), ('holds', null), ('cancels', null), ('absvideo', null),
  ('attendance', null), ('promos', null), ('grading', null), ('ldg', null), ('prep', null), ('prepday', null), ('parties', null), ('camp', null),
  ('evcal', 'evcal'), ('privates', null), ('shop', null), ('ihub', null), ('revcal', null), ('playbook', null), ('clock', null), ('shifts', null),
  ('efc', null), ('ghl', null), ('pay', 'pay'), ('epb', 'mgmt'), ('hubreq', null), ('printreq', null), ('toolkit', null),
  ('mgmtd', 'reports'), ('efcchk', 'reports'), ('students', null), ('staffm', 'mgmt'), ('skillq', 'mgmt'), ('sales', 'mgmt'), ('marketing', 'mgmt'),
  ('mediaopt', 'mgmt'), ('retention', 'mgmt'), ('failpay', 'pay'), ('stars', 'mgmt'), ('mhub', 'mgmt'), ('staffcfg', 'mgmt'), ('partners', 'mgmt'),
  ('pno', 'mgmt'), ('cgd', 'mgmt'), ('updates', 'updates'), ('moves', 'moves'), ('gnums', 'mgmt'), ('conns', 'mgmt'), ('autos', 'mgmt')
), rolemenu(hr, ids) as (values
  ('instructor', array['myday','today','attendance','check','newmem','absvideo','book','shifts','clock','ihub','revcal','playbook','toolkit']),
  ('junior', array['myday','today','check','book','trials','close','newmem','referrals','family','attendance','absvideo','promos','shop','ihub',
                   'revcal','playbook','clock','shifts','efc','ghl','hubreq','printreq','toolkit'])
)
insert into ama_os.permissions (email, perm, set_by)
select st.email, 's.' || sc.id, 'from the old menu'
from st cross join screens sc left join rolemenu rm on rm.hr = st.hr
where not ('admin' = any (st.pm))
  and (rm.ids is null or sc.id = any (rm.ids))
  and (sc.gate is null or sc.gate = any (st.pm)
       or (sc.gate = 'reports' and 'mgmt' = any (st.pm))
       or (sc.gate = 'mgmt' and st.role = 'owner'))
on conflict do nothing;

delete from ama_os.permissions where perm in ('evcal', 'updates', 'moves', 'reports');
alter table ama_os.permissions add constraint permissions_perm_check check (perm ~ '^(admin|hub|pay|mgmt|recsend|trialrm|printboss|hubreqboss|access|diag|s\.[a-z0-9]+)$');
