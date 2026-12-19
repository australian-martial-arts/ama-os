-- 19 Dec 2026 (Tate: "Add both parties"): two parties found in the GHL emails that were not in AMA OS yet. Nothing is sent to either
-- family: the rows go straight into the table (no GHL opportunity, no text or email, no hub copy: parties live only in AMA OS).
-- Both families were quoted before the 19 Dec price rise, so the old $680 package price stands (created_at before PRICE_FROM).
-- Both are waiting on AMA to confirm the date and time, so they are at "Contacted", not "Confirmed".

insert into ama_os.parties (id, created_at, stage, parent, mobile, email, child, turning, ymd, school, start_hm, end_hm, upgrades, total, deposit, balance, host, assistants, notes, source, contact_id, updated_by)
values
 ('P261219-A805', '2026-12-15 22:40+11', 'Contacted', 'Suzanne Truong Eam', '0421150405', 'doozy.eam@gmail.com', '', '', '2027-02-13', 'Marrickville', '11:00', '13:00', 'turtle', 830, 'Not paid', 'Not paid', '', '',
  'Wants to book: General Package plus the Ninja Turtle Upgrade, for her children. Emailed Mady on 17 Dec: Saturday 13 February (she wrote 2026, means 2027), 11am to 1pm as said on the phone, and asked us to confirm the date and time so she can lock it in. Not answered yet. Saturdays are Marrickville only; 11am is before the usual first Saturday time (1pm): check. $100 cash deposit and booking form still to do. Children''s names and ages not in the emails.', 'Website enquiry 15 Dec', 'PQ8KY4YvLHkqVGgTilYc', 'Tate'),
 ('P261219-A806', '2026-11-06 20:24+11', 'Contacted', 'Jennifer Tomsic', '0409323253', 'jennifertomsic1@gmail.com', '', '', '2027-03-14', 'Sydenham', '10:30', '12:30', '', 880, 'Not paid', 'Not paid', '', '',
  'General Package plus Mini Olympics, 2 hours, 10:30am to 12:30pm at Sydenham (they live in Bondi). Bianca quoted $880 on 10 Nov ($680 + $200). First asked for Sun 21 March, then on 12 Nov asked for Sunday 14 March instead. Bianca said on 20 Nov she was checking staff; Jennifer followed up again on 18 Dec asking us to confirm 14 March. Not answered yet. $100 cash deposit and booking form still to do. Child''s name and age not in the emails.', 'Website enquiry 6 Nov', 'gYubXUFXOoEmDQZveOsL', 'Tate')
on conflict (id) do nothing;
