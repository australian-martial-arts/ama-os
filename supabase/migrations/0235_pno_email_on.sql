-- 2 Jan 2027 (Tate: Mark said yes): AMA OS emails the Parents' Night Out confirmation once a booking is paid, in the words on the PNO screen.
-- The designed version (setting eventmail_design) stays off until Mark has seen it.
update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Tate (Mark OK''d the email, 2 Jan 2027)' where key = 'pno_email';
