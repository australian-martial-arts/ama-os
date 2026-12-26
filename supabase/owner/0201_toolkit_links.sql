-- 27 Dec 2026 (Tate: "point SSO, cbSkipSync, cbreply, bbcalls/bbcallout and prep at AMA OS"): what AMA OS needs from the Toolkit to do
-- the hub's Toolkit jobs. The Toolkit's own functions check a key kept in its settings; these pass that key along inside the database, so
-- it never has to be copied anywhere (the same way ama_os.grading_money() works). The Toolkit's functions and tables are not changed.
-- Run by an OWNER (postgres, e.g. the Supabase SQL editor): AMA OS's login (ama_os_app) can't read the Toolkit's tables and may only run
-- these. Re-running is safe.

-- Black belt grading calls (hub bbcalls / bbcallout)
create or replace function ama_os.tk_calls_due()
returns table (cycle_id uuid, student_id text, full_name text, mobile text, belt text, reason text, note text, callback_on date)
language sql security definer set search_path = public as $$
  select * from public.prep_calls_due((select nurture_hub_key from public.prep_settings where id = 1));
$$;
create or replace function ama_os.tk_call_outcome(p_cycle uuid, p_student text, p_outcome text, p_note text, p_callback date)
returns integer language sql security definer set search_path = public as $$
  select public.prep_call_outcome((select nurture_hub_key from public.prep_settings where id = 1), p_cycle, p_student, p_outcome, p_note, p_callback);
$$;

-- The skip list (hub cbSkipSync): the students the Toolkit has, what is on the list now, and replacing the hub's part of it
create or replace function ama_os.tk_students()
returns table (efc_id text, full_name text, phone text, programme text, location text, belt text, next_belt text, classes integer, classes_needed integer, promoted_on date, weeks_at_belt integer, efc_updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select efc_id, full_name, phone, programme, location, belt, next_belt, classes, classes_needed, promoted_on, weeks_at_belt, efc_updated_at
    from public.cb_students where coalesce(efc_id, '') <> '';
$$;
create or replace function ama_os.tk_skip_now() returns table (efc_id text, full_name text, reason text, source text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select substr(member_key, 5), full_name, reason, source, updated_at from public.cb_skip where member_key like 'efc:%';
$$;
create or replace function ama_os.tk_skip_sync(p_rows jsonb) returns jsonb
language sql security definer set search_path = public as $$
  select public.cb_skip_sync((select skip_key from public.cb_settings where id = 1), p_rows);
$$;

-- Black Belt Club and Masters Club sign-ups (hub bbcfPull_). Read whether or not the hub has already picked them up, so none can be
-- missed around the switch; AMA OS keeps one row per member key. tk_bbc_seen marks them picked up, as the hub did.
create or replace function ama_os.tk_bbc_signups(p_since timestamptz)
returns table (member_key text, name text, phone text, email text, signed_at timestamptz, uniform boolean, weekly boolean, day_id text)
language sql stable security definer set search_path = public as $$
  select f.member_key::text, f.full_name, f.phone, f.email, f.signed_at::timestamptz, coalesce(f.uniform_claim::text, '') not in ('', 'false'), coalesce(f.sub_consent::text, '') not in ('', 'false'), f.day_id::text
    from public.cb_bbc_flow f where f.signed_at >= p_since and f.status in ('signed', 'done', 'joined') and f.member_key not like 'test:%'
  union all
  select 'mc:' || m.token::text, coalesce(m.full_name, m.signup_name, '') || ' (Masters Club)', coalesce(m.signup_phone, m.phone), m.email, m.signed_at::timestamptz, false, coalesce(m.sub_consent::text, '') not in ('', 'false'), m.day_id::text
    from public.cb_mc_flow m where m.signed_at >= p_since and m.status in ('signed', 'done', 'joined') and coalesce(m.member_key, '') not like 'test:%';
$$;
create or replace function ama_os.tk_bbc_seen(p_keys text[]) returns void
language sql security definer set search_path = public as $$
  update public.cb_bbc_flow set feed_seen_at = now() where member_key = any(p_keys) and feed_seen_at is null;
  update public.cb_mc_flow set feed_seen_at = now() where 'mc:' || token::text = any(p_keys) and feed_seen_at is null;
$$;

-- The key the Toolkit's cb function asks for when a family's reply is passed on (hub cbReply_). Used by AMA OS's server only; never shown.
create or replace function ama_os.tk_reply_key() returns text
language sql stable security definer set search_path = public as $$ select reply_key from public.cb_settings where id = 1; $$;

do $$ declare f text; begin
  foreach f in array array['tk_calls_due()', 'tk_call_outcome(uuid, text, text, text, date)', 'tk_students()', 'tk_skip_now()', 'tk_skip_sync(jsonb)',
                           'tk_bbc_signups(timestamptz)', 'tk_bbc_seen(text[])', 'tk_reply_key()'] loop
    execute 'revoke all on function ama_os.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ama_os.' || f || ' to ama_os_app';
  end loop;
end $$;
