-- 19 Dec 2026 (Tate: "for the waiver part, we need to make it so each party gets their own link and it links to their party booking").
-- Every party in AMA OS gets its own waiver link (site/party/waiver/?w=): guest families sign the party waiver there before the day,
-- and each signed waiver is a party_guests row on that party, so it shows on the party in AMA OS and on the check-in tablet.
-- The link is made when the party is made: a party_invites row is created for every party (it already holds the invitation and
-- check-in links) and kept in step with the booking (child, date, time, school, parent) whenever the party changes.

alter table ama_os.party_invites add column if not exists waiver_tok text;
update ama_os.party_invites set waiver_tok = substr(replace(gen_random_uuid()::text, '-', ''), 1, 16) where waiver_tok is null or waiver_tok = '';
alter table ama_os.party_invites alter column waiver_tok set not null;
create unique index if not exists party_invites_waiver_tok on ama_os.party_invites (waiver_tok);
alter table ama_os.party_invites alter column waiver_tok set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);

create or replace function ama_os.party_invite_sync() returns trigger language plpgsql security definer set search_path = ama_os, public as $$
begin
  insert into ama_os.party_invites (party_id, token, door, waiver_tok, child, turning, ymd, start_hm, end_hm, school, host_name, host_mobile, host_email, rsvp_by, created_by)
  values (new.id, substr(replace(gen_random_uuid()::text, '-', ''), 1, 14), substr(replace(gen_random_uuid()::text, '-', ''), 1, 16), substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
    coalesce(new.child, ''), regexp_replace(coalesce(new.turning, ''), '\D', '', 'g'), new.ymd, coalesce(new.start_hm, ''), coalesce(new.end_hm, ''), coalesce(new.school, ''),
    coalesce(new.parent, ''), coalesce(new.mobile, ''), coalesce(new.email, ''), case when new.ymd is not null then new.ymd - 4 end, 'AMA OS')
  on conflict (party_id) do update set child = excluded.child, turning = excluded.turning, ymd = excluded.ymd, start_hm = excluded.start_hm, end_hm = excluded.end_hm,
    school = excluded.school, host_name = excluded.host_name, host_mobile = excluded.host_mobile, host_email = excluded.host_email,
    rsvp_by = coalesce(case when ama_os.party_invites.ymd is distinct from excluded.ymd then excluded.rsvp_by end, ama_os.party_invites.rsvp_by), updated_at = now()
  where (ama_os.party_invites.child, ama_os.party_invites.turning, ama_os.party_invites.ymd, ama_os.party_invites.start_hm, ama_os.party_invites.end_hm, ama_os.party_invites.school,
         ama_os.party_invites.host_name, ama_os.party_invites.host_mobile, ama_os.party_invites.host_email)
    is distinct from (excluded.child, excluded.turning, excluded.ymd, excluded.start_hm, excluded.end_hm, excluded.school, excluded.host_name, excluded.host_mobile, excluded.host_email);
  return new;
end $$;

drop trigger if exists parties_invite_sync on ama_os.parties;
create trigger parties_invite_sync after insert or update of child, turning, ymd, start_hm, end_hm, school, parent, mobile, email on ama_os.parties
  for each row execute function ama_os.party_invite_sync();

-- every party there is now: make or refresh its row (fires the trigger)
update ama_os.parties set child = child;
