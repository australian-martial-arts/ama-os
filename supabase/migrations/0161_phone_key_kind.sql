-- 22 Dec 2026 (Tate: "im using soft key 4"): the Sign In key can be a line key or one of the four soft keys under the screen.
alter table ama_os.phone_desks add column if not exists key_kind text not null default 'line' check (key_kind in ('line', 'soft'));
