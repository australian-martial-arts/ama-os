-- 17 Dec 2026 (Tate: "add email bold and all that"): a draft keeps its formatting.
alter table ama_os.email_drafts add column if not exists html text not null default '';
