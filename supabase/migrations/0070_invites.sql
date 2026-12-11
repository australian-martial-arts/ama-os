-- 12 Dec 2026 (Tate): grading and Black Belt Club invites from the Toolkit, shown on the AMA OS family page and in the Member Hub.
-- Read only. AMA OS gets no access to the Toolkit's tables: this one function (owned by the database, like the Toolkit's own)
-- returns one family's invites. The family is found by mobile (through AMA OS's copy of EFC) and/or EFC member IDs.
-- Applied by the database owner (postgres), who owns the Toolkit's tables. The deploy runs migrations as ama_os_app, which must not
-- own it, so this file does nothing once the function is there. To change the function, apply the change as postgres.
do $outer$ begin
if to_regprocedure('ama_os.family_invites(text,text[])') is null then
execute $sql$
create or replace function ama_os.family_invites(p_m9 text, p_ids text[] default '{}')
returns jsonb language sql stable security definer set search_path = pg_catalog, public, ama_os as $q$
  with ids as (
    select distinct lower(x) as id from (
      select r->>'Member ID' as x from ama_os.cache c cross join lateral jsonb_array_elements(c.data->'rows') r
        where c.key like 'efc_school_%' and length(coalesce(p_m9, '')) = 9
          and right(regexp_replace(coalesce(r->>'Mobile', ''), '\D', '', 'g'), 9) = p_m9
      union all select unnest(coalesce(p_ids, '{}'::text[]))
    ) q where x ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  keys as (select 'efc:' || id as k from ids)
  select jsonb_build_object(
    'grading', coalesce((select jsonb_agg(jsonb_build_object(
        'member', substr(e.member_key, 5), 'name', e.full_name, 'from', e.belt_from, 'to', e.belt_to, 'programme', e.to_programme,
        'where', coalesce(nullif(e.school, ''), d.location), 'date', d.grading_date,
        'time', coalesce(d.belt_times->>(case when d.bb then e.belt_to else e.belt_from end), d.start_time::text), 'bb', d.bb,
        'invited', e.invited_at, 'booked', e.booked_at, 'paid', e.paid, 'result', e.result, 'cantMake', e.cant_make_at, 'token', e.token)
        order by d.grading_date desc)
      from public.cb_entries e join public.cb_days d using (day_id)
      where e.member_key in (select k from keys) and e.invited_at is not null and d.grading_date >= current_date - 30), '[]'::jsonb),
    'bbc', coalesce((select jsonb_agg(jsonb_build_object(
        'member', substr(f.member_key, 5), 'name', f.full_name, 'status', f.status, 'step', f.step, 'started', f.started_at,
        'signed', f.signed_at, 'done', f.done_at, 'token', f.token) order by f.started_at desc)
      from public.cb_bbc_flow f
      where f.member_key not like 'test:%'
        and (f.member_key in (select k from keys) or (length(coalesce(p_m9, '')) = 9 and right(regexp_replace(coalesce(f.phone, ''), '\D', '', 'g'), 9) = p_m9))
        and (f.status <> 'done' or f.done_at > now() - interval '60 days')), '[]'::jsonb));
$q$;
$sql$;
execute 'revoke all on function ama_os.family_invites(text, text[]) from public';
execute 'grant execute on function ama_os.family_invites(text, text[]) to ama_os_app';
end if;
end $outer$;
