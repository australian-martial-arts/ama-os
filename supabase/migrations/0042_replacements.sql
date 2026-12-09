-- 9 Dec 2026 (Tate): Replacements. Each teacher is one or more types (Little Dragons, Outside, Admin). To cover a shift, pick the
-- type, untick anyone already asked, and AMA OS offers the shift in Deputy to the rest (first to accept in the Deputy app gets it).
create table if not exists ama_os.staff_types (
  deputy_id int primary key, name text not null default '', types text[] not null default '{}', -- 'ld', 'outside', 'admin'
  set_by text not null default '', set_at timestamptz not null default now());
create table if not exists ama_os.replacements (
  id bigserial primary key, roster_id int not null, shift text not null default '', school text not null default '', was text not null default '',
  type text not null default '', offered_to int[] not null default '{}', skipped int[] not null default '{}', names text[] not null default '{}',
  by_name text not null default '', at timestamptz not null default now(), result text not null default '', taken_by text not null default '');
create index if not exists replacements_roster on ama_os.replacements (roster_id);
revoke all on ama_os.staff_types, ama_os.replacements from public;
