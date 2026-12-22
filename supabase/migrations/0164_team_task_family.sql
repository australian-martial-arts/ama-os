-- 22 Dec 2026 (Tate: "on family profiles we can add a task about them"): a Team task can be about a family (the family card's key and name).
alter table ama_os.team_tasks add column if not exists fam_key text;
alter table ama_os.team_tasks add column if not exists fam_name text not null default '';
create index if not exists team_tasks_fam on ama_os.team_tasks (fam_key) where fam_key is not null;
