# Book a free trial page (30 Dec 2026, Tate)

`site/trial/` (https://ama-os.train-ama.com/trial/), modelled on ADA's. School, class, day and time, details. Up to 4 students in one
go, in the same or different classes. Links can choose for people: `/trial/?school=Marrickville&class=dragons`.

- Function: `amaos-trial` (public). Checks: `_shared/webtrialck.ts`. Times and booking: `_shared/webtrial.ts`, which books through
  `trialBook` in `_shared/trials.ts`, the same as staff.
- Classes come from GHL: every active "Book a Trial | school | class" calendar (the AI receptionist's list). Closed days, the Christmas
  days in `voicebreak.ts` and anything within an hour are left out.
- **Off until switched on.** It shows "Preview" and books nothing until `ama_os.settings` has `trial_page` = `on`. Mark's OK first:
  a real booking sends the usual trial texts and email (`trialmsg.ts`, and GHL's own confirmation).
- Staff see a booking under "Online bookings to confirm" on My Day. If a booking doesn't finish, or the family already has a trial, it
  goes on "Calls to return" instead.
- A family already in GHL keeps its own name, email and source; what they typed goes in the note.
- Not done: the website, ads and texts still link to the GHL page (train.australianmartialarts.com.au/book). This page has no Google or
  Meta ad tracking, so add that before ads point here.
- Tests: `tests/back/webtrial.test.mjs`, `tests/back/trial-page.test.mjs`, `supabase/tests/security/tabwebtrial.test.ts`.

**Brothers and sisters:** each child can be any age. If the class picked doesn't suit, the page shows the classes at that school that do, and one tap
moves that child across, starting on the day the other child is booked. All in one booking (up to 4 people). The same on the class pass page
and for a friend using a bring-a-friend link.

**Date of birth and gender:** the page asks each student's date of birth, never their age, except in adults-only classes. The age on the day of the
class is worked out from it (`ageOn` in `webtrialck.ts`, the same rule in `book.js`) and the server checks it. Gender is optional. The Women's Only
Class only shows to someone who has put female, and the server refuses it for anyone else. Both go in the GHL note.

**Remembering:** changing class, school, time or the number of people keeps everything typed. Going back to a class brings its time back. The trial and
class pass pages share the people's details (`ama-people`). It's kept in that browser tab only (sessionStorage); once booked, only the parent's own
contact details stay, not the children's.
