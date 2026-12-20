-- 20 Dec 2026 (Tate: "make the back end ai receptionist better"): how long each AI receptionist lookup took, in milliseconds, so slow answers show up.
alter table ama_os.voice_calls add column if not exists ms integer;
