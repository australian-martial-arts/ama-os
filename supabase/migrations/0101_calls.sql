-- 16 Dec 2026 (Tate: "see who is calling, open the family card, call via GHL"). GHL calls, copied by the Texts sync (texts.ts readConv)
-- from each conversation's call messages: who, in or out, answered or missed, how long. Read only; GHL still makes every call.
create table if not exists ama_os.calls (
  id text primary key,                 -- GHL message id
  conv_id text not null,
  contact_id text,
  dir text not null,                   -- in | out
  status text,
  duration int not null default 0,     -- seconds
  at timestamptz not null,
  user_id text,
  by_name text,
  meta jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists calls_at on ama_os.calls (at desc);
create index if not exists calls_conv on ama_os.calls (conv_id, at desc);
