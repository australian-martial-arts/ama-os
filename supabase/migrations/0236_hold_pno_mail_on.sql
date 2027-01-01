-- 2 Jan 2027 (Tate: Mark OK'd the new look, "Switch both on"): the designed hold emails and Parents' Night Out email. Any other value = plain text, as before.
insert into ama_os.settings (key, value, set_by) values ('holdmail_design', 'on', 'Mark OK, via Tate 2 Jan'), ('eventmail_design', 'on', 'Mark OK, via Tate 2 Jan')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
