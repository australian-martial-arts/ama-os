# Hub change and switch-over steps (27 Dec 2026; hub v593 deployed 27 Dec with these edits)

**Repo copy vs live (27 Dec, Tate):** v593 was deployed with the 27 Dec edits only; Tate says the 17-18 Dec camp edits in
`apps-script/Code.gs` (commits 57e6a9a, a45a0ef, 58fb098, a619fc8, 8a3539b) were never deployed. But the live hub pushes a
"Camp checkouts" tab (23 rows, with Reminded and the statuses checkout / booked / not paid - closed), which only that code makes,
so some of it may be live. The last backup in `ama_os.hub_backup` is v574 (8 Dec). Until a v593 backup is in the repo, don't
deploy from this copy: compare with the live editor first.

What this is: AMA OS can now do the hub's Toolkit jobs, the recommendation log, the Deputy clock-on check, the 30-minute shift reminder,
the lateness heads-up and Black Belt Club sign-ups. **All of it is off, and the hub still does every one.** Switch them one at a time.

## 1. Database (once, as postgres, in the Supabase SQL editor)
Run `supabase/owner/0201_toolkit_links.sql`. It adds eight functions; no Toolkit table or function is changed. Grading calls and Black Belt
Club sign-ups need it as soon as the branch is live: until it is run, `bbcalls` gives an error (nothing in AMA OS shows it yet).

## 2. Hub code (Apps Script editor, then deploy as usual)
The edits are in `apps-script/Code.gs`, each marked `27 Dec 2026 (Tate)` or using `amaosOwns_('clock' | 'preshift' | 'latehu' | 'tkskip' | 'calsync' | 'gnsheet')`:

| Function | Change |
| --- | --- |
| `cbSkipSync` | first line: stop if `amaosOwns_('tkskip')` |
| `payClockTick` | before `if (DPA.on)`: stop if `amaosOwns_('clock')` (Christmas replies and promotions above it carry on) |
| `geoTick_` | first line also stops for `'clock'` |
| `payPreTick_` | first line also stops for `'preshift'` |
| `lateHuDaily` | first line also stops for `'latehu'` |
| `syncCalendars` | first line: stop if `amaosOwns_('calsync')` |
| `gnSync` | first line: stop if `amaosOwns_('gnsheet')` |
| `payLeaveTick_`, `payCoverTick_` | stop if `amaosOwns_('leavealerts')` (leave requests, head leave, shifts needing cover) |
| `payEosTick_` | after `if (!EOS.on) return;`: stop if `amaosOwns_('shiftend')` |
| `amaosWrite_` | before `if (b.act === 'route')`: answer `kind: 'owns'` with the list it stands down for |
| `amaosOutboxTick` | `BBC sign-ups` is in the hub's own spreadsheet; an add that is already there is skipped |

Compare the live editor with this copy first, in case the hub changed since. Check the Toolkit markers in CLAUDE.md are still there.
AMA OS asks the hub before it takes any of these, and refuses if this change isn't deployed, so both can't send.

## 3. Check, then switch (Automations screen, Mark or Tate)
| Switch | Check first |
| --- | --- |
| Toolkit skip list | refresh `tkskip` shows AMA OS's list next to the Toolkit's. The differences should all be explainable |
| Deputy clock-on check | refresh `clocksim:YYYY-MM-DD` replays a day. **Switch before 6am**: shifts already started stay with the hub's rules, and replies to the hub's texts are no longer read |
| Shift starts in 30 minutes | Mark's OK. Same words as the hub |
| Lateness heads-up | refresh `latepreview`. The hub only sends this if its own switch is on; AMA OS sends once this is switched, so check Mark wants it automatic |
| Recommendations | the join page has to ask AMA OS first (step 4). The family text has the same words but the link is now `ama-os.train-ama.com/join/` |
| Trial calendars | refresh `calpreview`: most should be "same". Only events the sync made itself are touched |
| Grading numbers sheet | refresh `gnpreview`: sheet and hub counts should match |
| Leave and cover alerts | refresh `leavepreview` (cache `leavepreview`): today's messages. Same words, so they still say "in the hub" with the hub's link: Mark to OK new words before the hub goes |
| End-of-shift check | refresh `eospreview` after the last shift shows today's messages (cache `eospreview`). Same words as the hub |
| Black Belt Club sign-ups | amaos-dash `{act: "tabowner", tab: "BBC sign-ups", owner: "amaos"}` |

## 4. Addresses to change in GHL
- Join page (`joinPageJs_`): send `{kind: "joinref", r}` to `/functions/v1/amaos-hook` instead of the hub. No key needed.
- Workflow "Grading replies -> AMA Toolkit": post to `/functions/v1/amaos-hook?k=<key>` with `kind: cbreply`. The key is made by migration
  0201 in `ama_os.connections` (`GHL_REPLY_HOOK`). Never put it in the repo. Change the address, don't add a second one, or replies go twice.

## 5. My day's last hub parts
AMA OS works them out itself every 4 minutes beside the hub's copy and writes what differs to `ama_os.cache` `mydayparts_check`.
Needs `supabase/owner/0205_grade_calls.sql` run first (the Toolkit's grading calls, read only). When `diff` is empty or explained:
`insert into ama_os.cache (key, data, at) values ('mydayparts_native', '{"on": true}', now()) on conflict (key) do update set data = excluded.data;`
If any part can't be read the hub's copy is still used, until the hub is off.

## 6. Events calendar pages
`site/events`, `site/events-new` and the page builder use `amaos-hook` (`evpub`, `evref`, `evbook`), not the hub. Staff changes save in AMA OS.
Still in test, as in the hub: bookings are marked TEST until `ama_os.cache` `evcal_live` is `{"live": true}`. That is Mark's call.

## Still the hub's
`amaosHoldsPush`, `amaosOutboxTick`, the camp page (until 27 Jan), the month themes and message wording on the Events calendar screen,
the code backup (stops with the hub; the code is in this repo) and member videos.

## Hub timers with no AMA OS version yet (found 27 Dec, not on Tate's list)
They stop on the day the hub is switched off, so each one is to be moved or dropped first:

| Hub timer | What it does | State in the hub |
|---|---|---|
| `promoTick_` | promotion texts to staff: tomorrow's list to reception, items not given, not ticked in, finished not joined, unbooked, reminder to Mark | on |
| `payTick_` | the weekly pay report: draft, Busra's OK, email to accounts | on |
| `efcBillTick_` | new members whose EFC billing isn't set up: checks, and texts to Bianca and Busra | on |
| `mailInTick` | puts emails to the AMA inbox into GHL | on |
| `updNudge_` | 8:30pm summary of Staff updates to Mark, Hakan and Sarah | on |
| `xmasAutoReplyTick_` | reply to texts on closed days | on, last day 1 Jan 2027 |
| `ldgAskTick_` | reads parents' replies about Little Dragons grading | on |
| `efcUsageTick_`, `revTick_` | Enrolled vs attending, revenue movement | on |
| `movesQueueRun_` | upgrades and downgrades queued from Done in EFC | on |
| `shopSweep_`, `shopWebTick_` | unpaid shop checkouts, stock and prices from the website | on |
| `tkphTick_` | Toolkit grading photos into Member Hub | on |
| `pvTick_`, `partyTick_` texts, `evmsgTick_` | private lessons, parties, events messages | off (never approved) |
