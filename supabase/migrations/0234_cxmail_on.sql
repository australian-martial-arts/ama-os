-- 2 Jan 2027: Mark OK'd the designed cancellation emails (told by Tate). 'on' = designed (_shared/cxmail.ts); any other value = plain text, as before.
insert into ama_os.settings (key, value, set_by) values ('cxmail_design', 'on', 'Mark OK, via Tate 2 Jan')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
