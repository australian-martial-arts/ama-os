-- 18 Dec 2026 (Tate: "clean up my day and calls back"): the three open callbacks are test calls to the AI receptionist
-- (Tate's own number, "Bob Ross", "Test Parent"). Marked done, not deleted, so they leave Home and My Day for everyone.
update ama_os.callbacks set status = 'done', done_at = now(), done_how = 'test call, cleared', done_by = 'Tate (cleanup)', live_until = null
where status = 'open' and id in (1, 2, 4);
