-- 17 Dec 2026: calls relabelled by the old code in the minute before the new code went live; label them again.
update ama_os.call_ai set labelled = false, tried_at = now() - interval '1 hour' where status = 'done' and labelled and updated_at < '2026-12-17 12:24:00+00';
