-- 22 Dec 2026 (Tate: "this should let them skip passkey/2fa"): turning "Needs a passkey to sign in" off for someone now means mobile + PIN
-- is enough for them, even as an owner, full or admin. Only set when someone turns the switch off; everyone else keeps their role's second step.
alter table ama_os.staff add column if not exists skip_second_step boolean not null default false;
