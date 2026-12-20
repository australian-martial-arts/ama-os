-- 19 Dec 2026 (Tate: "go thru email and get details"): what the GHL emails and AMA's own records say about three of the parties added in 0138.
-- Nothing is sent to anyone.
update ama_os.parties set notes = 'General Package (to be confirmed: Nerf or Olympics). Deposit paid in cash. Bianca confirmed by email on 11 Dec: Saturday 16 January, Marrickville, 1pm to 2:30pm (15 minutes before and after to set up and pack up). She will call the week before to finalise numbers and the package. Invitations (Ninja Turtle) sent by Bianca.',
  updated_at = now(), updated_by = 'Tate' where id = 'P261219-A802';
update ama_os.parties set parent = 'Annie (Edmund Sin)', mobile = '0451370828', email = 'anniec1122@gmail.com', child = 'Liam and Ethan Sin',
  notes = 'Mini Olympic party (2 hours), for brothers Liam (6) and Ethan (4). Deposit paid in cash. Second staff member to add. Family matched from AMA''s records (to check): Liam Sin (5, Dragons) and Ethan Sin (3, Little Dragons) at Marrickville; the account is under Edmund Sin, 0451 370 828, anniec1122@gmail.com. Total to check.',
  updated_at = now(), updated_by = 'Tate' where id = 'P261219-A803';
update ama_os.parties set notes = 'General Package. Mum Karen Leigh: website enquiry on 5 Dec; the only party enquiry from a Karen, and Bianca emailed her the party information on 6 Dec. Birthday child, host and deposit not recorded yet.',
  updated_at = now(), updated_by = 'Tate' where id = 'P261219-A804';
