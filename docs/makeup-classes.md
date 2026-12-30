# Make-up classes (30 Dec 2026)
Code: `_shared/makeup.ts` (the rule is explained at the top), migration 0219, shown on the new family page (`site/fampage.js`, Mark and Tate first).
- A finished week (Monday to Sunday, counted from Wednesday) adds the classes the family's memberships pay for, less the classes they went to. Going to more in a later week uses them, oldest first.
- Classes a week are what EFC's enrolments say for each student, all their programmes together, and each student is counted on their own (Tate, 30 Dec 2026). Read daily into `ama_os.makeup_enrol`.
- The package's name is used instead when a programme has no number in EFC, and for weeks on an earlier package (EFC only has today's enrolment). Then the family is counted together, and each missed class goes to the child who was furthest short.
- Unlimited packages, and students with no current membership in EFC, aren't counted whatever the enrolment says.
- Names: OPW, "once p/w" and "1 per week" are one class a week; a misspelt Kickstarter is two (`plain` in makeup.ts, for this count only).
- `makeup_list` has the family's package (`named`) next to each student's enrolment (`enrolled`), and which was used (`by`).
- Names: Black Belt Club, Masters Club and Black Sash Club are one class a week each, as on EFC's enrolments (Tate, 30 Dec 2026). The hub's own count, used on other screens, says two.
- They last 12 months (`makeup_months`), to the end of that week. Holds, unlimited, closed weeks and weeks a membership changed add nothing.
- A week is closed with two or more days on the Closed dates list, or when a school had nobody on two or more days it usually has classes.
- Counted from `makeup_from`: Monday 4 Jan 2027, everyone starting at none (Tate, 30 Dec 2026). The first ones show on Wednesday 13 January. It can be set up to three months ahead. AMA OS reads EFC's registers back to that day, newest first (60 school days a minute, `readTick`), and keeps them 800 days. Nothing goes to EFC until they're all in.
- Holds from before the hub kept them (late October 2026) come from the schools' weekly sheets, in `ama_os.makeup_sheet`: a hold leaves out that student for those weeks, and after a cancel nothing is counted until they're back. Every school's sheet has been checked (to 24 Oct): Marrickville's are all in, and for the others the holds that run into 2027 and the cancels who haven't been back but are still in EFC.
- The make-up box on the family page shows who is on the skip list: On hold (the day they're back and the Monday counting starts) or Cancelled (`skipOf`).
- Every student's number: `ama_os.cache` key `makeup_list`, rebuilt hourly.

## EFC credits
- They are EFC's own credits on the student's programme ("for booking sessions beyond the weekly allowance"), not notes.
- EFC's balance is read before every change. If EFC took a credit for a booking, AMA OS counts it and doesn't take another; if it didn't, AMA OS takes it off once the extra class is attended. Credits the family bought are never touched.
- Only Mark and Tate see make-up classes: the server leaves them out for everyone else, and the Member Hub has none of it. Parents can't see credits in EFC (Tate, 30 Dec 2026). Nothing can be added while `makeup_efc` is off, until the numbers have been checked.
- `{op: "set", efc: "try"}` turns on the button for one family at a time. "Add as EFC credits" on the family page does one family now and keeps it in step every 10 minutes. "Take out of EFC" undoes it.
- Every family: Mark or Tate, amaos-dash act `makeup` `{op: "set", efc: "on"}` (off to start). `{op: "set", months: 6}` changes how long they last (1 to 24), `{op: "set", from: "2026-10-05"}` the day they count from.
- Before that: refresh `makeup:preview` (kept in `ama_os.cache` as `preview:makeup`) counts what would be added, and how many of 20 students have a weekly limit in EFC. Without a limit EFC never takes a credit itself; AMA OS does it.
- When one on EFC runs out, the credit comes off and a note goes on the student's EFC account: "Makeup credit from 14/12/2026 expired" (the Monday of the week it was missed). `ama_os.makeup_expired`.
- `ama_os.makeup_efc` is what AMA OS has put in EFC; `ama_os.makeup_log` is every change.
- AMA OS sends families nothing.
