-- 9 Dec 2026 (Tate: "handle shift swaps better"): the tablet knows about Matside's shift requests (swaps, giveaways, offers, claims)
-- and taking over a shift on the tablet finishes the request the way Matside does (both shifts change hands for a swap), then closes
-- the other open requests on those shifts so a stale one can't move the shift back later.
-- No Matside notification is made here (rs_notify emails and pushes staff; Mark OKs anything sent to staff first).
-- Run by an OWNER (postgres), like 0051_matside_clock_owner.sql. Re-running is safe.

-- Today's shifts now carry their open request, if any (Req): what kind, who asked (from), who it is for (to), its status, and for a
-- swap the other shift (side 'a' = this is the asker's shift, 'b' = this is the shift asked for).
create or replace function ama_ms.ms_today(d date) returns json language plpgsql security definer set search_path = ama_ms, public as $$
declare b uuid := ama_ms.ms_biz(); tz text;
begin
  select timezone into tz from public.rs_businesses where id = b; tz := coalesce(tz, 'Australia/Sydney');
  return json_build_object(
    'ro', coalesce((select json_agg(json_build_object('Id', ama_ms.ms_n(sh.id), 'Employee', ama_ms.ms_n(sh.member_id),
        'StartTime', floor(extract(epoch from sh.start_at)), 'EndTime', floor(extract(epoch from sh.end_at)), 'OperationalUnit', ama_ms.ms_n(sh.area_id),
        'MatchedByTimesheet', (select ama_ms.ms_n(t.id) from public.rs_timesheets t where t.shift_id = sh.id order by t.clock_in desc limit 1),
        'Req', (select json_build_object('kind', r.kind, 'from', ama_ms.ms_n(r.from_member), 'to', ama_ms.ms_n(r.to_member), 'status', r.status,
                  'side', case when r.shift_id = sh.id then 'a' else 'b' end,
                  'other', ama_ms.ms_n(o.id), 'oStart', floor(extract(epoch from o.start_at)), 'oEnd', floor(extract(epoch from o.end_at)))
                from public.rs_shift_requests r
                left join public.rs_shifts o on o.id = case when r.shift_id = sh.id then r.swap_shift_id else r.shift_id end
               where (r.shift_id = sh.id or r.swap_shift_id = sh.id) and r.status in ('awaiting_colleague', 'awaiting_manager')
               order by (r.status = 'awaiting_manager') desc, r.created_at desc limit 1)))
      from public.rs_shifts sh where sh.business_id = b and sh.published_at is not null and (sh.start_at at time zone tz)::date = d), '[]'::json),
    'ts', coalesce((select json_agg(json_build_object('Id', ama_ms.ms_n(t.id), 'Employee', ama_ms.ms_n(t.member_id),
        'StartTime', floor(extract(epoch from t.clock_in)), 'EndTime', coalesce(floor(extract(epoch from t.clock_out)), 0),
        'OperationalUnit', ama_ms.ms_n(coalesce(t.area_id, t.location_id)), 'IsInProgress', t.clock_out is null, 'Discarded', false))
      from public.rs_timesheets t where t.business_id = b and (t.clock_out is null or (t.clock_in at time zone tz)::date = d)), '[]'::json));
end $$;

-- Take over a shift on the tablet. If an open request on it names this person (a swap with them, a giveaway or offer to them, their
-- claim), it is finished as Matside would: for a swap the two shifts change hands. Otherwise the shift simply becomes theirs.
-- Either way the shift stays published (no "unpublished changes" flag) and other open requests on the shifts are closed.
create or replace function ama_ms.ms_reassign(rid bigint, emp bigint) returns json
language plpgsql security definer set search_path = ama_ms, public as $$
declare b uuid := ama_ms.ms_biz(); me uuid := ama_ms.ms_u(emp); sh public.rs_shifts; o public.rs_shifts; r public.rs_shift_requests; was text; them text; kind text := '';
begin
  select * into sh from public.rs_shifts where id = ama_ms.ms_u(rid) and business_id = b for update;
  if sh.id is null or me is null then return json_build_object('ok', false); end if;
  select display_name into was from public.rs_members where id = sh.member_id;
  select * into r from public.rs_shift_requests q
   where q.status in ('awaiting_colleague', 'awaiting_manager') and (
     (q.shift_id = sh.id and (q.to_member = me or (q.kind = 'giveaway' and q.to_member is null and q.from_member is distinct from me) or (q.kind = 'claim' and q.from_member = me)))
     or (q.kind = 'swap' and q.swap_shift_id = sh.id and q.from_member = me))
   order by (q.status = 'awaiting_manager') desc, q.created_at desc limit 1 for update;
  if r.id is not null and r.kind = 'swap' then -- the two shifts change hands
    select * into o from public.rs_shifts where id = case when r.shift_id = sh.id then r.swap_shift_id else r.shift_id end for update;
    update public.rs_shifts set member_id = me where id = sh.id;
    if o.id is not null then update public.rs_shifts set member_id = sh.member_id where id = o.id; select display_name into them from public.rs_members where id = sh.member_id; end if;
    kind := 'swap';
  else
    update public.rs_shifts set member_id = me where id = sh.id;
    kind := coalesce(r.kind, '');
  end if;
  update public.rs_shifts set has_unpublished_changes = false where id in (sh.id, coalesce(o.id, sh.id)) and published_at is not null;
  if r.id is not null then update public.rs_shift_requests set status = 'approved', to_member = coalesce(to_member, me), updated_at = now() where id = r.id; end if;
  update public.rs_shift_requests set status = 'expired', updated_at = now()
   where (shift_id in (sh.id, coalesce(o.id, sh.id)) or swap_shift_id in (sh.id, coalesce(o.id, sh.id)))
     and id is distinct from r.id and status in ('awaiting_colleague', 'awaiting_manager');
  select * into sh from public.rs_shifts where id = sh.id;
  return json_build_object('ok', true, 'was', coalesce(was, ''), 'start', floor(extract(epoch from sh.start_at)), 'end', floor(extract(epoch from sh.end_at)),
    'unit', ama_ms.ms_n(sh.area_id), 'kind', kind,
    'swapTo', coalesce(them, ''), 'oStart', coalesce(floor(extract(epoch from o.start_at)), 0), 'oEnd', coalesce(floor(extract(epoch from o.end_at)), 0));
end $$;

do $$ begin
  revoke all on function ama_ms.ms_today(date) from public; grant execute on function ama_ms.ms_today(date) to ama_os_app;
  revoke all on function ama_ms.ms_reassign(bigint, bigint) from public; grant execute on function ama_ms.ms_reassign(bigint, bigint) to ama_os_app;
end $$;
