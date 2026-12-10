-- 9 Dec 2026 (Tate asked): Tate's test child goes to Purple belt (test record only, never in EFC).
update ama_os.mh_test_kids set belt = 'Purple Belt' where member_id = 'TEST-TATE-1';
insert into ama_os.audit (actor, actor_login, role, action, detail)
  values ('Tate', '', 'staff', 'test kid belt', '{"member": "TEST-TATE-1", "belt": "Purple Belt"}'::jsonb);
