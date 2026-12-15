-- 15 Dec 2026 (Tate: "same person, link her"): staff whose EFC record can't be matched automatically (a teen staff member whose
-- EFC record carries their parent's mobile and email) are linked by hand, so the tablet shows one name with clock in/out and classes.
create table if not exists ama_os.staff_efc_link (
  staff_email text not null,
  member_id   text not null,
  set_by      text not null default '',
  set_at      timestamptz not null default now(),
  primary key (staff_email, member_id)
);

-- Ting (staff, Marrickville) is EFC "Ting Yan Mun"
insert into ama_os.staff_efc_link (staff_email, member_id, set_by)
select s.email, '1d577152-9256-489e-bc62-775cd98f952e', 'Tate (via Claude)' from ama_os.staff s
where s.name = 'Ting' and s.phone = '+61406933354'
on conflict do nothing;

-- Louise (in Deputy only, employee 39, not yet AMA OS staff) is EFC "Louise Fan". Deputy-only staff are keyed 'deputy:<employee id>'.
insert into ama_os.staff_efc_link (staff_email, member_id, set_by)
values ('deputy:39', '486c7d18-350d-43a7-80db-1019b9987fa1', 'Tate (via Claude)')
on conflict do nothing;

-- Beatrix (Deputy only, employee 20) is EFC "Beatrix Breuer" (Sydenham)
insert into ama_os.staff_efc_link (staff_email, member_id, set_by)
values ('deputy:20', '7eeb1575-30e9-4c2c-aae1-c0aba0ed0ac6', 'Tate (via Claude)')
on conflict do nothing;
