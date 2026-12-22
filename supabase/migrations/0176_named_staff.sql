-- 22 Dec 2026 (security review H5, Tate: "yes"): owner and management checks go by first name ("mark", "tate", "sarah"...). Tie each of
-- those first names to the staff email that holds it today, so adding or renaming someone to "Mark ..." can't borrow Mark's powers
-- (requireStaff gives them a "?" first name instead). Only names held by exactly one active staff member are tied.
-- To change who holds a name later, update this setting (Staff access doesn't change it).
insert into ama_os.settings (key, value, set_by, set_at)
select 'named_staff', coalesce(jsonb_object_agg(f, e), '{}'::jsonb)::text, 'security review', now()
from (select lower(split_part(trim(name), ' ', 1)) f, min(lower(trim(email))) e, count(*) n
      from ama_os.staff where active and email like '%@%' group by 1) x
where n = 1 and f = any (array['mark', 'tate', 'sarah', 'hakan', 'busra', 'ridvan', 'laurie', 'phu', 'bianca', 'mady'])
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
