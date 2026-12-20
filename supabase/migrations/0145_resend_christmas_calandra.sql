-- 20 Dec 2026 (Tate): resend "Christmas break at AMA [school]" (family email FMMXN280WN, 14 Dec, the closed dates) to Maria Calandra only
-- (parent of Gabriel Calandra-Kyd, Marrickville, muzchamp@gmail.com). Same email, Marrickville version, as the Sherry Lohmann resend (0129):
-- a one-family send worked by the family email timer (fmTick), shown on the Family emails screen as a resend of FMMXN280WN.
insert into ama_os.cache (key, data, at)
select 'fammail_FMCALANDRA1220',
  jsonb_build_object('id', 'FMCALANDRA1220', 'by', 'Tate Heggaton-Klenner', 'at', (extract(epoch from now()) * 1000)::bigint,
    'subject', o.data->'subject', 'html', o.data->'html', 'links', o.data->'links', 'of', 'FMMXN280WN',
    'items', jsonb_build_array(jsonb_build_object('cid', '4VHLLuYLJJ3TY0L3i812', 'email', 'muzchamp@gmail.com', 'first', 'Maria', 'school', 'Marrickville', 'st', ''))),
  now()
from ama_os.cache o where o.key = 'fammail_FMMXN280WN'
on conflict (key) do nothing;
insert into ama_os.audit (actor, actor_login, role, action, detail)
select 'Tate Heggaton-Klenner', '', 'staff', 'family email resend', '{"id": "FMCALANDRA1220", "of": "FMMXN280WN", "to": "muzchamp@gmail.com", "count": 1}'::jsonb
where exists (select 1 from ama_os.cache where key = 'fammail_FMCALANDRA1220' and coalesce((data->>'done')::boolean, false) = false);
