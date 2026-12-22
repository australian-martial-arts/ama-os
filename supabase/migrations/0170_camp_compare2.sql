-- 22 Dec 2026: compare the camp screens again (read-only), now saving any error.
do $$ begin perform ama_os.refresh_call('campcompare'); exception when others then raise notice 'campcompare: %', sqlerrm; end $$;
