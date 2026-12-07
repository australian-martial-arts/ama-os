-- 7 Dec 2026: the change queue can also add to the end of a cell (notes logs), and find a row by its sheet row number ('_row').
alter table ama_os.hub_outbox drop constraint if exists hub_outbox_op_check;
alter table ama_os.hub_outbox add constraint hub_outbox_op_check check (op in ('add', 'set', 'append'));
