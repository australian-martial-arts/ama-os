-- 16 Dec 2026: check-in tablet ids are uuids, so the screen's device_id is text (it was bigint, and every tablet check-in failed).
alter table ama_os.disp_screens alter column device_id type text using device_id::text;
