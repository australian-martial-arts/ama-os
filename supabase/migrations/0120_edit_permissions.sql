-- 18 Dec 2026 (Tate): View and Edit are separate. Each screen keeps View ("s.<id>") and gets Edit ("e.<id>").
-- The check on permission names also takes the action permissions added since (check-in tablets, clocking staff in, displays).
alter table ama_os.permissions drop constraint if exists permissions_perm_check;
alter table ama_os.permissions add constraint permissions_perm_check
  check (perm ~ '^(admin|hub|pay|mgmt|recsend|trialrm|printboss|hubreqboss|access|diag|ckboss|clockboss|dispboss|[se]\.[a-z0-9]+)$');
