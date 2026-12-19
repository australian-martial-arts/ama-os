-- 19 Dec 2026 (Tate: "should all be in OS not hub"): parties live only in AMA OS. Party copies still waiting for the hub (not yet picked up)
-- are taken back, so the four parties added in 0138 never reach the hub's Parties tab. party.ts HUB_COPY is now false.
delete from ama_os.hub_outbox where tab in ('Parties', 'Party suppliers') and taken_at is null and done_at is null;
