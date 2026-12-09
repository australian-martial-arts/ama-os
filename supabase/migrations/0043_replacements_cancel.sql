-- 9 Dec 2026 (Tate): Replacements: an offer can be cancelled (Deputy shifts/offers:cancel); who cancelled and when.
alter table ama_os.replacements add column if not exists cancelled_at timestamptz, add column if not exists cancelled_by text not null default '';
