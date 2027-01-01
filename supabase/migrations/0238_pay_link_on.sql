-- 2 Jan 2027: the payment link that doesn't expire, on for every new family (Tate: EFC side known to work; Mark OK'd the pages families see,
-- told by Tate). Was 'test'. Turn off in AMA OS: "Joining form: the family's own EFC link", Payment link that doesn't expire.
insert into ama_os.settings (key, value, set_by, set_at) values ('join_pay_link', 'on', 'Mark OK, via Tate 2 Jan', now())
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
