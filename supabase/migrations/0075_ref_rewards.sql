-- 12 Dec 2026 (Mark): the new referral thank-you system. The member who referred is texted a link to choose the class where they'll get
-- their $50 VISA gift card; AMA OS suggests their usual next class from EFC. Presentations show on Home with the trials; Tate and the
-- school's head instructor get the card-ready and follow-up tasks; cards are kept at Marrickville (ama_os.reward_stock).
create table if not exists ama_os.ref_rewards (
  id text primary key,                -- the referral's Contact ID on the Referral history tab (or HUB-<time> for ones staff added)
  ref_row int,                        -- its row on that tab when found
  token text unique not null,         -- the family's link (random)
  referrer text not null default '',  -- the member who referred, as the joining form gave it
  first text not null default '',     -- first name used in texts (the GHL contact's, else the member's)
  mobile text not null default '',    -- +61...
  members jsonb not null default '[]',-- EFC members of that family we can present to: [{id, name, school}]
  students text not null default '',  -- who joined (for the texts)
  school text not null default '',
  status text not null default 'new', -- new, texted, reminded, call, booked, presented, closed
  texted_at timestamptz, reminded_at timestamptz, call_at timestamptz,
  booked jsonb,                       -- {session, name, member, date, start, end, school, at, by}
  opts jsonb not null default '[]',   -- the classes offered on their page (so a pick can be checked)
  ready_at timestamptz, ready_by text,
  presented_at timestamptz, presented_by text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
revoke all on ama_os.ref_rewards from public;
create table if not exists ama_os.reward_stock (
  school text primary key,
  cards int not null default 0,
  low_at int not null default 2,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
revoke all on ama_os.reward_stock from public;
insert into ama_os.reward_stock (school, cards) values ('Marrickville', 0) on conflict (school) do nothing;
insert into ama_os.settings (key, value, set_by, set_at) values
  ('ref_heads', '{"Marrickville":"","Sydenham":"","Concord":"","Auburn":"","Sylvania":"","owner":"Tate"}', 'AMA OS', now())
on conflict (key) do nothing;
