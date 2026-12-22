-- 22 Dec 2026 (Tate): compare AMA OS's camp screen (own tables) with the hub's copy. Read-only; saves to ama_os.cache 'campcompare'.
do $$ begin perform ama_os.refresh_call('campcompare'); exception when others then raise notice 'campcompare: %', sqlerrm; end $$;
