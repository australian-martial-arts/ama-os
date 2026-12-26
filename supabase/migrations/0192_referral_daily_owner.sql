-- 27 Dec 2026 (Mark: "move off the hub ASAP"): the hub's daily "members to thank" staff text already stands down while AMA OS owns
-- referrals (hub refDaily returns when amaosOwns_('referrals')); AMA OS gives the owner the referral thank-you tasks in My work.
update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Mark Loughran (via Claude, 27 Dec)' where key = 'referral_daily';
-- Close the sale join-link resend button: done by AMA OS (chase.ts resend), same words.
update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Mark Loughran (via Claude, 27 Dec)' where key = 'close_sale_resend';
