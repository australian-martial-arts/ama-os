-- 27 Dec 2026: run by hand as the database owner, like 0201. Read only. Every Taekwondo belt EFC has given the Toolkit, for AMA OS's own
-- "Grading EFC" tab (feeds.ts). tk_students leaves about 110 of the grading students out (cb_students filters them); efc_grades has them all.
create or replace function ama_os.tk_grades()
returns table (efc_id text, programme text, belt text, promoted_on date, classes integer, updated_at timestamptz, dob text)
language sql stable security definer set search_path = public as $$
  select replace(g.member_key, 'efc:', ''), g.programme, g.belt, g.promoted_on, coalesce(g.attended_since_promoted, 0), g.updated_at, m.date_of_birth::text
    from public.efc_grades g join public.efc_members m on m.member_key = g.member_key
   where g.member_key like 'efc:%' and g.programme in ('Taekwondo', 'Taekwondo - Little Dragon');
$$;
do $$ begin
  revoke all on function ama_os.tk_grades() from public, anon, authenticated;
  grant execute on function ama_os.tk_grades() to ama_os_app;
end $$;
