-- 19 Dec 2026 (Tate: "a view I can put on an iPad where I can see who is signed in to a class and sign people in"): a connected device
-- that is the staff class iPad (train-ama.com/class). Connected by a staff member signed in as themselves, so it works like staff mode
-- on a check-in tablet without the PIN each time. Disconnected in AMA OS (Check-in tablets) like any tablet.
alter table ama_os.checkin_devices add column if not exists staff_ipad boolean not null default false;
