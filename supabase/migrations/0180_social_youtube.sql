-- 23 Dec 2026 (Laurie's brief stage 3, via Tate): YouTube goes straight to YouTube, over several one-minute steps (upload in pieces, wait for
-- YouTube to process it, set the thumbnail, make it public). lease = one timer run is working on it until then.
alter table ama_os.social_targets add column if not exists lease timestamptz;
