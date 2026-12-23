-- 23 Dec 2026 (Tate: "add people ... choice of sending link to pay or taking payment"): staff add a booking on the Parents' Night Out screen.
-- The pay-link text is new wording, so it has its own switch (off until Mark OKs it); staff can copy the link meanwhile.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('pno_paylink', 'Parents'' Night Out pay link text (staff-added bookings)', 'SMS', 'none')
on conflict (key) do nothing;
