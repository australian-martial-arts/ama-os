-- 23 Dec 2026 (Tate: Mark saw the exact Parents' Night Out texts and said yes): AMA OS sends the confirmation text (once paid) and the
-- day-before reminder for AMA OS bookings. The email (pno_email) and the pay-link text (pno_paylink) stay off until Mark OKs them.
update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Tate (Mark OK''d the SMS, 23 Dec 2026)' where key = 'pno_texts';
