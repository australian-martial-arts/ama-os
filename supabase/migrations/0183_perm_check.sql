-- 23 Dec 2026 (Tate: "permissions don work"): these switches are in Staff access but the table refused them, so ticking one failed.
-- Every key in PERMS (_shared/amaos.ts) must match this; tests/social/rules.test.ts checks it.
alter table ama_os.permissions drop constraint if exists permissions_perm_check;
alter table ama_os.permissions add constraint permissions_perm_check
  check (perm ~ '^(admin|hub|pay|mgmt|recsend|trialrm|printboss|hubreqboss|access|diag|ckboss|clockboss|dispboss|fammail|ldbelt|dblmove|xmasedit|soc\.stories|soc\.pub|[se]\.[a-z0-9]+)$');
