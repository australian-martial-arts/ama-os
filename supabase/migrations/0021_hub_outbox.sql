-- 7 Dec 2026 (Mark): AMA OS becomes the place records are written. Until the hub is retired, every change made
-- natively in AMA OS is queued here and copied into the hub sheet by the hub itself (it collects the queue every
-- minute with the shared sync key), so hub timers, signing pages and reports keep seeing the same records.
-- One writer per record: a row changed here is marked source = 'amaos' and the nightly hub import never overwrites it.
create table if not exists ama_os.hub_outbox (
  id          bigserial primary key,
  tab         text not null,                 -- hub sheet tab, e.g. 'Holds'
  record_id   text not null,                 -- the row's Request ID (or other key column)
  key_col     text not null default 'Request ID',
  op          text not null check (op in ('add', 'set')),  -- add a new row, or set some columns on an existing row
  fields      jsonb not null,                -- column name -> value, exactly as the hub sheet names them
  actor       text,                          -- staff member who made the change in AMA OS
  created_at  timestamptz not null default now(),
  taken_at    timestamptz,                   -- collected by the hub
  done_at     timestamptz,                   -- written into the sheet
  result      text                           -- 'ok' or the hub's error
);
create index if not exists hub_outbox_pending on ama_os.hub_outbox (id) where done_at is null;
revoke all on ama_os.hub_outbox from public;
