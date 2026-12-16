-- Staff sign in with their mobile (SMS code), the same login as the AMA Toolkit.
alter table ama_os.staff add column if not exists phone text unique
  check (phone is null or phone ~ '^\+61[0-9]{9}$');
comment on column ama_os.staff.phone is 'Mobile in +61 format; matches the shared Supabase phone login.';
-- (16 Dec 2026: the line that set Mark's mobile here once was taken out of the repo; no phone numbers in the code.)
