-- 19 Dec 2026 (Tate: "should all be in OS not hub"): the hub had already copied the four parties added in 0138 into its Parties tab.
-- Take those copies out of the hub (the parties stay in AMA OS). Only these four rows, by Id.
insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select 'Parties', x, 'Id', 'delete', '{}'::jsonb, 'Tate' from unnest(array['P261219-A801', 'P261219-A802', 'P261219-A803', 'P261219-A804']) as x;
