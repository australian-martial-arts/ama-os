-- 19 Dec 2026 (Tate: "make the birthday party system in AMA OS so they book the party, the invites get generated, the waiver link gets
-- generated and they get an SMS and email to access it, the waiver should also be placed on the invitation, then when they come in they
-- either sign in from their responses for the party or if needed sign up").
-- One invitation per party (party_id is the Id on the hub's "Parties" tab, the party AMA OS already runs). `token` opens the invitation
-- (site/party/invite/?t=): RSVP and the waiver, signed. `door` opens the party's check-in (site/party/?d=) for the tablet on the day.
-- The party's details are copied in when the invitation is made (and again on "Update from the party"), so the public pages never read
-- the hub. Each RSVP or door sign-up is a party_guests row: the parent, their children, the signature, and when they were checked in.
create table if not exists ama_os.party_invites (
  party_id text primary key,
  token text not null unique,
  door text not null unique,
  child text not null default '',
  turning text not null default '',
  ymd date,
  start_hm text not null default '',
  end_hm text not null default '',
  school text not null default '',
  host_name text not null default '',
  host_mobile text not null default '',
  host_email text not null default '',
  message text not null default '',
  design text not null default '',  -- one of AMA's Canva invitations (site/party/designs.js), '' for the plain AMA one
  rsvp_by date,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sms_at timestamptz,
  email_at timestamptz,
  sent_by text not null default ''
);
create table if not exists ama_os.party_guests (
  id bigserial primary key,
  party_id text not null references ama_os.party_invites (party_id),
  rsvp text not null default 'yes',          -- yes | no
  parent text not null default '',
  phone text not null default '',
  email text not null default '',
  kids jsonb not null default '[]'::jsonb,   -- the children's names
  notes text not null default '',            -- allergies or anything the host should know
  signature text not null default '',        -- PNG data URL of the parent's signature on the waiver
  waiver text not null default '',           -- the exact waiver they signed
  signed_at timestamptz,
  source text not null default 'rsvp',       -- rsvp (from the invitation) | door (signed up on the day)
  created_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_in_by text not null default ''
);
create index if not exists party_guests_party on ama_os.party_guests (party_id);
grant select, insert, update, delete on ama_os.party_invites, ama_os.party_guests to ama_os_app;
grant usage, select on sequence ama_os.party_guests_id_seq to ama_os_app;
