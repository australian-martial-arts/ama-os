-- 10 Dec 2026: keep each hub tab's column order (the mirror stores rows as jsonb, which doesn't keep key order),
-- so screens that show a tab's columns as they are in the sheet (management "names" lists) can be built by AMA OS.
alter table ama_os.mirror_runs add column if not exists cols text[];
