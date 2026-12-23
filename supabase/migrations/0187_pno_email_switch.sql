-- 23 Dec 2026: Mark OK'd the Parents' Night Out texts, not the email, so the email has its own switch (off until he OKs it).
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('pno_email', 'Parents'' Night Out confirmation email (AMA OS bookings)', 'Email', 'none: the hub''s PNOPUB is a past night')
on conflict (key) do nothing;
