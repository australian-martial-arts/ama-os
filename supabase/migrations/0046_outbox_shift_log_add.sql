-- 9 Dec 2026 (Tate): Replacements and the check-in tablet logged to the hub's Shift changes tab with 'set' (change an existing row),
-- so the hub answered "Row not found" and kept retrying. Those log lines are new rows: send them again as 'add'.
update ama_os.hub_outbox set op = 'add', result = null, taken_at = null
where tab = 'Shift changes' and op = 'set' and done_at is null and result like 'Row not found%';
