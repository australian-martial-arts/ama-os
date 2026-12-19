-- 19 Dec 2026 (Tate: "add the setting to need a passkey to sign in so i can turn it on for some people and not for others").
-- On: this person must confirm with a passkey (Face ID, fingerprint, device PIN) every time they sign in to AMA OS; their mobile and
-- PIN alone, or an authenticator app code, is not enough. Off: as before (owners, full-access admins and admins still need a second
-- step, passkey or authenticator app). Set on Staff access. AMA OS only: Supabase's passkey settings and the RP ID are not touched.
alter table ama_os.staff add column if not exists need_passkey boolean not null default false;
