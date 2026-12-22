-- 22 Dec 2026: the one-off PIN text to 24 staff (exact text OK'd by Mark, via Tate: "yes send"). Each person once only (flow_sends 'pinprep');
-- results (names only, no links) in ama_os.cache 'pinprep'.
do $$ begin perform ama_os.refresh_call('pinprep'); exception when others then raise notice 'pinprep: %', sqlerrm; end $$;
