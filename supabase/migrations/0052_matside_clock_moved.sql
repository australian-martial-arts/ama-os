-- 9 Dec 2026 (Tate): 0051's ama_os.ms_* functions belonged to ama_os_app (this script's login), which can't read Matside's rs_* tables,
-- so they failed ("permission denied for table rs_businesses"). They now live in schema ama_ms, owned by the owner of the rs_* tables
-- (supabase/owner/0051_matside_clock_owner.sql, run by an owner); ama_os_app may only run them. Remove the old copies.
drop function if exists ama_os.ms_extend(bigint, int);
drop function if exists ama_os.ms_add_shift(bigint, bigint, bigint, bigint, text);
drop function if exists ama_os.ms_reassign(bigint, bigint);
drop function if exists ama_os.ms_end(bigint, bigint, text);
drop function if exists ama_os.ms_start(bigint, bigint, bigint, bigint, text);
drop function if exists ama_os.ms_open(bigint);
drop function if exists ama_os.ms_ts_json(public.rs_timesheets);
drop function if exists ama_os.ms_today(date);
drop function if exists ama_os.ms_meta();
drop function if exists ama_os.ms_biz();
drop function if exists ama_os.ms_u(bigint);
drop function if exists ama_os.ms_n(uuid);
drop table if exists ama_os.ms_ids;
