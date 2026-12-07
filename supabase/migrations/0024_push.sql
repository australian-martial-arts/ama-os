-- 8 Dec 2026 (Mark): staff alerts as free push notifications instead of SMS. One row per device a staff member turned alerts on for.
create table if not exists ama_os.push_subs (
  id bigserial primary key, staff_email text not null, first text not null, endpoint text not null unique, p256dh text not null, auth text not null,
  device text, created_at timestamptz not null default now(), last_ok_at timestamptz, fails int not null default 0);
create index if not exists push_subs_first on ama_os.push_subs (first);
-- every push sent (who, what, result), so Mark can see alerts reached people
create table if not exists ama_os.push_log (
  id bigserial primary key, at timestamptz not null default now(), first text, title text, body text, result text);
revoke all on ama_os.push_subs, ama_os.push_log from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on ama_os.push_subs, ama_os.push_log from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on ama_os.push_subs, ama_os.push_log from authenticated'; end if;
end $$;
