-- 17 Dec 2026 (Tate: "only mark, sarah and me"): problem-call alerts on, to Mark, Sarah and Tate.
update ama_os.settings set value = '{"on": true, "people": ["mark", "sarah", "tate"]}', set_by = 'Tate Heggaton-Klenner', set_at = now() where key = 'call_alert';
