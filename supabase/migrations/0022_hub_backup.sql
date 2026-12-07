-- 7 Dec 2026 (Mark): GitHub backup of the hub's code after every deploy. The hub editor page sends its files here
-- (checked against a one-off backup code; only its SHA-256 is stored), then the "Hub backup" GitHub job writes them
-- into apps-script/ and commits. Nothing here is ever run.
create table if not exists ama_os.hub_backup (name text primary key, content text not null, version text, at timestamptz not null default now());
revoke all on ama_os.hub_backup from public;
insert into ama_os.settings (key, value, set_by) values ('backup_code_sha', '97c6792afbabb1822760325e54ad4608fb78373ae0900995b70ccaba6cbe5295', 'system')
  on conflict (key) do update set value = excluded.value, set_at = now();
