# Make-up classes (30 Dec 2026)
Code: `_shared/makeup.ts` (the rule is explained at the top), migration 0219, shown on the new family page (`site/fampage.js`, Mark and Tate first).
- A finished week (Monday to Sunday, counted from Wednesday) adds the classes the family's memberships pay for, less the classes they went to. Going to more in a later week uses them, oldest first.
- Missed classes are counted for the family, because many memberships sit on a brother, sister or parent. Each one goes to the child who was furthest short that week.
- They run out after `makeup_weeks` weeks (4). Holds, unlimited, closed weeks and weeks a membership changed add nothing.

## EFC credits
- They are EFC's own credits on the student's programme ("for booking sessions beyond the weekly allowance"), not notes.
- EFC's balance is read before every change. If EFC took a credit for a booking, AMA OS counts it and doesn't take another; if it didn't, AMA OS takes it off once the extra class is attended. Credits the family bought are never touched.
- "Add as EFC credits" on the family page does one family now and keeps it in step every 10 minutes. "Take out of EFC" undoes it.
- Every family: Mark or Tate, amaos-dash act `makeup` `{op: "set", efc: true}` (off to start). `{op: "set", weeks: 6}` changes when they run out (1 to 8).
- Before that: refresh `makeup:preview` (kept in `ama_os.cache` as `preview:makeup`) counts what would be added, and how many of 20 students have a weekly limit in EFC. Without a limit EFC never takes a credit itself; AMA OS does it.
- `ama_os.makeup_efc` is what AMA OS has put in EFC; `ama_os.makeup_log` is every change.
- AMA OS sends families nothing. Once a credit is in EFC, a family may be able to see it and book with it there.
