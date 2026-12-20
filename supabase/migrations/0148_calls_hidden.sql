-- 20 Dec 2026 (Tate: "remove my call from it, remove that call"): a call can be hidden from AMA OS's call lists (kept, not deleted).
-- Hides Tate's own 12:26 pm call on 20 Dec 2026 and clears the AI note on it.
alter table ama_os.calls add column if not exists hidden boolean not null default false;
update ama_os.calls set hidden = true where id = '0aOpS0l1EmDUhZh12jse';
update ama_os.call_ai set summary = '', why = '', problem = false, kind = 'none', severity = 'low', transcript = '[]'::jsonb, updated_at = now()
  where call_id = '0aOpS0l1EmDUhZh12jse';
