-- 29 Dec 2026 (Tate): run by hand as the database owner, like 0202. Read only. Every programme's belt for the members asked for (Taekwondo, Little
-- Dragons, Kick Boxing, Kung Fu, BJJ, Tricking), for the family page (famplus.ts). tk_grades stays Taekwondo only: the Grading EFC tab uses it.
create or replace function ama_os.tk_belts(ids text[])
returns table (efc_id text, programme text, belt text, promoted_on date, classes integer)
language sql stable security definer set search_path = public as $$
  select replace(g.member_key, 'efc:', ''), g.programme, g.belt, g.promoted_on, coalesce(g.attended_since_promoted, 0)
    from public.efc_grades g
   where g.member_key = any(select 'efc:' || x from unnest(ids) x) and coalesce(g.belt, '') <> '';
$$;
do $$ begin
  revoke all on function ama_os.tk_belts(text[]) from public, anon, authenticated;
  grant execute on function ama_os.tk_belts(text[]) to ama_os_app;
end $$;
