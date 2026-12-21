-- 22 Dec 2026 (Tate: "Record who's on"): who is signed in on each Yealink desk phone, so the Staff calls dashboard can say who took a call.
-- The phone's own SIP account never changes (it stays "phone voip" / "phone voip 2" in GHL, so Kate's transfers and the main number keep
-- ringing). Written by amaos-phone (Sign In / Sign Out keys on the phone), read by _shared/callstaff.ts.
create table if not exists ama_os.phone_desks (
  ghl_user   text primary key,             -- the GHL user the phone is signed in to
  line       text not null,                -- that user's name in GHL, e.g. "phone voip 2"
  key        text not null unique,         -- random, in the phone's Sign In / Sign Out links; making new links replaces it
  set_by     text not null default '',
  set_at     timestamptz not null default now()
);
create table if not exists ama_os.phone_signins (
  id          bigserial primary key,
  ghl_user    text not null,
  staff_email text not null,
  name        text not null,
  in_at       timestamptz not null default now(),
  until       timestamptz not null,        -- signs itself out then (10pm Sydney), with no timer to miss
  out_at      timestamptz                  -- signed out before that: the key, someone else signing in, or the same person moving phones
);
create index if not exists phone_signins_at on ama_os.phone_signins (ghl_user, in_at desc);
revoke all on ama_os.phone_desks, ama_os.phone_signins from public;
grant select, insert, update on ama_os.phone_desks, ama_os.phone_signins to ama_os_app;
grant usage, select on sequence ama_os.phone_signins_id_seq to ama_os_app;
