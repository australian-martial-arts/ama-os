-- 2 Jan 2027 (Tate: "deploy turned on"): messages after the joining form come from AMA OS for names with "test" only. Everyone else stays with
-- the GHL workflow until Mark has OK'd the wording and it is switched on for everyone in Connections. A choice already made there is kept.
insert into ama_os.settings (key, value, set_by, set_at) values ('join_flow', 'test', 'Tate (deploy)', now()) on conflict (key) do nothing;
