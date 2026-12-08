-- 8 Dec 2026 (Tate): AMA OS's own copy of each student's profile photo from the Toolkit (cropped from grading photos).
-- Kept until the Toolkit makes a newer one: a photo is only ever replaced by a newer version, never removed by the copy job,
-- so it stays even if the Toolkit's copy goes. Filled every 10 minutes by amaos-dash (refresh 'photos'), from the view
-- ama_os.profile_photo_src (supabase/owner/profile_photo_src.sql). Shown to signed-in staff only (amaos-dash act 'photos').
create table if not exists ama_os.profile_photos (
  member_key     text primary key,          -- the Toolkit's key (efc:<EFC member id>)
  name           text not null default '',
  name_key       text not null default '',  -- lower case letters and spaces, for matching by name
  efc_reference  text,
  school         text not null default '',
  m9             text not null default '',  -- last 9 digits of the student's or parent's mobile
  m9b            text not null default '',  -- the guardian's mobile, when different
  mime           text not null default 'image/jpeg',
  img            bytea not null,
  src_updated_at timestamptz not null,      -- the Toolkit version this copy is of
  saved_at       timestamptz not null default now()
);
create index if not exists profile_photos_name on ama_os.profile_photos (name_key);
revoke all on ama_os.profile_photos from public;

create or replace function ama_os.start_timers() returns text
language plpgsql security definer set search_path = ama_os, public as $$
declare j record;
begin
  if not has_schema_privilege('cron', 'usage') then return 'waiting: AMA OS login cannot use pg_cron yet'; end if;
  for j in select jobname from cron.job where jobname like 'amaos-%' loop perform cron.unschedule(j.jobname); end loop;
  perform cron.schedule('amaos-efc',    '* * * * *',      $c$select ama_os.refresh_call('efcnext')$c$);
  perform cron.schedule('amaos-trials', '*/5 * * * *',    $c$select ama_os.refresh_call('trials')$c$);
  perform cron.schedule('amaos-absent', '1-59/5 * * * *', $c$select ama_os.refresh_call('absent')$c$);
  perform cron.schedule('amaos-dash',   '3-59/5 * * * *', $c$select ama_os.refresh_call('dash')$c$);
  perform cron.schedule('amaos-hubwarm', '2-59/5 * * * *', $c$select ama_os.refresh_call('hubwarm')$c$);
  perform cron.schedule('amaos-photos', '4-59/10 * * * *', $c$select ama_os.refresh_call('photos')$c$);
  perform cron.schedule('amaos-reap',   '* * * * *',      $c$select ama_os.reap()$c$);
  return 'started';
end $$;

do $$ begin raise notice '%', ama_os.start_timers(); end $$;
