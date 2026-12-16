-- 15 Dec 2026 (Tate confirmed): staff linked to their own EFC record, so the tablet shows one name with clock in/out and classes.
insert into ama_os.staff_efc_link (staff_email, member_id, set_by) values
  ('deputy:27', 'aad3878c-c657-431f-8cc4-d5906e971632', 'Tate (via Claude)'),  -- Harry O'Reilly
  ('deputy:22', '37786215-50c7-45ca-997d-768ba63cb97d', 'Tate (via Claude)'),  -- Asia Esen
  ('deputy:43', '5ed35f61-82f5-465f-b3a1-b6c1369b50fb', 'Tate (via Claude)'),  -- Blake Rushworth
  ('deputy:24', 'b889bd16-13f3-430f-b5cb-8938b0a6d478', 'Tate (via Claude)'),  -- Josh Dyster
  ('deputy:37', 'e7958f1e-3fd1-43c5-b25b-48bf513f464d', 'Tate (via Claude)'),  -- Shelby Hatzistergos
  ('deputy:8',  'be6d3d12-8f40-4a8e-9ab5-e4c2dff514c5', 'Tate (via Claude)'),  -- Kai Hatzistergos
  ('deputy:16', '033b57e8-2ab3-4b0d-9e68-4b2319a862bc', 'Tate (via Claude)')   -- Madeleine Michaelsen
on conflict do nothing;
-- Bella Upcroft (her login is named after her mobile, so it is found by name; 16 Dec 2026: no phone numbers in the code)
insert into ama_os.staff_efc_link (staff_email, member_id, set_by)
select s.email, 'ee0d0cea-f191-4764-840f-ddc89aa9c153', 'Tate (via Claude)' from ama_os.staff s where s.name ilike 'Bella%' limit 1
on conflict do nothing;
