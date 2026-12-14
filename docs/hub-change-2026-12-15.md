# Hub change for Tate (15 Dec 2026): send six more tabs to AMA OS every few minutes

Why: AMA OS now builds the holiday camp page (management view), the Little Dragons grading list and the events calendar itself, but only switches each one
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

## 2. `amaosHoldsPush`: add the six tabs to the slow (every 15 minutes) list

At the end of the slow list, after `CAMP.tab, CAMP.staffTab, RECLOG.tab`, add:

```js
LDG.tab, 'Camp roster', 'Camp roster log', EVCAL.tab, EVT.cgd.ev, EVT.cgd.pp /* 15 Dec 2026: LD grading, the camp page and the events calendar, built by AMA OS */
```

## 3. `amaosWrite_` act `push`: allow the same six tabs

Add to `okTabs` (so AMA OS can ask for a fresh copy straight after a hub action, as it does for holds):

```js
LDG.tab, 'Camp roster', 'Camp roster log', EVCAL.tab, EVT.cgd.ev, EVT.cgd.pp
```

## After deploying

Nothing else to do. Within an hour AMA OS's check runs, sees the tabs are fresh, compares with the hub, and switches each screen over
only if it matches. Results: AMA OS db check workflow with `w3=1` (paths only, no family details).
