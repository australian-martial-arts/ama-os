-- 17 Dec 2026 (Tate: "ones Mady logs but Sarah does should count as Sarah's"). Who actually dealt with the family for a hold, when it
-- isn't the person who typed it in. Kept by AMA OS only (the hub's Holds sheet is unchanged); the holds dashboard reads it.
create table if not exists ama_os.hold_done_by (
  request_id text primary key,
  done_by text not null,
  set_by text,
  at timestamptz not null default now()
);
