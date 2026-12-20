-- 19 Dec 2026 (Tate: "mini olympics is ninja warrior"): Mini Olympics is the Ninja Warrior Upgrade. Jennifer Tomsic's party and
-- Annie's (Liam and Ethan) Mini Olympic party get it as an upgrade. Both are at the old price: $680 + $200 = $880.
update ama_os.parties set upgrades = 'warrior', total = 880,
  notes = replace(notes, 'Mini Olympics isn''t one of the upgrades', 'Mini Olympics is the Ninja Warrior Upgrade'), updated_at = now(), updated_by = 'Tate'
  where id = 'P261219-A806';
update ama_os.parties set upgrades = 'warrior', total = coalesce(total, 880),
  notes = replace(notes, ' Total to check.', ''), updated_at = now(), updated_by = 'Tate'
  where id = 'P261219-A803' and upgrades = '';
