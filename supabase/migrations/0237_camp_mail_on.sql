-- 2 Jan 2027 (Tate: "on now for all"): AMA OS's own camp email is designed too. It sends nothing until camp moves from the hub (camp_native).
insert into ama_os.settings (key, value, set_by) values ('campmail_design', 'on', 'Tate 2 Jan, on for all')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
