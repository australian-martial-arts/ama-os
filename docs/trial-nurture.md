# Trial messages for website bookings, and bring-a-friend links

30 Dec 2026, asked for by Tate. Website trials and class passes are GHL trial bookings, so they join the sequence Mark built. Nothing is
sent twice: the same timers send it.

| When | Free trial | Class pass |
|---|---|---|
| Booked | text + email (`trialmsg.ts`) | own text + email, one for both classes |
| Day before, 5pm, if the call didn't reach them | text | same, "class" for "trial" |
| 2 hours before | text | text for each class |
| Missed | same evening, day 3, day 14, then day 30, 60, 90 | same steps, own words (`passRebookText`), never "free trial" |
| Cancelled | next day | same, own words |
| Attended, 9am next day | thank-you text (`s3auto.ts`) | same |
| Recommendation sent, not joined | day 7 email, day 14 text | same |

The day 3, 14, 30, 60, 90 and cancelled texts all end "Reply STOP to opt out." (1 Jan 2027). They are off until Mark OKs the words: on the Messages
screen, switching any one of them on starts all four (`trial_rebook_texts`), so switch off any that shouldn't send first.

**Far-ahead bookings:** website bookings are confirmed however far ahead the class is. Staff bookings more than about 15 days ahead still get
no confirmation text or email, as before.

**Bring a friend** (`_shared/friendlink.ts`, table `ama_os.friend_links`): `/trial/?f=CODE` or `/class-pass/?f=CODE` opens on the same school,
class and time. The friend only adds their details; if the time has gone they choose another. A class pass's friend buys their own class pass.
The page only shows the sender's first name. The friend's GHL note says who referred them, and the sender's contact gets a note too.
The link is always on the thank-you page. It goes in the booking text and email (staff bookings too) only when `ama_os.settings` has
`friend_link` = `on` and the page it opens is on. Until then those words are exactly as they were.
