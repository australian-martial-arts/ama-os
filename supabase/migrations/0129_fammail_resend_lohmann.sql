-- 19 Dec 2026 (Tate): resend "Christmas break at AMA [school]" (family email FMMXN280WN, 14 Dec) to Sherry Lohmann's family only.
-- It went to millie_812@hotnail.com (a typo in EFC); this is the same email, Concord version, to millie_812@hotmail.com.
-- A one-family send worked by the family email timer (fmTick), shown on the Family emails screen as a resend of FMMXN280WN.
insert into ama_os.cache (key, data, at)
select 'fammail_FMLOHMANN1219',
  jsonb_build_object('id', 'FMLOHMANN1219', 'by', 'Tate Heggaton-Klenner', 'at', (extract(epoch from now()) * 1000)::bigint,
    'subject', o.data->'subject', 'html', o.data->'html', 'links', o.data->'links', 'of', 'FMMXN280WN',
    'items', jsonb_build_array(jsonb_build_object('cid', 'O1MjYVfVtj97J3CPJoNi', 'email', 'millie_812@hotmail.com', 'first', 'Millie', 'school', 'Concord', 'st', ''))),
  now()
from ama_os.cache o where o.key = 'fammail_FMMXN280WN'
on conflict (key) do nothing;
insert into ama_os.audit (actor, actor_login, role, action, detail)
select 'Tate Heggaton-Klenner', '', 'staff', 'family email resend', '{"id": "FMLOHMANN1219", "of": "FMMXN280WN", "to": "millie_812@hotmail.com", "count": 1}'::jsonb
where exists (select 1 from ama_os.cache where key = 'fammail_FMLOHMANN1219' and coalesce((data->>'done')::boolean, false) = false);
