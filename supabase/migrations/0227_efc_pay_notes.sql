-- 30 Dec 2026 (Tate): "put a break down in everyones notes": what each student pays for in EFC, as a note on their EFC account.
-- The notes are loaded here (never in the repo) and _shared/efcnotes.ts adds them, once each. Nothing is added until the
-- setting efc_pay_notes is 'on'.
create table if not exists ama_os.efc_pay_notes (
  member_id text primary key,
  school text not null,
  body text not null,
  expect jsonb not null default '{}',   -- the payments the note was worked out from: {"member id": ["payment id|amount", ...]}
  idem uuid not null default gen_random_uuid(),
  status text not null default 'queued', -- queued | sending | sent | changed | failed
  tries int not null default 0,
  error text not null default '',
  first_try timestamptz,
  at timestamptz not null default now()
);
revoke all on ama_os.efc_pay_notes from public;
grant select, insert, update on ama_os.efc_pay_notes to ama_os_app;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosefcnotes', '4-59/5 * * * *', $c$select ama_os.refresh_call('efcnotes')$c$);
  end if;
exception when others then raise notice 'efc notes timer not scheduled: %', sqlerrm;
end $$;
