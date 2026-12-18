-- 18 Dec 2026 (Tate): Holly Dalziel's call about a hold for Isla's ligament injury was flagged as a problem call. It's a routine hold, so it comes off the list.
update ama_os.call_ai set problem = false, kind = 'none', severity = 'low', why = '' where call_id = 'LZqSMrckwziqC586Uvql' and problem;
