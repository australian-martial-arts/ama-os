-- 18 Dec 2026 (Tate): the AI that answers when nobody picks up. Its calls are saved as soon as it knows why they rang (live_until: still talking), so a
-- caller who hangs up halfway is still on the list; done_by is who ticked one off by hand.
alter table ama_os.callbacks add column if not exists live_until timestamptz;
alter table ama_os.callbacks add column if not exists done_by text;
