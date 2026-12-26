# Data feeds: what AMA OS makes itself (27 Dec 2026)

## The four EFC tabs (`_shared/feeds.ts`)
"EFC live", "EFC students", "EFC parents" and "Grading EFC" are built every 10 minutes from AMA OS's EFC pull, EFC's class registers
(`ama_os.efc_classes`, 45 days read at the start, then today hourly and the last 3 days nightly), EFC subscriptions (`efc_subs`, each member weekly)
and the Toolkit's EFC belts (`tk_grades`, owner SQL 0202).
- While the hub owns a tab it is only compared: `select data from ama_os.cache where key = 'feed_check'` (counts and column names).
- Hand one over with act `tabowner` `{tab, owner: "amaos"}` (Mark or Tate). It refuses until the tab can be built in full. `owner: "hub"` hands it back.
- No hub update is needed for these four: the hub keeps its own sheets for its own screens.
- Classes needed stay as the hub has them (12 White, 20 Yellow to Purple, 24 Brown up). The Toolkit says 24 for Yellow to Purple.
- Little Dragons are on the grading tab once they turn 6 within 12 weeks.

## The hub's tidying (`_shared/tabkeep.ts`)
New members, Requests received, Referral history, Absentees and Sales chase. Runs only for tabs AMA OS owns; until then it counts what it would do
(`keep_check`), which should stay near 0 because the hub does it first. These tabs can't be handed over yet: other hub code still writes to them.

## Still to do before `amaosHoldsPush` and `amaosOutboxTick` can stop
- Enrolments and Joining forms: nothing in the hub's code writes them, so find what does (GHL or Zapier into the sheet) and point it at AMA OS.
- Lead sources, GHL trials, EFC checks, `mydayparts`.
- Each remaining tab: stop the hub's own writers, then hand it over.
