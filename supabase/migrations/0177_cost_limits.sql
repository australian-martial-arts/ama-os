-- 22 Dec 2026 (bill review, limits approved by Tate): who each Claude request was for (staff email, or '' for timers and families),
-- so AMA OS can hold each staff member and the whole app to a daily AI budget (_shared/costguard.ts). The limits themselves live in
-- settings 'cost_limits' (defaults in costguard.ts); setting a value there changes it without a deploy, and each *_on is an off switch.
alter table ama_os.ai_usage add column if not exists who text not null default '';
create index if not exists ai_usage_who on ama_os.ai_usage (who, at desc) where who <> '';
