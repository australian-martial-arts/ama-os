-- 17 Dec 2026 (Tate: "should be able to tell who is staff and who isnt"): GHL often sends a call as one mixed track, so the AI
-- labels each transcript line (AMA side, caller, recorded message) and names the staff member and caller where it can tell.
alter table ama_os.call_ai add column if not exists staff_name text, add column if not exists caller_name text, add column if not exists labelled boolean not null default false;
