-- 19 Dec 2026 (Tate): cancel in EFC the 10am Dragons & Ninjas booking (Marrickville, 19 Dec) that a check-in tablet
-- sign-in made by mistake and that was taken out of AMA OS's list (sign-in 629). Worked by efcUndoTick (_shared/efcundo.ts).
insert into ama_os.cache (key, data, at) values ('efcundo:629', '{"want": true, "by": "Tate"}'::jsonb, now())
on conflict (key) do nothing;
