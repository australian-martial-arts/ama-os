-- 30 Dec 2026 (Tate: "start make up classes for everyone jan 2027"): everyone starts at none, counted from the first full week of January.
insert into ama_os.settings (key, value, set_by) values ('makeup_from', '2027-01-04', 'Tate Heggaton-Klenner')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
