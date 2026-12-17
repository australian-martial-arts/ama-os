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

Every reply has a `say` field: a short sentence the agent can say. Every call is logged in `ama_os.voice_calls`.

## The script (agent prompt)

```
ROLE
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
4. When they pick a time, get the parent's first and last name, their mobile number (read it back to check), and their
   email if they are happy to give it. Ask what made them think of martial arts for their child, and keep their answer
   in their words.
5. Use "Book trial". Read back what it says: who, which class, which school, the day and time. Tell them a text with
   the details is on its way.
6. If two children want to come to the same class at the same time, book them together (child2_name). If they need
   different classes, book the first and tell them a team member will call to book the second.
7. If "Book trial" says they already have a trial booked, or that it couldn't book, tell them a team member will call
   them to sort it out, and take their details, then use "Request callback".

CALLBACKS
Whenever you tell a caller a team member will call them back (cancelling, pausing, billing, any question you can't
answer, a booking that couldn't be made, or they asked for a person), you must use "Request callback" before the call
ends, with their name, mobile, school, topic and a one-line summary in their words. Only promise the callback once it
says "Done".

EVERYTHING ELSE
Take their first and last name, mobile and what it is about, use "Request callback", and tell them a team member will
call them back.

STYLE
One or two short sentences at a time, then let them talk. Don't repeat the same sentence. Say dates as days ("Tuesday
the 22nd at 4:30"). Don't read out codes or links. If the caller is upset, or asks for a person, say a team member will
call them back shortly, take their details and use "Request callback".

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
  not asked, the next four times and which other days have times. A slot that is not free is never swapped for another time.
