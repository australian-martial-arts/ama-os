-- 19 Dec 2026 (Tate: "undo Emir check-in for tonight"): Emir Seomangal's sign-in to the Christmas Parents' Night Out (3:51pm), taken off
-- as the Event check-in screen's Undo does (only while not signed out). His morning class check-in is left alone.
delete from ama_os.event_attend where id = 1 and ev_key = 'pno:PNMWYO4EO5' and person_key = 'pn:EPMXTI0B4239' and out_at is null;
