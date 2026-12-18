-- 18 Dec 2026 (Tate): the first answered-elsewhere pass counted automatic texts and internal forwards. Put those emails back and check again with the stricter rules.
update ama_os.email_threads set last_in = true, ext_reply_at = null, ext_reply_via = '', ext_reply_by = '', ext_checked_at = null
where ext_reply_at is not null and ext_reply_at > last_at;
