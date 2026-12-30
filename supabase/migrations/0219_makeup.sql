-- 30 Dec 2026 (Tate: "if they miss a class it shows how many credits on their page ... also adds it to their profile on efc"): make-up classes
-- (_shared/makeup.ts). The credits are worked out from EFC's attendance and memberships each time, so nothing about them is stored; this is only
-- the list of weekly notes for EFC profiles: one per student per week, so a note is never added twice.
create table if not exists ama_os.makeup_notes (
  member_id text not null,
  week date not null,                         -- the Monday of the week the note is about
  school text not null,
  body text not null,
  idem uuid not null default gen_random_uuid(), -- the same key on a retry, so EFC doesn't add it again
  status text not null default 'queued',      -- queued | sending | sent | failed
  tries int not null default 0,
  error text not null default '',
  at timestamptz not null default now(),
  primary key (member_id, week)
);
create index if not exists makeup_notes_queue on ama_os.makeup_notes (week, status);
revoke all on ama_os.makeup_notes from public;
grant select, insert, update on ama_os.makeup_notes to ama_os_app;
insert into ama_os.settings (key, value, set_by) values ('makeup_efc', 'off', 'AMA OS'), ('makeup_weeks', '4', 'AMA OS') on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmakeup', '4-59/10 * * * *', $c$select ama_os.refresh_call('makeup')$c$);
  end if;
exception when others then raise notice 'make-up timer not scheduled: %', sqlerrm;
end $$;
