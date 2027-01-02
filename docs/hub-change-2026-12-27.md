# Hub change and switch-over steps (27 Dec 2026; hub v593 deployed 27 Dec; v594 deployed 29 Dec = the prepared copy below, sections 2 and 2b included)

**Next hub deploy (prepared 27 Dec, commit after 41dc2dc):** `apps-script/Code.gs` is live v593 plus the edits that were never deployed:
- camp: `campedit` and `campcomp` (and in `AMAOS_ROUTE`), the camp page for Bianca (`campCanSee_`), Tate as a camp roster admin,
  camp days the sheet turned into a date
- private lessons read-only in the hub (`PV.moved`, 10 Dec): the live hub still lets staff change private lessons, which AMA OS now runs
- `mhub` and `bbcsignup` in `AMAOS_ROUTE`
- stand-downs added 27 Dec by the other session: `mailin`, `payreport`, `efcbill`, `efcuse` (each does nothing until AMA OS owns that job)
HubUi.html, CalendarAdmin.gs and appsscript.json are unchanged. Checked: the file parses, and every Toolkit marker is in it.
How: Connections > Google > Copy the hub's code first. If the "Hub backup" run then shows changes, the hub moved on since v593: stop and
compare. Otherwise replace the whole of Code.gs in the editor with this file, save, deploy a new version, and press Copy code again.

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

## 2b. A second hub change (deployed in v594, 29 Dec)
Needed before any of the ten timers at the end of this page can be switched. Add these to the **live** code by hand; don't paste the
repo's whole copy. Until then AMA OS refuses to switch them, so nothing can send twice.

Put each as the first thing inside its function:

| Function | Add |
| --- | --- |
| `mailInTick` | `if (amaosOwns_('mailin')) return;` |
| `payTick_` | `if (amaosOwns_('payreport')) return;` |
| `efcBillTick_` | `if (amaosOwns_('efcbill')) return;` |
| `movesQueueRun_` | `if (amaosOwns_('efcuse')) return;` |
| `promoTick_` | `if (amaosOwns_('promostaff')) return;` |
| `xmasAutoReplyTick_` | `if (amaosOwns_('closedreply')) return;` |
| `ldgAsk_` | `if (amaosOwns_('ldgask')) return { ok: false, error: 'Please ask from AMA OS (Gradings, Little Dragons).' };` |
| `ldgAskTick_` | `if (amaosOwns_('ldgask')) return;` |
| `shopCheckout_` | `if (amaosOwns_('shoptick')) return { ok: false, error: 'Please start the sale in AMA OS.' };` |
| `shopCheck_` | `if (amaosOwns_('shoptick')) return String(r.Status);` |
| `shopCancel_` | `if (amaosOwns_('shoptick')) return { ok: false, error: 'Please cancel this sale in AMA OS.' };` |
| `shopSweep_` | `if (amaosOwns_('shoptick')) return;` |
| `shopWebTick_` | `if (amaosOwns_('shoptick')) return;` |
| `tkphTick_` | `if (amaosOwns_('tkphotos')) return { ok: true, off: true };` |
| `updNudge_` | `if (amaosOwns_('updsummary')) return [];` |

In `efcUsageTick_`:
- before `efcUseRefreshSubs_(EFCUSE.perHour);` add `var aos = amaosOwns_('efcuse'); if (!aos)`
- change `if (hr >= EFCUSE.buildHour && P.getProperty('EFC_USE_BUILT')` to `if (!aos && hr >= EFCUSE.buildHour && P.getProperty('EFC_USE_BUILT')`
- change `if (P.getProperty('REV_SYNCED'))` to `if (!aos && P.getProperty('REV_SYNCED'))`

In `amaosWrite_`, the `kind === 'owns'` line's list becomes:

```js
flows: ['clock', 'preshift', 'latehu', 'tkskip', 'bbctab', 'calsync', 'gnsheet', 'shiftend', 'leavealerts', 'promostaff', 'payreport', 'updsummary', 'closedreply', 'mailin', 'efcbill', 'ldgask', 'efcuse', 'shoptick', 'tkphotos']
```

**Switched 2 Jan 2027, 10:48am (migration 0242):** calsync, gnsheet, tkphotos, shoptick, efcuse, mailin. Then tkskip (0243; the list before is in cache `tkskip_before`). Still the hub's: the rest of the table.

