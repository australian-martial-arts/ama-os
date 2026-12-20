-- 19 Dec 2026 (Tate): ama_ms.ms_team_arrived (arrival times on the home page's "On with you", for managers) is made by the database owner,
-- the ama_os_app login can't create functions in ama_ms: see supabase/owner/ms_team_arrived.sql. This only checks it is there.
do $$ begin
  if to_regprocedure('ama_ms.ms_team_arrived(uuid)') is null then
    raise exception 'ama_ms.ms_team_arrived is missing: run supabase/owner/ms_team_arrived.sql as the owner';
  end if;
end $$;
