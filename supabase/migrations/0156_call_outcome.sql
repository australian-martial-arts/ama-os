-- 21 Dec 2026 (Tate: "a calls dashboard ... who answers the most ... and the positivity of those calls"): each call's outcome from its transcript
-- (good = the caller got what they needed, okay = neutral or a clear next step, poor = not sorted or the caller left unhappy). Read by _shared/callstaff.ts.
alter table ama_os.call_ai add column if not exists outcome text;
