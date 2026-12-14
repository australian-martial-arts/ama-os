-- 14 Dec 2026 (Mark): training paths. Staff Onboarding's engine now carries more than one course: a course id on each sign-off
-- ('staff' for Staff Onboarding, as before), and progress items for the other courses are stored as '<course>:<item>'.
alter table ama_os.onb_signoff add column if not exists course text not null default 'staff';
create index if not exists onb_signoff_course on ama_os.onb_signoff (course, email, signed_at desc);
