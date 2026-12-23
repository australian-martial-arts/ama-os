-- 23 Dec 2026 (Tate: calls stuck on "Being read"): the main AI key ran out of credit and calls were not moved to the backup key, so
-- reading stopped and many calls used up their 12 tries. claude.ts moves to the backup key again; this puts those calls back in the queue once.
update ama_os.call_ai set tries = 0, tried_at = now() - interval '11 minutes'
 where status = 'waiting' and error ilike '%credit balance%' and at > now() - interval '3 days';
