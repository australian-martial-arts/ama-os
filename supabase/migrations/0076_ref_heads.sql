-- 12 Dec 2026 (Mark): head instructors for referral gift cards, by school and day (Tate as owner on every one).
update ama_os.settings set value = '{"owner":"Tate","Marrickville":{"mon":"Mark","tue":"Mark","wed":"Mark","thu":"Hakan","fri":"Mark","sat":"Hakan","sun":"Mark"},"Sydenham":{"all":["Phu","Richard","Lincoln"]},"Sylvania":{"all":["Phu"]},"Concord":{"tue":"Gericho","thu":"Gericho","fri":"Phu"},"Auburn":{"mon":"Gericho","fri":"Gericho"}}',
  set_by = 'Mark (chat, 12 Dec 2:58pm)', set_at = now() where key = 'ref_heads';
