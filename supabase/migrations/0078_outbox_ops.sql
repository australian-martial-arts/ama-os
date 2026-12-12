-- 12 Dec 2026: the outbox also carries 'delete' (a row removed) and 'prop' (a hub setting AMA OS owns, e.g. AMAOS_OWNS, STAFFCFG),
-- which the hub's amaosOutboxTick already handles; the check only allowed add/set/append, so those were refused.
alter table ama_os.hub_outbox drop constraint if exists hub_outbox_op_check;
alter table ama_os.hub_outbox add constraint hub_outbox_op_check check (op in ('add', 'set', 'append', 'delete', 'prop'));
