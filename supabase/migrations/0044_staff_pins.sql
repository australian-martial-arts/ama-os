-- 9 Dec 2026 (Tate): the tablet clock-in remembers a staff member's AMA OS PIN after the hub has confirmed it, so the next clock-in
-- doesn't wait on the hub. Never the PIN itself: a salted PBKDF2 hash keyed with a server secret (not in the database).
-- A wrong PIN always goes to the hub (its lockouts still count); a remembered PIN is re-checked with the hub in the background and
-- forgotten if the hub no longer accepts it (changed PIN), and after 30 days.
create table if not exists ama_os.staff_pins (
  phone text primary key,
  salt text not null,
  hash text not null,
  iters int not null,
  verified_at timestamptz not null default now()
);
revoke all on ama_os.staff_pins from public;
