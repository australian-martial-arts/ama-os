-- 22 Dec 2026 (Tate: "1,2 8"): which line key on the desk phone shows who is signed in (its label becomes their name). Empty: off.
-- Only that key's label is changed, never the SIP account.
alter table ama_os.phone_desks add column if not exists key_no int check (key_no between 1 and 27);
