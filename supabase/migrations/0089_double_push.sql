-- 15 Dec 2026 (Tate: "what about the notifications"): the Double class app (train-ama.com/double, signed in as a connected device)
-- can turn on alerts for itself. Each subscription belongs to one device and the school it is showing; the Little Dragons double class
-- alert (5 minutes before the first class ends) also goes to every such device at that school. Disconnecting the device stops them.
create table if not exists ama_os.dbl_push (
  endpoint   text primary key,
  device_id  uuid not null,
  school     text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fails      int not null default 0
);
create index if not exists dbl_push_school on ama_os.dbl_push (school);
