-- 19 Dec 2026 (Tate: "do staff in birthday parties, only approved people: me, Bianca, Mady, Scarlet"; "Scarlet can't run one yet";
-- "birthday parties don't go through Deputy or Matside"): the party staff are a list kept in AMA OS, by their AMA OS name. Hosts can run
-- a party; assistants help. Edited in AMA OS > Birthday parties > Settings. ids are this list's own (party availability and links use them).
insert into ama_os.settings (key, value, set_by) values ('party_staff',
  '{"people":[{"id":1,"name":"Tate","role":"host"},{"id":2,"name":"Bianca","role":"host"},{"id":3,"name":"Mady","role":"host"},{"id":4,"name":"Scarlett Turnbull","role":"assistant"}]}', 'Tate')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by;
