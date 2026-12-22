-- 22 Dec 2026 (Tate: a call showed "Ted took it"): staff names misheard on past calls, put right (AMA OS now snaps new ones to the staff list).
update ama_os.call_ai set staff_name = 'Tate' where staff_name = 'Ted';
update ama_os.call_ai set staff_name = 'Phu' where staff_name = 'Fu';
