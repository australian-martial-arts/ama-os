-- 22 Dec 2026 (Tate: "can you make the ui better", "or show who is signed in"): AMA's own name for a desk phone (e.g. Front Desk), shown on
-- the phone and in AMA OS instead of its GHL user name. Empty: the GHL name.
alter table ama_os.phone_desks add column if not exists label text not null default '';
