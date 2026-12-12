-- 12 Dec 2026 (Mark: "yes move pins"): AMA OS's own PIN lockout counter for when AMA OS checks staff PINs (stage 2), and a log of how
-- often AMA OS's PIN copy agreed with the hub during stage 1 (never the PIN; just yes/no per sign-in).
create table if not exists ama_os.pin_locks (
  mobile9 text primary key,
  failed int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
revoke all on ama_os.pin_locks from public;
create table if not exists ama_os.pin_agree (
  id bigserial primary key,
  mobile9 text not null,
  agreed boolean,            -- null: AMA OS had no copy yet
  at timestamptz not null default now()
);
revoke all on ama_os.pin_agree from public;
