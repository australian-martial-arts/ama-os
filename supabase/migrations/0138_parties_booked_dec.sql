-- 19 Dec 2026 (Tate: "These are current booked in parties. Don't send anything to them but go thru email and get details"):
-- the four parties already booked, added to AMA OS Birthday parties. Nothing is sent to the families: these rows go straight into the table
-- (no GHL opportunity is made, no text or email), and a copy goes to the hub's Parties tab through the outbox like any other party.
-- Contact details come from AMA's own records: Leon's mum from her text of 11 Dec and the website enquiry of 10 Dec; Karen from the
-- website enquiry of 5 Dec (most likely the same Karen: to check). Gaps are written in the notes.
-- They were booked before the 19 Dec price rise, so the General Package is $680 here, and created_at is before the rise so a change in
-- numbers keeps the old price (party.ts PRICE_FROM).

insert into ama_os.parties (id, created_at, stage, parent, mobile, email, child, turning, ymd, school, start_hm, end_hm, total, deposit, balance, host, assistants, notes, source, updated_by)
values
 ('P261219-A801', '2026-12-18 12:00+11', 'Confirmed', '', '', '', 'Declan Moran', '6', '2027-01-08', 'Sydenham', '10:30', '12:00', 680, 'Not paid', 'Not paid', 'Tate', '',
  'General Package. Parent name, mobile and email not found in AMA OS texts or emails yet: add them. Deposit not recorded: check.', 'Booked before AMA OS', 'Tate'),
 ('P261219-A802', '2026-12-11 08:43+11', 'Confirmed', 'Sarah Bradshaw', '0410105008', 'sarahebradshaw@hotmail.com', 'Leon Bradshaw', '', '2027-01-16', 'Marrickville', '13:00', '14:30', 680, 'Paid', 'Not paid', 'Mady', '',
  'General Package. Deposit paid in cash. Sarah texted on 11 Dec asking for 1:30pm on 16 Jan; booked in as 1pm to 2:30pm: check the time with her.', 'Booked before AMA OS', 'Tate'),
 ('P261219-A803', '2026-12-18 12:00+11', 'Confirmed', 'Annie', '', '', 'Liam and Ethan', '6 and 4', '2027-01-23', 'Marrickville', '14:30', '16:30', null, 'Paid', 'Not paid', 'Mady', '',
  'Mini Olympic party (2 hours), for brothers Liam (6) and Ethan (4). Deposit paid in cash. Second staff member to add. Annie''s surname, mobile and email not found yet: add them. Total to check.', 'Booked before AMA OS', 'Tate'),
 ('P261219-A804', '2026-12-05 12:38+11', 'Confirmed', 'Karen Leigh', '0459790382', 'karenchelsealeigh@gmail.com', '', '', '2027-02-20', 'Marrickville', '13:30', '15:00', 680, 'Not paid', 'Not paid', '', '',
  'General Package. Mum Karen: details from the website enquiry of 5 Dec from Karen Leigh, most likely her: check. Birthday child, host and deposit not recorded yet.', 'Booked before AMA OS', 'Tate')
on conflict (id) do nothing;

insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select 'Parties', p.id, 'Id', 'add', jsonb_build_object(
  'Id', p.id, 'Created', jsonb_build_object('$date', to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'Stage', p.stage, 'Parent', p.parent, 'Mobile', p.mobile, 'Email', p.email,
  'Child', p.child, 'Turning', p.turning, 'Date', '''' || to_char(p.ymd, 'YYYY-MM-DD'), 'School', p.school, 'Start', '''' || p.start_hm, 'End', '''' || p.end_hm,
  'Kids', '', 'Upgrades', '', 'Total', coalesce(p.total::text, ''), 'Deposit', p.deposit, 'Balance', p.balance, 'Host', p.host, 'Assistants', p.assistants, 'Checklist', '{}',
  'Notes', p.notes, 'Source', p.source, 'Updated', jsonb_build_object('$date', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'Updated by', 'Tate'), 'Tate'
from ama_os.parties p where p.id in ('P261219-A801', 'P261219-A802', 'P261219-A803', 'P261219-A804')
  and not exists (select 1 from ama_os.hub_outbox o where o.tab = 'Parties' and o.record_id = p.id);
