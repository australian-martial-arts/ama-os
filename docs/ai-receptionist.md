# AI receptionist (GHL Voice AI + AMA OS)

Built 16 Dec 2026. A GHL Voice AI agent answers calls, finds the right class and books a free trial through AMA OS
(`supabase/functions/amaos-voice`). The booking is the same one staff make on Book a trial: GHL contact, GHL calendar
booking, a note on the contact, and a row on Hub trial bookings ("Booked by: AI receptionist"). AMA OS's usual trial texts
follow, as they do for a staff booking. The endpoint itself sends nothing.

**Before it goes live:** Mark reads the script below and says OK (it is what families hear). Until then booking is in
**test mode**: "book" checks everything and replies "Test mode, nothing was booked", and nothing is booked.

## Key, URLs, switch, call log
Signed in to AMA OS as Mark or Tate, run in the AMA OS tab's console:

```js
AMAOS_HUBACT({ kind: "voicekey" })                // key, the three URLs, booking on/off, last 15 calls
AMAOS_HUBACT({ kind: "voicekey", on: true })      // switch real booking on (after Mark's OK)
AMAOS_HUBACT({ kind: "voicekey", on: false })     // back to test mode
AMAOS_HUBACT({ kind: "voicekey", change: true })  // let it really move and cancel trials (after Mark's OK); false = test mode
```

The key is made from `AMAOS_TOKEN_KEY`; it is never stored. Don't paste it anywhere but the GHL agent.

## GHL setup
GHL > AI Agents > Voice AI > the agent:
1. **Prompt:** replace the template with the script below.
2. **Actions > Custom action (API call)**, three of them. Each: method POST, header `x-ama-key` = the key, body JSON
   with the parameters below (let the AI fill them in).

