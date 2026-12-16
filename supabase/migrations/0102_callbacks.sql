-- 16 Dec 2026 (Tate: the AI receptionist promised a callback and nobody was told; "make it a task on My Day"). Each callback the
-- receptionist promises is kept here and shows on My Day ("Calls to return") until someone calls the family back (an answered call
-- from GHL) or texts them from GHL / AMA OS, after the request. Nothing is sent to the family from here.
create table if not exists ama_os.callbacks (
  id bigserial primary key,
  at timestamptz not null default now(),
  name text not null,
  mobile text not null,
  school text,
  topic text,
  students text,
  details text,
  source text not null default 'AI receptionist (phone)',
  status text not null default 'open',     -- open | done
  done_at timestamptz,
  done_how text
);
create index if not exists callbacks_open on ama_os.callbacks (status, at desc);
