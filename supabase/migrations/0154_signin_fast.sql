-- 21 Dec 2026 (Tate: "yes", sign-in in about a second): AMA OS checks staff PINs itself against its copy (ama_os.staff_pins) and makes the
-- session. Each PIN copy remembers the Toolkit login it belongs to (from a sign-in the Toolkit accepted), so AMA OS signs in the same login,
-- and a login named by email (not mobile) is still found by its mobile. Lockouts: ama_os.pin_locks (0073).
alter table ama_os.staff_pins add column if not exists login_email text;
alter table ama_os.staff_pins add column if not exists user_id uuid;
create index if not exists staff_pins_login_email on ama_os.staff_pins (lower(login_email));
