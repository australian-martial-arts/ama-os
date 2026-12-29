-- 29 Dec 2026 (Tate: "enrol each person once the joining form is done and they signed the EFC form, with the same parent contact,
-- the right amount of classes for each program, and groups so they can sign into the right class"): families whose own EFC payment
-- link AMA OS made wait here until EFC says the sign-up is complete; then _shared/efcenrol.ts enrols each child (timer joinenrol).
create table if not exists ama_os.join_enrol (
  id bigserial primary key,
  cid text not null default '',        -- GHL contact
  school text not null default '',
  head text not null default '',       -- the EFC member the link was made for (first child, family head)
  data jsonb not null default '{}',    -- { fam, students: [{name, dob, code, art}], start }
  status text not null default 'waiting', -- waiting | done | partial | lapsed | expired
  log jsonb,
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists join_enrol_status on ama_os.join_enrol (status, at);
revoke all on ama_os.join_enrol from public;
grant select, insert, update on ama_os.join_enrol to ama_os_app;
grant usage, select on sequence ama_os.join_enrol_id_seq to ama_os_app;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosjoinenrol', '4-59/5 * * * *', $c$select ama_os.refresh_call('joinenrol')$c$);
  end if;
exception when others then raise notice 'join enrol timer not scheduled: %', sqlerrm;
end $$;
