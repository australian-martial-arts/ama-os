-- 22 Dec 2026 (Tate: tasks on a person's next Deputy shift): one read-only look at Deputy's Task records (fields only), saved to cache 'deptaskinfo'
do $$ begin perform ama_os.refresh_call('deptaskinfo');
exception when others then raise notice 'deptaskinfo not run: %', sqlerrm; end $$;