## 3. Check, then switch (Automations screen, Mark or Tate)
| Switch | Check first |
| --- | --- |
| Toolkit skip list | refresh `tkskip` shows AMA OS's list next to the Toolkit's. The differences should all be explainable (answer in cache `preview:tkskip`). 2 Jan: fixed, it would have let everyone on the list back in, because the Toolkit takes them off its own students |
| Deputy clock-on check | refresh `clocksim:YYYY-MM-DD` replays a day. **Switch before 6am**: shifts already started stay with the hub's rules, and replies to the hub's texts are no longer read |
| Shift starts in 30 minutes | Mark's OK. Same words as the hub |
| Lateness heads-up | refresh `latepreview`. The hub only sends this if its own switch is on; AMA OS sends once this is switched, so check Mark wants it automatic |
| Recommendations | the join page has to ask AMA OS first (step 4). The family text has the same words but the link is now `ama-os.train-ama.com/join/` |
| Trial calendars | refresh `calpreview`: most should be "same". Only events the sync made itself are touched . 2 Jan: the hub had put 4 trials in 56 extra times (a booking at the edge of the 14 days); AMA OS takes the copies off at its first run (`copies`, and `safe` must be true) |
| Grading numbers sheet | refresh `gnpreview`: sheet and hub counts should match |
| Leave and cover alerts | refresh `leavepreview` (cache `leavepreview`): today's messages. Same words, so they still say "in the hub" with the hub's link: Mark to OK new words before the hub goes |
| End-of-shift check | refresh `eospreview` after the last shift shows today's messages (cache `eospreview`). Same words as the hub |
| Promotion messages to staff | `promostaff:preview`. Switch before 5pm. A person the hub already mentioned (Promo log) isn't mentioned again |
| Weekly pay report | `payreport:preview` next to the hub's last report. Switch once last week's report says FINAL, any day but Monday. The copy to Mark comes from info@ |
| Staff updates summary | `updsummary:preview`. Switch before 8:30pm |
| Reply on closed days | Closed days left: 28 Dec, 31 Dec and 1 Jan, then nothing more to do. A family gets one reply a day whoever sent it. New closed dates and words need Mark's OK |
| Emails to info@ into GHL | `mailin:preview` (counts for the last day). Only emails after the switch go in |
| New members' EFC billing | `efcbill:preview`: each family's result next to the hub's Close the sale cards. A problem the hub already texted about can be texted once more, 24 hours after the switch |
| Little Dragons: ask their instructor | Next grading date needed first: `LDG` in `ldgask.ts` (it refuses while the date is past). Let the hub's open questions run out (4 days) |
| EFC memberships | `efcuse:preview` after about a day: `people.read` should equal `people.people`, and `use` should have built. Compare with the hub's three screens. Enrolled vs attending needs 84 days of class registers first |
| Shop sales and website stock | `shoptick:preview` must say "reads the hub's sales" (AMA OS uses `STRIPE_SECRET_KEY`, the hub its own shop key: both must be the same Stripe account). Switch with no sale waiting |
| Grading photos to Member Hub | `tkphotos:preview`: should be near 0. On 27 Dec it was 662: the hub kept getting the same first 15 photos (times cut to the millisecond). Fixed in `amaos-photos`, no hub change; once deployed the hub catches up at 15 every 30 minutes |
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

## The hub timers found on 27 Dec
All now have an AMA OS version, off until switched (migration 0207, and the hub change in 2b). See what one would do, changing and sending nothing, with
the GitHub workflow "AMA OS db check", input `test` = `<name>:preview` (the SQL editor's login isn't allowed to); the answer is in `ama_os.cache` under `preview:<name>` a few seconds later.
`efcuse` is the only one that reads anything before it is switched (EFC, to build its lists).

| Hub timer | AMA OS |
|---|---|
| `promoTick_` | `promostaff` (`promotick.ts`) |
| `payTick_`, `updNudge_`, `xmasAutoReplyTick_` | `payreport`, `updsummary`, `closedreply` (`stafftimers.ts`) |
| `efcBillTick_` | `efcbill` (`efcbill.ts`) |
| `mailInTick` | `mailin` (`mailin.ts`) |
| `ldgAskTick_` | `ldgask` (`ldgask.ts`). It reads instructors' answers, not parents'. The candidate list and "not now" are still the hub's |
| `efcUsageTick_`, `revTick_`, `movesQueueRun_` | `efcuse` (`efcuse.ts`) |
| `shopSweep_`, `shopWebTick_` | `shoptick` (`shoptick.ts`), with the Sell screen's own calls |
| `tkphTick_` | `tkphotos` (`tkphotos.ts`) |
| `pvTick_`, `partyTick_` texts, `evmsgTick_` | not moved: never switched on in the hub, and Mark hasn't approved the words |

The texts keep the hub's words, so some say "in the hub" and link to it. Mark to OK new words before the hub goes.
`retBuild_` (the daily Retention report) and `mediaOptDaily` (the 12-month clean-up of move videos) still run in the hub and have no AMA OS version.
