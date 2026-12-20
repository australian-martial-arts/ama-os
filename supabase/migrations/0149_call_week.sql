-- 20 Dec 2026 (Tate: "weekly call report: what people rang about, what Kate couldn't answer, and how many calls became trials"):
-- how each answered call was sorted, once, by AI (_shared/voiceweek.ts): {by, topic, school, outcome, gaps: [...]}. Nothing is sent to anyone.
alter table ama_os.call_ai add column if not exists sorted jsonb;
alter table ama_os.call_ai add column if not exists sort_tries int not null default 0;
