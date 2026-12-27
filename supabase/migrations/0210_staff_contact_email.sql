-- 28 Dec 2026 (Tate): a real email for staff whose AMA OS login is their mobile (hub-<9 digits>@staff.amatoolkit.local), so things meant
-- for the person themselves, starting with Family emails' "Send me a test", reach an inbox. The login itself is unchanged.
-- Set by Mark or Tate on the Staff access screen (never in the repo).
alter table ama_os.staff add column if not exists contact_email text
  check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
