-- 9 Dec 2026 (Tate asked): 1000 Dojo Quest coins on Tate's test account only. Real families are not touched.
update ama_os.mh_game set state = jsonb_set(state, '{coins}', to_jsonb(coalesce((state->>'coins')::int, 0) + 1000)), updated_at = now()
  where member_id = 'TEST-TATE-1';
insert into ama_os.audit (actor, actor_login, role, action, detail)
  values ('Tate', '', 'staff', 'test coins', '{"member": "TEST-TATE-1", "coins": 1000}'::jsonb);
