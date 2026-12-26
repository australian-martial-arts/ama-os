-- 27 Dec 2026 (Tate): new EFC members go to GHL's inbound webhook from AMA OS, in place of the five Zapier Zaps
-- ("EFC Aquila new member to Webhooks <School>"). One owner: owner 'hub' here means "Zapier still does it"; it moves to 'amaos'
-- only when the five Zaps are turned off at the same moment. Until then AMA OS only records who it would have sent.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('efc_new_member_ghl', 'New EFC members to GHL (in place of the 5 Zapier Zaps)', 'GHL webhook', 'Zapier: EFC Aquila new member to Webhooks (5 Zaps)')
on conflict (key) do nothing;
create table if not exists ama_os.efc_new_members (
  school text not null, member_id text not null, name text not null default '', enrolled_on text not null default '',
  first_seen timestamptz not null default now(), status text not null default 'seen', -- seen (already a member when this started) | would | sent | failed | old
  sent_at timestamptz, result text not null default '', primary key (school, member_id));
revoke all on ama_os.efc_new_members from public;
grant select, insert, update on ama_os.efc_new_members to ama_os_app;
