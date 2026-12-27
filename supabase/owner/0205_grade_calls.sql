-- 27 Dec 2026: run by hand as the database owner, like 0201. Read only: the Toolkit's coloured belt grading calls (hub cb_calls_due), for
-- My day. The Toolkit's key stays inside the database. The Toolkit's own tables and functions are not changed. Re-running is safe.
create or replace function ama_os.tk_grade_calls()
returns table (call_id uuid, entry_id uuid, school text, parent text, mobile text, student text, belt_from text, belt_to text, grading_date date, reason text, note text, tries integer, callback_on date, for_admin boolean)
language sql stable security definer set search_path = public as $$
  select * from public.cb_calls_due((select skip_key from public.cb_settings where id = 1));
$$;
do $$ begin
  revoke all on function ama_os.tk_grade_calls() from public, anon, authenticated;
  grant execute on function ama_os.tk_grade_calls() to ama_os_app;
end $$;
