-- 2 Jan 2027 (Tate: "for everyone", "mark said yes"): messages after the joining form come from AMA OS for every family who signs from now on.
-- Families already in the GHL workflow finish there. Connections, "Messages after the joining form", hands it back.
insert into ama_os.settings (key, value, set_by, set_at) values ('join_flow', 'on', 'Tate (Mark OK''d)', now())
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = excluded.set_at;
