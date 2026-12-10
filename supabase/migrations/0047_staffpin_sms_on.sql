-- 9 Dec 2026: Mark OK'd the text for the "choose your own PIN" link (sent through GHL from Staff access):
-- "AMA: Hi {first}, choose your AMA staff PIN here: {link} The link works once and runs out in 3 days."
insert into ama_os.settings (key, value, set_by, set_at) values ('staffpin_sms', '{"on":true}', 'Tate (Mark OK''d the text)', now())
  on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
insert into ama_os.audit (actor, actor_login, role, action, detail)
  values ('Tate', '', 'staff', 'staff pin text setting', '{"on": true, "why": "Mark OK''d the text"}'::jsonb);
