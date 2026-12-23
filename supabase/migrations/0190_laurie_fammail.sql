-- 23 Dec 2026 (Laurie asked; Mark OK'd, via Tate): "Send family emails" in Staff access for Laurie (send, resend, stop, unsubscribe).
insert into ama_os.permissions (email, perm, set_by)
select email, 'fammail', 'Tate (Mark OK''d, 23 Dec 2026)' from ama_os.staff where name = 'Laurie' and active
on conflict do nothing;
