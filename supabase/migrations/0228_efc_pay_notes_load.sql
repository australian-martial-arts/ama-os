-- 30 Dec 2026 (Tate: "Go live & add notes"): the breakdowns are loaded from the database side (as 0222 and 0225 do), this table only.
-- They go in as 'held', which the job never sends; a note goes to EFC only once its row is changed to 'queued'.
grant select, insert, update on ama_os.efc_pay_notes to postgres;
insert into ama_os.settings (key, value, set_by, set_at) values ('efc_pay_notes', 'on', 'Tate 30 Dec', now())
  on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now();
