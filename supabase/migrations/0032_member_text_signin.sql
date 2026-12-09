-- 9 Dec 2026 (Tate): Member Hub sign-in with the family's mobile and a 6-digit code by text (amaos-member textcode/textsignin).
-- Texting stays off until Mark approves the wording (mh_settings.send_codes, switched by an admin in AMA OS).
alter table ama_os.mh_codes add column if not exists created_at timestamptz not null default now();
create index if not exists mh_codes_fam_created on ama_os.mh_codes (fam_key, created_at);
comment on column ama_os.mh_sessions.via is 'code (front desk code) | text (mobile and texted code) | staff (a staff member viewing as the family; read-only)';
