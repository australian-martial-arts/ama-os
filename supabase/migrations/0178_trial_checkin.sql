-- 23 Dec 2026 (Tate): trials check in on the class check-in tablets, so AMA OS knows who came without relying on staff.
-- A trial still not checked in once sign-in for their class closes: a call alert (Marrickville: Marrickville staff; another school
-- with a phone: that school's staff; no phone: the Marrickville admin on now). No outcome in time, or nobody to call: the
-- "sorry we missed" text and a priority card on Mady's and Bianca's My Day. One row per trial booking (GHL event).
create table if not exists ama_os.trial_noshow (
  ev_id       text primary key,          -- GHL appointment id
  ymd         date not null,
  school      text not null,
  cid         text not null default '',  -- GHL contact
  parent      text not null default '',
  kids        text not null default '',
  mobile      text not null default '',
  cls         text not null default '',
  start_at    timestamptz not null,
  stage       text not null default 'alerted', -- alerted | texted | came | sorted
  alerted_to  text[] not null default '{}',
  alerted_at  timestamptz,
  texted_at   timestamptz,
  sms_result  text not null default '',
  how         text not null default '',  -- how it was sorted (checked in late, after-trial check, call back ...)
  at          timestamptz not null default now()
);
create index if not exists trial_noshow_day on ama_os.trial_noshow (ymd, stage);

-- The family text is off until Mark OKs it and the hub's own same-day absent text is switched off at the same moment ('hub' = record only).
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('trial_noshow_text', 'Missed trial: text when nobody could call', 'The "sorry we missed" text to a family whose trial did not check in, when no one called them in time', null)
on conflict (key) do nothing;
