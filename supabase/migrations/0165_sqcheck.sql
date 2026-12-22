-- 22 Dec 2026 (Tate): read-only check that AMA OS's Square key works (lists locations; no payment). Saves to ama_os.cache 'sqcheck'.
do $$ begin perform ama_os.refresh_call('sqcheck'); exception when others then raise notice 'sqcheck: %', sqlerrm; end $$;
