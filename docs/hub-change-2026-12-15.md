# Hub change (15 Dec 2026, DEPLOYED as hub v589 at 12:19pm): send nine more tabs to AMA OS every few minutes

Why: AMA OS now builds the holiday camp page (management view), the Little Dragons grading list the events calendar and the employment packs list, and the Parents' Night Out and Community Growth Day lists itself, but only switches each one
over once (a) the hub sends its tabs every few minutes, not just overnight, and (b) its answer matches the hub's side by side
(checked hourly as Mark). Until this change is deployed both stay with the hub. Nothing in this change texts or emails anyone.

Three small edits in Code.gs (Apps Script editor), then deploy as usual. Before deploying, check the usual Toolkit markers are still there
(`amaSso_`, `Black-belt-prep-system`, `cbSkipSync`, `'cbreply'`, `'bbcalls'`, `'bbcallout'`, `AMA_SSO_SECRET`, `CB_SKIP_KEY`,
`CB_REPLY_KEY`, `PREP_HUB_KEY`, and in HubUi `bbCallsRender`, `hbAmaTkPick`). This change doesn't touch any of them.

## 1. `amaosSyncTab_`: LD grading lives in the hub's own sheet

```js
// was:
const sh = SpreadsheetApp.openById(tab === BBCF.tab || tab === EFC_LIVE.tab ? HUB.sheetId : HOLD.sheetId).getSheetByName(tab);
// now:
const sh = SpreadsheetApp.openById(tab === BBCF.tab || tab === EFC_LIVE.tab || tab === LDG.tab ? HUB.sheetId : HOLD.sheetId).getSheetByName(tab);
```

## 2. `amaosHoldsPush`: add the nine tabs to the slow (every 15 minutes) list

At the end of the slow list, after `CAMP.tab, CAMP.staffTab, RECLOG.tab`, add:

```js
LDG.tab, 'Camp roster', 'Camp roster log', EVCAL.tab, EVT.cgd.ev, EVT.cgd.pp, EPB.tab, EVT.pno.ev, EVT.pno.pp /* 15 Dec 2026: LD grading, the camp page, the events calendar and employment packs, built by AMA OS */
```

## 3. `amaosWrite_` act `push`: allow the same nine tabs

Add to `okTabs` (so AMA OS can ask for a fresh copy straight after a hub action, as it does for holds):

```js
LDG.tab, 'Camp roster', 'Camp roster log', EVCAL.tab, EVT.cgd.ev, EVT.cgd.pp, EPB.tab, EVT.pno.ev, EVT.pno.pp
```

## After deploying

Nothing else to do. Within an hour AMA OS's check runs, sees the tabs are fresh, compares with the hub, and switches each screen over
only if it matches. Results: AMA OS db check workflow with `w3=1` (paths only, no family details).

## 4. Grading numbers (saved 15 Dec, about 1:10pm)

In `amaosHoldsPush`, inside `if (slow) { ... }`, after the privates line, add one line. Saving is enough (timers run the saved code):

```js
    try { amaosPushRows_('GNUMS read', [{ key: 'gn', data: gnRead_() }]); } catch (e) { Logger.log('push gnums: ' + e); } // 15 Dec 2026: grading numbers sheet for AMA OS
```

AMA OS's own Grading numbers screen waits for this row ("GNUMS read") and goes live once it matches the hub.

## 5. Curriculum, Staff updates and pauses (saved 16 Dec 2026, about 11am, by Claude at Mark's request)

Three small edits in Code.gs. Saving is enough (timers run the saved code). Nothing here texts or emails anyone.

a) `amaosOutboxTick`, the `it.op === 'prop'` line: allow four more settings. Replace

```js
if (['STAFFCFG', 'party_paylink', 'IONB_LIST', 'AMAOS_OWNS'].indexOf(String(it.record_id)) < 0) throw
```

with

```js
if (['STAFFCFG', 'party_paylink', 'IONB_LIST', 'AMAOS_OWNS', 'CURR_BELTS', 'MHUB_ONBOARD', 'ABS_NSI'].indexOf(String(it.record_id)) < 0 && !/^UPD_SEEN_[a-z]+$/.test(String(it.record_id))) throw
```

b) `amaosHoldsPush`, inside `if (slow) { ... }`, after the GNUMS line, add:

```js
    try { const P = PropertiesService.getScriptProperties(), N = absNsiGet_(), seen = {}; UPD.to.concat(['ridvan', 'busra']).forEach(function (k) { seen[k] = +(P.getProperty('UPD_SEEN_' + k) || 0); }); amaosPushRows_('Hub settings', [{ key: 'CURR_BELTS', data: { v: currBelts_() } }, { key: 'MHUB_ONBOARD', data: { v: onbGet_() } }, { key: 'ABS_NSI', data: { v: N } }, { key: 'UPD_SEEN', data: seen }]); } catch (e) { Logger.log('push settings: ' + e); } // 16 Dec 2026: settings AMA OS now saves itself (curriculum, pauses, Staff updates seen)
```

c) `amaosHoldsPush`, the slow tab list: after `PREP.tab` add `, CURR.tab`.

What it switches on: the Belt curriculum screen (list goes live once it matches the hub; saves follow), Staff updates (the list,
"handled by" and the "seen" mark the hub's short text goes by) and the "training, not signing in" list. Until this is saved, all
three keep running through the hub as now.
