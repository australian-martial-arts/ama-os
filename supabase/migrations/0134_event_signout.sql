-- 19 Dec 2026 (Tate: "for event check in, make a check out system, where it pops up a google review thing and they gotta sign out their kid"):
-- a parent signs their child out on the check-in tablet; the signature is kept with the visit.
alter table ama_os.event_attend add column if not exists out_sig text;
alter table ama_os.event_attend add column if not exists out_device text;
