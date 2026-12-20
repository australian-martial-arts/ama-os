-- 21 Dec 2026 (Tate: "for camp in the sign in process have it so it asks if they staying for classes"): the camp child's answer on the
-- check-in tablet (or set by staff in AMA OS): true = staying on for a class after camp, false = going home, null = not asked
alter table ama_os.event_attend add column if not exists stay boolean;
alter table ama_os.event_attend add column if not exists stay_at timestamptz;
