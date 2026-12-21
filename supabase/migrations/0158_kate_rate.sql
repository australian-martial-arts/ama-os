-- 22 Dec 2026 (Tate): GHL Voice AI costs US$0.224 a minute. Read by _shared/katecost.ts; can be changed on the AI receptionist screen (Costs).
insert into ama_os.settings (key, value, set_by, set_at) values ('kate_cost', '{"perMin":0.224}', 'Tate', now())
  on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
