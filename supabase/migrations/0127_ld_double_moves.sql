-- 19 Dec 2026 (Tate: "double tap on the double class list so they can change people from doing 1 or 2 [classes]; add a permission to limit it"):
-- a child moved by hand between staying for both Little Dragons classes and going home after the first. For that day and that first class
-- only; EFC bookings are not changed. Needs the "Move kids on the double class list" permission (dblmove).
create table if not exists ama_os.ld_double_moves (
  ymd date not null,
  school text not null,
  first_id text not null,
  member_id text not null,
  stay boolean not null,
  by_name text not null default '',
  at timestamptz not null default now(),
  primary key (ymd, first_id, member_id)
);
grant select, insert, update, delete on ama_os.ld_double_moves to ama_os_app;
