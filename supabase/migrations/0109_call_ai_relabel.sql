-- 17 Dec 2026 (Tate: "transcript is still wrong"): labels now come back by line number; label every call again.
update ama_os.call_ai set labelled = false, tried_at = now() - interval '1 hour' where status = 'done';
