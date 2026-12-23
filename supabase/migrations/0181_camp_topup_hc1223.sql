-- 23 Dec 2026 (Tate: "mark the top up paid"): Peggy Huang's camp booking HC1223AJKGP (hub Camp bookings row 70).
-- The $160 add-a-day top-up is marked paid, and the third day, saved as "Fri Jan 08 2027 00:00:00 GMT+1100 (...)" by the hub's
-- add-a-day, is written back as 2027-01-08 so it takes its place. Only if row 70 is still that booking. Sends nothing.
insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select 'Camp bookings', '70', '_row', 'set',
  jsonb_build_object('Days', '2027-01-05, 2027-01-07, 2027-01-08', 'Top-up paid at', jsonb_build_object('$date', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))), 'Tate'
where exists (select 1 from ama_os.mirror where source = 'Camp bookings' and key = 'r70' and data->>'Booking ID' = 'HC1223AJKGP' and coalesce(data->>'Top-up paid at', '') = '');
insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select 'Camp bookings', '70', '_row', 'append', jsonb_build_object('Notes', ' [Top-up $160 marked paid by Tate 23 Dec]'), 'Tate'
where exists (select 1 from ama_os.mirror where source = 'Camp bookings' and key = 'r70' and data->>'Booking ID' = 'HC1223AJKGP' and coalesce(data->>'Top-up paid at', '') = '');