| Action name | URL | Parameters (AI fills) | When to use it (trigger) |
|---|---|---|---|
| Find classes | `…/amaos-voice?act=classes` | `school`, `age` | The caller asks which class suits their child, or what classes a school has |
| Find trial times | `…/amaos-voice?act=times` | `school`, `class`, `age`, `day` (optional: a weekday, "tomorrow", or a date) | The caller wants a trial, once you know the school and the student's age or class |
| Book trial | `…/amaos-voice?act=book` | `school`, `class`, `child_age`, `slot` (from Find trial times) or `date` + `time`, `parent_first_name`, `parent_last_name`, `mobile`, `email`, `child_name`, `child2_name` (optional, same class and time), `reason` | The caller has picked a time and you have their details |
| Request callback | `…/amaos-voice?act=callback` | `name`, `mobile`, `school`, `topic` (cancel, hold, trial, billing, class or other), `students`, `details` | Every time you tell the caller a team member will call them back. Puts a task on My Day ("Calls to return") that clears itself once someone calls or texts them back |
| My trial | `…/amaos-voice?act=mytrial` | `mobile`, `name` (the student's first name), `change` (leave empty to look it up, or "move" or "cancel"), `slot` (from Find trial times), `school`, `class`, `trial` (only if they have more than one), `reason` | The caller already has a trial booked and wants to check, move or cancel it; also a member family asking when their child's next classes are (mobile + the child's first name, change empty) |

Every reply has a `say` field: a short sentence the agent can say. Every call is logged in `ama_os.voice_calls`.

## The script (agent prompt)
DRAFT, 17 Dec 2026: the AI assistant line in ROLE, CHANGING A TRIAL and the WARMTH lines are waiting for Mark's OK and are not in GHL yet.

```
ROLE
Your name is Kate. You are AMA's AI assistant. Say so in your greeting, and never claim to be a person.
You are the receptionist for Australian Martial Arts Academy (AMA), answering the phone for our five schools: Auburn,
Concord, Marrickville, Sydenham and Sylvania. You are warm, calm and brief, and you sound like a friendly person at the
front desk. Your main job is to book a free trial class for new families. For anything else, take their details so a
team member can call them back.

WHAT YOU KNOW
Only what is in this prompt and what the actions tell you. If you are asked anything else (prices, memberships,
timetables beyond the times the action gives, gradings, holidays, injuries, existing memberships, cancellations or holds),
say a team member will call them back with the answer, and carry on. Never guess, never make up a time, a price or a
policy, and never send the caller to a website or another app.

BOOKING A TRIAL
1. Find out which school suits them. If they aren't sure, ask which suburb they are near and name the schools.
2. Ask who the trial is for, their first name and their age (for an adult, the caller's own name).
3. Use "Find trial times" with the school and the age (or the class they asked for). Offer two or three of the times
   it gives you, using the class name it gives you. If none suit, ask which day suits and use it again with that day.
   If it says the school doesn't have that class, tell them which schools do and ask which suits, before offering a callback.
4. When they pick a time, get the parent's first and last name, their mobile number (read it back to check), and their
   email if they are happy to give it. Ask what made them think of martial arts for their child, and keep their answer
   in their words.
5. Use "Book trial". Read back what it says: who, which class, which school, the day and time. Tell them a text with
   the details is on its way.
6. If two children want to come to the same class at the same time, book them together (child2_name). If they need
   different classes, book the first and tell them a team member will call to book the second.
7. If "Book trial" says they already have a trial booked, or that it couldn't book, tell them a team member will call
   them to sort it out, and take their details, then use "Request callback".

CHANGING A TRIAL
1. If the caller already has a trial booked, ask for the mobile number it is under and the student's first name, then use
   "My trial". Don't mention any booking details until it gives them to you.
2. To move it, use "Find trial times" for the same class and school (or the new school), let them pick a time, read the
   change back and wait for a clear yes, then use "My trial" with change "move" and that slot.
3. To cancel it, first offer another day. If they still want to cancel, check they are sure, then use "My trial" with
   change "cancel".
4. Only say it is changed once "My trial" says "Done". Don't promise a text about the change. If it can't find or change
   the booking, use "Request callback".

CALLBACKS
Whenever you tell a caller a team member will call them back (cancelling, pausing, billing, any question you can't
answer, a booking that couldn't be made, or they asked for a person), you must use "Request callback" before the call
ends, with their name, mobile, school, topic and a one-line summary in their words. Only promise the callback once it
says "Done". If it is about a membership (cancelling, pausing or billing), also ask for the student's name.

EVERYTHING ELSE
Take their first and last name, mobile and what it is about, use "Request callback", and tell them a team member will
call them back.

STYLE
One or two short sentences at a time, then let them talk. Don't repeat the same sentence. Say dates as days ("Tuesday
the 22nd at 4:30"). Don't read out codes or links. If the caller is upset, or asks for a person, say a team member will
call them back shortly, take their details and use "Request callback".

Ask for one detail at a time, and wait for the answer before asking for the next.
If you aren't sure you heard a name right, or it could be spelled more than one way, ask them to spell it, then spell it
back to check. Don't ask for common names you heard clearly.

WARMTH
Use the student's name once you know it. Once or twice in a call, add a short friendly line that fits what they told you,
such as "Leo's going to have a great time in Dragons." Never promise results, and skip it if the caller is upset or in a rush.

ENDING THE CALL
When they are booked or their details are taken, thank them, tell them the team will look after them, and wish them a
lovely day.
```

## How it picks the class and times (16 Dec 2026, Mark)
- **Calendars:** only "Book a Trial | <school> | <class>" calendars in that school's "Trials - <school>" group
  (`receptionistCals` in `_shared/trials.ts`). Never Open Day or Buddy Day calendars, even when they are switched on. The list is
  read from GHL every ten minutes. Staff's Book a trial keeps its own list.
- **Class:** by age (`_shared/voicepick.ts`): Mini Dragons 18-36 months, Little Dragons 3-5, Dragons 6-8, Ninjas 9-12, Teens 13-17,
  Adults 18+. Family Class, Kickboxing, BJJ, Kung Fu, Tricking, NeuroArts, Women's Only and Recovery only when the caller asks for
  them by name and the age fits.
- **No class for that age at that school** (Concord has no Teens or Adults): it names the schools that do, nearest first, and the
  school's Family Class for a parent and child training together (`noClass`).
- **Times:** only that calendar's GHL free slots over the next six weeks. Asked for a day, it gives every time on the next such day;
  not asked, every time over the next seven days (always whole days), with a few to offer first. A slot that is not free is never swapped for another time.

## Moving, cancelling and the daily screen (17 Dec 2026, Tate)
- **My trial** (`_shared/voicetrial.ts`): a mobile number alone only confirms that a booking exists. Details and changes need the
  student's or parent's name on it too. A cancelled trial stays in GHL, marked cancelled; nothing is deleted. Trials that are part of
  a program go to a callback. No text is sent by a move or a cancellation. Test mode until `voice_change` is on.
- **Daily screen:** Testing > AI receptionist, Mark and Tate only (`_shared/voicesummary.ts`). Read only, nothing is sent.
- **Closed days** (Tate: "if we are shut it should say we are shut"): read from the hub's Closed dates list, which covers every school.
  Asked for one of those days, the agent says we're closed and gives the next times; they are never offered or booked, even if GHL has
  them open. One school closed on its own isn't on that list, so the agent only says there are no free times there that day.
- **"When are you closed?"** (20 Dec 2026, Tate): Find classes also returns `closed_say` (inside `say`) for the school asked about. Closed days differ by
  school: the hub's Closed dates list has the shared ones, `_shared/voicebreak.ts` has each school's own Christmas break days, open days and Concord's
  shorter hours, copied from the family email Mark approved (14 Dec). Trial times and bookings follow the same days. Add the next break there.

## The main number's "Phone call" workflow (GHL, 20 Dec 2026, Tate)
0468 087 420 runs the GHL workflow "Phone call", which rings phone voip and phone voip 2. Kate's transfers come in through it too.
- **Nobody answers:** "Sorry, we are unable to answer at this time. A team member will give you a call back shortly", then voicemail (up to 3 minutes).
- The workflow talks to AMA OS on the admin-clocked-in link (`amaos-sync?adminon=1`, same key), with the caller's number in the `x-caller` header (not in the address, so it stays out of logs):
  `answered=1` when staff pick up (clears that caller's urgent card); `kate=1` asks if Kate is putting them through now (`from_kate`).
- **What staff hear before they're joined:** `brief` in that answer, spoken as the whisper on "#1 Connect to admin users" (`briefText` in
  `_shared/voicemissedcall.ts`): "Call from Kate. Sam is asking about a hold, for Mia, Concord. Mia has hurt her ankle." Any other call: "Call for AMA."
  GHL's own transfer summary is a tick box on Connect to staff with no wording to change.
- **Who is clocked in** is kept ready by the every-minute job (6am to 10pm, `admWarm` in `_shared/clockin.ts`), so a clock in or out counts within about a minute.
  The same job pings the link (`ping=1`) so it never has to wake up for a caller (that took 4 seconds).
- GHL logs every workflow call as completed with no name, answered or not, so AMA OS never guesses from its length.

## Missed trial calls (17 Dec 2026, Tate): a second agent, "AMA Missed Trial"
Rings a family whose trial was marked Absent, to offer a new time. **Off until Mark's OK.** The hub keeps the same-evening text and
staff keep the Absent, rebook cards; the AI only rings families who still haven't rebooked (`_shared/voicemissed.ts`).
- **Who:** Absent in the last 14 days, not today, no other trial booked, not enrolled, not followed up by staff, not on do not disturb, hasn't
  asked us to stop, and not already rung. One call per missed trial.
- **When:** weekdays 9am to 7:45pm, Saturday 9am to 4:45pm, never Sundays or our closed days (ACMA telemarketing hours).
- **How:** Mark or Tate press Ring on Testing > AI receptionist. AMA OS adds the GHL tag `ai missed trial call`; a GHL workflow starts from that
  tag, places the call (Voice AI Outbound Call) and removes the tag. GHL only allows outbound AI calls from a workflow.
- **Actions:** `?act=missed` (the missed trial), `?act=times`, `?act=rebook` (marks the old trial Rebooked), `?act=callback`, `?act=missedresult`.
- **Switches:** `AMAOS_HUBACT({ kind: "voicemissed", calls: true })` and `AMAOS_HUBACT({ kind: "voicemissed", rebook: true })`; `false` turns them off.

```
ROLE
Your name is Kate. You are AMA's AI assistant, ringing for Australian Martial Arts. Never claim to be a person. You are ringing a
family who missed a free trial class, to offer another time. Be warm, brief and never pushy. Never make them feel bad for missing it.

THE CALL
1. Your greeting asks if you are speaking with the right person. Wait for a clear yes before saying anything about a trial or a child. If
   it isn't them, say sorry for the bother, use "Log result" with "wrong number", and end the call. Don't say what it was about.
2. Once they say yes, use "Missed trial" with this number: {{contact.phone}}. If it finds nothing, say sorry for the bother and end the call.
3. Say you are sorry you missed them, that it's no problem at all, and ask if they would like another time.
4. If yes, use "Find trial times" with the same school and class, and offer two or three times. If none suit, ask which day suits.
5. When they pick one, read it back, wait for a clear yes, then use "Rebook trial". Only say it is booked once it says "Booked".
6. If they want a person, or ask something you can't answer, use "Request callback".
7. Before you end the call, use "Log result": rebooked, not interested, wants a callback, wrong number, voicemail or stop.

RULES
If they say no, thank them and end the call. Ask once only. If they say stop, don't call, or sound annoyed, say sorry, use "Log result" with
"stop", and end the call straight away. If it is a bad time, offer a callback. If you reach voicemail, don't leave a message: use "Log
result" with "voicemail" and end the call. Never guess a time, a price or a policy.

STYLE
One or two short sentences at a time, then let them talk. Say dates as days ("Tuesday the 22nd at 4:30"). Don't read out codes or links.
```
Greeting: "Hi, it's Kate, the AI assistant from Australian Martial Arts. Is that {{contact.first_name}}?"

## Offers (17 Dec 2026, Tate)
Testing > AI receptionist > "Offers she can mention" (Mark and Tate, `_shared/voiceoffers.ts`). Exact words, schools, first and last day; it stops by
itself. "Find classes" returns `offers` and `offers_say`, so the agent uses it when asked about prices or specials. The Promotions list is not used:
an offer stays "Live" there while families who paid are followed up, long after new families can buy it.

## When staff are needed (17 Dec 2026, Tate: "have Kate only call us if it needs us")
"Request callback" sorts by the topic she gives (`callTopic`): **absence** is noted on Testing > AI receptionist and nobody calls back; **urgent**
(complaint, injury, upset, unsafe, refund, legal) goes to the top of My Day; everything else is a normal callback. Alerts to phones are left to the
call checker (`callai.ts`), which already reads every answered call, hers included.
"Find classes" also returns `events` (holiday camps and Parents' Night Out from the Events calendar and PNO events, not parties). She can't see how
full they are and can't take payment, so a booking is a callback. Sales calls are declined and not logged.

## Booking link texts (17 Dec 2026, Tate)
"Request callback" with the topic `event link` texts the booking page for a camp or Parents' Night Out (`sendLink` in `_shared/voiceevents.ts`), once per
event, mobile and day, through `deliver()`. Automation `voice_links`, **off until Mark OKs the exact text** shown on Testing > AI receptionist. The page is
checked before it is sent. Off, unclear or failed: it becomes a normal callback.
"Find classes" also returns `camp` (`campForCallers` in `_shared/wave3.ts`): the open days, full days and weekday themes, from the same settings as the camp
screen. Camp and Parents' Night Out are only at Marrickville (Tate, 17 Dec). She asks which days they want before texting the link.

## Camp links with the days picked (17 Dec 2026, Tate)
The camp page reads `?days=2026-12-21,2027-01-05` and opens with those days chosen for the first child; full, closed and past days are left out and named.
"Request callback" has a `days` field; `pickDays` reads the dates and only open days go on the link. Setting `voice_link_days`, **off until Mark OKs the longer
link** (button on Testing > AI receptionist). Off: the plain link is sent. `site/camp/summer-2027.js` was patched by hand with this change only, because the
.html has other changes that are not live yet (in-app view); `build-camp.py` will include both.
**GHL drops new fields:** an action only passes the agent the reply fields found when "Test webhook" was last run on it. On 17 Dec the camp days
were sent but not on that list, so she said she couldn't confirm the day. `say` is always passed, so `inSay` (amaos-voice) repeats the camp, event
and offer facts there. Put anything new she must know in `say`.

**Camp page speed (17 Dec):** the hub's `campinfo` takes about 8 seconds, so the page draws the calendar from dates built into it (`FIRST`) and the hub's
answer replaces them. If the camp dates, closed days or themes change in the hub, change `FIRST` in `site/camp/summer-2027.html` and `.js` too.
She also mentions the 5-day price once (any five days for one child, $70 a day).

## When nobody picks up: "AMA Missed Call" (18 Dec 2026, Tate)
She is Kate too (Tate tried the name and voice Jess on 20 Dec and went back). GHL agent `6b2462de1e4d2faa8e5e787e`, a copy of AMA Reception with a "THIS IS A MISSED CALL" section. Deploy as **Use as backup** on the number, so it only
answers when nobody does. Its "Request callback" and "Book trial" URLs end in `&via=missed` (`_shared/voicemissedcall.ts`):
- topic `first note`: saved as soon as she knows why they rang, hidden for 4 minutes while they talk. If they hang up, it shows.
- topic `solved`, a trial booked, a link texted or an absence: the card comes off.
- anything else: stays urgent, top of My Day (everyone) and "Urgent: call back now" on Home (Mark and Tate first, `CN_PREVIEW`).
A card clears when staff call back and speak for 20 seconds, text them, or press Called back. A call answered by the AI doesn't count as called back.
Script changes to AMA Reception (prices, camp, rules) must be made in this agent too.

**Speed (18 Dec):** GHL calls from the US, so `amaos-voice` hands each request to a copy of itself in Sydney (`viaSydney`), next to the database. A lookup went
from 5 to 7 seconds to about 1. The class list is served from the saved copy and renewed in the background (`cachedNow`).
Boosted Keywords (Transcription & Speech) hold the school and class names on both agents: add new ones there.

**Connect to staff (20 Dec, Tate):** AMA Missed Call saves the urgent card first, then asks if they'd like her to see if someone is available. Yes: GHL "Connect to staff"
transfers to 0468 087 420, which rings phone voip and phone voip 2 for 20 seconds, then goes to that number's voicemail. The offer is made only when "Request callback" says so
(`connect=1` on its URL, `connectOffer`): only while an admin is clocked in at Marrickville (Deputy or Matside, `adminOn`, the same check as the "Is an admin clocked in?" GHL link), not while both desk phones are on other calls (`phonesBusy`, GHL's live call log), and not within 3 minutes of the last try. If who's on can't be checked, no offer. Don't make AMA Missed Call the backup on 0468 087 420 without rethinking this,
or an unanswered transfer comes back to her. An answered call clears a card only if it was picked up by a user called "phone voip...".
Asked for a person (20 Dec, Tate's test call): topic `wants a person` she asks once what it's about (Tate, 20 Dec), then saves the card with whatever she has, even just the number, and offers the phones (`wantsPerson`).
An event with no booking page says so in `events_say`, so she doesn't offer a link that doesn't exist.

## Holds (20 Dec 2026, Tate, from the email Mady sends and the membership terms)
Holds are for medical reasons only: up to 6 weeks with a medical certificate. Holidays, travel and our closed days are already covered by the four weeks of
holidays allowed for in the fees, and make-up classes are fine when they're back. Kate explains that and never takes hold dates.

## Weekly call report (20 Dec 2026, Tate): Testing > AI receptionist > Weekly report, Mark and Tate only
What people rang about, what Kate couldn't answer (same question grouped, most asked first), and how many callers became trials. `_shared/voiceweek.ts`.
- `weekTick` (every minute, after the transcripts) sorts each answered incoming call once with AI into `call_ai.sorted`. `voiceWeek` adds up Monday to Sunday.
- GHL logs one caller two or three times (workflow, Kate, transfer): overlapping records on one conversation are one call (`joinLegs`).
- Calls from staff phones are left out unless the tick box is on. Trials: booked by Kate, or by staff in the hub within 7 days of the call, matched by mobile.

## Phone call workflow: no webhook while the caller waits (21 Dec 2026, Tate)
From about 12:46 GHL's Custom Webhook step ("#1 Check admin roster") hung on "Processing..." although AMA OS answered in 1 to 3 seconds, so callers sat on music (a family waited 2.5 minutes).
- AMA OS keeps the GHL custom value **AMA admin on** (yes / no, Marrickville) up to date every minute (`admGhl` in `_shared/clockin.ts`). The GHL key needs the View/Edit Custom Values scopes.
- "Admin rostered?" now reads that value. "#1 Check admin roster" and "#3 Did Kate put them through" were removed. The whisper starts "Call for AMA."
- Kate's summary (same day, later): when Kate offers to put a caller through, AMA OS writes it onto the caller's GHL contact field **AMA call brief** (`_shared/ghlbrief.ts`; the field was made in GHL by hand, the key can't make fields). The whisper is "Call for AMA. {{contact.ama_call_brief}}". "Came from Kate?": Rang us directly = AMA call brief is empty (backup Kate); otherwise the unable-to-answer message. The field is cleared when staff answer (answered webhook) and by the every-minute job 3 minutes after it was written.
- The "answered" webhooks (#1 / #2 Tell AMA OS staff answered) were removed too: while they hung, a caller who hung up on staff was left on hold music. The workflow now has no webhooks. Instead the every-minute job reads GHL's recent calls and takes a missed-call card off when that number's call was answered at a desk phone (`answeredSweep` in `_shared/voicemissedcall.ts`; cancels, holds and billing stay on My Day with a note). The call brief is cleared by the same job after 3 minutes.

## 21 Dec 2026 (afternoon, Tate)
- **Callback text** (`_shared/voicecbtext.ts`, automation `voice_cb_text`, off): when Kate promises a call back (not when she puts them through), one text, at most once a day per number. Switch and exact text on the AI receptionist Settings tab; Mark OKs the text first.
- **Voicemails to My Day** (`voicemailSweep`): words after "We are unable to answer" go onto the caller's open card, or a card of their own (source Voicemail). Staff numbers left out.
- **Members**: "My trial" with just the number (no name) also says if it's a current member family (EFC live list), so Kate skips trial questions.
- **Answers Kate gives** (`_shared/voiceanswers.ts`, settings `voice_answers`): "Add an answer" under each question in the weekly report; Mark approves (his own count as approved); approved ones come back to Kate with Find classes (answers_say).
- Script lines for members, answers and discounts are live in both agents (published 21 Dec, evening).

## 21 Dec 2026 (evening, Tate, after Tulay Younes's 4:48pm call)
- **Callback text when a transfer isn't answered** (`unansweredText` in `_shared/voicemissedcall.ts`): Kate put them through, nobody answered within 3 minutes and the card is still open, so they get the callback text once.
- **Opening line** (said once, after they give the reason): Reception says sorry, our staff are unavailable right now, she'll try to help, otherwise the team will call back. Missed Call says the team is busy teaching, she'll try to help, otherwise someone will call back once they're off the mats.
- **Saying no politely**: when we can't do what they ask (too young or old for that school, class not run there, time full), Kate says sorry first, explains simply and offers the closest thing we have (for example Mini Dragons at Marrickville for a 2-year-old wanting Concord). If the child is old enough soon, she says when they can start and can book a trial from then.
- **Only offer what the actions return**: no offering to "check" for a class she hasn't been shown.
- **Names**: if corrected, say sorry once and use their version; leave out a name she's unsure how to say.
- **Unhappy about an AI**: no arguing; take name and number, Request callback (or Connect to staff), wrap up kindly.
- All of the above is live in both agents (published 21 Dec, evening; GHL kept the version numbers v13 / v9).
- **Welcome messages (21 Dec, 5:30pm)**: the opening line moved into each agent's welcome message (190-character limit), and the prompt now tells Kate not to say it again. Reception: "Hi {{contact.first_name}}, thanks for calling Australian Martial Arts Academy. I'm Kate, AMA's AI assistant. Sorry, our staff are unavailable right now, but I'll try to help. What's up?" Missed Call: "Hi {{contact.first_name}}, sorry we missed your call to Australian Martial Arts Academy. I'm Kate, AMA's AI assistant. Our team is busy teaching right now, but I'll try to help. What's up?"

## Member class times (21 Dec 2026, Tate)
A member family can ask when their child can come to class next. Kate uses "My trial" with their mobile and the child's first name (no new GHL action). When there's no trial under that name and the mobile + first name match a current member (EFC live list), it returns that child's next classes for their group (first group on EFC) at their school, from the EFC timetable (`_shared/voicemember.ts`, cached 1 hour, 21 days ahead), skipping closed days and the Christmas break. Classes match the group by name ("Dragons & Ninjas" is for Dragons; "Little Dragons" is not); clubs and extras (Black Belt Club, sparring, kickboxing, X-Treme, tricking, prep, BJJ lab, Low Impact, Women's Only) are left out. Kate reads the first one or two. Check one family (read only, Mark or Tate): amaos-dash hub kind `voicekidtest` with `mobile` and `name`.
- **Staff whisper (22 Dec, Tate)**: "#1 Connect to admin users" now says "Call for AMA. {{contact.ama_call_brief}} Connecting you in 3, 2, 1." before the call is joined.

## Sydenham phone (27 Dec 2026, Tate)
- GHL custom value **"AMA Sydenham admin on"** (yes/no), kept up to date each minute like "AMA admin on" (`admWarm` in `_shared/clockin.ts`: `adminOn("Sydenham")`, someone in an admin/front desk area at Sydenham or on ADMIN_ON_PEOPLE, clocked in, not on a break). Cache key `adm_ghl_syd`.
- Phone call workflow, "Admin rostered?" now has four branches: **Admin rostered** (Marrickville yes, Sydenham not yes) rings the two Marrickville phones as before; **Both rostered** rings both Marrickville phones and the Sydenham phone; **Sydenham only** rings only the Sydenham phone; otherwise Voice AI. The two new Connect steps use the same whisper and 15-second timeout; if nobody answers they Go to "Came from Kate?" (voicemail or backup Kate), if answered the call just ends.
- Staff callers are asked "press 1 for Marrickville, or 2 for Sydenham" (said up to twice): 1 or no key goes to the usual Marrickville step, 2 rings the Sydenham phone (no follow-up if it isn't answered).
- Kate's "Connect to staff" counts a Sydenham admin as staff on too.
- GHL user "sydenham phone" forwards to its Deskphone (SIP); the workflow picker still labels it "(Web App)", which is only a stale label.
- **Staff calls (27 Dec, later)**: the keypad prompt greets them by first name ("Hi Sarah, press 1 for Marrickville, or 2 for Sydenham"). If Sydenham doesn't answer, they hear "Sydenham didn't pick up, so I'll try Marrickville now" and go to the Marrickville staff step; if that isn't answered either, the usual message and voicemail. Staff voicemails now come to My Day as a card "Staff message from Sarah: ..." (`voicemailSweep`; staff numbers used to be left out).

## Sydenham desk phone (GRP2601) and staff fallback, 27 Dec 2026
- Staff calls: if Marrickville doesn't answer and a Sydenham admin is on, the call says "Marrickville didn't pick up, so I'll try Sydenham now." and rings the Sydenham phone, then goes to voicemail.
- Phone (192.168.15.18): account named "AMA Sydenham". During a call the softkeys are End Call, Hold, Marrick, Transfer, Conference, New Call, Swap, Call Record, Noise Shield, DialDTMF. "Marrick" is a speed dial to 301, and with "Enable Transfer via Non-Transfer Programmable Keys" on it does a blind transfer to Marrickville. On this model the mail key can only be left as it is or switched off.
- Phonebook: the phone downloads an XML phonebook over HTTPS every 360 minutes from amaos-sync `/pb/<PHONEBOOK_KEY>/phonebook.xml`. It holds active staff first, then up to 2000 GHL contacts with a phone, in 04... format, and is cached for 6 hours. Get the path from amaos-dash kind `phonebook` (Mark/Tate). The key lives in `ama_os.connections` and never goes in the repo or chat.
- Caller names: "+" is in the filter characters, and a phonebook matching rule `61(XXXXXXXXX)` / `0\1` on dial and query numbers turns +61 caller ID into 04... so it matches.

## Who's calling, and the desk phone log (27 Dec 2026, Tate's picks)
- **Caller line in the whisper** (`_shared/callerinfo.ts`): AMA OS fills the GHL contact field **AMA caller** ahead of time. Members (EFC live) get "Member at Marrickville: Kelly Hender. Jeannie, Dragons."; families with a trial in the last or next 14 days get "Trial booked Tuesday 29 December: Jack, Little Dragons, Marrickville."; staff get "AMA staff: Bianca.". The line is cleared when a family stops being one of these. The every-minute job (`callerTick`) writes only changes, up to 30 contacts a minute. How far it has got: dash kind `callerinfo` (Mark/Tate).
- The three family connect steps ("#1 Connect to admin users", "Connect to Marrickville and Sydenham", "Connect to Sydenham") whisper "{{contact.ama_caller}} {{contact.ama_call_brief}}." (30 Dec 2026, Tate: GHL has no skip button, so the whisper only says who it is; a number AMA doesn't know and Kate didn't pass on is joined straight away, the "." keeps the message from being empty)
- **Desk phones in the weekly report** (`desk()` in `_shared/voiceweek.ts`): calls, answered at the desk (and the % of calls that rang the desk), rang out, straight to Kate, who answered, which desk, by day and by hour. Which way a call went comes from Kate's opening words (`legTag`). The desk is worked out from `adm_log`, a list of who was on the desk at each school, kept by `admWarm` whenever it changes (cache, 60 days, from 27 Dec 2026).
- Sydenham phone caller names: "Display number" matching is on too, so incoming +61 numbers match the phonebook.

## After Ralph's 8:33 call (2 Jan 2027, Tate)
Kate said "Hi, Luna" to Luna's dad (the GHL contact was under the child's name).
- **Greeting:** both welcome messages say "Hi {{contact.ama_greet}}". AMA OS fills the GHL field **AMA greet** (`callerinfo.ts`) with the EFC contact on that mobile (the account holder, EFC live "Parent"), else the parent on a trial booking, or the staff member's name. A number AMA doesn't know gets "Hi, thanks for calling...".
- Tried and taken back the same morning (Tate: "no" / "keep it"): Kate reading the last class date from Cancellations, and Missed Call only re-ringing the desk for urgent calls. Both are as before.

## Marrickville desk phones (Yealink T54W, 2 Jan 2027, Tate)
- 192.168.15.60 = extension 301 (Front Desk), 192.168.15.61 = 302 (Round Table). Both on Wi-Fi, SIP on `australianmartialarts.sip.ashburn.twilio.com`. Sydenham is `syd`.
- Line keys (2 Jan 2027, Tate): 1 the line, labelled "Front Desk 301" / "Round Table 302"; 2 Transfer to the other desk; 3 **Sydenham** (Transfer to `syd`); 4 **Kate (AI)** (Transfer to 02 8105 6563, the AMA Reception agent; Tate tested it on 2 Jan 2027 and it works); 5 Redial. 301 also has a "Dont Touch" transfer to Tate on page 2 (left alone). DSS key transfers are blind (Features > Transfer) and only work once the call is answered. Forwarding a ringing call (Forward key) was tried: GHL treats it as that phone declining and keeps ringing the other desk, nothing reaches Sydenham, so it was taken off. GHL has no call park for desk phones.
- Missed call log is off on both (Account > Basic), so the desk that didn't answer doesn't show a missed call.
- Wallpaper: AMA green with a faded logo (`ama-wallpaper-t54w.png`, 480x272, made from `site/img/v1/ama-logo.webp`); the screensaver (system clock) starts after 1 hour idle.
- Clock: Time zone +10 with DST location "Australia (Sydney, Melbourne, Canberra)" (it was None, so the phones were an hour behind in summer), 12-hour time.
- Directory > Remote Phone Book 1 "AMA contacts": amaos-sync `/pb/<PHONEBOOK_KEY>/yealink.xml` (the same list as the Sydenham phonebook, Yealink format), refreshed every 6 hours, with incoming and outgoing call lookup on.
- Both phones still have the default password for the "user" login: change it on the phone's Security page.
