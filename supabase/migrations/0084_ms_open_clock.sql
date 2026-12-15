-- 15 Dec 2026 (Tate): ama_ms.ms_open_clock (the home card's clock-in with no shift) is made by the database owner, as the
-- ama_os_app login can't create functions in ama_ms: see supabase/owner/ms_open_clock.sql. This only checks it is there.
do $$ begin
  if to_regprocedure('ama_ms.ms_open_clock(uuid,text,text)') is null then
    raise exception 'ama_ms.ms_open_clock is missing: run supabase/owner/ms_open_clock.sql as the owner';
  end if;
end $$;
