-- 22 Dec 2026 (Tate): copy the hub's camp bookings into AMA OS's own tables and compare (the camp switch stays OFF; nothing is sent).
do $$ begin perform ama_os.refresh_call('campimport'); exception when others then raise notice 'campimport: %', sqlerrm; end $$;
