# Make-up classes (30 Dec 2026)
Code: `_shared/makeup.ts` (the rule is explained at the top), migration 0219, shown on the new family page (`site/fampage.js`, Mark and Tate first).
- A finished week (Monday to Sunday, counted from Wednesday) adds the classes the family's memberships pay for, less the classes they went to. Going to more in a later week uses them, oldest first.
- Missed classes are counted for the family, because many memberships sit on a brother, sister or parent. Each one goes to the child who was furthest short that week.
- OPW, "once p/w" and "1 per week" are one class a week; a misspelt Kickstarter is two (`plain` in makeup.ts, for this count only).
- A package it still can't read uses the classes a week on the family's EFC enrolments, when every programme has a number (`ama_os.makeup_enrol`, read daily). `makeup_list` shows the package (`paid`) next to the enrolments (`enrolled`).
- Black Belt Club, Masters Club and Black Sash Club are one class a week each, as on EFC's enrolments (Tate, 30 Dec 2026). The hub's own count, used on other screens, says two.
- They last 12 months (`makeup_months`), to the end of that week. Holds, unlimited, closed weeks and weeks a membership changed add nothing.
- A week is closed with two or more days on the Closed dates list, or when a school had nobody on two or more days it usually has classes.
- Counted from `makeup_from` (29 Dec 2025). AMA OS reads EFC's registers back to that day, newest first (about half a day), and keeps them 800 days. Nothing goes to EFC until they're all in.
- Holds from before the hub kept them aren't known, so those weeks look missed.
- Every student's number: `ama_os.cache` key `makeup_list`, rebuilt hourly.

## EFC credits
- They are EFC's own credits on the student's programme ("for booking sessions beyond the weekly allowance"), not notes.
- EFC's balance is read before every change. If EFC took a credit for a booking, AMA OS counts it and doesn't take another; if it didn't, AMA OS takes it off once the extra class is attended. Credits the family bought are never touched.
- "Add as EFC credits" on the family page does one family now and keeps it in step every 10 minutes. "Take out of EFC" undoes it.
- Every family: Mark or Tate, amaos-dash act `makeup` `{op: "set", efc: true}` (off to start). `{op: "set", months: 6}` changes how long they last (1 to 24), `{op: "set", from: "2026-10-05"}` the day they count from.
- Before that: refresh `makeup:preview` (kept in `ama_os.cache` as `preview:makeup`) counts what would be added, and how many of 20 students have a weekly limit in EFC. Without a limit EFC never takes a credit itself; AMA OS does it.
- When one on EFC runs out, the credit comes off and a note goes on the student's EFC account: "Makeup credit from 14/12/2026 expired" (the Monday of the week it was missed). `ama_os.makeup_expired`.
- `ama_os.makeup_efc` is what AMA OS has put in EFC; `ama_os.makeup_log` is every change.
- AMA OS sends families nothing. Once a credit is in EFC, a family may be able to see it and book with it there.
