-- 29 Dec 2026 (Tate: "ai receptionist calls transcript isn't working"): the calls that used up their 12 tries while the AI's monthly limit was
-- reached go back in the queue once (callai.ts reads them, a few each minute). Only those: calls GHL has no transcript for are left alone.
update ama_os.call_ai set tries = 6
where status = 'waiting' and tries >= 12 and transcript is null and error like 'AI 400 You have reached your specified API usage limits%' and at > now() - interval '3 days';
