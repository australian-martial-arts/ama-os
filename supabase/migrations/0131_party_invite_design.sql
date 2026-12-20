-- 19 Dec 2026 (Tate: "these are the invitations to use"): which of AMA's invitation designs a party uses (site/party/designs.js),
-- '' for the plain AMA one. 0130 had already made the table before this column was added to it.
alter table ama_os.party_invites add column if not exists design text not null default '';
