// amaos-dash: read-only dashboard and family lookup for AMA OS, built from the nightly copy of the hub (ama_os.mirror).
// Signed-in AMA OS staff only (owners, full-access admins and admins also need their second step).
// Uses the ama_os_app database login only. Screens read saved results; the only write is the after-trial check,
// which goes through the hub (the hub stays in charge until the switch-over, so nothing is sent twice).
// EFC money (next invoice amounts, overdue amounts) is shown to Mark, Sarah, Hakan, Ridvan and Busra only (Mark's rule).
import { starsEfcTick } from "../_shared/stars.ts";
import { famPhotos, photosFor, syncPhotos } from "../_shared/photos.ts";
import { AU } from "../_shared/au.ts";
import { closedList, coverList, coverSet, extraTime, payWeek, staffTab, leaveAct, leaveApprovalItems, leaveScreen, RAW1, rosterWeek, shiftDelete, shiftSave, shiftsList } from "../_shared/deputy.ts";
import { can, cors, effectivePerms, getUser, PERMS, requireStaff, SCREENS, sql } from "../_shared/amaos.ts";
import { familyOk, famMailOk, mgmtOk, scriptSmsOk, splitOk } from "../_shared/gates.ts";
import { hitLimit } from "../_shared/seclimit.ts";
import { canEdit, EDITABLE, editFree, editOn, editSet, hubWriteScreens, nativeWriteScreens, VIEW_ONLY } from "../_shared/editperm.ts";
import { ghlConnected, ghlMediaList, ghlProbe, lastMessages, trialsFromGhl } from "../_shared/ghl.ts";
import { membersSaved, pullSchool, SCHOOLS as EFC_SCHOOLS } from "../_shared/efc.ts";
import { sha256 } from "../_shared/amaos.ts";
import { HUB_EXEC, hubCall, hubSave, isBgJob } from "../_shared/hubcall.ts";
import { holdAction, holdList } from "../_shared/holds.ts";
import { cancelAction, cancelFastTrack, newMemberAction, trialCheckSave } from "../_shared/native.ts";
import { absentList, cancelList, chaseList, stockItem, stockList, stockMove, cancelSent, newMemberList, referralList, requestAction, requestAdd, requestList, tab, day } from "../_shared/wave1.ts";
import { pvList, pvSaveAvail, pvBook, pvStatus, pvAddInstructor, pvImport, pvMine, pvSaveMine } from "../_shared/privates.ts";
// 10 Dec 2026: My availability (Instructor Hub) comes from the hub for parties, camps and events; its private-lesson part is AMA OS's own
const PV_ALL = false; // 10 Dec 2026: true once the hub's private-lesson screen is closed (Code.gs PV.moved), at the same moment
async function pvMyavail(kind: string, on: boolean, out0: Record<string, unknown>, name: string) {
  let out = out0;
  // 19 Dec 2026: party availability is AMA OS's own now (_shared/party.ts), whatever the hub's copy says
  if (kind === "myavail" && out?.ok) { out = { ...out }; delete out.partyErr; // 19 Dec 2026: only the approved party staff (Birthday parties > Settings)
    try { const pm = await partyAvailMine(name, {}) as Record<string, unknown>; out.can = { ...(out.can as Record<string, unknown> ?? {}), parties: !!pm.ok }; if (pm.ok) out.party = pm; else delete out.party; }
    catch (e) { out.partyErr = String((e as Error).message ?? e).slice(0, 160); } }
  if (kind === "myavail" && out?.ok && (out.can as Record<string, unknown> | undefined)?.camps) { // 22 Dec 2026: camp availability from AMA OS's own table once it runs the camp
    try { const C = await import("../_shared/camp.ts"); if (await C.campOn()) { out = { ...out }; delete out.campErr; const cm = await C.campStaffMine(name, {}) as Record<string, unknown>; if (cm.ok) out.camp = cm; else out.campErr = cm.error; } }
    catch (e) { out = { ...out, campErr: String((e as Error).message ?? e).slice(0, 160) }; } }
  if (kind !== "myavail" || !on || !out || !out.ok || !(out.can as Record<string, unknown> | undefined)?.privates) return out;
  const mine = await pvMine({ name }).catch(() => null), o = { ...out }; delete o.pv; delete o.pvErr;
  if (mine) o.pv = mine; else o.pvErr = "You are signed off for private lessons. Ask Busra to add you to the private lesson instructor list.";
  return o;
}
import { dropSub, mySubs, notify, pushPublicKey, saveSub } from "../_shared/push.ts";
import { whoAmI } from "../_shared/me.ts";
import { mgmtPeople, mgmtPeopleReady } from "../_shared/mgmtpeople.ts";
import { oneOnOneList, oneOnOneSave, staffList, staffReview } from "../_shared/review.ts";
const REVIEW_PEOPLE = ["mark", "tate", "sarah"]; // 10 Dec 2026 (Tate): Sarah gets staff reviews during the preview too
const REVIEW_OPEN = false; // 10 Dec 2026: true opens staff reviews to every manager (after Mark approves the preview)
import { approvalList, followupDone, followupList, hubReqList, printList, replyDone, replyList, replyUndo } from "../_shared/wave2.ts";
import { absentFamilies, cancelsToAction, holdsToAction, needsReplyCheck, newMemberCalls, replyOpen } from "../_shared/flows.ts";
import { myday, mydayQueues, type Parts } from "../_shared/myday.ts";
import { mywork, tick as myworkTick } from "../_shared/mywork.ts";
import { chaseAction } from "../_shared/chase.ts";
import { liveAtt } from "../_shared/liveatt.ts";
import { efcWriteCheck } from "../_shared/efc.ts";
import { efcAtt } from "../_shared/efcatt.ts";
import { staffSettings } from "../_shared/staffcfg.ts";
import { classAudit } from "../_shared/caudit.ts";
import { contactLog } from "../_shared/clog.ts";
import { moves, movesReady } from "../_shared/moves.ts";
import { partners, partnersReady } from "../_shared/partners.ts";
import { ionb, ionbReady } from "../_shared/ionb.ts";
import { helpDocs, hubLinks } from "../_shared/hubinfo.ts";
import { shopReady, shopSales } from "../_shared/shopsales.ts";
import { recLast, reclastReady } from "../_shared/reclast.ts";
import { execAction, execGet, execNote, execReady } from "../_shared/exec.ts";
import { winback, winbackReady } from "../_shared/winback.ts";
import { stuInfo } from "../_shared/stuinfo.ts";
import { upClass } from "../_shared/upclass.ts";
import { familyGet, familyReady, familySearch } from "../_shared/family.ts";
import { famNote, todo, trainDecide, trainMine, trainReq } from "../_shared/misc.ts";
import { partyAdd, partyAvailMine, partyHub, partyLinks, partySettings, partySupplier, partyUpdate } from "../_shared/party.ts";
import { meta as deputyMeta } from "../_shared/deputy.ts";
import { cxDone, cxLookup, holdRecord, holdReport, mcList, reqHistory } from "../_shared/history.ts";
import { trialBook, trialCallback, trialFf, trialInfo, trialMove, trialOpts, trialCall24, trialRemove, trialSlots, trialFind } from "../_shared/trials.ts";

let refreshKeyHash = "", refreshKeyAt = 0, bgQueue: Promise<unknown> = Promise.resolve();
let BG_RUNNING = "";
const ISOLATE = crypto.randomUUID().slice(0, 6), ISOLATE_AT = Date.now(); // 8 Dec 2026: which server copy answered (diagnostics)
// 27 Nov 2026 (Mark): Tate tests every new system as it comes across, so he gets each preview too.
/** 8 Dec 2026 (Tate): the screen(s) a hub kind belongs to; any one of them is enough. Kinds shared by many screens are not listed (the hub checks them). */
function kindScreens(kind: string, body: Record<string, unknown>): string[] | null {
  if (kind.startsWith("pay") || kind === "headleave") return ["pay"];
  if (kind.startsWith("epb")) return ["epb"];
  if (kind === "staff") return body.act === "me" ? null : ["staffm", "staffcfg", "epb", "skillq"];
  const M: Record<string, string[]> = { mktdash: ["marketing"], failpay: ["failpay"], staffcfg: ["staffcfg"], partners: ["partners"], pno: ["pno"], pnotexts: ["pno"], pnobk: ["pno"], cgd: ["cgd"], upd: ["updates"],
    moves: ["moves"], upclass: ["moves"], gnums: ["gnums"], stars: ["stars", "mhub"], mhub: ["mhub"], bbcsignup: ["grading", "ldg"], bbcalls: ["grading", "ldg"], bbcallout: ["grading", "ldg"], retention: ["retention"], winback: ["retention"], evcal: ["evcal"], efcchecks: ["efcchk"],
    efcuse: ["efcchk", "mgmtd"], mediaopt: ["mediaopt"], refrw: ["referrals"], mclist: ["changes", "holds", "cancels", "family"], mcstart: ["changes", "holds", "cancels", "family"], mcdone: ["changes", "holds", "cancels", "family"] };
  return M[kind] ?? null;
}
const HUB_OPEN: Record<string, string> = { evcal: "s.evcal", reclog: "recsend" }; // 8 Dec 2026: now permissions (was evcal: Laurie, reclog: Sarah) // 8 Dec 2026: the recommendation tool logs each recommendation to the hub (Sarah has the tool before the rest of AMA OS) // 1 Dec 2026 (Mark): Events calendar opened to Laurie
// 11 Dec 2026 (Mark): staff who only teach one program see only those trials (Martyn Smith and Oscar Loudon: BJJ only)
const PROGRAM_ONLY: Record<string, RegExp> = { martyn: /bjj|jiu|no-?gi/i, oscar: /bjj|jiu|no-?gi/i };
function programOnly(first: string, kind: string, o: Record<string, unknown>) {
  const re = PROGRAM_ONLY[String(first).toLowerCase()]; if (!re || kind !== "check" || !Array.isArray(o.trials)) return o;
  return { ...o, trials: (o.trials as Record<string, unknown>[]).filter((t) => re.test(String(t.cls ?? ""))) };
}
/** 11 Dec 2026: one school's trials on one day for the After-trial check, from AMA OS's own GHL copy (trials_live, last 6 days to next 8). */
async function checkDayNative(loc: string, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Pick a day." };
  const tl = await sql`select data, at from ama_os.cache where key = 'trials_live'`;
  if (!tl.length) return { ok: false, error: "The trial list isn't ready yet. Try again in a few minutes." };
  const dayOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t));
  const all = (tl[0].data as { trials: Record<string, unknown>[] }).trials ?? [];
  const today = dayOf(Date.now()), back = dayOf(Date.now() - 6 * 864e5);
  if (date < back) return { ok: false, error: "AMA OS shows the after-trial check for the last 6 days. Ask Mark or Sarah about older trials." };
  const fu = await src("Trial follow-up"), by: Record<string, Record<string, unknown>> = {}; fu.forEach((r) => { by[String(r["Event ID"] ?? "")] = r; });
  const trials = all.filter((t) => !t.walkin && String(t.loc) === loc && dayOf(Number(t.t)) === date).sort((a, b) => Number(a.t) - Number(b.t)).map((t) => {
    const r = by[String(t.id)] ?? {}, st = String(t.status ?? "");
    return { id: String(t.id), time: String(t.time ?? ""), child: String(t.kidsFull || t.who || ""), parent: String(t.parent ?? ""), cls: String(t.cls ?? ""), num: String(t.num ?? ""),
      attended: t.attAuto ? "Attended" : String(r["Attended"] ?? t.att ?? ""), // 13 Dec 2026 (Mark): enrolled after the trial = arrived rec: String(r["Recommendation sent"] ?? t.rec ?? ""), notes: String(r["Notes"] ?? ""), by: String(r["Reported by"] ?? ""),
      auto: st === "Enrolled" || st === "Rec sent" ? st : "", promo: t.promo ? "Promotion" : "" };
  });
  return { ok: true, native: true, loc, date, today, trials };
}
const MGMT_NATIVE_ALL = true, MGMT_NATIVE = ["mark", "tate"]; // 18 Dec 2026: everyone with management access (Mark's OK, via Tate) // 11 Dec 2026: management numbers from AMA OS, Mark and Tate first
const PREVIEW_PROG = /^(BJJ |Black Belt Club$|Masters Club$)/; // 15 Dec 2026: courses on Mark's and Tate's logins until Mark approves (BJJ, Black Belt Club, Masters Club)
const BJJ_COURSE_LIVE = false; // 15 Dec 2026 (Mark): now a switch per person in Staff access (Team: BJJ curriculum)
// // 14 Dec 2026 (Mark): BJJ Kids and BJJ Adults courses, preview only
const GRADE_REVIEWERS = ["mark", "sarah", "hakan", "bianca", "mady", "maddie", "madeleine", "busra", "ridvan", "tate"]; // hub GRADE.reviewers (gradeCan_)
const STAFFM_NATIVE = (_first: string) => true; // 29 Dec 2026: Staff management from AMA OS (_shared/staffm.ts) for everyone (Mark OK'd, via Tate); the lateness heads-up text stays in the hub
const HUB_PREVIEW = ["mark", "tate"], HUB_KINDS = ["amasso", "bbcalls", "bbcallout", "newbelts", "refrw", "trialfind", "holdnew", "holdefc", "holdinv", "holdstats", "holddoneby", "tidytext", "holdpreview", "cxpreview", "mhub", "bbcsignup", "eospending", "eosreply", "approvals", "apprhold", "cxapprove", "traindecide", "mywork", "mwtick", "partyupdate", "check", "checksave", "reqlist", "reqact", "trialopts", "trialslots", "trialbook", "hubreq", "shifts", "failpay", "stars", "absvideo", "liveatt", "reflist", "partyhub", "pvlist", "camphub", "campresend", "stocklist", "stockmove", "links", "ihub", "staff", "trainreq", "ppf", "skills", "myavail", "epblist", "epbtoken", "epbnewstaff", "epbsave", "payroster", "payshift", "payshiftdel", "payextra", "payweek", "payleave", "payleaveact", "paycover", "paycoverset", "paystaff", "payclosed", "headleave", "holdlist", "holdaction", "holdextend", "cxlist", "cxsent", "cxaction", "chaselist", "chaseaction", "followups", "followupdone", "replylist", "replydone", "replyundo", "nmlist", "nmaction", "abslist", "absaction", "abstext", "abslogin", "absnsi", "refaction", "trialinfo", "trialcallback", "trialcall24", "trialmove", "trialremove", "gradelist", "gradesave", "gradefix", "pvbook", "pvstatus", "pvavail", "campupdate", "campapprove", "campswap", "campmove", "efcatt", "efcchecks", "efclive", "efcuse", "camplink", "campcash", "campcomp", "camptopup", "campcoset", "campchild", "mktdash", "pnobk", "printreq", "evcal", "tcabsenttext", "tcresend", "trialff", "trialinfoev", "trialphones", "cgd", "curr", "mkreq", "reclast", "reclog", "absnsilist", "mvid", "clog", "mdspam", "reqadd", "reqhistory", "holdrecord", "holdreport", "cancel", "caudit", "cxdone", "cxfast", "cxlookup", "retention", "winback", "mcdone", "mclist", "mcstart", "moves", "upclass", "upd", "gcans", "gcask", "gcget", "gcwho", "gnums", "gradepace", "gradesend", "ldg", "prepadd", "preplink", "preplist", "preppaid", "prepsess", "prepview", "pno", "pnotexts", "promo", "xmashub", "partylinks", "partyadd", "partysettings", "partysupplier", "camprefund", "camptexts", "pvaddinst", "shopcancel", "shopcheckout", "shopsales", "shopstatus", "stockitem", "instrday", "ionb", "myaccess", "perflog", "staffcfg", "trainmine", "execaction", "execemail", "execget", "execnote", "gmoney", "mgmt", "mgmtextra", "mgmtpeople", "partners", "ytd", "family", "famnote", "famsearch", "ghlcid", "mediaopt", "stucard", "stuinfo", "docopen", "help", "myday", "todo", "upcoming", "campaddday", "campedit", "meetget", "meetstart", "meettiming", "meetai", "meetsearch", "meetdecisions", "meetaudio", "meetpush", "meetattend", "meetrevisit", "meetbrief", "meettodo"];
// 7 Dec 2026 (Mark): every remaining staff action can open from AMA OS (still run by the hub, preview logins only until Friday)
// 7 Dec 2026 (Mark): flows that now run natively in AMA OS. Switched on only once the hub copies AMA OS changes back (outbox) and pushes its Holds tab every 5 minutes.
const FAMILY_ALL = true; // 9 Dec 2026: the family page built by AMA OS is on for Mark and Tate first; everyone once Mark has checked it
const NATIVE: Record<string, boolean> = { mgmtpeople: true, // mgmtpeople on 10 Dec 2026 4:25pm: identical to the hub for last 7 days, last 30 days, last week and November (enrolled, holds, cancellations: columns, rows, every cell)
  upclass: true, stuinfo: true, winback: true, exec: true, reclast: true, shopsales: true, hubinfo: true, ionb: true, partners: true, moves: true, family: true, stockwrite: true, misc: true, parties: true, staffcfg: true, call24: true, trialremove: true, efcatt: true, holds: true, cancels: true, newmembers: true, trials: true, wave1: true, cxlists: true, abs: true, chase: true, stock: true, pv: true, pvdb: true, followups: true, approvals: true, replies: true, requests2: true, myday: true, leave: true, shifts: true, deputywrite: true, roster: true, leavescreen: true, cover: true, paystaff: true, payweek: true, mywork: true, trialreads: true, trialff: true, trialbook: true, history: true, cxreads: true, holdreport: true, chaseact: true, liveatt: true }; // liveatt on 8 Dec 2026 ~6:40pm: same classes, people, check-in times and regulars as the hub at Marrickville and Sydenham (3 past regulars no longer enrolled show without a programme tag) // holdreport on 8 Dec 2026 ~6:05pm: 37 holds, same stages, back-in-class and contacts as the hub; attendance from AMA OS's own EFC copy (the hub's EFC students tab was last pulled 11 Jun) // cxreads on 8 Dec 2026 ~6pm: cancellations done (72, same order and text) and the family lookup checked identical // history on 8 Dec 2026 ~5:45pm: hold/cancel history (74 cancels, 48 holds, by month) and membership changes checked identical (after the June/July/Sept fix) // trialreads on 8 Dec 2026 ~5:30pm: booking form classes (49), why options, free times (22 days) and trial details checked identical to the hub // 8 Dec 2026 ~5:15pm: cover suggestions, Staff tab, pay week (identical HTML) and My work built in AMA OS and checked against the hub (My work counts shifts from Deputy) // leavescreen on 8 Dec 2026 4:25pm: leave screen and closed dates checked identical to the hub (22 leave items incl. usual shifts, 21 closed dates) // roster on 8 Dec 2026 4:15pm: checked identical to the hub (96 shifts, staff, areas, schools) // shifts on 8 Dec 2026 4:05pm: extra shifts list read by AMA OS (Shift offers tab + Deputy open shifts), checked identical to the hub (schools, open shifts, offers, units, people) // leave on 8 Dec 2026 3:40pm: Approvals reads leave and cover from Deputy itself, checked identical to the hub (7 items, same order and wording) // myday on 8 Dec 2026 ~12pm: checked identical to the hub for Mark (11 lists, same counts, 249 cards in the same order, same desk tasks) // replies + print/hub request lists on 8 Dec 2026 ~10:20am, checked identical (2 enquiries, 1 hub request, 0 print requests) // followups + approvals on 8 Dec 2026 ~9:30am, checked identical to the hub (48 families + missing days; 8 approvals) // stock on 7 Dec 2026 9:33pm, checked identical // chase on 7 Dec 2026 9:25pm, checked identical to the hub (17 families, order, replies, joining-form list) // abs on 7 Dec 2026 9:15pm, checked identical to the hub (438 families, groups, replies, order) // cxlists on 7 Dec 2026 9pm, checked identical to the hub // wave1 on 7 Dec 2026 8:50pm, checked identical to the hub (Mark and Tate, and anyone Mark switches on) // on 7 Dec 2026 (hub v562 copies changes back); Mark and Tate only until Friday
const HUB_READ_ACTS: Record<string, string[]> = { stars: ["cfg"], liveatt: ["day"], staff: ["me"], ppf: ["mine", "cal"], skills: ["mine", "queue"], myavail: ["get"] }; // other actions that only read, so a saved copy can be shown
const HUB_LOOKUP: Record<string, string[]> = { stars: ["family"], ppf: ["get"], efcatt: ["members", "classes", "history"], camplink: [] }; // read-only look-ups that are not saved or logged
const HUB_READ: Record<string, number> = { printreq: 300, efcchecks: 3600, efclive: 3600, efcuse: 3600, approvals: 900, mywork: 900, reqlist: 900, check: 600, trialopts: 21600, hubreq: 900, shifts: 900, failpay: 900, stars: 900, absvideo: 900, liveatt: 120, reflist: 900, partyhub: 600, pvlist: 900, camphub: 600, stocklist: 600, links: 3600, ihub: 600, staff: 900, ppf: 600, skills: 600, myavail: 600, epblist: 600, payroster: 300, payweek: 3600, payleave: 300, paycover: 300, paystaff: 600, holdlist: 600, cxlist: 600, cxsent: 900, chaselist: 600, followups: 600, replylist: 600, nmlist: 600, abslist: 600, gradelist: 900, evcal: 600, promo: 300, curr: 900 }; // seconds a saved copy may be shown
const WARM_KINDS = new Set(["myday", "approvals", "mywork", "chaselist", "followups", "replylist", "nmlist", "abslist", "holdlist", "cxlist", "reqlist", "reflist", "stocklist", "pvlist", "trialopts", "links", "shifts", "hubreq", "printreq"]); // the page's background refresh list (SWR.warm in site/index.html)
const HUB_LOOKUP_KINDS = new Set(["holdefc", "holdinv", "holdstats", "tidytext", "holdpreview", "cxpreview", "famsearch", "family", "stucard", "stuinfo", "ghlcid", "trialslots", "trialfind", "trialinfo", "trialinfoev", "cxlookup", "reqhistory", "myaccess", "whoami", "help", "clog", "docopen", "efcatt", "camplink", "epbtoken", "reclast", "gcget", "gcwho", "execget", "photos"]); // look-ups that change nothing
const READ_KINDS = new Set(["myday", "mywork", "approvals", "nmlist", "abslist", "chaselist", "cxlist", "cxsent", "followups", "holdlist", "reqlist", "replylist", "reflist", "stocklist", "pvlist", "printreq", "hubreq", "check", "shifts", "failpay", "absvideo", "liveatt", "partyhub", "camphub", "links", "ihub", "epblist", "payroster", "payweek", "payleave", "paycover", "paystaff", "gradelist", "efcchecks", "efclive", "efcuse", "trialopts", "todo", "upcoming", "stars", "staff", "ppf", "skills", "myavail", "evcal", "mgmt", "mgmtpeople", "ytd", "retention", "moves", "upd"]); // screens that only read (SWR.READ in site/index.html)
const hubKey = (first: string, body: Record<string, unknown>) => "hub:" + first + ":" + String(body.kind) + ["act", "loc", "school", "date", "from", "days", "mon"].filter((k) => body[k] != null && body[k] !== "").map((k) => ":" + String(body[k])).join("");
const phoneOf = async (email: unknown) => String((await sql`select coalesce(phone, '') as p from ama_os.staff where email = ${String(email)}`)[0]?.p ?? "");
/** 7 Dec 2026: ask the hub to copy AMA OS changes into its sheets now (it also does every 5 minutes). */
/** 8 Dec 2026: My work built by AMA OS. Queues come from AMA OS's own My Day (the saved parts, newest of anyone's if this person has none). */
async function myworkNative(me: { name: string; first: string; login?: string }, hubRole: string, approvals: () => Promise<Record<string, unknown>[]>) {
  const queues = async () => {
    const r = await sql`select data from ama_os.cache where key = ${"mydayparts:" + me.first} or key like 'mydayparts:%' order by (key = ${"mydayparts:" + me.first}) desc, at desc limit 1`;
    if (!r.length) return [];
    const { q } = await mydayQueues(r[0].data as Parts); return q as Record<string, unknown>[];
  };
  return await mywork({ name: String(me.name), first: me.first, hubRole }, tab, { approvals, queues });
}
function firstDiffAt(a: string, b: string) { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && a.length === b.length ? null : { i, os: a.slice(Math.max(0, i - 60), i + 80), hub: b.slice(Math.max(0, i - 60), i + 80) }; }
async function askHubToCopy(who: string) {
  const p = fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key: Deno.env.get("AMAOS_SYNC_KEY") ?? "", who, act: "outbox" }) }).then((x) => x.text()).catch(() => "");
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); else await p;
}
/** 23 Dec 2026 (Tate: "it said added but cant find it"): after a camp change AMA OS writes into the hub's tab, wait for the hub to copy it
 *  (not in the background) and drop the saved camp screens, so the reload that follows shows the change instead of the copy from before. */
async function campWritten(who: string) {
  try { await Promise.race([fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key: Deno.env.get("AMAOS_SYNC_KEY") ?? "", who, act: "outbox" }) }).then((x) => x.text()), new Promise((r) => setTimeout(r, 25000))]); } catch { /* the 5-minute copy still runs */ }
  await sql`delete from ama_os.cache where key like 'hub:%:camphub' or key like 'mgswr:camphub:%'`.catch(() => {});
}
/** 11 Dec 2026: newly native hub actions checked against the hub once after they go live, for a few staff; results on Speed check. */
async function selfCheck() {
  // cancellations done (cxdone), as Mark: AMA OS vs the hub
  const n2 = "fix_selfcheck_cxdone_1";
  if (!(await sql`select 1 from ama_os.cache where key = ${n2}`).length) {
    const mk = (await sql`select name, coalesce(phone, '') as mobile from ama_os.staff where lower(split_part(name, ' ', 1)) = 'mark' limit 1`)[0];
    if (mk) { const N = await import("../_shared/native.ts"), os = await N.cancelDone({ name: String(mk.name), first: "mark", role: "owner" }), hub = await hubCall(String(mk.name), String(mk.mobile), { kind: "cxdone" });
      const A = (os.items as Record<string, unknown>[]).map((x) => [x.id, x.outcome, x.when, x.by, x.lastClass].join("|")), B = ((hub.items ?? []) as Record<string, unknown>[]).map((x) => [x.id, x.outcome, x.when, x.by, x.lastClass].join("|"));
      const d = A.findIndex((x, i) => x !== B[i]);
      await sql`insert into ama_os.cache (key, data, at) values (${n2}, ${sql.json({ log: ["cxdone: os " + A.length + ", hub " + B.length + (d < 0 && A.length === B.length ? ", same" : ", FIRST DIFFERENCE at " + d + ": os " + (A[d] ?? "-") + " / hub " + (B[d] ?? "-"))] } as never)}, now()) on conflict (key) do nothing`; }
  }
  const name = "fix_selfcheck_myaccess_1"; if ((await sql`select 1 from ama_os.cache where key = ${name}`).length) return;
  const M = await import("../_shared/misc.ts"), out: string[] = [];
  const people = await sql`select name, coalesce(phone, '') as mobile, coalesce(hub_role, '') as hub_role from ama_os.staff where lower(split_part(name, ' ', 1)) = any(${["mark", "bianca", "sarah", "mady", "dilek", "laurie"]}) limit 8`;
  for (const p of people) {
    const os = await M.myAccess({ name: String(p.name) }, String(p.hub_role), tab), hub = await hubCall(String(p.name), String(p.mobile), { kind: "myaccess" });
    const a = os ? JSON.stringify({ all: os.all, areas: [...os.areas].sort() }) : "hub (instructor)", b = JSON.stringify({ all: hub.all, areas: [...((hub.areas ?? []) as string[])].sort() });
    out.push(String(p.name).split(" ")[0] + ": " + (os ? (a === b ? "same" : "DIFFERENT os " + a + " hub " + b) : a));
  }
  await sql`insert into ama_os.cache (key, data, at) values (${name}, ${sql.json({ log: out } as never)}, now()) on conflict (key) do nothing`;
}
async function hubCallAct(who: string, b: Record<string, unknown>) {
  const r = await fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key: Deno.env.get("AMAOS_SYNC_KEY") ?? "", who, ...b }), signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!r) return { ok: false, error: "The hub took too long to answer." } as Record<string, unknown>;
  return await r.json().catch(() => ({ ok: false })) as Record<string, unknown>;
}
/** 8 Dec 2026: a list opened on its own screen is also saved as My Day's copy (My Day reads the GHL-heavy lists from these). */
let REPLY_RUN: Promise<Record<string, unknown>> | null = null; // 15 Dec 2026: one Waiting-on-us build at a time
async function mydaySave(n: string, r: Record<string, unknown>) { if (r && r.ok !== false) await sql`insert into ama_os.cache (key, data, at) values (${"myday_" + n}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {}); return r; }
// 8 Dec 2026 (Tate): who sees money (pay) and management (mgmt) is now in ama_os.permissions (was the MONEY and MGMT name lists)
const SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
type Row = Record<string, unknown>;

function school(s: unknown) {
  const t = String(s ?? "");
  if (/marrick/i.test(t)) return "Marrickville"; if (/concord/i.test(t)) return "Concord"; if (/syden/i.test(t)) return "Sydenham";
  if (/auburn|west/i.test(t)) return "Auburn"; if (/sylvan/i.test(t)) return "Sylvania"; return "";
}
const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** Any date the hub writes (ISO, 26/11/2026, "Thu 27 Nov 4pm") -> "YYYY-MM-DD", or "". */
function ymd(v: unknown, today: string): string {
  const s = String(v ?? "").trim(); if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/); if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  m = s.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?/i);
  if (m) {
    const mo = MON[m[2].toLowerCase()]; let y = m[3] ? +m[3] : +today.slice(0, 4);
    let d = `${y}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (!m[3] && d < addDays(today, -200)) { y++; d = `${y}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
    return d;
  }
  return "";
}
function addDays(d: string, n: number) { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
function sydToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()); }
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isNaN(n) ? 0 : n; };
const yes = (v: unknown) => v === true || /^(true|yes|y)$/i.test(String(v ?? "").trim());
const pick = (r: Row, keys: string[]) => { const o: Row = {}; for (const k of keys) if (r[k] !== undefined && r[k] !== "") o[k] = r[k]; return o; };

// Small per-instance cache so a busy front desk doesn't re-read the same copy every few seconds.
const CACHE = new Map<string, { at: number; rows: Row[] }>();
// 26 Nov 2026 (Mark): the critical flows read AMA OS's own record tables (filled from the hub until switch-over).
const RECORDS: Record<string, string> = { "Holds": "holds", "Cancellations": "cancellations", "Trial follow-up": "trial_followups", "New members": "new_members", "Enrolments": "enrolments", "Hub trial bookings": "trial_bookings" };
async function src(name: string): Promise<Row[]> {
  const hit = CACHE.get(name); if (hit && Date.now() - hit.at < 60000) return hit.rows;
  const t = RECORDS[name];
  const rows = (t ? await sql.unsafe("select data from ama_os." + t) /* t is from the fixed RECORDS list */ : await sql`select data from ama_os.mirror where source = ${name}`).map((r) => r.data as Row);
  CACHE.set(name, { at: Date.now(), rows }); return rows;
}

// 26 Nov 2026 (Mark): members straight from EFC with AMA OS's own keys; the hub's nightly copy is only the fallback.
async function members(): Promise<{ rows: Row[]; live: boolean; at: string }> {
  try {
    const today = sydToday(), hold: Record<string, string> = {};
    (await src("Holds")).forEach((r) => { const a = ymd(r["Freeze starts"], today), b = ymd(r["Freeze ends"], today);
      if (a && b && a <= today && today <= b && !/reject|declin|cancel|withdr/i.test(String(r["Status"] ?? ""))) hold[last9(r["Mobile"])] = "On hold until " + b; });
    const r = await membersSaved(hold); if (r) return { rows: r.rows as Row[], live: true, at: r.at };
  } catch (e) { console.log("efc members: " + (e as Error).message); }
  return { rows: await src("EFC live"), live: false, at: "" };
}

async function dash(money: boolean) {
  const today = sydToday(), d30 = addDays(today, -30), d7 = addDays(today, 7);
  // One read at a time: the database pooler stalls when several large reads share one connection.
  const gt = await src("GHL trials"), mem = await members(), holds = await src("Holds"), cx = await src("Cancellations"), nm = await src("New members");
  const tb = await src("Hub trial bookings"), tf = await src("Trial follow-up"), ab = await src("Absentees");
  const runs = await sql`select source, max(at) as at from ama_os.mirror_runs group by source`;
  const efc = mem.rows;
  const by = () => Object.fromEntries(SCHOOLS.map((s) => [s, 0])) as Record<string, number>;
  const S: Record<string, Record<string, number>> = { members: by(), onHold: by(), newMembers: by(), cancels: by(), trialsNext7: by(), trialsLast30: by(), attendedLast30: by(), quiet14: by() };
  let overdue = 0, overdueAmt = 0, nextAmt = 0;
  for (const r of efc) {
    const s = school(r["School"]); if (!s) continue;
    S.members[s]++; if (r["Hub hold"]) S.onHold[s]++;
    if (num(r["Days since"]) >= 14) S.quiet14[s]++;
    if (num(r["Overdue"]) > 0) { overdue++; overdueAmt += num(r["Overdue"]); }
    nextAmt += num(r["Next amount"]);
  }
  for (const r of nm) { const d = ymd(r["Start date"], today); const s = school(r["School"]); if (s && d >= d30 && d <= today) S.newMembers[s]++; }
  for (const r of cx) { const d = ymd(r["Logged at"], today); const s = school(r["Trains at"]); if (s && d >= d30 && !/reject|withdr|stay|retain|cancelled request/i.test(String(r["Status"] ?? ""))) S.cancels[s]++; }
  const upcoming: Row[] = [];
  for (const r of tb) {
    const d = ymd(r["Trial"], today); const s = school(r["School"]);
    if (s && d >= today && d <= d7) { S.trialsNext7[s]++; upcoming.push({ date: d, when: r["Trial"], school: s, child: r["Child"], cls: r["Class"] }); }
  }
  // GHL trials (sent by the hub every 10 minutes, the same list as the hub's Trials card). When present, they set the 7-day count.
  // 26 Nov 2026 (Mark): straight from GHL with AMA OS's own key; the hub's copy is only the fallback.
  let trials: Row[] = [], trialsLive = false;
  let trialsSavedAt = "";
  { const t = await sql`select data, at from ama_os.cache where key = 'trials_live'`;
    if (t.length && Date.now() - new Date(t[0].at as string).getTime() < 30 * 60000) { trials = (t[0].data as { trials: Row[] }).trials; trialsLive = true; trialsSavedAt = new Date(t[0].at as string).toISOString(); } }
  if (!trialsLive) trials = gt.filter((t) => typeof t.t === "number").sort((a, b) => (a.t as number) - (b.t as number));
  if (trials.length) {
    const off = (new Intl.DateTimeFormat("en-US", { timeZone: "Australia/Sydney", timeZoneName: "shortOffset" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "GMT+11").replace("GMT", "") || "+11";
    const sod = new Date(today + "T00:00:00" + (off.includes(":") ? off : off.replace(/^([+-])(\d+)$/, (_m, g, h) => g + h.padStart(2, "0") + ":00"))).getTime(), end = sod + 8 * 864e5;
    S.trialsNext7 = by();
    trials.forEach((t) => { const s = school(t.loc); if (s && !t.walkin && (t.t as number) >= sod && (t.t as number) < end) S.trialsNext7[s]++; });
  }
  for (const r of tf) {
    const d = ymd(r["Trial date"], today); const s = school(r["Location"]);
    if (s && d >= d30 && d < today) { S.trialsLast30[s]++; if (/^(y|yes|true|attended|came)/i.test(String(r["Attended"] ?? ""))) S.attendedLast30[s]++; }
  }
  const holdsNow = holds.filter((r) => { const a = ymd(r["Freeze starts"], today), b = ymd(r["Freeze ends"], today);
    return a && b && a <= today && today <= b && !/reject|declin|cancel|withdr/i.test(String(r["Status"] ?? "")); });
  const hBy = by(); holdsNow.forEach((r) => { const s = school(r["Trains at"]); if (s) hBy[s]++; });
  // Absentee follow-ups still open: alert in the last 35 days, not closed, and the member still hasn't trained in 7+ days (one per member).
  const days = new Map(efc.map((r) => [String(r["Member ID"] ?? ""), num(r["Days since"])]));
  const d35 = addDays(today, -35), openIds = new Set<string>();
  for (const r of ab) {
    const id = String(r["EFC member ID"] ?? ""), d = ymd(r["Received at"], today);
    if (!id || !d || d < d35 || /clos|came|back|done|cancel|left/i.test(String(r["Status"] ?? "") + " " + String(r["Outcome"] ?? ""))) continue;
    if (days.has(id) && (days.get(id) as number) >= 7) openIds.add(id);
  }
  const absOpen = openIds.size;
  // "Needs you now" and "This week" (hub-style home). Open items by status words the hub uses.
  const wk7 = addDays(today, -6), d90 = addDays(today, -90);
  // Same rules as the hub's My Day queues (holds to action, cancellations to action in EFC, new member calls).
  const enr = await src("Enrolments");
  const ac = await sql`select data from ama_os.cache where key = 'absent_counts' and at > now() - interval '30 minutes'`, A = ac.length ? ac[0].data as { absreply: number; absent: number } : null;
  const needs = { holds: holdsToAction(holds).length, cancels: cancelsToAction(cx).length, newmem: newMemberCalls(enr, nm, holds, cx, await src("Later starts")).length, absent: A ? A.absreply + A.absent : null, absreply: A ? A.absreply : null };
  const week = {
    from: wk7, to: today,
    joined: await (async () => { /* 12 Dec 2026 (Mark): the same joins as the management dashboard (students enrolled in the last 7 days), counted the moment the joining form is signed */
      const LJ = await import("../_shared/livejoins.ts"); const seen = new Set<string>(); let n = 0;
      for (const r of enr) { const d = ymd(r["Enrolled date"], today); if (!d || d < wk7 || d > today || /\btest\b/i.test(String(r["Student name"] ?? ""))) continue; const k = String(r["Mobile"] ?? "").replace(/\D/g, "").slice(-9) + "|" + String(r["Student name"] ?? "").toLowerCase().trim().split(/\s+/)[0]; if (seen.has(k)) continue; seen.add(k); n++; }
      const since = new Date(wk7 + "T00:00:00+11:00").getTime(); for (const j of await LJ.liveJoins(enr, 10).catch(() => [])) if (j.at >= since) n++; return n; })(),
    cancelled: cx.filter((r) => { const d = ymd(r["Logged at"], today); return d >= wk7 && d <= today; }).length,
    holds: holds.filter((r) => { const d = ymd(r["Logged at"], today); return d >= wk7 && d <= today; }).length,
    members: efc.length,
  };
  // 12-week trend: new members vs cancellation requests per week (weeks start Monday).
  const weeks: { wk: string; joined: number; left: number }[] = [];
  const dow = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7, mon = addDays(today, -dow);
  for (let i = 11; i >= 0; i--) weeks.push({ wk: addDays(mon, -7 * i), joined: 0, left: 0 });
  const wkOf = (d: string) => { for (let i = weeks.length - 1; i >= 0; i--) if (d >= weeks[i].wk) return i; return -1; };
  nm.forEach((r) => { const d = ymd(r["Start date"], today); const i = d && d <= today ? wkOf(d) : -1; if (i > -1) weeks[i].joined++; });
  cx.forEach((r) => { const d = ymd(r["Logged at"], today); const i = d ? wkOf(d) : -1; if (i > -1) weeks[i].left++; });
  const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : "");
  const at = runs.filter((r) => r.source !== "GHL trials").reduce((m: string, r) => { const t = iso(r.at); return t > m ? t : m; }, "");
  const trialsAt = trialsLive ? trialsSavedAt : iso((runs.find((r) => r.source === "GHL trials") || {}).at);
  return {
    today, syncedAt: at, schools: SCHOOLS, by: { ...S, holdsNow: hBy },
    totals: Object.fromEntries(Object.entries({ ...S, holdsNow: hBy }).map(([k, v]) => [k, Object.values(v).reduce((a, b) => a + b, 0)])),
    rewards: await (async () => { try { const RR = await import("../_shared/refreward.ts"); return await RR.forHome(); } catch (_) { return []; } })(), // 12 Dec 2026: referral gift card presentations, with the trials
    absenteesOpen: absOpen, weeks, trials, trialsAt, trialsLive, needs, week, membersLive: mem.live, membersAt: mem.at,
    upcoming: upcoming.sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 60),
    money: money ? { overdueFamilies: overdue, overdueTotal: Math.round(overdueAmt), nextInvoicesTotal: Math.round(nextAmt) } : null,
  };
}

// Read-only lists of the critical flows (side-by-side checks before the switch-over).
const LISTS: Record<string, { src: string; date: string; school: string; cols: string[]; money?: string[]; mgmt?: boolean }> = {
  holds: { src: "Holds", date: "Logged at", school: "Trains at", cols: ["Logged at", "Status", "Account holder", "Mobile", "Students", "Trains at", "Reason", "Freeze starts", "Freeze ends", "Weeks", "Taken by", "Approved by", "Signed at", "EFC actioned at", "Resumed at", "Notes"], money: ["Weekly rate"] },
  cancels: { src: "Cancellations", date: "Logged at", school: "Trains at", cols: ["Logged at", "Status", "Account holder", "Mobile", "Students", "Trains at", "Reason", "In their words", "Notice ends", "Last class", "Taken by", "Approved by", "Signed at", "EFC actioned at", "Exit rating", "Rejoined", "Notes"], money: ["Uniform balance"] },
  newmembers: { src: "New members", date: "Start date", school: "School", cols: ["Start date", "Status", "Family", "Mobile", "Students", "School", "Done", "Handled by", "Notes", "Updated at"] },
  // 27 Nov 2026: more hub tabs, read-only (changes are still made in the hub until the switch-over).
  close: { src: "Sales chase", date: "Recommended at", school: "School", cols: ["Recommended at", "Outcome", "Family", "Mobile", "Students", "School", "Recommended by", "Attempts", "Last action", "Last action at", "Last action by", "Next due", "Reason not joined", "Closed at", "Notes"], money: ["Weekly"] },
  absent: { src: "Absentees", date: "Received at", school: "School", cols: ["Received at", "Status", "First name", "Last name", "Mobile", "School", "Days absent", "Last attended", "Stage done", "Handled by", "Outcome", "Reason", "Notes"] },
  grading: { src: "LD grading", date: "Nominated at", school: "School", cols: ["Nominated at", "Status", "Student", "Age", "School", "Current belt", "Going for", "Nominated by", "Decided by", "Decided at", "Sent at", "Toolkit status"] },
  promos: { src: "Promotions", date: "Start", school: "Schools", cols: ["Start", "Status", "Name", "Length", "Schools", "Who it is for", "Included", "Hand-outs", "Collect", "Skip trial", "Tags", "Staff notes"] },
  mediaopt: { src: "Media opt-out", date: "Ticked on", school: "School", cols: ["Ticked on", "Student", "Age", "Parent", "School", "Groups", "Photo", "Form"], mgmt: true },
  staff: { src: "Hub staff", date: "Last sign-in", school: "Areas", cols: ["Last sign-in", "Name", "Position", "Role", "Active", "Areas", "Mobile", "Notes"], mgmt: true },
  students: { src: "@members", date: "Last attended", school: "School", cols: ["Last attended", "Student", "Age", "Parent", "Mobile", "School", "Groups", "Days since", "Classes this month", "Total classes", "Enrolled on", "Hub hold", "Flags", "Reference"], money: ["Next invoice", "Next amount", "Overdue"] },
  followup: { src: "Trial follow-up", date: "Trial date", school: "Location", cols: ["Trial date", "Trial time", "Location", "Child", "Class", "Parent", "Mobile", "Attended", "Recommendation sent", "Follow-up", "Next follow-up", "Followed up by", "Follow-up note", "Notes"] },
};
async function list(kind: string, money: boolean, mgmt = false) {
  const L = LISTS[kind]; if (!L) return { ok: false, error: "Unknown list." };
  if (L.mgmt && !mgmt) return { ok: false, error: "Management only." };
  const today = sydToday(), rows = L.src === "@members" ? (await members()).rows : await src(L.src), cols = money && L.money ? L.cols.concat(L.money) : L.cols;
  const out = rows.map((r) => ({ ...pick(r, cols), _d: ymd(r[L.date], today), _s: school(r[L.school]) }))
    .sort((a, b) => String(b._d).localeCompare(String(a._d))).slice(0, 800);
  return { ok: true, kind, today, cols, total: rows.length, rows: out };
}

const KID = ["School", "Student", "Age", "Groups", "Last attended", "Days since", "Classes this month", "Total classes", "Enrolled on", "Hub hold", "Flags", "Reference"];
async function find(q: string, money: boolean) {
  const today = sydToday(), mem = await members(), efc = mem.rows, qd = q.replace(/\D/g, ""), ql = q.toLowerCase();
  const hit = efc.filter((r) => (qd.length >= 6 && last9(r["Mobile"]).includes(qd.slice(-9))) ||
    (ql.length >= 2 && [r["Student"], r["Parent"], r["Email"], r["Reference"]].some((v) => String(v ?? "").toLowerCase().includes(ql))));
  const fams = new Map<string, { mobile: string; parent: string; email: string; kids: Row[] }>();
  for (const r of hit) {
    const k = last9(r["Mobile"]) || String(r["Parent"] ?? r["Student"]);
    const f = fams.get(k) ?? { mobile: String(r["Mobile"] ?? ""), parent: String(r["Parent"] ?? ""), email: String(r["Email"] ?? ""), kids: [] };
    f.kids.push(pick(r, money ? KID.concat(["Next invoice", "Next amount", "Overdue"]) : KID)); fams.set(k, f);
  }
  const list = [...fams.entries()].slice(0, 15);
  if (!list.length) return { families: [] };
  const holds = await src("Holds"), cx = await src("Cancellations"), tb = await src("Hub trial bookings"), nm = await src("New members"), docs = await src("Member docs"), ab = await src("Absentees");
  const mine = (rows: Row[], key9: string) => rows.filter((r) => last9(r["Mobile"]) === key9 && key9.length === 9);
  const families = list.map(([k9, f]) => ({
    ...f,
    holds: mine(holds, k9).map((r) => pick(r, ["Status", "Students", "Trains at", "Reason", "Freeze starts", "Freeze ends", "Weeks", "Approved by", "Logged at"])),
    cancellations: mine(cx, k9).map((r) => pick(r, ["Status", "Students", "Trains at", "Reason", "Logged at", "Last class", "Notice ends", "Rejoined"])),
    trials: mine(tb, k9).map((r) => pick(r, ["Trial", "Child", "School", "Class", "Booked by", "How they heard"])),
    joined: mine(nm, k9).map((r) => pick(r, ["Students", "School", "Start date", "Status", "Handled by"])),
    docs: mine(docs, k9).length ? mine(docs, k9).map((r) => pick(r, Object.keys(r).filter((x) => !/mobile|email|url|link|file/i.test(x)).slice(0, 6))) : [],
    absent: mine(ab, k9).length,
  }));
  return { today, families, more: fams.size > list.length, membersLive: mem.live, membersAt: mem.at };
}

/* Scheduled refresh (GitHub Actions every 5 minutes, key read from the database): does all the slow work so screens open instantly.
   what: "efc" (one school), "trials" (GHL), "dash" (both home page versions). */
async function refresh(what: string, school: string) {
  if (what === "email") { try { const F = await import("../_shared/fixups.ts"); await F.runFixups(); } catch (e) { console.log("fixups " + String(e).slice(0, 100)); }
    // 15 Dec 2026: background builders and course writers start first, so a failure further down can't stop them
    // 15 Dec 2026: the heavier background builders run in their own call (refresh "bgjobs"), so they can never hold up or crash the family timers above
    try { if (!(await sql`select 1 from ama_os.cache where key = 'bgjobs_at' and at > now() - interval '4 minutes'`).length) { await sql`insert into ama_os.cache (key, data, at) values ('bgjobs_at', '{}'::jsonb, now()) on conflict (key) do update set at = now()`; await sql`select ama_os.refresh_call('bgjobs')`; } } catch (e) { console.log("bgjobs start " + String(e).slice(0, 160)); }
    try { if (!(await sql`select 1 from ama_os.cache where key = 'coursejobs_at' and at > now() - interval '4 minutes'`).length) { await sql`insert into ama_os.cache (key, data, at) values ('coursejobs_at', '{}'::jsonb, now()) on conflict (key) do update set at = now()`; await sql`select ama_os.refresh_call('coursejobs')`; } } catch (e) { console.log("bgjobs start " + String(e).slice(0, 160)); } // 15 Dec 2026: the course writers in their own run (a lesson takes minutes to write)
    try { await selfCheck(); } catch (e) { console.log("selfcheck " + String(e).slice(0, 100)); }
    try { const HF = await import("../_shared/holdflow.ts"); const r = await HF.holdTick(); if (r.length) console.log("holds: " + r.join(" | ").slice(0, 900)); } catch (e) { console.log("holdflow " + String(e).slice(0, 200)); } // 11 Dec 2026: hold texts and emails
    try { const CK = await import("../_shared/clock.ts"); for (const [n, f] of [["shift reminders", CK.preTick], ["deputy", CK.clockTick], ["lateness", CK.lateTick]] as [string, () => Promise<Record<string, unknown>>][]) try { const r = await f(); if (!r.off && !r.done) console.log(n + ": " + JSON.stringify(r).slice(0, 200)); } catch (e) { console.log(n + " " + String(e).slice(0, 200)); } } catch (e) { console.log("clock " + String(e).slice(0, 200)); } // 27 Dec 2026: only once AMA OS owns them
    try { const TK = await import("../_shared/toolkit.ts"); const r = await TK.skipTick() as Record<string, unknown>; if (!r.off && !r.done) console.log("toolkit skip list: " + JSON.stringify(r).slice(0, 200)); await TK.bbcPull(); } catch (e) { console.log("toolkit " + String(e).slice(0, 200)); } // 27 Dec 2026: only once AMA OS owns them
    try { const MF = await import("../_shared/mcflow.ts"); await MF.mcTick(); } catch (e) { console.log("mcflow " + String(e).slice(0, 200)); }
    try { const CF = await import("../_shared/cxflow.ts"); const r = await CF.cxTick(); if (r.length) console.log("cancels: " + r.join(" | ").slice(0, 900)); } catch (e) { console.log("cxflow " + String(e).slice(0, 200)); } // 11 Dec 2026: cancellation texts and emails
    try { const MT = await import("../_shared/meeting.ts"); const W = await import("../_shared/wave1.ts"); const to = await MT.meetingRemindTick(async (m) => ((await execGet({ name: "Mark Loughran" }, { meeting: m }, W.tab as never, await W.tab("Hub staff", "Name"))) as Record<string, unknown>).notes as Record<string, unknown>[] ?? []); if (to) console.log("exec meeting reminder: " + to.join(", ")); } catch (e) { console.log("exec remind " + String(e).slice(0, 160)); } // 12 Dec 2026
    try { const MT = await import("../_shared/meeting.ts"); const n = await MT.audioTidy(); if (n) console.log("exec audio tidied: " + n); } catch (_) { /* table not there yet */ } // 12 Dec 2026: meeting audio deleted after 30 days
    try { const RR = await import("../_shared/refreward.ts"); const r = await RR.tick(); if (!(r as { off?: boolean }).off) console.log("referral thank-yous: " + JSON.stringify(r).slice(0, 300)); } catch (e) { console.log("refreward " + String(e).slice(0, 200)); } // 12 Dec 2026: only once AMA OS owns the referral texts
    try { const TP = await import("../_shared/paths.ts"); await TP.pathsRetry(); const r = await TP.pathsTick(); if (r) console.log("training paths: started " + r.started + ", " + r.done + "/" + r.total + (r.err.length ? " errors " + r.err.join(" | ").slice(0, 300) : "")); } catch (e) { console.log("paths " + String(e).slice(0, 200)); } // 14 Dec 2026: training paths being written
    try { const FM = await import("../_shared/fammail.ts"); const r = await FM.fmTick(60000); if (r.length) console.log("family emails: " + r.join(" | ")); } catch (e) { console.log("fammail " + String(e).slice(0, 200)); } // 14 Dec 2026
    try { const r = await (await import("../_shared/webpass.ts")).passTick(); if (r.length) console.log("class pass: " + r.join(", ")); } catch (e) { console.log("class pass " + String(e).slice(0, 200)); } // 30 Dec 2026: paid online, page closed
    try { const TM = await import("../_shared/trialmsg.ts"); const r = await TM.tmTick(); if (r.length) console.log("trial family texts: " + r.join(" | ").slice(0, 600)); } catch (e) { console.log("trialmsg " + String(e).slice(0, 200)); } // 12 Dec 2026: trial booked / 2-hour texts, shadow
    try { const TN = await import("../_shared/trialck.ts"); const r = await TN.trialNsTick(); if (r.length) console.log("trial no-shows: " + r.join(" | ").slice(0, 900)); } catch (e) { console.log("trialck " + String(e).slice(0, 200)); } // 23 Dec 2026 (Tate): trials check in on the tablets; no-shows get a call, else the text and Mady/Bianca
    try { const TL = await import("../_shared/triallist.ts"); const r = await TL.tlTick(); if (r.length) console.log("trial list: " + r.join(", ")); } catch (e) { console.log("triallist " + String(e).slice(0, 200)); } // 12 Dec 2026: daily trial list to staff (shadow until owned)
    try { const RB = await import("../_shared/rebooktexts.ts"); const rb = await RB.rebookTick(); if (rb.length) console.log("trial rebook texts: " + rb.join(", ")); } catch (e) { console.log("rebook " + String(e).slice(0, 200)); } // 22 Dec 2026 (Mark): missed and cancelled trial texts
    try { const TR = await import("../_shared/teamreport.ts"); const r = await TR.teamReportTick(); if (r.n) console.log("team report: " + JSON.stringify(r)); } catch (e) { console.log("teamreport " + String(e).slice(0, 200)); } // 24 Dec 2026: 7pm team report (only once switched to AMA OS)
    try { const LA = await import("../_shared/laterauto.ts"); const r = await LA.laterTick(); if (r.n) console.log("later starts: " + JSON.stringify(r)); } catch (e) { console.log("laterauto " + String(e).slice(0, 200)); } // 23 Dec 2026: later start staff alert (only once switched to AMA OS)
    try { const WBA = await import("../_shared/wbauto.ts"); const r = await WBA.wbTick(); if (r.n) console.log("winback: " + JSON.stringify(r)); } catch (e) { console.log("wbauto " + String(e).slice(0, 200)); } // 23 Dec 2026: win-back reminder (only once switched to AMA OS)
    try { const S3 = await import("../_shared/s3auto.ts"); const r = await S3.s3Tick(async () => ({ ok: false })); if (r.n) console.log("close the sale: " + JSON.stringify(r)); } catch (e) { console.log("s3auto " + String(e).slice(0, 200)); } // 23 Dec 2026: thank-you, day 7 email, day 14 text (only once switched to AMA OS)
    try { const NA = await import("../_shared/nmauto.ts"); const r = await NA.nmAutoTick(); if (r.n) console.log("new member texts: " + JSON.stringify(r)); } catch (e) { console.log("nmauto " + String(e).slice(0, 200)); } // 23 Dec 2026: new-member day 7/30/90 texts (only once switched to AMA OS)
    try { const TP = await import("../_shared/tcplan.ts"); const mo = await TP.tcMorning().catch((e) => ["morning: " + e]); if (mo.length) console.log("trial check morning: " + mo.join(", ")); const r = await TP.tcTick(); if (r.length) console.log("trial check reminders (shadow): " + r.join(", ")); } catch (e) { console.log("tcplan " + String(e).slice(0, 200)); } // 11 Dec 2026: after-trial check reminders, shadow (sends nothing)
    try { const EA = await import("../_shared/enqalert.ts"); const r = await EA.enqAlertTick(); if ((r as { would?: unknown[] }).would?.length) console.log("enquiry alerts (shadow): " + JSON.stringify((r as { would: unknown[] }).would).slice(0, 600)); } catch (e) { console.log("enqalert " + String(e).slice(0, 200)); } // 11 Dec 2026: enquiry alerts, shadow (sends nothing)
    try { const EJ = await import("../_shared/emailjobs.ts"); const r = await EJ.emailJobsTick({ mail: async (m, b) => await (await import("../_shared/gmail.ts")).gmail(m, b), ext: async (m, b) => await (await import("../_shared/efcmail.ts")).efcMail(m, b), pays: EJ.familyPays }); if (r.length) console.log("email jobs: " + r.join(", ")); } catch (e) { console.log("emailjobs " + String(e).slice(0, 200)); } // 30 Dec 2026 (Tate): email jobs Claude queues for Tate (read, Done, drafts; never sends)
    const W = await import("../_shared/emailwork.ts"); const scanOut = await W.emailScan().catch((e) => { console.log("emailscan " + String(e).slice(0, 200)); return { ok: false }; }); // 10 Dec 2026: the info@ queue, every 5 minutes
    try { if (!(await sql`select 1 from ama_os.cache where key = 'w3last' and at > now() - interval '55 minutes'`).length) { await sql`insert into ama_os.cache (key, data, at) values ('w3last', '{}'::jsonb, now()) on conflict (key) do update set at = now()`; await sql`select ama_os.refresh_call('w3check')`; } } catch (e) { console.log("wave3 check " + String(e).slice(0, 200)); } // 14 Dec 2026: hourly side-by-side checks (27 Dec 2026: in their own run, they used up this one's CPU time)
    return scanOut; }
  if (what === "textsq") { const TX = await import("../_shared/texts.ts"); return await TX.textsQuick(); } // 15 Dec 2026 (Tate: Instagram took 5 minutes): only what's new, every 20 seconds
  if (what === "texts") { const TX = await import("../_shared/texts.ts"); return await TX.textsSync(); } // 15 Dec 2026: GHL texts into AMA OS (timer every 2 minutes)
  if (what === "coursejobs") { // 15 Dec 2026: BJJ, Black Belt Club and Masters Club course writers, in their own run so each lesson has the time it needs
    try { const BB = await import("../_shared/bbcgen.ts"); const r = await BB.bbcTick(); if (r) console.log("bbc course: started " + r.started.length + ", " + r.done + "/" + r.total + " done"); } catch (e) { console.log("bbcgen " + String(e).slice(0, 200)); } // 15 Dec 2026: Black Belt Club and Masters Club courses being written // 14 Dec 2026: BJJ courses being written
    try { const BG = await import("../_shared/bjjgen.ts"); const r = await BG.bjjTick(); if (r) console.log("bjj course: started " + r.started.length + ", " + r.done + "/" + r.total + " done"); } catch (e) { console.log("bjjgen " + String(e).slice(0, 200)); }
    return { ok: true, bg: true }; }
  if (isBgJob(what)) return await (await import("../_shared/bgjobs.ts")).bgRun(what); // 27 Dec 2026 (CPU limit): the timers run these in amaos-bg; here only when asked for by hand
  if (what === "efc") return await pullSchool(EFC_SCHOOLS.includes(school) ? school : "Marrickville");
  if (what === "hubwarm") {
    // 27 Nov 2026 (Mark: "far too slow to load"): keeps EVERY screen of each preview person ready, so it opens at once (7am to 9pm).
    // Each run refreshes the copies that are oldest (older than 10 to 15 minutes), several at a time, for up to 100 seconds.
    // Screens never opened yet are seeded from the list below; screens with dates or schools are kept warm once opened.
    const h = Number(AU({ timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
    if (h < 7 || h > 21) return { skipped: "night" };
    await import("../_shared/clockin.ts").then((C) => C.clockWarm()).catch((e) => console.log("clock warm " + String(e).slice(0, 120))); // 9 Dec 2026: the tablets' copy of today's roster
    await import("../_shared/replace.ts").then((R) => R.replWarm()).catch((e) => console.log("repl warm " + String(e).slice(0, 120))); // 9 Dec 2026: Replacements' Deputy copy
    const t0 = Date.now(), done: string[] = [], failed: string[] = [], CAMP_ON_WARM = await import("../_shared/camp.ts").then((C) => C.campOn()).catch(() => false);
    const ppl = (await sql`select name, phone, array(select perm from ama_os.permissions p where p.email = staff.email) as perms from ama_os.staff where active and coalesce(phone, '') <> ''`).map((p) => ({ name: String(p.name), phone: String(p.phone), perms: (p.perms ?? []) as string[], first: String(p.name).trim().split(/\s+/)[0].toLowerCase() })).filter((p) => HUB_PREVIEW.includes(p.first));
    const canK = (p: { perms: string[] }, kind: string) => { const need = kindScreens(kind, {}); return !(need && !need.some((id) => can(p, "s." + id))) && !(kind === "efcuse" && !can(p, "mgmt")); }; // 8 Dec 2026: permissions
    const SEED: Record<string, unknown>[] = ["approvals", "mywork", "reqlist", "hubreq", "shifts", "failpay", "absvideo", "reflist", "partyhub", "pvlist", "camphub", "stocklist", "links", "ihub", "epblist", "holdlist", "cxlist", "chaselist", "followups", "replylist", "nmlist", "abslist", "gradelist", "printreq", "efcchecks", "efclive", "efcuse", "payleave", "paycover", "trialopts"].map((kind) => ({ kind }))
      .concat([{ kind: "staff", act: "me" }, { kind: "stars", act: "cfg" }, { kind: "ppf", act: "mine" }, { kind: "ppf", act: "cal" }, { kind: "skills", act: "mine" }, { kind: "skills", act: "queue" }, { kind: "myavail", act: "get" }])
      .concat(EFC_SCHOOLS.map((school) => ({ kind: "liveatt", act: "day", school })))
      .filter((x) => x.kind !== "camphub" || !CAMP_ON_WARM); // 22 Dec 2026: once AMA OS runs the camp, the hub's camp page isn't asked (it would run the hub's own paid check)
    const saved = await sql`select key, at, data->'_req' as req from ama_os.cache where key like 'hub:%'`;
    const ageOf: Record<string, number> = {}, reqOf: Record<string, Record<string, unknown>> = {};
    for (const r of saved) { ageOf[r.key as string] = Date.now() - new Date(r.at as string).getTime(); if (r.req) reqOf[r.key as string] = r.req as Record<string, unknown>; }
    const jobs: { p: typeof ppl[number]; body: Record<string, unknown>; key: string; age: number }[] = [];
    for (const p of ppl) {
      const bodies: Record<string, Record<string, unknown>> = {}, seeded = new Set<string>();
      for (const k of Object.keys(reqOf)) if (k.startsWith("hub:" + p.first + ":")) bodies[k] = reqOf[k]; // screens opened before (dates, schools): kept warm for 3 days
      for (const b of SEED) { const k = hubKey(p.first, b); bodies[k] = b; seeded.add(k); }
      for (const [key, body] of Object.entries(bodies)) {
        const kind = String(body.kind); if (!HUB_READ[kind] || !canK(p, kind)) continue;
        // 8 Dec 2026: lists AMA OS now builds itself are never fetched from the hub in the background (the hub was slowing down for staff)
        if (["holdlist", "cxlist", "cxsent", "chaselist", "followups", "replylist", "nmlist", "abslist", "reqlist", "reflist", "pvlist", "stocklist", "approvals", "printreq", "hubreq"].includes(kind) || (NATIVE.myday && kind === "myday")) continue;
        const age = ageOf[key] ?? Infinity, want = Math.max(HUB_READ[kind], ["approvals", "mywork", "abslist", "replylist"].includes(kind) ? 600 : 900) * 1000;
        if (age > want && (seeded.has(key) || age < 3 * 86400000)) jobs.push({ p, body, key, age });
      }
    }
    jobs.sort((a, b) => b.age - a.age);
    let i = 0;
    const worker = async () => { while (i < jobs.length && Date.now() - t0 < 100000) { const j = jobs[i++];
      const o = await hubCall(j.p.name, j.p.phone, j.body).catch(() => ({ ok: false })) as Record<string, unknown>;
      if (o.ok) { await hubSave(j.key, { ...o, _req: j.body }); done.push(j.key); } else failed.push(j.key); } };
    await Promise.all([worker(), worker()]); // 8 Dec 2026: 2 at a time (was 4), so staff using the hub don't queue behind AMA OS
    return { warmed: done.length, failed, waiting: Math.max(0, jobs.length - i), ms: Date.now() - t0 };
  }
  if (what === "gmtplimport") { // 15 Dec 2026 (Mark: "take all of Sarah's templates from AMA Gmail and pop them in there for her"): her saved templates in info@ (drafts with nobody to
    // send to that aren't replies) become AMA OS email templates, section "Sarah's templates", switched on because Mark asked; he can switch any off on the Templates screen. Re-running only adds new ones.
    const G = await import("../_shared/gmail.ts"), ids: string[] = []; let pg = "";
    do { const D = await G.g("/drafts?maxResults=500" + (pg ? "&pageToken=" + pg : "")); for (const d of (D.drafts ?? []) as Record<string, unknown>[]) ids.push(String(d.id)); pg = String(D.nextPageToken ?? ""); } while (pg && ids.length < 1000);
    const toText = (h: string) => h.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, u, x) => { const tx = x.replace(/<[^>]+>/g, "").trim(); return tx && tx !== u ? tx + " (" + u + ")" : u; })
      .replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const have = new Set((await sql`select key, text from ama_os.email_templates`).flatMap((r) => [String(r.key), String(r.text).trim()]));
    const added: string[] = [], skipped: string[] = []; let ord = 900;
    for (const id of ids) {
      let m: Record<string, unknown> | null = null, err = ""; for (let k = 0; k < 3 && !m; k++) { m = await G.g("/drafts/" + id + "?format=full").catch((e) => { err = String((e as Error).message ?? e).slice(0, 60); return null; }); if (!m) await new Promise((r) => setTimeout(r, 1500)); }
      if (!m) { skipped.push("a draft Gmail wouldn't open: " + err); continue; }
      const msg = (m.message ?? {}) as Record<string, unknown>;
      const sub = G.hdr(msg, "Subject"); if (G.hdr(msg, "To") || G.hdr(msg, "In-Reply-To") || /^(re|fw|fwd):/i.test(sub)) continue;
      if (!msg.payload) { skipped.push((sub || "(no subject)").slice(0, 40) + ": no body from Gmail (" + Object.keys(m ?? {}).join(",") + ")"); continue; }
      const o = { text: "", html: "", files: [] as Record<string, unknown>[] }; G.parts(msg.payload as Record<string, unknown>, o);
      const body = (o.html ? toText(o.html) : o.text).trim(), key = "g" + id;
      if (body.length < 40) { skipped.push((sub || "(no subject)").slice(0, 40) + ": empty or attachment only"); continue; }
      if (have.has(key)) continue; if (have.has(body)) { skipped.push((sub || "(no subject)").slice(0, 40) + ": same text as a template already there"); continue; }
      const name = (sub || body.split("\n").find((l) => l.trim() && !/^(hi|hello|dear|good (morning|afternoon))\b/i.test(l.trim())) || "Template").replace(/\s+/g, " ").trim().slice(0, 60);
      await sql`insert into ama_os.email_templates (key, section, name, subject, text, ord, custom, status, edited_by, edited_at, approved_by, approved_at) values (${key}, ${"Sarah's templates"}, ${name}, ${sub}, ${body}, ${ord++}, true, 'approved', ${"From info@ Gmail templates"}, now(), ${"Mark (asked 15 Dec)"}, now())`;
      have.add(key); have.add(body); added.push(name);
    }
    return { added: added.length, names: added, skipped };
  }
  if (what === "gmscan") { // 15 Dec 2026 (Mark): where Sarah's Gmail templates live in info@ (read only: subjects of drafts with nobody to send to, counts only otherwise)
    const G = await import("../_shared/gmail.ts"), ids: string[] = []; let pg = "";
    do { const D = await G.g("/drafts?maxResults=500" + (pg ? "&pageToken=" + pg : "")); for (const d of (D.drafts ?? []) as Record<string, unknown>[]) ids.push(String(d.id)); pg = String(D.nextPageToken ?? ""); } while (pg && ids.length < 1000);
    const out = { drafts: ids.length, noTo: [] as string[], noToReply: 0, withTo: 0, inThread: 0 }; // subjects of replies are never shown (they can name families)
    for (let i = 0; i < ids.length; i += 20) await Promise.all(ids.slice(i, i + 20).map(async (id) => { const m = await G.g("/drafts/" + id + "?format=metadata").catch(() => null); const msg = (m?.message ?? {}) as Record<string, unknown>;
      const to = G.hdr(msg, "To"), sub = G.hdr(msg, "Subject"), th = String(msg.threadId ?? ""), inTh = !!G.hdr(msg, "In-Reply-To");
      if (inTh) out.inThread++; if (to) out.withTo++; else if (/^(re|fw|fwd):/i.test(sub) || inTh) out.noToReply++; else out.noTo.push((sub || "(no subject)").slice(0, 60)); void th; }));
    return out;
  }
  if (what.startsWith("famq:")) { // 18 Dec 2026: family search self-check (counts and sources only, no names)
    const F = await import("../_shared/family.ts"), r = await F.familySearch({ q: what.slice(5) }, tab) as { items: { srcs: string[]; mobile: string }[] };
    return { ok: true, n: r.items.length, items: r.items.map((x) => ({ srcs: x.srcs, mobile: !!x.mobile })) };
  }
  if (what === "xrcheck") { // 18 Dec 2026: Christmas roster self-check (counts and kinds of flag only, no names)
    const X = await import("../_shared/xmasroster.ts"), v = await X.xrView(), kind = (t: string) => t.replace(/[A-Z][a-z]+(?: [A-Z][a-z]+)?(?='s| is| [0-9])/g, "<name>").replace(/\d{1,2}(:\d{2})?(am|pm)/g, "<t>").slice(0, 70);
    return { ok: true, availRead: v.availRead, uaTypes: v.uaTypes, uaSample: (v as Record<string, unknown>).uaSample, uaStats: (v as Record<string, unknown>).uaStats, uaInfo: (v as Record<string, unknown>).uaInfo, avail: v.days.map((d) => d.date.slice(5) + ":" + JSON.stringify(((d as { avail?: { st: string }[] }).avail ?? []).reduce((o: Record<string, number>, x) => { o[x.st] = (o[x.st] || 0) + 1; return o; }, {}))).join(" "), people: v.people.length, units: v.units.map((u) => u.school + "/" + u.name + "=" + u.role), days: v.days.map((d) => d.date + " " + (d.closed ? "closed" : (d.schools as Record<string, unknown>[]).map((x) => {
      const f = x.flags as { lvl: string; t: string }[]; return String(x.school).slice(0, 4) + " cls" + (x.classes as unknown[]).length + " sh" + (x.shifts as unknown[]).length + " ms" + (x.msOnly as unknown[]).length + " exp" + x.expected + " " + JSON.stringify(x.checks) + " flags[" + f.map((y) => y.lvl[0] + ":" + kind(y.t)).join(" | ") + "]"; }).join(" ; "))) };
  }
  if (what.startsWith("campfind:")) { const W1 = await import("../_shared/wave1.ts"), ids = what.slice(9).split(","), [bk, co] = await Promise.all([W1.tab("Camp bookings", "Booking ID").catch(() => []), W1.tab("Camp checkouts", "Booking ID").catch(() => [])]) as Record<string, unknown>[][]; // 21 Dec 2026: statuses only
    return { ok: true, bookings: bk.length, checkouts: co.length, lastBooking: bk.map((r) => String(r["Booking ID"] ?? "")).filter((x) => /^HC12(19|2)/.test(x)).length, ids: ids.map((id) => ({ id, inBookings: bk.filter((r) => String(r["Booking ID"]) === id).map((r) => String(r["Status"] ?? "") + " / days " + String(r["Days"] ?? "").split(",").length + " / today " + /2026-12-21|21 Dec|21\/12/.test(String(r["Days"] ?? "")) + " / week " + String(r["Days"] ?? "").split(",").filter((d) => /2026-12-2[1-3]|2[1-3] Dec/.test(d)).length), inCheckouts: co.filter((r) => String(r["Booking ID"]) === id).map((r) => String(r["Status"] ?? "")) })) }; }
  if (what === "campinc") { const r = await (await import("../_shared/wave1.ts")).tab("Camp checkouts", "Booking ID").catch(() => [] as Record<string, unknown>[]); return { ok: true, rows: r.length, open: r.filter((x) => /^checkout/i.test(String(x["Status"] ?? ""))).length, withLink: r.filter((x) => String(x["Link"] ?? "")).length }; } // 18 Dec 2026: counts only
  if (what === "sqcheck") { // 22 Dec 2026 (Tate): read-only check that AMA OS's Square key works (no payment), for the holiday camp move
    const tok = Deno.env.get("SQUARE_TOKEN") ?? ""; let out: Record<string, unknown> = { has: !!tok, sandbox: tok.startsWith("EAAAl") ? "maybe" : "no" };
    if (tok) { const r = await fetch("https://connect.squareup.com/v2/locations", { headers: { authorization: "Bearer " + tok, "square-version": "2025-10-16", accept: "application/json" } });
      const j = await r.json().catch(() => ({})) as { locations?: { id: string; name: string; status: string }[]; errors?: unknown };
      out = { ...out, code: r.status, locations: (j.locations ?? []).map((l) => ({ name: l.name, status: l.status, id: l.id.slice(0, 4) + "…" })), errors: j.errors ?? null }; }
    await sql`insert into ama_os.cache (key, data, at) values ('sqcheck', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return out;
  }
  if (what === "pnotick") return await (await import("../_shared/pno.ts")).pnoTick(); // 23 Dec 2026: Parents' Night Out (AMA OS bookings): Square paid check, day-before text
  if (what === "camptick") return await (await import("../_shared/camp.ts")).campTick(); // 22 Dec 2026 (Tate): the holiday camp's timer in AMA OS (paid checks, reminders). Does nothing while camp_native is off
  if (what === "campimport" || what === "campimport:force") return await (await import("../_shared/camp.ts")).campImport(what.endsWith(":force")); // 22 Dec 2026: the hub's camp tabs into AMA OS's camp tables (writes only AMA OS's tables)
  if (what === "campcompare") return await (await import("../_shared/camp.ts")).campCompare(); // 22 Dec 2026: read-only, AMA OS's camp screen against the hub's copy (cache 'campcompare')
  if (what === "depvsos") return await (await import("../_shared/staffpin.ts")).deputyVsOs(); // 22 Dec 2026: read-only, Deputy staff not on AMA OS (cache depvsos)
  if (what === "pinprep") return await (await import("../_shared/staffpin.ts")).pinPrepSend(); // 22 Dec 2026: the one-off PIN text to 24 staff (Mark OK'd), each once only
  if (what === "social") return await (await import("../_shared/social.ts")).socialTick(); // 23 Dec 2026 (Laurie, via Tate): due social posts and their results, every minute
  if (what === "ldbelts" || what === "ldbelts:night") return await (await import("../_shared/ldbelts.ts")).ldBeltTick(what === "ldbelts:night"); // 22 Dec 2026: Little Dragons stripes from EFC attendance
  if (what === "deptasks") return await (await import("../_shared/deptask.ts")).depTaskTick(); // 22 Dec 2026 (Tate): Team tasks onto the owner's next Deputy shift
  if (what === "deptaskinfo") { // 22 Dec 2026 (Tate: tasks on a person's next Deputy shift): read-only look at Deputy's Task records (fields and kinds, no names)
    const D = await import("../_shared/deputy.ts"), safe = async (f: () => Promise<unknown>) => { try { return await f(); } catch (e) { return "ERR " + String(e).slice(0, 300); } };
    const info = await safe(() => D.dep("resource/Task/INFO")), recent = await safe(() => D.dep("resource/Task/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Id", type: "gt", data: 0 } }, sort: { Id: "desc" }, max: 5 }) }));
    const setups = await safe(() => D.dep("resource/TaskSetup/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Id", type: "gt", data: 0 } }, max: 20 }) }));
    const groups = await safe(() => D.dep("resource/TaskGroup/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Id", type: "gt", data: 0 } }, max: 20 }) }));
    const mine = await safe(() => D.dep("my/tasks"));
    const strip = (x: unknown) => Array.isArray(x) ? x.map((r: Record<string, unknown>) => { const o: Record<string, unknown> = {}; for (const [k, v] of Object.entries(r)) o[k] = typeof v === "string" && /Question|Answer|Comment|Name|Title|Description/i.test(k) ? "<" + v.length + " chars>" : typeof v === "object" && v ? "{obj}" : v; return o; }) : x;
    const out = { ok: true, info: typeof info === "object" ? Object.keys((info as Record<string, unknown>).fields as Record<string, unknown> ?? info as Record<string, unknown>) : info, assoc: typeof info === "object" ? (info as Record<string, unknown>).assocs ?? (info as Record<string, unknown>).joins : null, recent: strip(recent), setups: strip(setups), groups: strip(groups), mine: Array.isArray(mine) ? mine.length : typeof mine };
    await sql`insert into ama_os.cache (key, data, at) values ('deptaskinfo', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return out;
  }
  if (what === "ghlcallread") return await (await import("../_shared/ghlcallread.ts")).ghlCallsRead(); // 21 Dec 2026 (Tate): finished calls marked read in GHL
  if (what === "ldefc") return await (await import("../_shared/ldefc.ts")).ldEfcTick(); // 2 Jan 2027 (Tate): Little Dragons belts to EFC (reads only until switched on)
  if (what === "beltplan") return await (await import("../_shared/efcbelts.ts")).beltTick(); // 29 Dec 2026 (Tate): Toolkit belts against EFC (read only)
  if (what === "efcnotes") return await (await import("../_shared/efcnotes.ts")).notesTick(); // 30 Dec 2026 (Tate): payment breakdowns onto EFC notes (off unless the setting efc_pay_notes is on)
  if (what === "joinflow") return await (await import("../_shared/joinflow.ts")).joinFlowTick(); // 2 Jan 2027 (Tate): after the joining form, in place of the GHL workflow (off until switched on)
  if (what === "staffmail") return await (await import("../_shared/staffmailrun.ts")).staffMailTick(); // 2 Jan 2027 (Tate): staff emails in the new layout (each off until switched on in Messages)
  if (what === "efcverify") return await (await import("../_shared/efcverify.ts")).verifyTick(); // 29 Dec 2026 (Tate): holds and cancellations, does EFC match
  if (what === "joinenrol") return await (await import("../_shared/efcenrol.ts")).enrolTick(); // 29 Dec 2026 (Tate): enrol each child once the family has paid
  if (what === "xmassync") return await (await import("../_shared/xmasroster.ts")).xrSync(); // 1 Jan 2027 (Tate): Matside follows Deputy over Christmas, every 10 minutes
  if (what === "xmassms") return await (await import("../_shared/xmashours.ts")).xmasTick(); // 21 Dec 2026 (Tate): Christmas closed-day text, 10am Sydney
  if (what === "trialtextson") { // 22 Dec 2026 (Mark: texts 1-5 OK'd): the morning nudge on, and AMA OS owns the rebook texts
    await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('tc_morning', 'on', 'Mark 22 Dec', now()) on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now()`;
    await sql`insert into ama_os.automations (key, name, what, owner, moved_at, moved_by) values ('trial_rebook_texts', 'Missed and cancelled trial rebook texts (day 3, day 14, monthly; cancelled next day)', 'SMS', 'amaos', now(), 'Mark 22 Dec') on conflict (key) do update set owner = 'amaos', moved_at = now(), moved_by = excluded.moved_by`;
    return { ok: true }; }
  if (what === "gccheck") { const mk = (await sql`select name, coalesce(phone, '') as mobile from ama_os.staff where lower(split_part(name, ' ', 1)) = 'mark' limit 1`)[0]; if (!mk) return { ok: false };
    return await (await import("../_shared/gcwho.ts")).gcCheck((b: Record<string, unknown>) => hubCall(String(mk.name), String(mk.mobile), b)); }
  if (what === "w3why") { const r = await sql`select key, data from ama_os.cache where key like 'w3chk:%' order by key`; return { ok: true, list: r.filter((x) => !(x.data as Record<string, unknown>).same).map((x) => ({ k: String(x.key).slice(6), d: ((x.data as { diffs?: string[] }).diffs ?? []).slice(0, 8).map((t) => t.replace(/"[^"]{0,60}"/g, (m) => /kind|act/.test(m) ? m : '"…"')) })) }; }
  if (what === "tabage") { const r = await sql`select source, max(at) as at from (select source, synced_at as at from ama_os.mirror union all select source, at from ama_os.mirror_runs where at > now() - interval '2 days') x group by source order by max(at)`; return { ok: true, tabs: r.map((x) => [String(x.source), Math.round((Date.now() - new Date(x.at as string).getTime()) / 60000)]) }; }
  if (what === "gradecheck") { const W = await import("../_shared/wave1.ts"); const r = await W.tab("Grading review", "Key", true); const cur = r.filter((x) => /Dec 2026/.test(String(x["Round"] ?? ""))); const k = new Map<string, number>(); cur.forEach((x) => k.set(String(x["Key"]), (k.get(String(x["Key"])) ?? 0) + 1));
    return { ok: true, rows: r.length, round: cur.length, dupKeys: [...k.values()].filter((n) => n > 1).length, rowsSeq: r.every((x, i) => i === 0 || x._row > r[i - 1]._row), firstRow: r[0]?._row, lastRow: r[r.length - 1]?._row, rounds: [...new Set(r.map((x) => String(x["Round"] ?? "").slice(0, 10)))].slice(0, 6) }; }
  if (what === "abssmoke") { const W = await import("../_shared/wave1.ts"); const L = await W.absentList({ name: "Mark Loughran" }, { dry: true, noReplies: true }) as { ok?: boolean; items?: unknown[] }; const P = await import("../_shared/prep.ts"); const V = await P.prepView() as { ok?: boolean }; return { ok: true, abs: !!L.ok, n: (L.items ?? []).length, prep: !!V.ok }; }
  if (what === "depunits") { const D = await import("../_shared/deputy.ts"); const M = await D.meta(); return { ok: true, units: M.units.map((u) => [u.id, u.name, u.school]) }; }
  if (what === "tacheck") { // the hub's preview (sends nothing) against AMA OS's words for recent absent trials; counts only
    const mk = (await sql`select name, coalesce(phone, '') as mobile from ama_os.staff where lower(split_part(name, ' ', 1)) = 'mark' limit 1`)[0]; if (!mk) return { ok: false };
    const H = await import("../_shared/holds.ts"), T = await import("../_shared/trialabsent.ts");
    const R = (await H.rows("trial_followups", "Trial follow-up")).filter((r) => String(r["Attended"]) === "Absent").slice(-8); let same = 0, diff = 0, err = 0;
    for (const r of R) { const h = await hubCall(String(mk.name), String(mk.mobile), { kind: "tcabsenttext", id: String(r["Event ID"]), preview: true, again: true }).catch(() => null) as Record<string, unknown> | null;
      if (!h || !h.ok) { err++; continue; } if (String(h.preview) === T.absentTextFor(r)) same++; else diff++; }
    if (same >= 3 && !diff) await sql`insert into ama_os.cache (key, data, at) values ('tcabsent_native', ${sql.json({ on: true, at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { ok: true, n: R.length, same, diff, err, switchedOn: same >= 3 && !diff }; }
  if (what.startsWith("whois:")) { const q = what.slice(6).toLowerCase(); const j = JSON.parse(String((await sql`select value from ama_os.settings where key = 'party_staff'`)[0]?.value ?? "{}")); const D = await import("../_shared/deputy.ts"); const M = await D.meta();
    const pool = await (await import("../_shared/campdep.ts")).campPool();
    const LV = await D.staffLevels((await import("../_shared/wave1.ts")).tab);
    return { ok: true, levels: M.people.filter((p) => p.name.toLowerCase().includes(q)).map((p) => LV[String(p.id)] ?? "no Staff levels row"), pool: pool.length, inPool: pool.filter((p) => p.name.toLowerCase().includes(q)), partyStaff: ((j.people ?? []) as Record<string, unknown>[]).filter((x) => String(x.name).toLowerCase().includes(q)), deputy: M.people.filter((p) => p.name.toLowerCase().includes(q)), n: (j.people ?? []).length }; }
  if (what === "migstate") { const { MIGRATION } = await import("../_shared/migration.ts"); const W = await import("../_shared/wave3.ts"); const on: string[] = []; for (const k of MIGRATION.viaKinds ?? []) if (await W.w3Ok(k)) on.push(k); return { ok: true, switched: on, n: on.length }; }
  if (what === "reportpreview") { try { return await (await import("../_shared/teamreport.ts")).teamReportPreview(); } catch (e) { return { ok: false, err: String(e), stack: String((e as Error).stack ?? "").split("\n").slice(0, 5).join(" | ") }; } }
  if (what === "execdry") { const E = await import("../_shared/exec.ts"); const r = await E.execEmail({ name: "Mark Loughran" }, { subject: "x", text: "x", dry: true }) as { results?: Record<string, unknown>[] }; return { ok: true, results: (r.results ?? []).map((x) => [x.name, String(x.result).replace(/:.*/, "")]) }; }
  if (what === "imptest") { const out: Record<string, string> = {}; for (const m of ["s3auto", "nmauto", "wbauto", "laterauto", "teamreport"]) { try { const x = await import("../_shared/" + m + ".ts"); out[m] = Object.keys(x).join(","); } catch (e) { out[m] = "ERR " + String(e).slice(0, 200); } } return { ok: true, out }; }
  if (what.startsWith("access:")) { // 25 Dec 2026: can a staff member sign in and open a screen (yes/no only, no numbers or PINs)
    const q = what.slice(7).toLowerCase(), A = await import("../_shared/amaos.ts");
    const r = await sql`select name, role, preview, active, coalesce(hub_role, '') as hub_role, need_passkey, skip_second_step, (coalesce(phone, '') <> '') as has_mobile, length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) as mob_len, (email <> '') as has_email, coalesce(phone, '') as ph, exists(select 1 from ama_os.staff_pins sp where regexp_replace(sp.phone, '[^0-9]', '', 'g') = regexp_replace(coalesce(staff.phone, ''), '[^0-9]', '', 'g')) as pin_used,
      array(select perm from ama_os.permissions p where p.email = staff.email) as perms from ama_os.staff where lower(name) like ${"%" + q + "%"}`;
    const pin = await sql`select count(*)::int n from auth.users where phone <> '' and phone in (select regexp_replace(coalesce(phone, ''), '\D', '', 'g') from ama_os.staff where lower(name) like ${"%" + q + "%"})`.catch(() => [{ n: -1 }]);
    const X = await import("../_shared/xmasroster.ts"), v = await X.xrView().catch(() => null) as Record<string, unknown> | null;
    return { ok: true, pinAccounts: pin[0]?.n, xrOpen: X.XR_OPEN, onRoster: v ? JSON.stringify(v).toLowerCase().includes(q) : null, staff: r.map((x) => { const eff = A.effectivePerms((x.perms ?? []) as string[], String(x.hub_role));
      return { name: x.name, role: x.role, hubRole: x.hub_role, active: x.active, preview: x.preview, needPasskey: x.need_passkey, skipSecond: x.skip_second_step, hasMobile: x.has_mobile, mobLen: x.mob_len, hasEmail: x.has_email, mobShape: String(x.ph).replace(/[0-9]/g, "9"), mobStart: String(x.ph).replace(/[^0-9]/g, "").slice(0, 3), pinUsed: x.pin_used,
        xmasPerm: A.can({ perms: eff }, "s.xmasroster"), explicit: ((x.perms ?? []) as string[]).filter((p) => /xmas|admin/.test(p)) }; }) }; }
  if (what.startsWith("roster:")) { const d = what.slice(7); const C = await import("../_shared/clockin.ts"); const out: Record<string, string[]> = {}; for (const sc of ["Marrickville", "Sydenham", "Concord", "Sylvania", "Auburn"]) out[sc] = await C.rosteredAt(sc, d).catch(() => []); return { ok: true, d, out }; }
  if (what === "s3replies") { const W = await import("../_shared/wave1.ts"); const L = await W.chaseList({ name: "check", first: "check" }, async () => ({ ok: false })) as { items?: Record<string, unknown>[] }; const it = L.items ?? [];
    return { ok: true, n: it.length, due: it.filter((x) => x.group === "due").length, replied: it.filter((x) => x.replied).length, repliedNotDue: it.filter((x) => x.replied && x.group !== "due").length, repliedYes: it.filter((x) => x.replied && /^\s*yes\b/i.test(String((x.replied as Record<string, unknown>).t ?? ""))).length }; }
  if (what === "ownscheck") { // 26 Dec 2026: did the hub take the AMAOS_OWNS switch, and who owns each automation
    const ob = await sql`select id, created_at, taken_at, done_at, left(coalesce(result::text, ''), 120) as result from ama_os.hub_outbox where record_id = 'AMAOS_OWNS' order by id desc limit 2`;
    const au = await sql`select key, owner, moved_at from ama_os.automations order by key`;
    return { ok: true, outbox: ob, automations: au.map((r) => r.key + "=" + r.owner) };
  }
  if (what.startsWith("takeover:")) { // 26 Dec 2026 (Mark: "I want the OS taking over"): the same switch as Automations, both sides at once
    const AUTO: Record<string, string> = { staffreport: "staff_reports", later: "later_starts", winback: "winback_texts", newmember: "new_member_texts", closesale: "close_sale_texts" };
    const want = what.slice(9).split(",").filter((f) => AUTO[f]); if (!want.length) return { ok: false, error: "no flows" };
    const sw = await sql`select value from ama_os.settings where key = 'sending'`; if (sw[0]?.value !== "on") return { ok: false, error: "AMA OS sending is off" };
    const flags = await sql.begin(async (tx) => {
      for (const f of want) await tx`update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Mark Loughran (via Claude, 26 Dec)' where key = ${AUTO[f]}`;
      const keys = (await tx`select key from ama_os.automations where owner = 'amaos'`).map((o) => String(o.key));
      const FULL = (await import("../_shared/send.ts")).HUB_FLOWS; // as flowowner
      const fl = Object.fromEntries(Object.entries(FULL).map(([f, k]) => [f, keys.includes(k) ? 1 : 0]));
      await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'AMAOS_OWNS', '', 'prop', ${tx.json(fl as never)}, 'Mark Loughran')`;
      await tx`insert into ama_os.audit (actor, role, action, detail) values ('Mark Loughran (via Claude)', 'owner', 'flow owner', ${tx.json({ flows: want, on: true, flags: fl } as never)})`;
      return fl;
    });
    await askHubToCopy('Mark Loughran').catch(() => {});
    return { ok: true, switched: want, flags };
  }
  if (what.startsWith("clocksim:")) return await (await import("../_shared/clock.ts")).clockPreview(what.slice(9)) as Record<string, unknown>; // 27 Dec 2026: what the Deputy rules would have done that day (changes nothing)
  if (what === "latepreview") return await (await import("../_shared/clock.ts")).lateTick({ preview: true }) as Record<string, unknown>;
  if (what === "feeds") return await (await import("../_shared/feeds.ts")).feedTick() as Record<string, unknown>; // 27 Dec 2026: the four EFC tabs made by AMA OS (compared only, until each is handed over)
  if (what === "eos" || what === "eospreview") { const r = await (await import("../_shared/clock.ts")).eosTick({ preview: what === "eospreview" }) as Record<string, unknown>; // 27 Dec 2026: end-of-shift check (only once AMA OS owns it); the preview sends nothing
    if (what === "eospreview") await sql`insert into ama_os.cache (key, data, at) values ('eospreview', ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return r; }
  if (what === "leavealerts" || what === "leavepreview") { const r = await (await import("../_shared/leavealerts.ts")).leaveTick({ preview: what === "leavepreview" }); // 27 Dec 2026: leave and cover alerts (only once AMA OS owns them); the preview sends nothing
    if (what === "leavepreview") await sql`insert into ama_os.cache (key, data, at) values ('leavepreview', ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return r; }
  { // 27 Dec 2026 (Tate: "do the 13 hub timers"): each runs only once AMA OS owns it; "<name>:preview" works out what it would do and keeps it in the cache, and sends or changes nothing
    const [name, mode] = what.split(":"), o = { preview: mode === "preview" }, T: Record<string, () => Promise<Record<string, unknown>>> = {
      promostaff: async () => await (await import("../_shared/promotick.ts")).promoTick(o), payreport: async () => await (await import("../_shared/stafftimers.ts")).payTick(o),
      updsummary: async () => await (await import("../_shared/stafftimers.ts")).updTick(o), closedreply: async () => await (await import("../_shared/stafftimers.ts")).closedTick(o),
      mailin: async () => await (await import("../_shared/mailin.ts")).mailTick(o), efcbill: async () => await (await import("../_shared/efcbill.ts")).billTick(o),
      ldgask: async () => o.preview ? { ok: true, note: "Reads answers only. The text is on the Little Dragons screen." } : await (await import("../_shared/ldgask.ts")).askTick((a) => hubCallAct(a.inst, { act: "route", body: { kind: "ldg", act: "notnow", school: a.school, mid: a.mid, name: a.name, reason: "Not ready (" + a.inst.split(" ")[0] + ")" } })),
      efcuse: async () => { const M = await import("../_shared/efcuse.ts"); return o.preview ? await M.useCheck() : await M.useTick(); }, shoptick: async () => await (await import("../_shared/shoptick.ts")).shopTick(o), tkphotos: async () => await (await import("../_shared/tkphotos.ts")).photoTick(o),
      makeupread: async () => await (await import("../_shared/makeup.ts")).readTick(), // 30 Dec 2026: older class registers and enrolments for the make-up count
      makeup: async () => await (await import("../_shared/makeup.ts")).makeupTick(o) }; // 30 Dec 2026: make-up classes as EFC credits (families added by hand; everyone only while the setting makeup_efc is on)
    if (T[name]) { const r = await T[name]().catch((e) => ({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) })); if (r.ok === false) console.log(name + ": " + JSON.stringify(r).slice(0, 300));
      if (o.preview) await sql`insert into ama_os.cache (key, data, at) values (${"preview:" + name}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return r; } }
  if (what === "calsync") return await (await import("../_shared/gjobs.ts")).calTick() as Record<string, unknown>; // 27 Dec 2026: trial calendars (only once AMA OS owns them)
  if (what === "gnsheet") return await (await import("../_shared/gjobs.ts")).gnTick() as Record<string, unknown>; // the grading numbers sheet (only once AMA OS owns it)
  if (what === "calpreview" || what === "gnpreview") { const G = await import("../_shared/gjobs.ts"), r = await (what === "calpreview" ? G.calPreview() : G.gnTick(true)).catch((e) => ({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) })); // what they would write: counts only, nothing is written
    await sql`insert into ama_os.cache (key, data, at) values (${what}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return r as Record<string, unknown>; }
  if (what === "feedbuild") return await (await import("../_shared/feeds.ts")).feedBuildTick() as Record<string, unknown>;
  if (what === "tabkeep") return await (await import("../_shared/tabkeep.ts")).keepTick() as Record<string, unknown>; // 27 Dec 2026: the tidying the hub does when it sends a tab (counted only, until each is handed over)
  if (what === "tkskip") { const r = await (await import("../_shared/toolkit.ts")).skipCompare() as Record<string, unknown>; await sql`insert into ama_os.cache (key, data, at) values ('preview:tkskip', ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return r; } // 27 Dec 2026: AMA OS's skip list next to the Toolkit's (changes nothing)
  if (what === "nmpreview") return await (await import("../_shared/nmauto.ts")).nmPreview();
  if (what === "msgcat") { const L = await (await import("../_shared/msgcat.ts")).msgList(); return { ok: true, n: L.length, on: L.filter((m) => m.on === true).map((m) => m.key), off: L.filter((m) => m.on === false).map((m) => m.key), hub: L.filter((m) => m.runsIn === "hub").length, nosample: L.filter((m) => !m.sample).map((m) => m.key) }; }
  if (what === "rebookpreview") { const RB = await import("../_shared/rebooktexts.ts"); const p = await RB.rebookTick({ preview: true }); return { ok: true, n: p.length, steps: p.reduce((a: Record<string, number>, x) => { const k = x.split(" | ")[0]; a[k] = (a[k] || 0) + 1; return a; }, {}) }; }
  if (what === "tcroster") { await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('tc_to_roster', 'on', 'Mark (trial audit 22 Dec)', now()) on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now()`; return { ok: true, tc_to_roster: "on" }; } // 22 Dec 2026 (Mark: "do all")
  if (what === "fucount") { const W2 = await import("../_shared/wave2.ts"), L = await W2.followupList({ name: "check" }, { dry: true }) as Record<string, unknown>, it = (L.items ?? []) as Record<string, unknown>[], k: Record<string, number> = {}; it.forEach((x) => { const z = String(x.kind) + (x.noRec ? "+norec" : "") + (x.step ? " [" + x.step + "]" : ""); k[z] = (k[z] || 0) + 1; }); return { ok: true, n: it.length, kinds: k, missing: ((L.missing ?? []) as unknown[]).length, over21: it.filter((x) => Number(x.days) > 21).length }; } // 22 Dec 2026: counts only
  if (what === "trialaudit") return await (await import("../_shared/trialaudit.ts")).trialAudit(60); // 22 Dec 2026 (Mark): trial gaps audit, counts only
  if (what === "campam") return await (await import("../_shared/campam.ts")).campAmTick(); // 18 Dec 2026 (Mark): camp morning text to the day's staff (7:30am)
  if (what === "milestones") return await (await import("../_shared/milestones.ts")).msTick(); // 18 Dec 2026 (Mark): class milestone texts (every 30 min)
  if (what === "msview") { const v = await (await import("../_shared/milestones.ts")).msView(); return { ok: true, on: v.on, seeded: v.seeded, members: v.members, sample: v.sample, due: v.due.length, close: v.close.length }; }
  if (what === "stars") return await starsEfcTick(); // 8 Dec 2026 (Tate): AMA Stars for classes marked present in EFC, every 5 minutes (only while Stars is on)
  if (what === "photos") { await sql`delete from ama_os.cache where (key like 'famcard:%' and at < now() - interval '7 days') or (key like 'warm:%' and at < now() - interval '1 day')`; return await syncPhotos(); } // 8 Dec 2026 (Tate): Toolkit profile photos, every 10 minutes (new or newer ones only)
  if (what === "efcnext") {
    // Database timer, every minute: carry on a half-done school, else refresh the school saved longest ago (if over 10 minutes old).
    const c = await sql`select key, at from ama_os.cache where key like 'efc_pull_%' or key like 'efc_school_%'`;
    const age = (k: string) => { const r = c.find((x) => x.key === k); return r ? Date.now() - new Date(r.at as string).getTime() : Infinity; };
    const busy = EFC_SCHOOLS.find((s) => age("efc_pull_" + s) < 15 * 60000);
    const due = busy ?? EFC_SCHOOLS.filter((s) => age("efc_school_" + s) > 10 * 60000).sort((x, y) => age("efc_school_" + y) - age("efc_school_" + x))[0];
    { const w = import("../_shared/clockin.ts").then((C) => C.admWarm()).catch((e) => console.log("who is on: " + String(e).slice(0, 200))); // 20 Dec 2026 (Tate): who is clocked in, kept ready for the phone workflow and Kate
      (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(w); }
    { const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; // 17 Dec 2026 (Tate): call transcripts read by AI, problem calls flagged
      const ca = import("../_shared/callai.ts").then(async (CA) => { const r = await CA.callAiTick(), w = await (await import("../_shared/voiceweek.ts")).weekTick().catch((e) => ["week: " + e]); return w.length ? [...r, "sorted " + w.join(", ")] : r; }).then((r) => { if (r.length) console.log("call ai: " + r.join(" | ").slice(0, 900)); }).catch((e) => console.log("callai " + String(e).slice(0, 200)));
      if (rt) rt.waitUntil(ca);
      // 27 Dec 2026 (Tate): "AMA caller" on GHL contacts, for the staff whisper (callerinfo.ts)
      const ci = import("../_shared/callerinfo.ts").then((CI) => CI.callerTick()).then((r) => { if (r.done || r.err) console.log("caller info: " + JSON.stringify(r)); }).catch((e) => console.log("caller info " + String(e).slice(0, 200)));
      if (rt) rt.waitUntil(ci); }
    { const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; // 17 Dec 2026 (Tate): nightly tidy of open texts (texttidy.ts), 1am to 5am Sydney
      const sw = import("../_shared/texts.ts").then((T) => T.snoozeWake()).then((n) => { if (n) console.log("snooze: woke " + n); }).catch((e) => console.log("snooze " + String(e).slice(0, 200)));
      const tt = import("../_shared/texttidy.ts").then((TT) => TT.tidyTick()).then((r) => { if (r.length) console.log("text tidy: " + r.join(" | ")); }).catch((e) => console.log("texttidy " + String(e).slice(0, 200)));
      if (rt) { rt.waitUntil(tt); rt.waitUntil(sw); } }
    { const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; // 14 Dec 2026: Family emails batches, checked every minute
      const fm = import("../_shared/fammail.ts").then((FM) => FM.fmTick(200000)).then((r) => { if (r.length) console.log("family emails: " + r.join(" | ")); }).catch((e) => console.log("fammail " + String(e).slice(0, 200)));
      if (rt) rt.waitUntil(fm); }
    { const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; // 19 Dec 2026 (Tate): EFC bookings to cancel (efcundo.ts)
      const eu = import("../_shared/efcundo.ts").then((EU) => EU.efcUndoTick()).then((r) => { if (r.length) console.log("efc undo: " + r.join(" | ")); }).catch((e) => console.log("efcundo " + String(e).slice(0, 200)));
      if (rt) rt.waitUntil(eu); }
    const ld = await (await import("../_shared/lddouble.ts")).ldDoubleTick().catch((e) => ({ ldError: String(e).slice(0, 200) })); // 13 Dec 2026 (Tate): Little Dragons double class push
    return { ...(due ? await pullSchool(due) : { idle: true }), ...ld };
  }
  if (what === "trials") {
    if (!(await ghlConnected())) return { skipped: true };
    const fuRows = await src("Trial follow-up"), enr = await src("Enrolments"), tb = await src("Hub trial bookings");
    const LJ = await import("../_shared/livejoins.ts"), ja = await LJ.joinedAt(enr).catch(() => ({} as Record<string, number>));
    const jw = await LJ.joinedWho(enr).catch(() => ({} as Record<string, { nm: string; name: string; d: number }[]>));
    const trials = await trialsFromGhl({ followup: fuRows, bookings: tb, enrolledCids: new Set([...enr.map((r) => String(r["Contact ID"] ?? "").trim()), ...Object.keys(ja)].filter(Boolean)), joinedAt: ja, joinedWho: jw });
    await sql`insert into ama_os.cache (key, data, at) values ('trials_live', ${sql.json({ trials } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    // 8 Dec 2026: keep My Day's copies of the three GHL lists fresh (one after another, 7am to 9pm), so My Day itself only reads
    const h = Number(AU({ timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date())), md: Record<string, unknown> = {};
    if (NATIVE.myday && h >= 7 && h <= 21) {
      const S = { name: "My day", first: "my" }, lim = <T>(p: Promise<T>) => Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), 40000))]);
      for (const [n, f] of [["reply", () => replyList()], ["follow", () => followupList(S, { dry: true })], ["close", () => chaseList(S, async () => ({ ok: false }))]] as [string, () => Promise<Record<string, unknown>>][]) {
        const t = Date.now(); const r = await lim(f().catch(() => null)); if (r) await mydaySave(n, r); md[n] = r ? Date.now() - t : "slow";
      }
    }
    return { trials: trials.length, myday: md };
  }
  if (what === "absent") {
    // Hub absentee rules (read-only) + parents' replies read straight from GHL.
    const rows = (await sql`select key, data from ama_os.mirror where source = 'Absentees'`).sort((a, b) => Number(String(a.key).slice(1)) - Number(String(b.key).slice(1))).map((r) => r.data as Row);
    const fams = absentFamilies(rows, await src("Holds"), await src("Cancellations"));
    const want = fams.filter(needsReplyCheck), last = await ghlConnected() ? await lastMessages([...new Set(want.map((f) => f.e164))]) : {};
    const done = want.every((f) => f.e164 in last);
    if (!done) return { incomplete: true, checked: Object.keys(last).length, of: want.length };
    let absreply = 0, absent = 0;
    for (const f of fams) { const open = needsReplyCheck(f) && replyOpen(f, last[f.e164] ?? null);
      if (open) absreply++; else if ((f.group === "office" || f.group === "check") && f.days >= 7 && f.days <= 21) absent++; }
    await sql`insert into ama_os.cache (key, data, at) values ('absent_counts', ${sql.json({ absreply, absent, families: fams.length } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { absreply, absent, families: fams.length, checked: want.length };
  }
  if (what === "dash") {
    const t0 = Date.now(), ms: number[] = [];
    for (const m of [true, false]) { const d = await dash(m); ms.push(Date.now() - t0);
      await sql`insert into ama_os.cache (key, data, at) values (${m ? "dash_m" : "dash_n"}, ${sql.json(d as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
    return { dash: true, ms };
  }
  if (what === "probe") {
    const t: Record<string, number> = {}, t0 = Date.now(), lap = (k: string) => { t[k] = Date.now() - t0; };
    const h = await src("Holds"); lap("holds");
    const raw = await sql`select key, length(data::text) as n from ama_os.cache where key like 'efc_school_%'`; lap("sizes");
    const ms = await membersSaved({}); lap("membersSaved");
    for (const n of ["EFC live", "Cancellations", "New members", "Hub trial bookings", "Trial follow-up", "Absentees", "GHL trials"]) { await src(n); lap(n); }
    return { t, holds: h.length, sizes: raw.map((r) => r.key + ":" + r.n), members: ms ? ms.rows.length : 0 };
  }
  return { error: "unknown" };
}
async function dashFast(money: boolean) {
  const t = await sql`select data, at from ama_os.cache where key = ${money ? "dash_m" : "dash_n"}`;
  if (t.length && Date.now() - new Date(t[0].at as string).getTime() < 20 * 60000) return { ...(t[0].data as Record<string, unknown>), builtAt: new Date(t[0].at as string).toISOString() };
  return await dash(money);
}

// 20 Dec 2026 (Tate: "add joined from EFC"): promotion families who are EFC members (enrolled since the promotion) get efcJoin, on the hub's answer or AMA OS's own
async function promoEfc<T>(kind: string, out: T): Promise<T> { if (kind !== "promo" || !out || typeof out !== "object") return out; try { return (await (await import("../_shared/promos.ts")).addEfcJoins(out as Record<string, unknown>)) as T; } catch { return out; } }
Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  // 8 Dec 2026 (Tate): requests over 1.5 seconds are noted in the function log (which screen and how long; no details), to find what to speed up
  const t0 = Date.now(); let tag = "", warmKey = "";
  let whoTag = "", reqSum = "";
  const json = (b: unknown, s = 200) => { const ms = Date.now() - t0; if (ms > 1500 && tag) console.log("slow " + tag + " " + ms + "ms");
    if (s === 403) console.log("refused " + (whoTag || "?") + " " + reqSum + " : " + String((b as { error?: unknown })?.error ?? "").slice(0, 60)); // 18 Dec 2026: which request a looping page keeps sending
    if (ms > 800 && tag) { const p = sql`insert into ama_os.slow_log (tag, ms, who) values (${tag.slice(0, 60)}, ${ms}, ${whoTag})`.catch(() => {}); (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p); } // 10 Dec 2026: the speed log
    if (warmKey && s === 200 && b && (b as { ok?: unknown }).ok !== false) { const k = warmKey; warmKey = ""; const p = sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(b as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
      (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p); }
    return new Response(JSON.stringify(b), { status: s, headers: { ...c.headers, "content-type": "application/json" } }); };
  try {
    if (new URL(req.url).searchParams.get("me") === "1") { tag = "me"; return await whoAmI(req, json); } // 9 Dec 2026 (Mark): sign-in "who am I" here, as this function is always warm
    const rk = req.headers.get("x-amaos-refresh");
    if (rk) {
      // The refresh key is kept in memory for 10 minutes, so a timer call can be answered without waiting for the database.
      if (!refreshKeyHash || Date.now() - refreshKeyAt > 600000) {
        const want = await sql`select value from ama_os.connections where name = 'REFRESH_KEY'`;
        refreshKeyHash = want.length ? await sha256(String(want[0].value)) : ""; refreshKeyAt = Date.now();
      }
      if (!refreshKeyHash || (await sha256(rk)) !== refreshKeyHash) { refreshKeyHash = ""; return json({ ok: false, error: "Not allowed." }, 401); }
      const rb = await req.json().catch(() => ({})) as { what?: string; school?: string; from?: string };
      if (rb.from === "db") {
        // Database timers: answer at once and do the work in the background, one job after another, so the database's
        // shared web-call queue (also used by the Toolkit's timers) is never held open by a slow refresh.
        const what = String(rb.what ?? ""), school = String(rb.school ?? "");
        const job = (bgQueue = bgQueue.then(async () => {
          BG_RUNNING = what + "@" + new Date().toISOString().slice(11, 19);
          await sql`insert into ama_os.cache (key, data, at) values ('timer_beat', ${sql.json({ what } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
          await refresh(what, school);
          BG_RUNNING = "";
        }).catch((e) => { BG_RUNNING = ""; console.error("refresh", what, String(e)); }));
        (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(job);
        return json({ ok: true, started: what }, 202);
      }
      return json({ ok: true, ...(await refresh(String(rb.what ?? ""), String(rb.school ?? ""))) });
    }
    if (new URL(req.url).searchParams.get("pin") === "1") { tag = "pin"; const P = await import("../_shared/staffpin.ts"); return json(await P.pinPublic(await req.json().catch(() => ({})))); } // 9 Dec 2026: /pin/ page, a one-time link
    { // 10 Dec 2026 (Tate): Matside asks for this week's lessons on the signed-in person's shifts (act mscurr: op mine, or op get + id)
      const cm = req.method === "POST" ? await req.clone().json().catch(() => ({})) as Record<string, unknown> : {};
      if (cm.act === "mscurr") { tag = "mscurr";
        const u = await getUser(req.headers.get("authorization") ?? ""); if (!u) return json({ ok: false, error: "Sign in to Matside again." }, 401);
        const C = await import("../_shared/currmine.ts");
        return json(await C.matsideCurriculum(u.id, cm, async () => true)); // 12 Dec 2026: every staff member
      }
    }
    const g = await requireStaff(req);
    if (!g.staff) {
      // 10 Dec 2026 (Tate): Matside saves an instructor's own private-lesson times with its own sign-in (not an AMA OS staff
      // sign-in). Only this one save; the instructor is worked out by ama_ms.ms_pv_whoami (the same match Matside uses to show
      // the times), never taken from the request. Only the current month and the next month.
      const mb = await req.clone().json().catch(() => ({})) as { act?: string; body?: { kind?: string; act?: string; month?: string; slots?: unknown } };
      if (mb.act === "hub" && mb.body?.kind === "myavail" && mb.body?.act === "savepv") {
        const u = await getUser(req.headers.get("authorization") ?? "");
        const inst = u ? String((await sql`select ama_ms.ms_pv_whoami(${u.id}::uuid) as n`)[0]?.n ?? "") : "";
        if (inst) {
          const ym = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
          const now = new Date(), cur = ym(now), next = ym(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15)));
          const month = String(mb.body.month ?? "");
          if (month !== cur && month !== next) return json({ ok: false, error: "You can change this month and next month." });
          const r = await pvSaveAvail({ name: inst + " (Matside)" }, { instructor: inst, month, slots: mb.body.slots });
          if (r.ok) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${inst}, ${u?.email || u?.digits || ""}, 'instructor', 'privates my availability (Matside)', ${sql.json({ month, saved: (r as { saved?: number }).saved ?? 0 } as never)})`;
          return json(r);
        }
      }
      return json({ ok: false, error: g.error }, g.status ?? 403);
    }
    const me = g.staff, money = can(me, "pay"), mgmt = can(me, "mgmt");
    whoTag = String(me.name ?? "").split(" ")[0];
    const b = await req.json().catch(() => ({})) as { act?: string; q?: string };
    { const x = b as Record<string, unknown>, y = (x.body ?? {}) as Record<string, unknown>; reqSum = [x.act, x.op, y.kind, y.act, y.op].filter(Boolean).join("/").slice(0, 80); }
    { const hb = (b as { body?: { kind?: unknown; act?: unknown } }).body; tag = String(b.act ?? "dash") + (hb && hb.kind ? ":" + String(hb.kind).slice(0, 30) + (hb.act ? "." + String(hb.act).slice(0, 20) : "") : "") + ((b as { fresh?: boolean }).fresh ? " fresh" : ""); }
    // 7 Dec 2026 (Mark): who can do hub work from AMA OS. Mark and Tate always; Mark switches others on one at a time (ama_os.settings 'hub_open').
    // 8 Dec 2026 (Tate): now the 'hub' permission (ama_os.permissions), filled from Mark and Tate plus the old hub_open list.
    // 9 Dec 2026 (Tate): AMA OS Control. Screens report in (beat) and pick up commands; the Control screen (diag) sees and sends them.
    if (b.act === "beat" || b.act === "cmdack" || b.act === "ctl") {
      const C = await import("../_shared/control.ts"), body = b as unknown as Record<string, unknown>, who = { email: me.email, name: me.name, first: me.first, perms: me.perms };
      return json(b.act === "beat" ? await C.beat(who, body) : b.act === "cmdack" ? await C.cmdAck(who, body) : await C.ctl(who, body));
    }
    const hubOn = can(me, "hub"); // 11 Dec 2026 (Tate, Mark OK): Bianca is opened up like any other staff member
    const hubRole = String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? "");
    // 8 Dec 2026 (Mark): recommendation tool in AMA OS ("Agree & send"). Mark and Tate first; the hub page stays for everyone else.
    if (b.act === "recexist") { // 2 Jan 2027 (Tate): a family that already trains, as EFC has them now (reads only)
      const R = await import("../_shared/recexist.ts"), q = b as unknown as Record<string, unknown>; if (!R.existOn(String(me.name))) return json({ ok: false, error: "Not switched on for you yet" }, 403);
      try { return json(await R.lookUp(String(q.phone ?? ""), String(q.school ?? ""), String(q.name ?? "").slice(0, 80))); } catch { return json({ ok: false, error: "EFC didn't answer. Try again in a minute." }); }
    }
    if (b.act === "recsend") {
      if (!can(me, "recsend") && !can(me, "mgmt") && me.role !== "owner") return json({ ok: false, error: "Not switched on for you yet" }, 403);
      const { recSend } = await import("../_shared/recsend.ts");
      try { return json(await recSend(((b as { fields?: Record<string, unknown> }).fields) ?? {}, { name: String(me.name) })); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    // 8 Dec 2026 (Mark): staff alerts as push notifications on this device (instead of SMS). Mark and Tate first.
    if (String(b.act ?? "").startsWith("push")) {
      const pb = b as { act: string; sub?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; device?: string; endpoint?: string };
      if (pb.act === "pushkey") return json({ ok: true, key: await pushPublicKey(), mine: await mySubs(me) });
      if (pb.act === "pushsub") return json(await saveSub({ email: me.email, first: me.first }, pb.sub ?? {}, String(pb.device ?? "")));
      if (pb.act === "pushoff") return json(await dropSub(me, String(pb.endpoint ?? "")));
      // 27 Dec 2026 (Tate: "send me 10 test alerts"): for Tate, the test button sends 10 alerts the way the hub sends them (url "/", tag "staff-sms"),
      // so stacking and where each one opens can be checked on his iPhone. Made-up names; nobody else gets them.
      if (pb.act === "pushtest" && /^tate\b/i.test(me.first)) {
        const T: [string, string][] = [["New enquiry waiting for a reply", "AMA: test 1 of 10. New enquiry with no reply from a person yet: Sam Test (Website), waiting 2 hrs. +61400000001. Please call or text now. List: https://ama-os.train-ama.com"],
          ["AMA", "Test 2 of 10. Still no cover for Mon 28 Dec, 3:45pm-6:45pm at Marrickville (Instructor), open shift."],
          ["New leave request", "Test 3 of 10. New leave request: Alex Test, Tue 5 Jan (Annual Leave). Approve or decline in the hub: https://train.australianmartialarts.com.au/admin"],
          ["Cancellation to action in EFC", "AMA test 4 of 10. Cancellation to action in EFC: Pat Test (Kid Test), Marrickville."],
          ["Hold approved", "Test 5 of 10. Sarah approved H0000 - Pat Test. Nothing needed from you."],
          ["staff updates today (3)", "AMA staff updates today (3). Test 6 of 10. Marrickville: 1 no-show (Test). See and tick off: https://train.australianmartialarts.com.au/admin"],
          ["close the sale", "AMA close the sale: test 7 of 10. 2 families to call today (Pat Test, Sam Test)."],
          ["EFC check", "EFC check: test 8 of 10. Pat Test (Auburn). Not in EFC yet. Sales chase in the hub: https://train.australianmartialarts.com.au/admin"],
          ["Hi Tate, promotion follow-up", "Hi Tate, promotion follow-up: test 9 of 10. 1 paid but not booked into a class: Pat Test."],
          ["Hi Tate, reminder", "Hi Tate, reminder: test 10 of 10. Your 9am shift at AMA Marrickville starts in 30 minutes."]];
        const out: unknown[] = [];
        for (const [title, body] of T) { out.push(await notify([me.first], { title, body, url: "/", tag: "staff-sms" })); await new Promise((r) => setTimeout(r, 700)); }
        return json({ ok: true, sent: out.length, results: out });
      }
      if (pb.act === "pushtest") return json(await notify([me.first], { title: "AMA OS", body: "Alerts are on for this device. Staff alerts will come here instead of by text.", url: "/", tag: "test" }));
      return json({ ok: false, error: "Unknown" });
    }
    if (b.act === "onb") { // 9 Dec 2026 (Mark): Staff Onboarding in AMA OS (was the GHL "Staff Onboarding 2026" course). Preview: Mark and Tate first.
      // 14 Dec 2026: training paths: the same engine for more courses (course id in the body; 'staff' when not given). Items for other
      // courses are stored as '<course>:<item>'. A course with data.live false is seen only by Mark and Tate.
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.onb"))) return json({ ok: false, error: "Staff onboarding isn't switched on for you yet." }, 403);
      const ob = b as unknown as Record<string, unknown>, op = String(ob.op ?? "get"), cid = String(ob.course ?? "staff").toLowerCase(), pre = cid === "staff" ? "" : cid + ":", prev = HUB_PREVIEW.includes(me.first), admin = can(me, "mgmt") || prev;
      if (!/^[a-z0-9-]{2,30}$/.test(cid)) return json({ ok: false, error: "Bad course." });
      const seeC = (d: Record<string, unknown> | undefined, id: string) => !!d && (id === "staff" || d.live === true || prev);
      if (op === "paths") { // every course this person can see, with their status in each
        const cs = await sql`select id, data from ama_os.onb_course order by (id = 'staff') desc, id`;
        const sg = await sql`select course, max(signed_at) as at from ama_os.onb_signoff where email = ${me.email} group by course`;
        const pr = await sql`select case when item like '%:%' then split_part(item, ':', 1) else 'staff' end as course, count(*) filter (where item like '%ack')::int as mods, max(at) as last from ama_os.onb_progress where email = ${me.email} group by 1`;
        const S = Object.fromEntries(sg.map((r) => [String(r.course), r.at])), P = Object.fromEntries(pr.map((r) => [String(r.course), r]));
        const list = cs.filter((c) => seeC(c.data as Record<string, unknown>, String(c.id))).map((c) => { const d = c.data as Record<string, unknown>, mods = (d.modules as unknown[]).length;
          return { id: c.id, title: d.title, who: d.who ?? "Every staff member", blurb: d.blurb ?? "", live: c.id === "staff" || d.live === true, modules: mods, mins: (d.modules as { mins?: number }[]).reduce((n, m) => n + (Number(m.mins) || 0), 0), done: Math.min(mods, Number(P[String(c.id)]?.mods ?? 0)), last: P[String(c.id)]?.last ?? null, signed: S[String(c.id)] ?? null }; });
        let building: unknown = null; if (prev) { const TP = await import("../_shared/paths.ts"); building = (await TP.pathsStatus()).paths; }
        return json({ ok: true, list, admin, building });
      }
      if (op === "matrix") { // the manager's view: every active staff member against every live course
        if (!admin) return json({ ok: false, error: "Management only." }, 403);
        const cs = (await sql`select id, data from ama_os.onb_course order by (id = 'staff') desc, id`).filter((c) => seeC(c.data as Record<string, unknown>, String(c.id)));
        const st = await sql`select name, email, coalesce(hub_role, '') as hub_role from ama_os.staff where active order by name`;
        const sg = await sql`select email, course, max(signed_at) as at from ama_os.onb_signoff group by email, course`;
        const pr = await sql`select email, case when item like '%:%' then split_part(item, ':', 1) else 'staff' end as course, count(*) filter (where item like '%ack')::int as mods, max(at) as last from ama_os.onb_progress group by 1, 2`;
        const K = (e: unknown, c: unknown) => String(e) + "|" + String(c), SG = new Map(sg.map((r) => [K(r.email, r.course), r.at])), PR = new Map(pr.map((r) => [K(r.email, r.course), r]));
        return json({ ok: true, courses: cs.map((c) => ({ id: c.id, title: (c.data as Record<string, unknown>).title, modules: ((c.data as Record<string, unknown>).modules as unknown[]).length, live: c.id === "staff" || (c.data as Record<string, unknown>).live === true })),
          staff: st.map((s) => ({ name: s.name, role: s.hub_role, c: Object.fromEntries(cs.map((c) => { const p = PR.get(K(s.email, c.id)); return [c.id, { done: Number(p?.mods ?? 0), last: p?.last ?? null, signed: SG.get(K(s.email, c.id)) ?? null }]; })) })) });
      }
      if (op === "live") { // Mark switches a path on for staff (or off)
        if (!prev) return json({ ok: false, error: "Mark and Tate only." }, 403);
        if (cid === "staff") return json({ ok: false, error: "Staff Onboarding is always on." });
        await sql`update ama_os.onb_course set data = jsonb_set(data, '{live}', ${ob.on ? "true" : "false"}::jsonb), updated_at = now() where id = ${cid}`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'training path switched', ${sql.json({ course: cid, on: !!ob.on } as never)})`;
        return json({ ok: true });
      }
      if (op === "rewrite") { if (!prev) return json({ ok: false, error: "Mark and Tate only." }, 403); const TP = await import("../_shared/paths.ts"); return json(await TP.pathsReset(cid, ob.module === undefined ? undefined : Number(ob.module))); }
      const crow = (await sql`select data from ama_os.onb_course where id = ${cid}`)[0]?.data as Record<string, unknown> | undefined;
      if (!seeC(crow, cid)) return json({ ok: false, error: "That course isn't open yet." });
      const renewDays = cid === "staff" ? 365 : Number(crow?.renewDays ?? 0);
      if (op === "get") {
        // 9 Dec 2026 (Mark): every staff member does it every year. A sign-off lasts 12 months; the refresher opens 30 days before it runs out,
        // and from then on only progress made after the last sign-off counts. (Training paths: no refresher unless the course sets renewDays.)
        const s = await sql`select typed_name, version, signed_at from ama_os.onb_signoff where email = ${me.email} and course = ${cid} order by signed_at desc limit 1`;
        const last = s[0] ?? null, due = last && renewDays ? new Date(new Date(last.signed_at as string).getTime() + renewDays * 864e5) : null, renew = !!due && Date.now() >= due.getTime() - 30 * 864e5;
        const p = await sql`select item, at, tries from ama_os.onb_progress where email = ${me.email} and (${pre} = '' and item not like '%:%' or ${pre} <> '' and item like ${pre + "%"}) and (${renew ? String(last?.signed_at) : "1970-01-01"}::timestamptz < at)`;
        return json({ ok: true, id: cid, course: crow ?? null, done: Object.fromEntries(p.map((r) => [String(r.item).slice(pre.length), { at: r.at, tries: r.tries }])), signed: renew ? null : last, last, due, renew, overdue: !!due && Date.now() > due.getTime(), me: me.name, admin });
      }
      if (op === "mark") {
        const item = String(ob.item ?? "").slice(0, 20); if (!/^m\d+(l|q|s|ack)\d*$/.test(item)) return json({ ok: false, error: "Bad item." });
        await sql`insert into ama_os.onb_progress (email, name, item, tries) values (${me.email}, ${me.name}, ${pre + item}, ${Math.max(1, Number(ob.tries) || 1)}) on conflict (email, item) do update set at = now(), tries = excluded.tries`;
        return json({ ok: true });
      }
      if (op === "sign") {
        const typed = String(ob.typed ?? "").trim().slice(0, 80); if (typed.length < 3) return json({ ok: false, error: "Type your full name to sign." });
        const course = crow as unknown as { version: string; title: string; modules: { ack: string[] }[] };
        const need = course.modules.length, prevS = (await sql`select max(signed_at) as at from ama_os.onb_signoff where email = ${me.email} and course = ${cid}`)[0]?.at,
          got = (await sql`select count(*)::int as n from ama_os.onb_progress where email = ${me.email} and item like '%ack' and (${pre} = '' and item not like '%:%' or ${pre} <> '' and item like ${pre + "%"}) and at > ${prevS ? String(prevS) : "1970-01-01"}::timestamptz`)[0].n;
        if (got < need) return json({ ok: false, error: "Finish every module first." });
        await sql`insert into ama_os.onb_signoff (email, name, typed_name, version, statements, course) values (${me.email}, ${me.name}, ${typed}, ${course.version}, ${sql.json(course.modules.flatMap((m) => m.ack) as never)}, ${cid})`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${cid === "staff" ? "staff onboarding signed" : "training path signed"}, ${sql.json({ typed, version: course.version, course: cid } as never)})`;
        return json({ ok: true });
      }
      if (op === "team") {
        if (!admin) return json({ ok: false, error: "Management only." }, 403);
        const r = await sql`select s.name, s.email, s.role, (select count(*) from ama_os.push_subs ps where ps.staff_email = s.email)::int as alerts, (select count(*) from ama_os.onb_progress p where p.email = s.email and p.item like '%ack' and (${pre} = '' and p.item not like '%:%' or ${pre} <> '' and p.item like ${pre + "%"}))::int as mods, (select max(at) from ama_os.onb_progress p where p.email = s.email and (${pre} = '' and p.item not like '%:%' or ${pre} <> '' and p.item like ${pre + "%"})) as last, (select max(signed_at) from ama_os.onb_signoff o where o.email = s.email and o.course = ${cid}) as signed, (select max(signed_at) + (${renewDays || 36500} || ' days')::interval from ama_os.onb_signoff o where o.email = s.email and o.course = ${cid}) as due from ama_os.staff s where s.active order by s.name`;
        return json({ ok: true, team: r });
      }
      return json({ ok: false, error: "Unknown." });
    }
    if (b.act === "shiftinfo") { // 15 Dec 2026 (Mark): details behind a line on the shift card (a grading: counts by belt and the Grading Floor link)
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.myshift"))) return json({ ok: false, error: "Not switched on for you." }, 403);
      const G = await import("../_shared/grading.ts");
      const q = b as unknown as Record<string, unknown>; return json(await G.shiftGrading(String(q.school ?? ""), String(q.day ?? ""), String(q.time ?? "")));
    }
    if (b.act === "myshift") { // 12 Dec 2026 (Tate): the staff home page: their shift today (or next) and what's happening on it (Mark and Tate first)
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.myshift"))) return json({ ok: true, off: true });
      const u = await getUser(req.headers.get("authorization") ?? "");
      const H = await import("../_shared/shifthome.ts");
      return json(await H.shiftHome(me, u?.id ?? null, can(me, "mgmt") || me.role === "owner"));
    }
    if (b.act === "clockbreak") { // 2 Jan 2027 (Tate): Go on break now / Finish break on the shift card, on the person's own Deputy timesheet
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.myshift"))) return json({ ok: false, error: "Not switched on for you." }, 403);
      return json(await (await import("../_shared/clockin.ts")).selfBreak(me, (b as unknown as Record<string, unknown>).on === true));
    }
    if (b.act === "clockout") { // 2 Jan 2027 (Tate): Clock out on the shift card ends the person's own Deputy timesheet
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.myshift"))) return json({ ok: false, error: "Not switched on for you." }, 403);
      const q = b as unknown as Record<string, unknown>; return json(await (await import("../_shared/clockin.ts")).selfOut(me, String(q.why ?? ""), String(q.took ?? "")));
    }
    if (b.act === "mslink") { // 12 Dec 2026 (Tate): Matside inside AMA OS. Accepts the signed-in person's Matside invite with their AMA OS
      // sign-in (Matside profile matched to their AMA OS staff record by email, then mobile), so they never sign in to Matside separately.
      // Only a profile not yet linked to a sign-in is linked; ama_ms.ms_link (owner function) does it, as AMA OS can't touch rs_* itself.
      if (!(HUB_PREVIEW.includes(me.first) || me.first === "sarah" || can(me, "s.matside") || can(me, "s.myshift"))) return json({ ok: false, error: "Matside in AMA OS isn't switched on for you yet." }, 403); // s.myshift: the shift card's Clock in
      const u = await getUser(req.headers.get("authorization") ?? ""); if (!u) return json({ ok: false, error: "Sign in again." }, 401);
      const st = (await sql`select coalesce(phone, '') as phone from ama_os.staff where email = ${me.email}`)[0];
      const m9 = String(st?.phone ?? "").replace(/\D/g, "").slice(-9);
      const r = (await sql`select ama_ms.ms_link(${u.id}::uuid, ${me.email}, ${m9}) as j`)[0]?.j as { ok?: boolean; linked?: string; name?: string; reason?: string } | undefined;
      if (r?.linked === "now") await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'matside linked', ${sql.json({ profile: r.name ?? "" } as never)})`.catch(() => {});
      return json(r ?? { ok: false, reason: "none" });
    }
    if (b.act === "speedmark") { // what the person waited for, measured in their own browser (sign-in, opening a family...)
      const bb = b as unknown as { what?: string; ms?: number }; const ms = Math.round(Number(bb.ms) || 0);
      if (ms > 0 && ms < 120000) await sql`insert into ama_os.slow_log (tag, ms, who) values (${"screen: " + String(bb.what ?? "").slice(0, 50)}, ${ms}, ${me.first})`.catch(() => {});
      return json({ ok: true });
    }
    if (b.act === "speed") { // 10 Dec 2026 (Mark): the speed log, slowest first (Mark and Tate)
      if (!HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "Mark and Tate only." }, 403);
      await sql`delete from ama_os.slow_log where at < now() - interval '3 days'`.catch(() => {});
      const hrs = Math.min(72, Math.max(1, Number((b as unknown as { hours?: number }).hours) || 3));
      const rows = await sql`select tag, count(*)::int as n, round(avg(ms))::int as avg, max(ms)::int as max, max(at) as last, string_agg(distinct who, ', ') as who from ama_os.slow_log where at > now() - (${hrs} || ' hours')::interval group by tag order by max(ms) desc limit 60`;
      const recent = await sql`select at, tag, ms, who from ama_os.slow_log order by at desc limit 40`;
      const fixes = await sql`select key, data, at from ama_os.cache where key like 'fix\_%' order by at desc limit 5`.catch(() => []);
      return json({ ok: true, hours: hrs, rows, recent, fixes });
    }
    { const ws = nativeWriteScreens(String(b.act), b as unknown as Record<string, unknown>); // 18 Dec 2026 (Tate): View and Edit are separate; a change needs Edit
      if (ws && !(await canEdit(me, ws))) return json({ ok: false, viewOnly: true, error: VIEW_ONLY }, 403); }
    if (b.act === "texts") { // 15 Dec 2026 (Mark): every family text from GHL in AMA OS, like Email (same staff as Email; replies Mark and Tate first)
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.texts"))) return json({ ok: false, error: "Texts aren't switched on for you. Ask Mark (Staff access: Texts)." }, 403);
      tag = "texts";
      if ((b as { op?: string }).op === "callaudio") { // 17 Dec 2026 (Tate): play a call's recording, fetched from GHL as it's asked for (AMA OS keeps no audio)
        const CA = await import("../_shared/callai.ts"), r = await CA.callAudio(String((b as { id?: string }).id ?? ""));
        if ("error" in r) return json({ ok: false, error: r.error }, 200);
        return new Response(r.bytes as unknown as BodyInit, { status: 200, headers: { ...c.headers, "content-type": r.type, "cache-control": "private, max-age=600" } }); }
      if ((b as { op?: string }).op === "callalert") { // who gets the problem-call alerts: Mark and Tate set it
        const CA = await import("../_shared/callai.ts");
        if ((b as { set?: boolean }).set) { if (!HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "Mark or Tate set who gets call alerts." }); return json(await CA.alertSet({ name: String(me.name) }, b as unknown as Record<string, unknown>)); }
        return json({ ok: true, ...(await CA.alertCfg()), canSet: HUB_PREVIEW.includes(me.first) }); }
      const TX = await import("../_shared/texts.ts");
      return json(await TX.textsApi({ name: String(me.name), first: String(me.first) }, b as unknown as Record<string, unknown>));
    }
    if (b.act === "team") { // 16 Dec 2026 (Hakan, via Mark: "look at slack and build an exact system we can use"): Team, AMA's own Slack (Mark and Tate first)
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.team"))) return json({ ok: false, error: "Team isn't switched on for you yet. Ask Mark (Staff access: Team)." }, 403);
      tag = "team"; const T = await import("../_shared/team.ts");
      try { return json(await T.teamApi({ key: T.staffKey(String(me.email)), name: String(me.name), first: String(me.first), guest: false, mgmt: T.isTeamMgmt(String(me.first), String(me.role)) }, b as unknown as Record<string, unknown>)); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "evck") { // 18 Dec 2026 (Tate): holiday camp and Parents' Night Out check-in: who's here, sign-outs (Mark and Tate first)
      // on for all staff (Tate, 18 Dec 2026)
      tag = "evck";
      const E = await import("../_shared/eventck.ts"), eb = b as unknown as Record<string, unknown>, op = String(eb.op ?? "");
      try {
        const evEdit = HUB_PREVIEW.includes(me.first) || can(me, "ckboss") || can(me, "mgmt"); // 19 Dec 2026 (Tate): who can change the event check-in settings
        // 21 Dec 2026 (Tate: "make it easy for Hakan to add someone, mark them as paid or add any details"): who can add, mark paid and edit
        const evMan = evEdit || ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"].includes(String(me.first));
        if (!op) return json({ ...(await E.evDash(String(eb.school ?? ""))), canEdit: evEdit, canManage: evMan });
        if (op === "add" || op === "paid" || op === "edit") { if (!evMan) return json({ ok: false, error: "Ask Hakan or a manager to do this." }, 403);
          const r = await E.evManage(op, eb, String(me.name));
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"event check-in " + op}, ${sql.json({ body: { ...eb, act: undefined }, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(String(me.name)); return json(r); }
        if (op === "rules") { if (!evEdit) return json({ ok: false, error: "Changing these settings isn't switched on for you. Ask Mark." }, 403);
          const r = await E.evRulesSet((eb.rules ?? {}) as Record<string, unknown>, String(me.name));
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'event check-in settings changed', ${sql.json(r.rules as never)})`;
          return json(r); }
        if (op === "in") return json(await E.evIn("", "e_" + String(eb.ev ?? "") + "|" + String(eb.person ?? ""), String(me.name)));
        return json(await E.evAct(op, eb, String(me.name)));
      } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "milestones") { // 18 Dec 2026 (Mark): congratulations texts at 100, 150, 200... classes (Mark and Tate run it)
      if (!HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "Only Mark and Tate can open this for now." }, 403);
      const MS = await import("../_shared/milestones.ts"), op = String((b as Record<string, unknown>).op ?? "view");
      if (op === "on" || op === "off") return json(await MS.msSet(op === "on"));
      return json(await MS.msView());
    }
    if (b.act === "xmasroster") { // 18 Dec 2026 (Mark, for Grandmaster Ridvan): the Christmas roster calendar (Mark and Tate first)
      const X = await import("../_shared/xmasroster.ts");
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.xmasroster") || X.XR_OPEN)) return json({ ok: false, error: "The Christmas roster isn't switched on for you yet. Ask Mark (Staff access: Christmas roster)." }, 403);
      tag = "xmasroster";
      const xb = b as unknown as Record<string, unknown>, ed = can(me, "xmasedit") || await X.xrCanEdit({ first: me.first, name: String(me.name) }).catch(() => false); // 18 Dec 2026 (Tate): "Edit the Christmas roster" permission
      try {
        if (xb.op && xb.op !== "myavail" && !ed) return json({ ok: false, error: "The Christmas roster is view only for you. Ask Mark or Tate (Staff access: Edit the Christmas roster)." });
        if (xb.op === "editors") return json(["mark", "tate"].includes(me.first) ? { ok: true, list: await X.xrEditors() } : { ok: false, error: "Only Mark or Tate." });
        if (!xb.op) await sql`insert into ama_os.cache (key, data, at) values ('xr_seen', ${sql.json({ [String(me.name)]: new Date().toISOString() } as never)}, now()) on conflict (key) do update set data = ama_os.cache.data || excluded.data, at = now()`.catch(() => {}); // 21 Dec 2026 (Mark: "see who has read the Christmas roster"): last time each person opened it
        const seen = !xb.op && ["mark", "tate"].includes(me.first) ? ((await sql`select data from ama_os.cache where key = 'xr_seen'`.catch(() => []))[0]?.data ?? {}) : undefined;
        return json(xb.op ? await X.xrAct(String(me.name), xb) : { ...(await X.xrView()), canEdit: ed, me: String(me.name), ...(seen ? { seen } : {}) }); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "xmassms") { // 21 Dec 2026 (Tate): the Christmas hours text to families whose school is closed on a day they usually train (Mark and Tate)
      if (!["mark", "tate"].includes(String(me.first))) return json({ ok: false, error: "Only Mark and Tate can use this." }, 403);
      const X = await import("../_shared/xmashours.ts");
      try { return json(await X.xmasSms({ name: String(me.name), email: String(me.email) }, b as unknown as Record<string, unknown>)); } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "beltedit") { // 2 Jan 2027 (Tate): change a belt in EFC from the family page (beltedit.ts). Mark and Tate first
      if (!["mark", "tate"].includes(String(me.first))) return json({ ok: false, error: "Changing belts in EFC is for Mark and Tate for now." }, 403);
      const BE = await import("../_shared/beltedit.ts"), q = b as unknown as Record<string, unknown>; return json(q.op === "set" ? await BE.beltSet(String(me.name), q) : await BE.beltGet(q)); }
    if (b.act === "famplus") { // 29 Dec 2026 (Tate): the new family page: memberships, payments, belts, training, bookings (read only). Payment data only with the pay permission.
      if (!familyOk(me) || hubRole === "instructor") return json({ ok: false, error: "Family details need the Family, Trials, Book or Calls screen (Staff access)." }, 403);
      try { return json(await (await import("../_shared/famplus.ts")).famPlus(b as unknown as Record<string, unknown>, { name: String(me.name), money, makeup: ["mark", "tate"].includes(String(me.first)) })); } catch (e) { console.log("famplus " + String((e as Error).message ?? e).slice(0, 200)); return json({ ok: false, error: "Couldn't get the payments and belts just now." }); }
    }
    if (b.act === "famsplit") { // 31 Dec 2026 (Tate): only "What they pay for", for admins on the current family page (read only)
      if (!splitOk(me)) return json({ ok: false, error: "Only admins can see what a family pays for." }, 403);
      try { const x = b as unknown as Record<string, unknown>; return json({ ok: true, splits: await (await import("../_shared/famplus.ts")).famSplits(x.key, x.mobile) }); } catch (e) { console.log("famsplit " + String((e as Error).message ?? e).slice(0, 200)); return json({ ok: false, error: "Couldn't get what they pay for just now." }); }
    }
    if (b.act === "makeup") { // 30 Dec 2026 (Tate): make-up classes: put a family's on their EFC credits or take them out, or change the settings (Mark and Tate)
      if (!["mark", "tate"].includes(String(me.first))) return json({ ok: false, error: "Only Mark and Tate can do this for now." }, 403);
      const M = await import("../_shared/makeup.ts"), x = b as unknown as Record<string, unknown>;
      try { return json(x.op === "in" || x.op === "out" ? await M.familyEfc((await import("../_shared/famplus.ts")).famMobiles(x.key, x.mobile), x.op === "in", String(me.name)) : x.op === "set" ? await M.setMakeup(x, String(me.name)) : { ok: false, error: "Unknown request." }); }
      catch (e) { console.log("makeup " + String((e as Error).message ?? e).slice(0, 200)); return json({ ok: false, error: "That didn't work just now. Try again in a minute." }); }
    }
    if (b.act === "ldfam" && !familyOk(me)) return json({ ok: false, error: "Family details need the Family, Trials, Book or Calls screen (Staff access)." }, 403); // 22 Dec 2026 (security review M1)
    if (b.act === "ldfam") { const LB = await import("../_shared/ldbelts.ts"); if (!(await LB.ldBeltsOpen(String(me.name)))) return json({ ok: true, kids: [], closed: true }); return json(await LB.ldFamily(String((b as Record<string, unknown>).key ?? ""), String((b as Record<string, unknown>).mobile ?? ""))); } // 22 Dec 2026: Little Dragons belts on the family card
    if (b.act === "improve") { // 20 Dec 2026 (Tate, from Mark): Report a problem, for room to improve as a team. Mark and Tate first; IMPROVE_ALL opens it to every staff member once Mark OKs it
      const IMPROVE_ALL = true /* 22 Dec 2026: Mark OK'd, via Tate */, N = await import("../_shared/improve.ts"); if (!(IMPROVE_ALL || N.canImprove(String(me.first), String(me.role)))) return json({ ok: false, error: "Report a problem isn't switched on for you." }, 403);
      tag = "improve";
      try { return json(await N.improveApi({ name: String(me.name), first: String(me.first), email: String(me.email).toLowerCase(), role: String(me.role) }, b as unknown as Record<string, unknown>)); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "social") { // 23 Dec 2026 (Laurie, via Tate): Social posts (_shared/social.ts checks the level; Mark and Tate first)
      tag = "social"; const N = await import("../_shared/social.ts");
      try { return json(await N.socialApi({ name: String(me.name), first: String(me.first), email: String(me.email).toLowerCase(), perms: me.perms }, b as unknown as Record<string, unknown>)); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "incidents") { // 16 Dec 2026 (Hakan, via Mark): the incident protocol and form (Mark and Tate first)
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.incidents"))) return json({ ok: false, error: "Incidents aren't switched on for you yet. Ask Mark (Staff access: Incidents)." }, 403);
      tag = "incidents"; const N = await import("../_shared/incidents.ts");
      try { return json(await N.incidentsApi({ name: String(me.name), first: String(me.first), email: String(me.email).toLowerCase(), mgmt: N.isIncMgmt(String(me.first), String(me.role)) }, b as unknown as Record<string, unknown>)); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "email") { // 10 Dec 2026 (Mark): the info@ inbox in AMA OS, for front desk and management
      if (!(HUB_PREVIEW.includes(me.first) || can(me, "s.email"))) return json({ ok: false, error: "Email isn't switched on for you. Ask Mark (Staff access: Email)." }, 403); // 11 Dec 2026 (Tate): a Staff access permission now
      tag = "email"; const G = await import("../_shared/gmail.ts");
      const er = await G.gmail({ name: me.name, first: me.first, role: String(me.role) }, b as unknown as Record<string, unknown>) as Record<string, unknown>;
      if (er && er.hub) await askHubToCopy(me.name); // a request logged from an email goes to the hub's Requests received at once
      return json(er);
    }
    if (b.act === "partyinv") { // 19 Dec 2026 (Tate): birthday party invitations, RSVPs, waivers and check-in (_shared/partyinv.ts). Preview: Mark and Tate first.
      if (!HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "Party invitations are only on Mark's and Tate's logins for now." }, 403);
      tag = "partyinv"; const PI = await import("../_shared/partyinv.ts");
      try { return json(await PI.partyInv({ name: String(me.name) }, b as unknown as Record<string, unknown>)); }
      catch (e) { console.log("partyinv " + String((e as Error).stack ?? e).slice(0, 300)); return json({ ok: false, error: "Something went wrong: " + String((e as Error).message ?? e).slice(0, 160) }); }
    }
    if (b.act === "efcmail") { // 19 Dec 2026 (Tate): each school's EFC inbox (Messages) in AMA OS. Preview: Mark and Tate until Mark approves.
      if (!HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "The EFC inbox is only on Mark's and Tate's logins for now." }, 403);
      tag = "efcmail"; const EM = await import("../_shared/efcmail.ts");
      try { return json(await EM.efcMail({ name: String(me.name), login: String(me.login ?? ""), role: String(me.role ?? "") }, b as unknown as Record<string, unknown>)); }
      catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
    }
    if (b.act === "sms") { // 10 Dec 2026 (Mark): Settings > SMS features (Mark and Tate change; full-access managers can look)
      if (!(HUB_PREVIEW.includes(me.first) || ["sarah", "hakan", "busra", "ridvan"].includes(me.first))) return json({ ok: false, error: "SMS features are for management." }, 403);
      tag = "sms"; const { smsFeatures, smsRecommendLast } = await import("../_shared/smsfeat.ts"); const rb = b as unknown as Record<string, unknown>;
      if (String(rb.op ?? "") === "lastrec") return json({ ok: true, last: await smsRecommendLast() });
      return json(await smsFeatures({ name: me.name, first: me.first }, rb));
    }
    if (b.act === "review") { // 10 Dec 2026 (Mark): one-button staff review pack for managers. Preview: Mark and Tate first; then managers ('mgmt').
      if (!(REVIEW_PEOPLE.includes(me.first) || (REVIEW_OPEN && can(me, "mgmt")))) return json({ ok: false, error: "Staff reviews are for managers." }, 403);
      const rb = b as unknown as Record<string, unknown>; tag = "review";
      if (String(rb.op ?? "") === "list") return json({ ok: true, staff: await staffList() });
      if (String(rb.op ?? "") === "ooolist") return json(await oneOnOneList(String(rb.email ?? ""))); // 10 Dec 2026 (Mark): one-on-one review form
      if (String(rb.op ?? "") === "ooosave") { const r = await oneOnOneSave({ name: me.name }, rb); if (r.ok && (r as { profile?: boolean }).profile) await askHubToCopy(me.name); return json(r); }
      const re = /^\d{4}-\d{2}-\d{2}$/, to = re.test(String(rb.to ?? "")) ? String(rb.to) : new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
      const from = re.test(String(rb.from ?? "")) ? String(rb.from) : to.slice(0, 4) + "-01-01";
      return json(await staffReview(String(rb.email ?? ""), from, to, { name: me.name, role: me.role }));
    }
    const bjjSees = (m: { first?: string }) => BJJ_COURSE_LIVE || ["mark", "tate"].includes(String(m.first ?? "")); // 14 Dec 2026: BJJ courses on Mark's and Tate's logins until Mark approves
    // 15 Dec 2026 (Mark): Oscar (BJJ) sees the BJJ courses to check them; Black Belt Club and Masters Club stay with Mark and Tate
    const progSees = (m: { first?: string }, prog: unknown) => { const p = String(prog), f = String(m.first ?? "").toLowerCase(); if (!PREVIEW_PROG.test(p)) return true;
      if (["mark", "tate"].includes(f)) return true; return can(m as never, /^BJJ /.test(p) ? "s.bjjcurr" : "s.bbccurr"); }; // 15 Dec 2026 (Mark): switches in Staff access (Team: BJJ curriculum; Black Belt Club and Masters Club curriculum)
    if (b.act === "course") { // 9 Dec 2026 (Mark): the instructor courses (kids curriculum 2027) in AMA OS. Preview: Mark and Tate first.
      // 12 Dec 2026 (Tate, Mark's OK): every staff member can read the curriculum (it only reads)
      const cb = b as unknown as Record<string, unknown>;
      if (cb.op === "mine") { const C = await import("../_shared/currmine.ts"); return json(await C.myCurriculum(me)); } // 10 Dec 2026: this week's lessons for their Matside shifts
      if (cb.op === "get") {
        const r = await sql`select id, programme, kind, month, week, title, body from ama_os.instr_course where id = ${Number(cb.id) || 0}`;
        if (!r.length || !progSees(me, r[0].programme)) return json({ ok: false, error: "Not found." });
        if (/^(Black Belt Club|Masters Club)$/.test(String(r[0].programme))) { const BB = await import("../_shared/bbcgen.ts"); const o = await sql`select ord from ama_os.instr_course where id = ${r[0].id}`; (r[0] as Record<string, unknown>).layout = await BB.bbcLayoutOf(String(r[0].programme), Number(o[0]?.ord ?? -1)); } // 15 Dec 2026: BBC and Masters Club designed pages
        if (/^BJJ /.test(String(r[0].programme))) { const BG = await import("../_shared/bjjgen.ts"); const o = await sql`select ord from ama_os.instr_course where id = ${r[0].id}`; (r[0] as Record<string, unknown>).layout = await BG.bjjLayoutOf(String(r[0].programme), Number(o[0]?.ord ?? -1)); } // 14 Dec 2026: designed pages
        await sql`insert into ama_os.instr_course_views (email, name, item) values (${me.email}, ${me.name}, ${r[0].id})`.catch(() => {});
        return json({ ok: true, item: r[0] });
      }
      if (cb.op === "pages") { const C = await import("../_shared/currmine.ts"); return json({ ok: true, pages: await C.coursePages() }); } // the designed pages (shared with Matside)
      if (cb.op === "search") {
        const q = String(cb.q ?? "").trim().slice(0, 60); if (q.length < 3) return json({ ok: true, hits: [] });
        const r = await sql`select id, programme, kind, month, week, title, substr(body, greatest(1, strpos(lower(body), lower(${q})) - 60), 160) as snip from ama_os.instr_course where body ilike ${"%" + q.replace(/[%_]/g, "") + "%"} or title ilike ${"%" + q.replace(/[%_]/g, "") + "%"} order by programme, ord limit 40`;
        return json({ ok: true, hits: r.filter((x) => progSees(me, x.programme)) });
      }
      const r = await sql`select id, programme, kind, month, week, ord, title, left(body, 900) as head from ama_os.instr_course order by programme, ord`;
      return json({ ok: true, items: r.filter((x) => progSees(me, x.programme)) });
    }
    if (b.act === "lsa") { // 14 Dec 2026 (Tate): service award presentations booked through the Toolkit (public.lsa_presentations)
      if (!can(me, "s.lsa") && !can(me, "s.attendance")) return json({ ok: false, error: "Service awards isn't switched on for you. Ask Mark (Staff access)." }, 403);
      const L = await import("../_shared/lsa.ts"), x = b as Record<string, unknown>;
      if (String(x.op ?? "") === "done") {
        const r = await L.lsaDone(String(x.token ?? ""), !!x.undo);
        if (r.ok) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${String(me.name)}, ${String(me.login ?? "")}, ${String(me.role ?? "")}, ${x.undo ? "service award: not presented" : "service award presented"}, ${sql.json({ token: String(x.token ?? "") } as never)})`.catch(() => {});
        return json(r);
      }
      const from = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(Date.now() - 7 * 864e5)); // the last week too, to mark Presented
      try { return json({ ok: true, rows: await L.lsaFrom(from, !!x.fresh) }); } catch (e) { console.error(String(e)); return json({ ok: false, error: "Couldn't read the service awards just now." }); }
    }
    if (b.act === "repl") { // 9 Dec 2026 (Tate): Replacements (screen s.replace): offer a shift in Deputy to the teachers of one type
      if (!can(me, "s.replace")) return json({ ok: false, error: "Replacements isn't switched on for you. Ask Mark (Staff access)." }, 403);
      const R = await import("../_shared/replace.ts"), x = b as Record<string, unknown>, op = String(x.op ?? "home");
      if (op === "home") return json(await R.replHome(!!x.fresh));
      if (op === "types") return json(await R.replTypes(me, x));
      if (op === "cfg") return json(await R.replCfg(me, x));
      if (op === "offer") return json(await R.replOffer(me, x));
      if (op === "cancel") return json(await R.replCancel(me, x));
      return json({ ok: false, error: "Unknown." });
    }
    if (b.act === "scriptsms") { // 14 Dec 2026 (Mark: "a suggested text and a button to send if needed, but also allow for editing"): a staff member sends the
      // script's text (edited as they like) to the family they're calling, through GHL, so it sits in the family's GHL conversation. One at a time.
      // 18 Dec 2026: open to everyone (Mark's OK, via Tate)
      const x = b as Record<string, unknown>, text = String(x.text ?? "").trim(), to = String(x.to ?? "").trim();
      if (text.length < 5) return json({ ok: false, error: "Write the text first." });
      if (/\[(parent|child|school|your name|class|the win from class)\]/i.test(text)) return json({ ok: false, error: "Fill in the highlighted parts first." });
      if (/\p{Extended_Pictographic}/u.test(text)) return json({ ok: false, error: "No emoji in texts, please." });
      // 22 Dec 2026 (security review H2): Australian mobiles only, 30 an hour per staff member
      if (!scriptSmsOk(to)) return json({ ok: false, error: "That isn't an Australian mobile number." });
      if (!(await hitLimit(sql, "scriptsms_" + String(me.email ?? me.name), 30, 3600))) return json({ ok: false, error: "That's 30 texts in the last hour. Wait a little, then try again." }, 429);
      const SD = await import("../_shared/send.ts"), r = await SD.sendSms(to, text);
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${String(me.name)}, ${String(me.login ?? "")}, ${String(me.role ?? "")}, ${"script text sent"}, ${sql.json({ to: to.replace(/\d(?=\d{3})/g, "•"), kind: String(x.kind ?? ""), result: r.slice(0, 120), chars: text.length } as never)})`;
      return json(/^sent/.test(r) ? { ok: true } : { ok: false, error: r.replace(/^not sent - |^failed - /, "Not sent: ") });
    }
    if (b.act === "coach") { // 14 Dec 2026 (Mark): the My Day coach (preview on Mark's and Tate's logins first)
      const CO = await import("../_shared/coach.ts"), hr = String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? "");
      return json(await CO.coach({ name: String(me.name), first: String(me.first), email: String(me.email), role: String(me.role ?? ""), hub_role: hr }, b as Record<string, unknown>));
    }
    if (b.act === "watch") { // 15 Dec 2026 (Mark): the watchdog: conversations waiting on us, and the wrong people in GHL sequences (preview: Mark and Tate)
      const WD = await import("../_shared/watchdog.ts"), x = b as Record<string, unknown>, op = String(x.op ?? "get");
      if (false && !WD.WD_USERS.includes(String(me.first ?? "").toLowerCase()) && !can(me, "s.email")) return json({ ok: false, error: "Waiting on us is for staff who answer families' messages." }, 403); // 15 Dec 2026 (Mark): open to everyone who answers families (Email screen)
      if (op === "scan") { const job = WD.watchScan().catch((e) => console.log("watchdog " + String(e).slice(0, 200))), rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(job); else await job; return json({ ...(await WD.watchGet()), started: true }); }
      if (op === "stop" && !mgmtOk(me)) return json({ ok: false, error: "Taking a family out of a GHL workflow is for management." }, 403); // 22 Dec 2026 (security review M2)
      if (op === "stop") return json(await WD.watchStop({ name: String(me.name) }, String(x.cid ?? "")));
      if (op === "done") return json(await WD.watchDone({ name: String(me.name) }, String(x.id ?? "")));
      return json(await WD.watchGet());
    }
    if (b.act === "daychk" || b.act === "ask") { // 14 Dec 2026 (Mark's list): opening and wrap-up checklists in My Day; Ask AMA OS (preview: Mark and Tate)
      const DT = await import("../_shared/daytools.ts"), x = b as Record<string, unknown>, f = String(me.first ?? "").toLowerCase();
      if (!DT.DT_ALL && !DT.DT_USERS.includes(f)) return json({ ok: false, off: true });
      if (b.act === "ask") return json(await DT.ask({ first: String(me.first), role: String(me.role ?? "") }, x));
      if (String(x.op) === "tick") return json(await DT.chkTick({ first: f, name: String(me.name) }, x));
      return json(await DT.chkGet(f, x));
    }
    if (b.act === "roleplay") { // 14 Dec 2026 (Mark's list): AI role-play call practice, scored against the Playbook (preview: Mark and Tate)
      const RP = await import("../_shared/roleplay.ts"), x = b as Record<string, unknown>, op = String(x.op ?? "list"), f = String(me.first ?? "").toLowerCase();
      if (false && !RP.RP_USERS.includes(f)) return json({ ok: false, error: "Call practice is with Mark and Tate for now." }, 403);
      const who = { first: f, name: String(me.name) };
      try {
        if (op === "start") return json(await RP.rpStart(who, x));
        if (op === "say") return json(await RP.rpSay(who, x));
        if (op === "end") return json(await RP.rpEnd(who, x));
        if (op === "history") return json(await RP.rpHistory(who));
        return json(await RP.rpScenarios());
      } catch (e) { return json({ ok: false, error: "The practice call dropped out (" + String((e as Error).message ?? e).slice(0, 120) + "). Try again." }); }
    }
    if (b.act === "kpi") { // 14 Dec 2026 (Mark): staff KPI scorecards with drafted targets (preview: Mark and Tate)
      const K = await import("../_shared/kpi.ts"), x = b as Record<string, unknown>, op = String(x.op ?? "board"), f = String(me.first ?? me.name).toLowerCase().split(" ")[0];
      if (false && !K.KPI_USERS.includes(f)) return json({ ok: false, error: "Scorecards are with Mark and Tate for now." }, 403);
      if (op === "draft") return json({ ok: true, ...(await K.kpiDraft()) });
      if ((op === "save" || op === "draft") && !mgmtOk(me)) return json({ ok: false, error: "Changing scorecard targets is for management." }, 403); // 22 Dec 2026 (security review M2)
      if (op === "save") return json(await K.kpiSave({ name: String(me.name) }, x));
      return json(await K.kpiBoard(x.who ? String(x.who).toLowerCase() : undefined));
    }
    if (b.act === "fammail") { // 14 Dec 2026 (Mark): Family emails screen
      const FM = await import("../_shared/fammail.ts"), x = b as Record<string, unknown>, op = String(x.op ?? "audience");
      // 22 Dec 2026 (security review H1, Tate: "yes"): writing and previewing stay open to everyone; sending to families, resending,
      // stopping, unsubscribing and the AI design/refresh need Mark, Tate or "Send family emails" (Staff access)
      if (!famMailOk(me, op)) return json({ ok: false, error: "Sending family emails needs Mark, Tate, or \u201cSend family emails\u201d in Staff access." }, 403);
      if (op === "audience") return json(await FM.fmAudience());
      if (op === "status") { if (x.kick !== false) { const rt0 = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt0) rt0.waitUntil(FM.fmTick(200000).catch((e) => { console.log("fammail kick " + String(e).slice(0, 200)); return []; })); } return json(await FM.fmStatus()); } // 14 Dec 2026: the open screen also moves the next batch along
      if (op === "tick") { try { return json({ ok: true, out: await FM.fmTick(200000) }); } catch (e) { return json({ ok: false, error: String((e as Error).stack ?? e).slice(0, 600) }); } }
      if (op === "test") return json(await FM.fmTest({ name: String(me.name), email: String(me.email ?? "") }, x));
      if (op === "stop") return json(await FM.fmStop({ name: String(me.name) }, String(x.id ?? "")));
      const who = { name: String(me.name) }, rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
      if (op === "send" || op === "resend") { const r = op === "send" ? await FM.fmSend(who, x) : await FM.fmResend(who, x);
        if (r.ok && rt && !(r as { sendAt?: number | null }).sendAt) rt.waitUntil(FM.fmTick(100000).catch(() => []));
        return json(r); }
      // 14 Dec 2026 (Mark: Mailchimp-style): saved emails, the resend count, the unsubscribed list, refreshing the family list
      if (op === "drafts") return json(await FM.fmDrafts());
      if (op === "draft") return json(await FM.fmDraft(String(x.id ?? "")));
      if (op === "save") return json(await FM.fmSave(who, x));
      if (op === "archive") return json(await FM.fmArchive(who, String(x.id ?? "")));
      if (op === "resendcount") return json(await FM.fmResendCount(String(x.id ?? "")));
      if (op === "suppressed") return json(await FM.fmSuppressed());
      if (op === "suppress") return json(await FM.fmSuppressAdd(who, String(x.email ?? "")));
      if (op === "refresh") return json(await FM.fmRefresh(who));
      if (op === "design") return json(await (await import("../_shared/maildesign.ts")).fmDesignStart(who, x)); // 14 Dec 2026 (Mark): the AI email designer, in AMA's look
      if (op === "designget") return json(await (await import("../_shared/maildesign.ts")).fmDesignGet(String(x.id ?? "")));
      return json({ ok: false, error: "Unknown." });
    }
    if (b.act === "clog") { // 14 Dec 2026 (Bianca, Mark): a device's passkey error, kept so it can be fixed (no secrets: the error name and message only)
      const x = b as Record<string, unknown>;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${String(me.name)}, ${String(me.login ?? "")}, ${String(me.role ?? "")}, ${"client: " + String(x.what ?? "error").slice(0, 40)}, ${sql.json({ err: String(x.err ?? "").slice(0, 400), ua: String(x.ua ?? "").slice(0, 300), host: String(x.host ?? "").slice(0, 80) } as never)})`;
      return json({ ok: true });
    }
    if (b.act === "clogs" && ["mark", "tate"].includes(String(me.name).toLowerCase().split(" ")[0])) return json({ ok: true, rows: await sql`select at, actor, action, detail from ama_os.audit where action like 'client:%' order by at desc limit 30` });
    if (b.act === "migration") { // 8 Dec 2026 (Mark): the live progress bar at the top of AMA OS, Mark and Tate only
      if (!can(me, "diag")) return json({ ok: false }, 403);
      const { MIGRATION, migNow } = await import("../_shared/migration.ts"), W = await import("../_shared/wave3.ts");
      // 12 Dec 2026 (Mark: "is this updating?"): texts and timers count live from the one-owner switches; 22 Dec: and screens that switched over once they matched the hub; 2 Jan 2027: and camp, Stars and the recommendation log
      const au = (await sql`select key, owner from ama_os.automations`).map((r) => ({ key: String(r.key), owner: String(r.owner) })), on: string[] = []; for (const k of MIGRATION.viaKinds) if (await W.w3Ok(k)) on.push(k);
      const f = (await sql`select (select value from ama_os.settings where key = 'camp_native') as camp, (select is_on from ama_os.stars_settings limit 1) as stars, (select count(*)::int from ama_os.settings where key like 'msg:%') as msgs`)[0] ?? {};
      return json({ ok: true, ...MIGRATION, viaKinds: undefined, ...migNow(au, on, /"on"\s*:\s*true/.test(String(f.camp ?? "")), f.stars === true), msgSwitches: f.msgs ?? 0,
        nativeSwitches: Object.values(NATIVE).filter(Boolean).length });
    }
    // 8 Dec 2026 (Tate): Staff access. Everyone's AMA OS permissions as ticks (ama_os.permissions); 'access' needed to see or change them.
    // accessset is the old hub on/off switch, kept for open pages: it now ticks 'hub'.
    if (b.act === "editswitch") { // 18 Dec 2026 (Tate): View and Edit checked by the server, switched on by Mark or Tate once Edit is ticked for people
      if (!can(me, "access")) return json({ ok: false, error: "Only people with Staff access can see this." }, 403);
      const boss = ["mark", "tate"].includes(me.first);
      const eo = (b as { on?: boolean }).on;
      if (eo !== undefined) { if (!boss) return json({ ok: false, error: "Mark or Tate switch this on and off." }, 403);
        await editSet(!!eo, String(me.name));
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'edit permissions switch', ${sql.json({ on: !!eo } as never)})`; }
      return json({ ok: true, on: await editOn(true), canSwitch: boss });
    }
    if (b.act === "access" || b.act === "accessset" || b.act === "permset" || b.act === "signinset" || b.act === "needpk" || b.act === "staffadd" || b.act === "staffactive" || b.act === "pinset" || b.act === "pinlink" || b.act === "pintext" || b.act === "depmissing" || b.act === "pinsmscfg" || b.act === "staffmail") {
      if (!can(me, "access")) return json({ ok: false, error: "Only people with Staff access can change permissions." }, 403);
      if (b.act === "staffmail") { // 28 Dec 2026 (Laurie via Tate): a real email for someone whose login is their mobile (tests and anything meant for them)
        const c = b as { email?: string; contact?: string }, v = String(c.contact ?? "").trim().toLowerCase();
        if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return json({ ok: false, error: "That doesn't look like an email address." });
        const who = await sql`update ama_os.staff set contact_email = ${v || null}, updated_at = now() where email = ${String(c.email ?? "")} returning name`;
        if (!who.length) return json({ ok: false, error: "Not found." });
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff email', ${sql.json({ who: String(who[0].name), set: !!v } as never)})`;
        return json({ ok: true, msg: v ? "Saved. " + String(who[0].name).split(" ")[0] + "'s tests go to " + v + "." : "Removed." });
      }
      if (b.act === "pinsmscfg") { const P = await import("../_shared/staffpin.ts"); return json(await P.pinSmsCfg({ name: String(me.name), first: String(me.first ?? String(me.name).split(" ")[0]) }, b as unknown as Record<string, unknown>)); }
      if (b.act === "pinset" || b.act === "pinlink" || b.act === "pintext" || b.act === "depmissing") { // 9 Dec 2026 (Tate): PINs and staff from Deputy
        const P = await import("../_shared/staffpin.ts"), who = { name: String(me.name), login: String(me.login), role: String(me.role) }, x = b as unknown as Record<string, unknown>;
        if (b.act === "pinset") { const r = await P.pinSet(who, x); if (r.ok) await askHubToCopy(String(me.name)); return json(r); } // 22 Dec 2026: the hub copies the new PIN now, not at its next 5-minute run
        return json(b.act === "pinlink" ? await P.pinLink(who, x, String(req.headers.get("origin") ?? "")) : b.act === "pintext" ? await P.pinText(who, x) : await P.deputyMissing());
      }
      if (b.act === "staffadd") { // 9 Dec 2026 (Tate): add someone to the hub's Hub staff tab (the hub is still the master for staff); AMA OS picks them up from there
        const c = b as { name?: string; mobile?: string; role?: string }, name = String(c.name ?? "").trim().replace(/\s+/g, " ").slice(0, 60), mob = String(c.mobile ?? "").replace(/\D/g, "");
        const m9 = mob.slice(-9), role = ["instructor", "staff", "junior", "admin"].includes(String(c.role)) ? String(c.role) : "instructor";
        if (!name) return json({ ok: false, error: "Type their name." });
        if (!/^4\d{8}$/.test(m9) || !(mob.length === 9 || mob.length === 10 || mob.length === 11)) return json({ ok: false, error: "Type their mobile, e.g. 0412 345 678." });
        const dup = await sql`select data->>'Name' as n from ama_os.mirror where source = 'Hub staff' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\D', '', 'g'), 9) = ${m9} limit 1`;
        if (dup.length) return json({ ok: false, error: "That mobile is already on Hub staff (" + String(dup[0].n) + ")." });
        const pos = { instructor: "Instructor", staff: "", junior: "Junior Admin", admin: "Admin" }[role] ?? "";
        // 11 Dec 2026 (Mark: "it should be to the OS"): AMA OS is the master for staff. The person is added here at once and can sign in
        // to AMA OS once sign-in, their screens and a PIN are set. The PIN is still checked against the hub's staff list (the sign-in
        // shared with the Toolkit), so the hub copy is needed for now.
        const exists = await sql`select email from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) = ${m9} limit 1`;
        if (exists.length) return json({ ok: false, error: "That mobile is already in AMA OS. Find them in the list below (switch them back on if they were switched off)." });
        const osRole = role === "staff" ? "instructor" : role;
        await sql`insert into ama_os.staff (email, name, role, preview, active, phone, hub_role) values (${"hub-" + m9 + "@staff.amatoolkit.local"}, ${name}, ${osRole}, false, true, ${"+61" + m9}, ${role})`;
        await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Hub staff', ${"0" + m9}, 'Mobile', 'add', ${sql.json({ Name: name, Role: role, Position: pos, Active: true, Notes: "Added in AMA OS by " + me.name } as never)}, ${me.name})`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff added', ${sql.json({ name, role, native: true } as never)})`;
        return json({ ok: true, msg: "Added. " + name + " is in AMA OS now: switch on their sign-in, choose their screens and set their PIN below. They sign in to AMA OS with their mobile and that PIN." });
      }
      if (b.act === "staffactive") { // 11 Dec 2026: switch someone off (or back on) in AMA OS; the hub's copy follows
        const c = b as { email?: string; on?: boolean }, who = await sql`select email, name, phone from ama_os.staff where email = ${String(c.email ?? "")}`;
        if (!who.length) return json({ ok: false, error: "Who?" });
        if (!c.on && who[0].email === me.email) return json({ ok: false, error: "You can't switch yourself off." });
        await sql`update ama_os.staff set active = ${!!c.on}, preview = case when ${!!c.on} then preview else false end, updated_at = now() where email = ${who[0].email}`;
        const m9b = String(who[0].phone ?? "").replace(/\D/g, "").slice(-9);
        if (m9b.length === 9) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Hub staff', ${"0" + m9b}, 'Mobile', 'set', ${sql.json({ Active: !!c.on } as never)}, ${me.name})`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff active', ${sql.json({ who: who[0].name, on: !!c.on } as never)})`;
        return json({ ok: true });
      }
      if (b.act === "signinset") { // 8 Dec 2026 (Tate): who can sign in to AMA OS at all (ama_os.staff.preview)
        const c = b as { email?: string; on?: boolean };
        const who = await sql`select email, name from ama_os.staff where email = ${String(c.email ?? "")}`;
        if (!who.length) return json({ ok: false, error: "Who?" });
        const first = String(who[0].name).trim().split(/\s+/)[0].toLowerCase();
        if (!c.on && who[0].email === me.email) return json({ ok: false, error: "You can't stop yourself signing in." });
        await sql`update ama_os.staff set preview = ${!!c.on}, updated_at = now() where email = ${who[0].email}`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'signin access', ${sql.json({ who: who[0].name, on: !!c.on } as never)})`;
      } else if (b.act === "needpk") { // 19 Dec 2026 (Tate): "needs a passkey to sign in", per person
        const c = b as { email?: string; on?: boolean };
        const who = await sql`select email, name from ama_os.staff where email = ${String(c.email ?? "")}`;
        if (!who.length) return json({ ok: false, error: "Who?" });
        await sql`update ama_os.staff set need_passkey = ${!!c.on}, skip_second_step = ${!c.on}, updated_at = now() where email = ${who[0].email}`; // 22 Dec 2026 (Tate): off = no passkey or code at all
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'needs a passkey', ${sql.json({ who: who[0].name, on: !!c.on } as never)})`;
      } else if (b.act !== "access") {
        const c = b as { email?: string; first?: string; perm?: string; perms?: string[]; on?: boolean };
        let list = b.act === "accessset" ? ["hub"] : Array.isArray(c.perms) ? c.perms.map(String) : [String(c.perm ?? "")];
        if (!list.length || list.some((k) => !PERMS.some((x) => x.key === k) && !(k.startsWith("e.") && SCREENS.some((x) => "e." + x[0] === k)))) return json({ ok: false, error: "Unknown permission." });
        // 18 Dec 2026 (Tate): Edit includes View (Edit on also switches View on), and taking View off takes Edit off too
        list = [...new Set(c.on ? list.concat(list.filter((k) => k.startsWith("e.")).map((k) => "s." + k.slice(2))) : list.concat(list.filter((k) => k.startsWith("s.")).map((k) => "e." + k.slice(2))))];
        const perm = list.join(", ");
        const who = c.email ? await sql`select email, name from ama_os.staff where email = ${String(c.email)}`
          : await sql`select email, name from ama_os.staff where active and lower(split_part(trim(name), ' ', 1)) = ${String(c.first ?? "").trim().toLowerCase()}`;
        if (!who.length) return json({ ok: false, error: "Who?" });
        const first = String(who[0].name).trim().split(/\s+/)[0].toLowerCase();
        if (!c.on && who.some((w) => w.email === me.email) && (list.includes("access") || list.includes("admin"))) return json({ ok: false, error: "You can't take Staff access or Admin off yourself. Ask someone else with Staff access." });
        for (const w of who) {
          if (list.some((k) => k.startsWith("s."))) { // someone still on their hub role's default screens: write those down first, so this change keeps the rest
            const r = await sql`select coalesce(s.hub_role, '') as hr, array(select perm from ama_os.permissions p where p.email = s.email) as perms from ama_os.staff s where s.email = ${w.email}`;
            const cur = (r[0]?.perms ?? []) as string[];
            if (!cur.some((k) => k.startsWith("s."))) for (const k of effectivePerms(cur, String(r[0]?.hr ?? "")).filter((k) => k.startsWith("s.")))
              await sql`insert into ama_os.permissions (email, perm, set_by) values (${w.email}, ${k}, ${"role default"}) on conflict do nothing`;
          }
          if (c.on) await sql`insert into ama_os.permissions ${sql(list.map((k) => ({ email: w.email, perm: k, set_by: me.name })))} on conflict do nothing`;
          else await sql`delete from ama_os.permissions where email = ${w.email} and perm = any(${list})`;
        }
        if (c.on) await sql`update ama_os.staff set preview = true, updated_at = now() where email = any(${who.map((w) => String(w.email))})`; // a permission means they can sign in
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'permission', ${sql.json({ who: who[0].name, perm, on: !!c.on } as never)})`;
      }
      const ppl = await sql`select s.email, to_jsonb(s)->>'contact_email' as contact, s.name, s.role, s.hub_role, s.preview, s.active, s.need_passkey, s.skip_second_step, right(regexp_replace(coalesce(s.phone, ''), '[^0-9]', '', 'g'), 9) as m9, array(select perm from ama_os.permissions p where p.email = s.email order by perm) as perms
        from ama_os.staff s order by s.active desc, s.name`; // 11 Dec 2026: switched-off staff listed last, so they can be switched back on
      return json({ ok: true, perms: PERMS, editable: EDITABLE, me: me.email, list: ppl.map((p) => { const f = String(p.name).trim().split(/\s+/)[0].toLowerCase(), raw = (p.perms ?? []) as string[], perms = effectivePerms(raw, String(p.hub_role ?? ""));
        return { email: p.email, contact: String(p.contact ?? ""), m9: String(p.m9 ?? ""), name: p.name, first: f, role: p.role, hubRole: p.hub_role ?? "", signIn: !!p.preview, needPk: !!p.need_passkey || (['owner', 'full', 'admin'].includes(String(p.role)) && !p.skip_second_step), perms, editFree: editFree({ role: String(p.role ?? ""), perms }), roleDefault: perms.length !== raw.length, on: perms.includes("admin") || perms.includes("hub"), always: perms.includes("admin"), blocked: false, off: !p.active }; }) });
    }
    if (b.act === "campdep") { // 23 Dec 2026 (Mark): camp shifts into Deputy, one button per approved person and day
      const C = await import("../_shared/campdep.ts"), x = b as Record<string, unknown>;
      if (x.add) return json(await C.campDepAdd(me, x));
      return json({ ok: true, can: C.campDepCan(me), list: C.campDepList ? await C.campDepList() : {} });
    }
    if (b.act === "msgcat" || b.act === "msgset" || b.act === "msgsample") { // 22 Dec 2026 (Mark): every automatic text, email and staff alert in one place, each with its own switch
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Only Mark or Tate can open Messages." });
      const MC = await import("../_shared/msgcat.ts");
      if (b.act === "msgsample") return json(await (await import("../_shared/staffmailrun.ts")).staffSample(String((b as { key?: string }).key ?? ""), String(me.email ?? "")));
      if (b.act === "msgset") { const x = b as { key?: string; on?: boolean }; return json(await MC.msgSet(String(x.key ?? ""), !!x.on, String(me.name))); }
      const sw = await sql`select value from ama_os.settings where key = 'sending'`;
      return json({ ok: true, sending: String(sw[0]?.value ?? "off"), list: await MC.msgList() });
    }
    if (b.act === "autos") {
      const sw = await sql`select value, set_by, set_at from ama_os.settings where key = 'sending'`;
      const rows = await sql`select key, name, what, hub_trigger, owner, moved_at, moved_by from ama_os.automations order by owner desc, name`;
      // 11 Dec 2026: what AMA OS has sent, or would have sent while the hub still owns it (side by side with the hub's own sends)
      const sends = (can(me, "admin") || ["mark", "tate", "sarah"].includes(me.first)) ? await sql`select key, flow, record_id, kind, channel, to_who, subject, body, status, result, at from ama_os.flow_sends order by at desc limit 120`.catch(() => []) : [];
      // 11 Dec 2026 (Mark): who gets each staff alert, and the new reminder to sign (with its exact wording)
      const routes = await sql`select kind, flow, label, people, logger from ama_os.alert_routes order by flow, ord`.catch(() => []);
      const team = (await sql`select distinct split_part(lower(trim(name)), ' ', 1) as f from ama_os.staff where active order by 1`).map((r) => String(r.f)).filter((f) => f && f !== "bianca");
      const rm = await sql`select value from ama_os.settings where key = 'hold_remind'`;
      const HF = await import("../_shared/holdflow.ts");
      const ex = HF.details({ "Request ID": "H1234", "Account holder": "Jane Citizen", Students: "Sam", "Trains at": "Marrickville", Reason: "medical", "Freeze starts": "2027-01-04", "Freeze ends": "2027-02-15", Status: "approved - agreement sent" });
      return json({ ok: true, sending: sw[0]?.value ?? "off", list: rows, sends, routes, team, remind: { on: rm[0]?.value === "on", subject: HF.remindSubject(ex), text: HF.remindText(ex, "https://ama-os.train-ama.com/sign/?t=(their own link)") } });
    }
    if (b.act === "alertroute" || b.act === "holdremind") { // 11 Dec 2026: Mark or Tate set who gets an alert / switch the reminder to sign
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Only Mark or Tate can change this." });
      const x = b as { kind?: string; people?: string[]; logger?: boolean; on?: boolean };
      if (b.act === "holdremind") await sql`update ama_os.settings set value = ${x.on ? "on" : "off"}, set_by = ${me.name}, set_at = now() where key = 'hold_remind'`;
      else await sql`update ama_os.alert_routes set people = ${(x.people ?? []).map((p) => String(p).toLowerCase().trim()).filter(Boolean)}, logger = ${!!x.logger}, set_by = ${me.name}, set_at = now() where kind = ${String(x.kind ?? "")}`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${b.act}, ${sql.json(x as never)})`;
      return json({ ok: true });
    }
    if (b.act === "tabowner") { // 27 Dec 2026 (Tate): which side is the master of each hub tab, and moving one. Only tabs nothing in the hub still has to write.
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Only Mark or Tate can switch this." });
      const READY = ["BBC sign-ups"], t = String((b as { tab?: string }).tab ?? ""), to = String((b as { owner?: string }).owner ?? "");
      if (!t) return json({ ok: true, ready: [...READY, ...(await import("../_shared/feeds.ts")).FEEDS], check: (await sql`select data, at from ama_os.cache where key = 'feed_check'`)[0] ?? null, keep: (await sql`select data, at from ama_os.cache where key = 'keep_check'`)[0] ?? null, owned: await sql`select * from ama_os.tab_owner order by tab` });
      if (!["hub", "amaos"].includes(to)) return json({ ok: false, error: "Owner is hub or amaos." });
      const FE = await import("../_shared/feeds.ts");
      if (FE.FEEDS.includes(t)) { // a tab AMA OS makes itself: it moves only when it can be built in full, and is built straight away
        if (to === "amaos") { const c = (await FE.buildFeeds(t))[t]; if (!c?.ready) return json({ ok: false, error: "AMA OS can't make " + t + " yet: " + String(c?.why ?? "unknown") + "." });
          if (Number(c.now) > 50 && Number(c.next) < Number(c.now) * 0.9) return json({ ok: false, error: "AMA OS would have " + c.next + " rows where the hub has " + c.now + ". Not moved." }); }
        const mv = (await sql`select ama_os.tab_move(${t}, ${to}, ${me.name}) as r`)[0]?.r, built = to === "amaos" && mv === "ok" ? (await FE.buildFeeds(t))[t] : null;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'tab owner', ${sql.json({ tab: t, to, result: mv, built } as never)})`;
        return json({ ok: true, tab: t, result: mv, built });
      }
      if (to === "amaos" && !READY.includes(t)) return json({ ok: false, error: "The hub still writes to " + t + " itself, so it can't move yet." });
      if (to === "amaos" && !(((await hubCall(String(me.name), await phoneOf(me.email), { kind: "owns" })) as { flows?: string[] }).flows ?? []).includes("bbctab")) return json({ ok: false, error: "Update the hub first (docs/hub-change-2026-12-27.md): it can't copy this tab back yet." });
      const r = (await sql`select ama_os.tab_move(${t}, ${to}, ${me.name}) as r`)[0]?.r;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'tab owner', ${sql.json({ tab: t, to, result: r } as never)})`;
      return json({ ok: true, tab: t, result: r });
    }
    if (b.act === "flowowner") { // 11 Dec 2026 (Mark's OK): move a flow's texts and emails between the hub and AMA OS, both sides at the same moment
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Only Mark or Tate can switch this." });
      const flow = String((b as { flow?: string }).flow ?? ""), on = !!(b as { on?: boolean }).on, AUTO = (await import("../_shared/send.ts")).HUB_FLOWS;
      if (!AUTO[flow]) return json({ ok: false, error: "Unknown flow." });
      if (on && ["clock", "preshift", "latehu", "tkskip", "calsync", "gnsheet", "shiftend", "leavealerts", "promostaff", "payreport", "updsummary", "closedreply", "mailin", "efcbill", "ldgask", "efcuse", "shoptick", "tkphotos"].includes(flow)) { // 27 Dec 2026: these need new hub code to stand down. Ask the hub first, or both would send.
        const h = await hubCall(String(me.name), await phoneOf(me.email), { kind: "owns" }) as { flows?: string[] };
        if (!(h.flows ?? []).includes(flow)) return json({ ok: false, error: "The hub's code doesn't know how to stand down for this yet. Update the hub first (docs/hub-change-2026-12-27.md)." }); }
      if (flow === "referrals" && on) await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('ref_rewards_from', ${new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date())}, ${me.name}, now()) on conflict (key) do nothing`; // 12 Dec 2026: thank-you texts for referrals from the switch on
      const sw = await sql`select value from ama_os.settings where key = 'sending'`;
      if (on && sw[0]?.value !== "on") { // the master switch: only automations AMA OS owns can send, so check nothing else would start too
        const others = await sql`select key from ama_os.automations where owner = 'amaos' and key <> ${AUTO[flow]}`;
        if (others.length && !(b as { force?: boolean }).force) return json({ ok: false, error: "Turning sending on would also start: " + others.map((o) => o.key).join(", ") + "." });
        await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('sending', 'on', ${me.name}, now()) on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now()`;
      }
      // 12 Dec 2026: both sides in one step: the owner change, the hub's setting and the audit line are saved together or not at all
      // (11 Dec: the owner changed but the hub's setting was refused, so the hub kept sending holds and cancellations care texts).
      const flags = await sql.begin(async (tx) => {
        await tx`update ama_os.automations set owner = ${on ? "amaos" : "hub"}, moved_at = now(), moved_by = ${me.name} where key = ${AUTO[flow]}`;
        const keys = (await tx`select key from ama_os.automations where owner = 'amaos'`).map((o) => String(o.key));
        const fl = Object.fromEntries(Object.entries(AUTO).map(([f, k]) => [f, keys.includes(k) ? 1 : 0]));
        await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'AMAOS_OWNS', '', 'prop', ${tx.json(fl as never)}, ${me.name})`;
        await tx`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'flow owner', ${tx.json({ flow, on, flags: fl } as never)})`;
        return fl;
      });
      await askHubToCopy(me.name);
      return json({ ok: true, flow, owner: on ? "amaos" : "hub", flags });
    }
    if (b.act === "ghlmeta") { // 11 Dec 2026: Mark or Tate: GHL workflow and custom field names (no family data), for rebuilding the joining form in AMA OS
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Mark or Tate only." });
      const { ghl } = await import("../_shared/ghl.ts");
      const wf = await ghl("/workflows/", { locationId: "mJHWOMMUzCTf7U6UVESA" }).catch((e) => ({ error: String(e) }));
      const cf = await ghl("/locations/mJHWOMMUzCTf7U6UVESA/customFields").catch((e) => ({ error: String(e) }));
      const fm = await ghl("/forms/", { locationId: "mJHWOMMUzCTf7U6UVESA", limit: 50 }).catch((e) => ({ error: String(e) }));
      return json({ ok: true, workflows: ((wf as { workflows?: Record<string, unknown>[] }).workflows ?? wf), forms: ((fm as { forms?: Record<string, unknown>[] }).forms ?? fm),
        fields: (((cf as { customFields?: Record<string, unknown>[] }).customFields) ?? []).map((f) => ({ id: f.id, name: f.name, key: f.fieldKey, type: f.dataType, opts: f.picklistOptions ?? f.options ?? null })) });
    }
    if (b.act === "terms") { // 11 Dec 2026 (Mark): AMA T&Cs. Every manager and owner can read; Mark and Sarah can change and publish
      if (!(can(me, "mgmt") || String(me.role ?? "") === "owner")) return json({ ok: false, error: "AMA T&Cs is for managers and owners." });
      const T = await import("../_shared/terms.ts"), op = String((b as { op?: string }).op ?? "page");
      if (op === "page") return json(await T.termsPage({ first: me.first }));
      return json(await T.termsAct({ first: me.first, name: String(me.name) }, b as Record<string, unknown>));
    }
    if (b.act === "jointest") { // 11 Dec 2026 (Mark: "run a test for me"): a practice GHL contact for the AMA OS joining form. No mobile (so no texts);
      // email is Mark's own address with +jointest; the name starts with "Zz Test" so the hub's reports leave it out.
      if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Mark or Tate only." });
      const { key: K } = await import("../_shared/keys.ts"); const tok = await K("GHL_TOKEN");
      const g = async (path: string, method = "GET", body?: unknown) => { const r = await fetch("https://services.leadconnectorhq.com" + path, { method, headers: { Authorization: "Bearer " + tok, Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
        const j = await r.json().catch(() => ({})); return { status: r.status, j: j as Record<string, unknown> }; };
      const op = String((b as { op?: string }).op ?? "make");
      if (op === "make") {
        const up = await g("/contacts/upsert", "POST", { locationId: "mJHWOMMUzCTf7U6UVESA", firstName: "Zz Test", lastName: "Joining form", email: "mark.loughran+jointest@australianmartialarts.com.au", source: "AMA OS joining form test",
          customFields: [{ id: "LwJWZtNU9EL1Iqy9x8HI", field_value: "loc=Marrickville&w=35.00&u=0.00&m=" + encodeURIComponent("Zz Test Student:Little Dragons 1 Per Week") }, { id: "xM7ipPRLADGnUba0UWYP", field_value: "Marrickville" }, { id: "dnzz95LxLHj3ks8rt25I", field_value: "Zz Test Student - Little Dragons 1 Per Week" }] });
        return json({ ok: up.status < 300, status: up.status, cid: (up.j.contact as { id?: string })?.id ?? null });
      }
      const cid = String((b as { cid?: string }).cid ?? ""); if (!/^[A-Za-z0-9]{12,40}$/.test(cid)) return json({ ok: false, error: "cid" });
      const c = await g("/contacts/" + cid); const ct = (c.j.contact ?? {}) as Record<string, unknown>;
      if (!/^zz test/i.test(String(ct.firstName ?? ""))) return json({ ok: false, error: "Not the test contact" });
      if (op === "stop") { const r = await g(`/contacts/${cid}/workflow/6e7904a4-0f6d-4693-a77a-22f44ca994ef`, "DELETE"); return json({ ok: r.status < 300, status: r.status }); }
      const want = ["jg5s1JreuI7OlF4HtlLo", "nhpk5MQ99PhsoHnBaGd7", "8QGGhG1QgsH3ru76Xbfk", "UUs0AXBey0dweoqtL6bq", "E4BLwv05I7Pl5AFTwkZP", "Fz28lP3y9dThheEkipX5", "3DJvipeR6dkB4PIdxWpJ", "YEAAb3PHKgSscp0QTlxy"];
      const cfs = ((ct.customFields ?? []) as Record<string, unknown>[]).filter((x) => want.includes(String(x.id))).map((x) => ({ id: x.id, v: String(x.value ?? "").slice(0, 140) }));
      return json({ ok: true, name: ct.firstName + " " + ct.lastName, tags: ct.tags, fields: cfs });
    }
    if (b.act === "agreement") { // 11 Dec 2026: a signed agreement made by AMA OS's signing page (10-minute link)
      const jn = /^join:(\d{1,12})$/.exec(String((b as { path?: string }).path ?? "")); // 3 Jan 2027 (Tate): a signed joining form, for whoever may see family details
      if (jn) { if (!familyOk(me) || hubRole === "instructor") return json({ ok: false, error: "You can't open family documents." }, 403);
        const r = (await sql`select pdf_path from ama_os.joins where id = ${jn[1]} and coalesce(pdf_path, '') <> ''`)[0]; const url = r ? await (await import("../_shared/holdflow.ts")).pdfLink(String(r.pdf_path), "amaos-joins") : ""; return json(url ? { ok: true, url } : { ok: false, error: "Not found" }); }
      const p = String((b as { path?: string }).path ?? "").replace(/^amaos:/, ""); if (!/^[a-z]+\/[A-Za-z0-9-]+\.pdf$/.test(p)) return json({ ok: false, error: "Not found" });
      const HF = await import("../_shared/holdflow.ts"); const url = await HF.pdfLink(p); return json(url ? { ok: true, url } : { ok: false, error: "Not found" });
    }
    // 11 Dec 2026 (Mark: "have we not built this as a native part of the OS yet?"): the after-trial check save, shared by the Trials card
    // and the After-trial check screen. Attended and Rebooked are saved by AMA OS; a No-show still goes through the hub (it texts the family).
    const checkSaveNow = async (cb: { id?: string; attended?: string; rec?: string | null; notes?: string | null }) => {
        const c = cb;
        const id = String(c.id ?? ""), att = String(c.attended ?? ""), rec = c.rec == null ? null : String(c.rec), notes = c.notes == null || String(c.notes).trim() === "" ? null : String(c.notes).slice(0, 1000);
        if (!["Attended", "Absent", "Rebooked"].includes(att)) return json({ ok: false, error: "Choose Attended, Absent or Rebooked." });
        if (rec !== null && !["", "Yes", "No", "Later"].includes(rec)) return json({ ok: false, error: "Bad recommendation value." });
        const tl = await sql`select data from ama_os.cache where key = 'trials_live'`;
        const list = tl.length ? (tl[0].data as { trials: Row[] }).trials : [], tr = list.find((x) => String(x.id) === id);
        if (!tr || String(id).charAt(0) === "W") return json({ ok: false, error: "That trial isn't in the list any more. Refresh and try again." });
        const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(tr.t as number));
        const nat = NATIVE.trials ? await trialCheckSave({ name: String(me.name), first: me.first }, tr, date, att, rec, notes) : null; // 7 Dec 2026: saved by AMA OS (Absent still via the hub: it texts)
        const key = Deno.env.get("AMAOS_SYNC_KEY") ?? ""; if (!nat && !key) return json({ ok: false, error: "AMA OS can't reach the hub yet (no sync key)." });
        const r = nat ? null : await fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow",
          body: JSON.stringify({ kind: "amaoswrite", key, who: me.name, act: "checksave", id, loc: tr.loc, date, attended: att, rec, notes }) });
        if (nat?.ok) { const p = fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key, who: me.name, act: "outbox" }) }).then((x) => x.text()).catch(() => "");
          const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); else await p; }
        const out: { ok?: boolean; error?: string } = nat ?? await r!.json().catch(() => ({ ok: false, error: "The hub didn't answer properly (" + r!.status + ")." })) as { ok?: boolean; error?: string };
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${nat ? "trial check (native)" : "trial check"}, ${sql.json({ id, date, loc: tr.loc, attended: att, rec, ok: !!out.ok, error: out.error ?? null } as never)})`;
        if (!out.ok) return json({ ok: false, error: out.error || "The hub couldn't save it." });
        // Show it straight away: update the saved trial list and rebuild the home page.
        tr.att = att; if (rec !== null) tr.rec = rec;
        if (tr.status !== "Enrolled") tr.status = rec === "Yes" || (rec === null && tr.status === "Rec sent") ? "Rec sent" : att;
        await sql`update ama_os.cache set data = ${sql.json({ trials: list } as never)} where key = 'trials_live'`;
        await refresh("dash", "");
        return json({ ok: true, status: tr.status });
    };
    if (b.act === "hub") {
      // 27 Nov 2026: hub actions run AS this staff member through the hub (its permissions, texts and logs apply). Preview list only.
      // Screens that only read (approvals, My Day...) answer instantly from this person's last copy; the screen then asks again with fresh: true.
      const body = (b as { body?: Record<string, unknown> }).body ?? {}, kind = String(body.kind ?? ""), fresh = !!(b as { fresh?: boolean }).fresh;
      // 8 Dec 2026 (Tate): the page keeps these screens ready in the background. Each person's last answer is kept, and the background
      // refresh (warm: true) gets it if under 10 minutes old, so a list is built at most once every 10 minutes however many tabs are open.
      // Opening a screen still builds it fresh. Anything else (a change) clears that person's kept answers.
      if (WARM_KINDS.has(kind) && Object.keys(body).length === 1) {
        warmKey = "warm:" + me.first + ":" + kind;
        if ((b as { warm?: boolean }).warm) { const hit = await sql`select data from ama_os.cache where key = ${warmKey} and at > now() - interval '10 minutes'`; if (hit.length) { warmKey = ""; return json(hit[0].data); } }
        // 15 Dec 2026 (Mark: "it should be instant"): a first open with no copy on the device gets this person's last copy from today at once
        // (marked cachedAt); the page then asks again with fresh: true and redraws if anything changed
        else if (!fresh) { const hit = await sql`select data, at from ama_os.cache where key = ${warmKey} and at > now() - interval '12 hours' and (at at time zone 'Australia/Sydney')::date = (now() at time zone 'Australia/Sydney')::date`;
          if (hit.length) { warmKey = ""; return json({ ...(hit[0].data as Record<string, unknown>), cachedAt: new Date(hit[0].at as string).toISOString() }); } }
      } else if (kind && !HUB_LOOKUP_KINDS.has(kind) && !(READ_KINDS.has(kind) && (!body.act || ["list", "me", "mine", "cal", "queue", "get", "cfg", "day"].includes(String(body.act)))) && !(HUB_LOOKUP[kind] ?? []).includes(String(body.act)))
        await sql`delete from ama_os.cache where key like ${"warm:" + me.first + ":%"}`.catch(() => {}); // a change: this person's kept answers may be out of date
      // 1 Dec 2026 (Mark): single screens opened to more people before the rest of AMA OS (the hub still checks their permissions)
      // 8 Dec 2026: side-by-side check of a native list against the hub's own answer (ids and field names only, no family details).
      // 10 Dec 2026 (Mark): staff review pack. Every hub record that names the person, their Deputy shifts against the roster, and their AMA OS actions. Mark only.
      if (kind === "staffreview" && me.first === "mark") {
        const nm = String(body.name ?? "").trim(); if (nm.length < 3) return json({ ok: false, error: "Name needed." });
        const from = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from ?? "")) ? String(body.from) : "2026-01-01";
        const rx = "\\m" + nm.replace(/[^A-Za-z ]/g, "") + "\\M";
        const hub = await sql`select source, key, data from ama_os.mirror where data::text ~* ${rx} limit 6000`;
        const audit = await sql`select at, action, detail from ama_os.audit where actor ~* ${rx} and at >= ${from}::date order by at desc limit 3000`.catch(() => []);
        let deputy: unknown = null;
        try {
          const { depAll, dep } = await import("../_shared/deputy.ts");
          const E = (await dep("resource/Employee")) as Record<string, unknown>[];
          const emp = E.filter((e) => new RegExp("\\b" + nm + "\\b", "i").test(String(e.DisplayName ?? "")) && e.Active !== false);
          const ids = emp.map((e) => e.Id);
          if (ids.length) {
            const t0 = Math.floor(new Date(from + "T00:00:00+11:00").getTime() / 1000);
            const q = { s1: { field: "Employee", type: "in", data: ids }, s2: { field: "StartTime", type: "ge", data: t0 } };
            const [ts, ro, U0, C0] = await Promise.all([depAll("Timesheet", q), depAll("Roster", q), dep("resource/OperationalUnit"), dep("resource/Company")]) as Record<string, unknown>[][];
            const cos: Record<string, string> = {}; C0.forEach((c) => { cos[String(c.Id)] = String(c.CompanyName ?? "").replace(/^Australian Martial Arts Academy\s*/, ""); });
            const un: Record<string, string> = {}; U0.forEach((u) => { un[String(u.Id)] = (cos[String(u.Company)] || "") + " / " + String(u.OperationalUnitName ?? ""); });
            deputy = { emp: emp.map((e) => ({ id: e.Id, name: e.DisplayName })),
              ts: ts.filter((t) => !t.Discarded).map((t) => ({ id: t.Id, s: t.StartTime, e: t.EndTime, hrs: t.TotalTime, roster: t.Roster, unit: un[String(t.OperationalUnit)] ?? "", appr: !!t.TimeApproved, open: !!t.IsInProgress })),
              ro: ro.map((r) => ({ id: r.Id, s: r.StartTime, e: r.EndTime, hrs: r.TotalTime, ts: r.MatchedByTimesheet, unit: un[String(r.OperationalUnit)] ?? "", open: !!r.Open })) };
          }
        } catch (e) { deputy = { error: String(e).slice(0, 200) }; }
        return json({ ok: true, from, hub: hub.map((r) => ({ src: r.source, key: r.key, d: r.data })), audit, deputy });
      }
      if (kind === "mirrorpeek" && can(me, "diag")) { const r = await sql`select key, data from ama_os.mirror where source = ${String(body.source ?? "")} order by key limit 3`; const n = await sql`select count(*)::int as n from ama_os.mirror where source = ${String(body.source ?? "")}`; const last = await sql`select rows, note, at from ama_os.mirror_runs where source = ${String(body.source ?? "")} order by id desc limit 1`;
        return json({ ok: true, n: n[0].n, last: last[0] ?? null, keys: r.map((x) => x.key), cols: r[0] ? Object.keys(r[0].data as Record<string, unknown>) : [] }); } // 9 Dec 2026: column names only, no values
      if (kind === "ghlmedianames" && can(me, "diag")) { const c = await sql`select data from ama_os.cache where key = 'ghl_media'`; const fs = ((c[0]?.data as { files?: Record<string, unknown>[] })?.files ?? []);
        const fid = fs.filter((x) => x.type === "folder" && x.name === String(body.folder ?? "")).map((x) => String(x.id)); const inF = fs.filter((x) => fid.includes(String(x.parent)));
        const mimes: Record<string, number> = {}; inF.forEach((x) => { const m = String(x.mime || String(x.name).split(".").pop()); mimes[m] = (mimes[m] ?? 0) + 1; });
        return json({ ok: true, n: inF.length, mimes, names: inF.map((x) => String(x.name)).sort().slice(Number(body.from) || 0, (Number(body.from) || 0) + 300) }); }
      if (kind === "ghlmedia" && can(me, "diag")) return json({ ok: true, ...(await ghlMediaList()) }); // 9 Dec 2026: list the GHL media library (curriculum pages)
      if (kind === "ghlprobe" && can(me, "diag")) return json({ ok: true, rows: await ghlProbe() }); // 9 Dec 2026: what the AMA GHL connection can read about courses
      if (kind === "mirrorruns" && can(me, "diag")) return json({ ok: true, rows: await sql`select source, max(at) as at, count(*)::int as n from ama_os.mirror_runs where at > now() - interval '2 hours' group by source order by max(at) desc` }); // 9 Dec 2026: which hub tabs arrived lately
      if (kind === "hubusage" && can(me, "diag")) return json({ ok: true, rows: await sql`select action, count(*)::int as n, count(distinct actor)::int as people from ama_os.audit where at > now() - make_interval(days => ${Math.min(Number(body.days) || 3, 30)}) and action like 'hub %' group by action order by n desc limit 60` }); // 9 Dec 2026: which hub actions staff use most (what to move next)
      if (kind === "outboxcheck" && can(me, "diag")) return json({ ok: true, items: await sql`select id, tab, op, record_id, created_at, taken_at, done_at, left(result, 200) as result from ama_os.hub_outbox order by id desc limit ${Math.min(Number(body.n) || 20, 100)}` }); // 8 Dec 2026: what AMA OS has queued for the hub and how it went (no field values)
      if (kind === "efcwritecheck" && can(me, "diag")) return json({ ok: true, schools: await efcWriteCheck() }); // 8 Dec 2026: write keys reach the right EFC location (no values)
      if (kind === "secretnames" && can(me, "diag")) { // 8 Dec 2026: which project secrets exist, NAMES ONLY (values are never read out or returned)
        const names = Object.keys(Deno.env.toObject()).filter((k) => !/^(DENO_|SB_|PATH|HOME|HOSTNAME|LANG|TERM|PWD|SHLVL|_)/.test(k)).sort();
        const conns = (await sql`select name from ama_os.connections order by name`).map((r) => String(r.name));
        const { KEY_NAMES, source } = await import("../_shared/keys.ts");
        const sources = Object.fromEntries(await Promise.all(KEY_NAMES.map(async (k) => [k, await source(k)])));
        return json({ ok: true, secrets: names, connections: conns, sources });
      }
      if (kind === "replywhy" && can(me, "diag")) { // 8 Dec 2026: why an enquiry is or isn't on Replies to action (read-only)
        const cid = String(body.cid ?? ""), { chaseOpps, replyTrialCids } = await import("../_shared/ghl.ts");
        const lead = (await sql`select data, synced_at from ama_os.mirror where source = 'Lead sources' and data->>'Contact ID' = ${cid}`)[0];
        const runs = await sql`select max(at) as at from ama_os.mirror_runs where source = 'Lead sources'`.catch(() => [] as Record<string, unknown>[]);
        const enr = (await sql`select 1 from ama_os.mirror where source = 'Enrolments' and data->>'Contact ID' = ${cid}`).length > 0;
        const fu = (await sql`select 1 from ama_os.trial_followups where data->>'Contact ID' = ${cid}`.catch(() => [])).length > 0;
        const opp = (await chaseOpps().catch(() => [])).some((o) => o.cid === cid), tr = (await replyTrialCids().catch(() => new Set<string>())).has(cid);
        return json({ ok: true, lead: lead ? { ...(lead.data as Record<string, unknown>), synced: lead.synced_at } : null, lastSync: runs[0]?.at ?? null, enrolled: enr, followup: fu, chase: opp, trial: tr });
      }
      if (kind === "deputycheck" && can(me, "diag")) { // 8 Dec 2026: read-only Deputy check (counts only, no names)
        const { depQuery } = await import("../_shared/deputy.ts"), out: Record<string, unknown> = {};
        try { out.staff = (await depQuery("Employee", { s1: { field: "Active", type: "eq", data: true } })).length; } catch (e) { out.staffError = String((e as Error).message ?? e).slice(0, 160); }
        try { out.leavePending = (await depQuery("Leave", { s1: { field: "Status", type: "eq", data: 0 } })).length; } catch (e) { out.leaveError = String((e as Error).message ?? e).slice(0, 160); }
        try { out.areas = (await depQuery("OperationalUnit", { s1: { field: "Active", type: "eq", data: true } })).length; } catch (e) { out.areaError = String((e as Error).message ?? e).slice(0, 160); }
        return json({ ok: true, ...out });
      }
      if (kind === "voicekidtest" && (me.first === "mark" || me.first === "tate")) { // 21 Dec 2026: check Kate's member-class lookup (read only)
        const V = await import("../_shared/voicemember.ts"), kids = await V.kidsNamed(String(body.mobile ?? ""), String(body.name ?? ""));
        return json({ ok: true, kids: kids.map((k) => ({ first: k.first, school: k.school, groups: k.groups })), next: kids[0] ? (await V.nextClasses(kids[0], () => true))?.slice(0, 8) : null });
      }
      if (kind === "callerinfo" && (me.first === "mark" || me.first === "tate")) return json(await (await import("../_shared/callerinfo.ts")).callerStatus()); // 27 Dec 2026: the staff whisper's caller line, how far it has got
      if (kind === "phonebook" && (me.first === "mark" || me.first === "tate")) return json(await (await import("../_shared/phonebook.ts")).phonebookSetup()); // 27 Dec 2026: Sydenham desk phone's phonebook address
      if (kind === "voicekey" && (me.first === "mark" || me.first === "tate")) { // 16 Dec 2026: the AI receptionist (amaos-voice): its key and URLs, booking on/off, last calls
        if (typeof body.on === "boolean") await sql`insert into ama_os.settings (key, value, set_by) values ('voice_booking', ${body.on ? "on" : "off"}, ${me.name}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
        if (typeof body.change === "boolean") await sql`insert into ama_os.settings (key, value, set_by) values ('voice_change', ${body.change ? "on" : "off"}, ${me.name}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`; // moving and cancelling trials by phone
        const { voiceKey } = await import("../_shared/voicekey.ts"), k = await voiceKey(), base = (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-voice";
        const st = await sql`select value, set_by, set_at from ama_os.settings where key = 'voice_booking'`, calls = await sql`select at, act, input, result, booked from ama_os.voice_calls order by id desc limit ${Math.min(50, Number(body.n ?? 15))}`;
        return json({ ok: true, key: k, header: "x-ama-key", urls: { classes: base + "?act=classes", times: base + "?act=times", book: base + "?act=book", mytrial: base + "?act=mytrial", callback: base + "?act=callback" }, booking: st[0]?.value ?? "off", change: (await sql`select value from ama_os.settings where key = 'voice_change'`)[0]?.value ?? "off", setBy: st[0]?.set_by ?? "", calls });
      }
      if ((kind === "voicemissed" || kind === "voicemissedcall") && (me.first === "mark" || me.first === "tate")) { // 17 Dec 2026: AI calls about missed trials (off until Mark's OK)
        const { missedList, missedCall } = await import("../_shared/voicemissed.ts"); if (kind === "voicemissedcall") return json(await missedCall(me.name, String(body.id ?? "")));
        for (const [k, v] of [["voice_missed_calls", body.calls], ["voice_rebook", body.rebook]] as [string, unknown][]) if (typeof v === "boolean") await sql`insert into ama_os.settings (key, value, set_by) values (${k}, ${v ? "on" : "off"}, ${me.name}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
        return json(await missedList()); }
      if (kind === "callnow") { // 18 Dec 2026: everyone, like My Day (Mark's OK, via Tate) // 18 Dec 2026 (Tate): missed calls to return now, on Home (Mark and Tate first)
        const [{ callNow }, { callbacksOpen }] = await Promise.all([import("../_shared/voicemissedcall.ts"), import("../_shared/myday.ts")]); return json(await callNow(await callbacksOpen(), me.name, body.done)); }
      if (kind === "voicegapskip" && (me.first === "mark" || me.first === "tate")) { const { skipSave } = await import("../_shared/voiceanswers.ts"); return json(await skipSave(me as never, body)); } // 27 Dec 2026 (Tate): not needed / put back
      if (kind === "voiceanswers" && (me.first === "mark" || me.first === "tate")) { const { answersEdit } = await import("../_shared/voiceanswers.ts"); return json(await answersEdit(me as never, body)); } // 21 Dec 2026 (Tate)
      if (kind === "voicecbtext" && (me.first === "mark" || me.first === "tate")) { const { cbTextCfg } = await import("../_shared/voicecbtext.ts"); return json(await cbTextCfg(me.name, body.on)); } // 21 Dec 2026 (Tate)
      if (kind === "voicelinks" && (me.first === "mark" || me.first === "tate")) { const { linkCfg } = await import("../_shared/voiceevents.ts"); return json(await linkCfg(me.name, body.on, body.days)); } // 17 Dec 2026: booking link texts, on or off
      if (kind === "voiceoffers" && (me.first === "mark" || me.first === "tate")) { const { offersEdit } = await import("../_shared/voiceoffers.ts"); return json(await offersEdit(me.name, body)); } // 17 Dec 2026: offers the AI receptionist may mention
      if (kind === "voiceweek" && (me.first === "mark" || me.first === "tate")) { const { voiceWeek } = await import("../_shared/voiceweek.ts"); return json(await voiceWeek(body.week, body.tests === true)); } // 20 Dec 2026 (Tate): the weekly call report
      if (kind === "callstaff" && (me.first === "mark" || me.first === "tate")) { const { callStaff } = await import("../_shared/callstaff.ts"); return json(await callStaff(Number(body.days) || 30, body.tests === true)); } // 21 Dec 2026: Staff calls dashboard
      if (kind === "phoneremind") { const { phoneRemind } = await import("../_shared/phonedesk.ts"); return json(await phoneRemind({ name: String(me.name), email: String(me.email ?? "").toLowerCase() })); } // 22 Dec 2026 (Tate): Home reminder to sign in on a desk phone
      if (kind === "phonedesk" && (me.first === "mark" || me.first === "tate")) { const { phoneDesks } = await import("../_shared/phonedesk.ts"); return json(await phoneDesks({ name: String(me.name), role: String(me.role ?? "") }, { make: body.make, out: body.out, user: body.user, label: body.label, staff: body.staff, keyNo: body.keyNo, keyKind: body.keyKind, extras: body.extras })); } // 22 Dec 2026 (Tate): desk phone sign-in
      if (kind === "katecost" && (me.first === "mark" || me.first === "tate")) { const K = await import("../_shared/katecost.ts"); // 22 Dec 2026: what Kate costs
        if (body.perMin != null) { const r = await K.kateRateSet({ name: String(me.name) }, body.perMin); if (!r.ok) return json(r); }
        return json(await K.kateCost(Number(body.days) || 30, body.tests === true)); }
      if (kind === "voicesummary" && (me.first === "mark" || me.first === "tate")) { const { voiceSummary } = await import("../_shared/voicesummary.ts"); return json(await voiceSummary(body.day, body.tests === true)); } // 17 Dec 2026: the AI receptionist's day
      if (kind === "ping") return json({ ok: true, isolate: ISOLATE, up: Math.round((Date.now() - ISOLATE_AT) / 1000), bg: BG_RUNNING });
      if (kind === "seccheck" && can(me, "diag")) { // 8 Dec 2026: the read-only security check (same queries as security-check.yml): names and permission flags only
        const q = async (f: () => Promise<unknown>) => { try { return await f(); } catch (e) { return { error: String((e as Error).message ?? e).slice(0, 160) }; } };
        const tables = await q(() => sql`select n.nspname sch, c.relname tbl, c.relrowsecurity rls, (select count(*)::int from pg_policies p where p.schemaname = n.nspname and p.tablename = c.relname) policies,
            concat_ws(',', case when has_table_privilege('anon', c.oid, 'select') then 'S' end, case when has_table_privilege('anon', c.oid, 'insert') then 'I' end, case when has_table_privilege('anon', c.oid, 'update') then 'U' end, case when has_table_privilege('anon', c.oid, 'delete') then 'D' end) anon,
            concat_ws(',', case when has_table_privilege('authenticated', c.oid, 'select') then 'S' end, case when has_table_privilege('authenticated', c.oid, 'insert') then 'I' end, case when has_table_privilege('authenticated', c.oid, 'update') then 'U' end, case when has_table_privilege('authenticated', c.oid, 'delete') then 'D' end) signed_in
          from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p','v','m') and n.nspname in ('public','ama_os') order by 1, 2`);
        const policies = await q(() => sql`select tablename, policyname, cmd, roles::text, left(coalesce(qual,''),120) using_rule from pg_policies where schemaname = 'public' order by 1, 2`);
        const funcs = await q(() => sql`select p.proname, p.prosecdef security_definer, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') signed_in from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','ama_os') order by 1`);
        const buckets = await q(() => sql`select id, public from storage.buckets order by 1`);
        const schemas = await q(() => sql`select nspname, has_schema_privilege('anon', oid, 'usage') anon, has_schema_privilege('authenticated', oid, 'usage') signed_in from pg_namespace where nspname in ('public','ama_os','graphql_public','storage')`);
        return json({ ok: true, tables, policies, funcs, buckets, schemas });
      }
      if (kind === "dbactivity" && can(me, "diag")) { // 8 Dec 2026: what the database is busy with (no family data: query text cut to its first words)
        const rows = await sql`select pid, usename, state, wait_event_type, wait_event, extract(epoch from now() - query_start)::int as secs, extract(epoch from now() - xact_start)::int as xact, left(regexp_replace(query, '\s+', ' ', 'g'), 90) as q from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() order by query_start nulls last`;
        const locks = await sql`select l.pid, l.mode, l.granted, c.relname from pg_locks l left join pg_class c on c.oid = l.relation where not l.granted or c.relname in ('cache','mirror','hub_outbox')`.catch(() => []);
        const beat = await sql`select data, at from ama_os.cache where key = 'timer_beat'`;
        return json({ ok: true, rows, locks, beat: beat[0] ?? null, isolate: ISOLATE, up: Math.round((Date.now() - ISOLATE_AT) / 1000) });
      }
      if (kind === "chasetime" && can(me, "diag")) { // 8 Dec 2026: time each step of Close the sale
        const t: Record<string, number> = {}, T = Date.now(), { chaseOpps } = await import("../_shared/ghl.ts");
        const step = async (n: string, f: () => Promise<unknown>) => { const a = Date.now(); try { const r = await f(); t[n] = Date.now() - a; return r; } catch (e) { t[n] = -(Date.now() - a); t[n + "_err"] = String(e).slice(0, 80) as never; return null; } };
        const o = await step("opps", () => chaseOpps()) as unknown[] | null;
        const sz = await step("tabs", () => Promise.all([sql`select source, count(*)::int as n, sum(pg_column_size(data))::bigint as bytes, max(synced_at) as at from ama_os.mirror where source in ('Sales chase', 'Recommendations', 'Chase extras', 'Enrolments') group by source`, sql`select tab, count(*)::int as n from ama_os.hub_outbox where done_at is null group by tab`]));
        t.sizes = sz as never;
        await step("cachewrite", () => sql`insert into ama_os.cache (key, data, at) values ('zz_probe', ${sql.json({ a: 1 } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`);
        const tm: Record<string, number> = {}; const ac = new AbortController();
        await Promise.race([step("chaselist", () => chaseList({ name: String(me.name), first: me.first }, (x) => hubCallAct(String(me.name), x), tm)), new Promise((ok) => setTimeout(ok, 100000))]);
        t.inner = tm as never;
        return json({ ok: true, t, opps: o?.length ?? null, total: Date.now() - T });
      }
      if (kind === "nativecheck" && can(me, "diag")) {
        const k = String(body.list ?? ""), who = { name: String(me.name), first: me.first, perms: me.perms }, tm: Record<string, number> = {};
        const hubItems = async () => ((await hubCall(me.name, String(me.login ?? ""), { kind: "approvals" })).items ?? []) as Record<string, unknown>[];
        if (k === "reports4") { // 12 Dec 2026: EFC live, EFC checks, media opt-outs and retention, AMA OS vs the hub
          const R = await import("../_shared/reports.ts"), hc = (b: Record<string, unknown>) => hubCall(me.name, String(me.login ?? ""), b) as Promise<Record<string, unknown>>;
          const [a1, a2, a3, a4, a5, h1, h2, h3, h4, h5] = await Promise.all([R.efcLiveNative(), R.efcChecksNative(me.first), R.mediaoptNative(), R.retentionNative(), R.failPayNative(me.first), hc({ kind: "efclive" }), hc({ kind: "efcchecks" }), hc({ kind: "mediaopt" }), hc({ kind: "retention" }), hc({ kind: "failpay" })]);
          const cmp = (o: Record<string, unknown>, h: Record<string, unknown>) => { const x = { ...o }, y = { ...h }; delete x.native; delete y.cachedAt; const ks = [...new Set([...Object.keys(x), ...Object.keys(y)])]; const d: Record<string, unknown> = {}; ks.forEach((k2) => { if (JSON.stringify(x[k2]) !== JSON.stringify(y[k2])) d[k2] = { os: JSON.stringify(x[k2] ?? null).slice(0, 300), hub: JSON.stringify(y[k2] ?? null).slice(0, 300) }; }); return Object.keys(d).length ? d : "same"; };
          return json({ ok: true, efclive: cmp(a1, h1), efcchecks: cmp(a2, h2), mediaopt: cmp(a3, h3), retention: cmp(a4, h4), failpay: cmp(a5, h5) });
        }
        if (k === "staffsms") { // 12 Dec 2026: the texts a staff member got today on their GHL conversation (to check AMA OS's version of a hub text)
          const { ghl } = await import("../_shared/ghl.ts"), { contactByPhone, staffMobile } = await import("../_shared/send.ts"), out: Record<string, unknown> = {};
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(body.day ? String(body.day) + "T12:00:00+11:00" : Date.now()));
          for (const n of (Array.isArray(body.names) ? body.names : []).map(String).slice(0, 8)) {
            const cid = await contactByPhone(await staffMobile(n)); if (!cid) { out[n] = "no GHL contact"; continue; }
            const conv = await ghl("/conversations/search?locationId=mJHWOMMUzCTf7U6UVESA&contactId=" + cid), c0 = ((conv.conversations as Record<string, unknown>[]) || [])[0];
            if (!c0) { out[n] = "no conversation"; continue; }
            const j = await ghl("/conversations/" + String(c0.id) + "/messages?limit=40"), mm = j.messages as Record<string, unknown> | Record<string, unknown>[];
            const list = ((mm as Record<string, unknown>)?.messages as Record<string, unknown>[]) || (Array.isArray(mm) ? mm : []);
            out[n] = list.filter((x) => x.direction !== "inbound" && new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(String(x.dateAdded))) === today && (!body.has || String(x.body ?? "").includes(String(body.has))))
              .map((x) => ({ at: new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(String(x.dateAdded))), body: String(x.body ?? "") }));
          }
          return json({ ok: true, out });
        }
        if (k === "dupsms") { // 12 Dec 2026: did a family get the same text twice today? (outbound texts today on their GHL conversation, by request ID)
          const { ghl } = await import("../_shared/ghl.ts"), { contactByPhone } = await import("../_shared/send.ts"), H = await import("../_shared/holds.ts");
          const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()), out: Record<string, unknown> = {};
          for (const id of (Array.isArray(body.ids) ? body.ids : []).map(String).slice(0, 12)) {
            const all = id.startsWith("H") ? await H.rows() : await H.rows("cancellations", "Cancellations"), v = all.find((r) => String(r["Request ID"]) === id);
            if (!v) { out[id] = "not found"; continue; }
            const cid = await contactByPhone(v["Mobile"]); if (!cid) { out[id] = "no GHL contact"; continue; }
            const conv = await ghl("/conversations/search?locationId=mJHWOMMUzCTf7U6UVESA&contactId=" + cid), c0 = ((conv.conversations as Record<string, unknown>[]) || [])[0];
            if (!c0) { out[id] = "no conversation"; continue; }
            const j = await ghl("/conversations/" + String(c0.id) + "/messages?limit=30"), mm = j.messages as Record<string, unknown> | Record<string, unknown>[];
            const list = ((mm as Record<string, unknown>)?.messages as Record<string, unknown>[]) || (Array.isArray(mm) ? mm : []);
            const todays = list.filter((x) => x.direction !== "inbound" && new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(String(x.dateAdded))) === today)
              .map((x) => ({ at: new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(String(x.dateAdded))), type: String(x.messageType || x.type || ""), start: String(x.body || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 60) }));
            const seen: Record<string, number> = {}; todays.forEach((x) => { seen[x.start] = (seen[x.start] || 0) + 1; });
            out[id] = { sentToday: todays, twice: Object.entries(seen).filter(([, n]) => n > 1).map(([t]) => t) };
          }
          return json({ ok: true, out });
        }
        if (k === "roster" && body.units) { const C = await import("../_shared/clockin.ts"); return json({ ok: true, on: await C.rosteredUnitsAt(String(body.school ?? "Marrickville"), String(body.date), body.hm ? String(body.hm) : undefined) }); }
        if (k === "roster") { const C = await import("../_shared/clockin.ts"); return json({ ok: true, app: await C.clockApp(), on: await C.rosteredAt(String(body.school ?? "Marrickville"), String(body.date ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date())), body.hm ? String(body.hm) : undefined, body.app === "matside" || body.app === "deputy" ? body.app : undefined) }); } // 12 Dec 2026: who the live roster has on
        if (k === "pins") { const P = await import("../_shared/pinstore.ts"); return json(await P.pinCoverage()); } // 12 Dec 2026: who AMA OS holds a PIN copy for (names only)
        if (k === "ytd") { // 12 Dec 2026: year to date, AMA OS vs the hub
          const R = await import("../_shared/reports.ts"), [os, hub] = await Promise.all([R.ytdNative(), hubCall(me.name, String(me.login ?? ""), { kind: "ytd" })]) as [Record<string, unknown>, Record<string, unknown>];
          return json({ ok: true, same: JSON.stringify(os.schools) === JSON.stringify(hub.schools), label: [os.label, hub.label], os: os.schools, hub: hub.schools });
        }
        if (k === "mgmtextra") { // 12 Dec 2026: Money waiting right now and requests, AMA OS vs the hub (hub asked fresh)
          const X = await import("../_shared/mgmtextra.ts"), [os, hub] = await Promise.all([X.mgmtExtraNative(), hubCall(me.name, String(me.login ?? ""), { kind: "mgmtextra", fresh: true })]) as [Record<string, any>, Record<string, any>];
          const out: Record<string, unknown> = {}; for (const n of ["close", "absent", "newmem", "holds", "req", "team"]) out[n] = JSON.stringify(os[n]) === JSON.stringify(hub[n]) ? "same" : { os: os[n], hub: hub[n] };
          return json({ ok: true, ...out, errs: { close: os.closeErr, absent: os.absentErr, newmem: os.newmemErr, holds: os.holdsErr } });
        }
        if (k === "mgmtpeople") { // 10 Dec 2026: the management names lists, AMA OS vs the hub, same period
          const q = { kind: "mgmtpeople", period: body.period, week: body.week, month: body.month };
          const [os, hub] = await Promise.all([mgmtPeople({ name: String(me.name) }, q), hubCall(me.name, String(me.login ?? ""), q)]);
          if (!os) return json({ ok: true, note: "Period starts before 26 Oct: hub only." });
          const cmp = (n: string) => { const A = (os as unknown as Record<string, { cols: string[]; rows: string[][] }>)[n] ?? { cols: [], rows: [] }, B = (hub as unknown as Record<string, { cols: string[]; rows: string[][] }>)[n] ?? { cols: [], rows: [] };
            const ra = A.rows.map((r) => JSON.stringify(r)), rb = B.rows.map((r) => JSON.stringify(r)), first = ra.findIndex((v, i) => v !== rb[i]);
            return { cols: JSON.stringify(A.cols) === JSON.stringify(B.cols) ? "same" : { os: A.cols, hub: B.cols }, rows: [ra.length, rb.length], firstDiff: first < 0 ? null : { i: first, os: A.rows[first], hub: B.rows[first] } }; };
          return json({ ok: true, label: [(os as unknown as Row).label, (hub as unknown as Row).label], enrolled: cmp("enrolled"), holds: cmp("holds"), cancellations: cmp("cancellations"), raw: body.raw ? { os, hub } : undefined });
        }
        if (k === "peek") { const rows = await tab(String(body.src ?? ""), "_row"); return json({ ok: true, n: rows.length, rows: rows.slice(Number(body.from ?? 0), Number(body.from ?? 0) + Number(body.n ?? 5)) }); } // 11 Dec 2026: a look at AMA OS's copy of a hub tab
        if (k === "tmhub") { // 12 Dec 2026: does the hub send the trial family texts? Its GHL notes on bookings made in the last N days
          const G = await import("../_shared/ghl.ts"), evs = (await G.trialEventsRecent()).filter((x) => x.e.dateAdded && Date.now() - new Date(x.e.dateAdded).getTime() < Number(body.days ?? 3) * 864e5).slice(0, 12), out: unknown[] = [];
          for (const { loc, e } of evs) { const n = await G.ghl("/contacts/" + e.contactId + "/notes").catch(() => ({ notes: [] }));
            out.push({ loc, id: e.id, added: e.dateAdded, start: e.startTime, notes: ((n.notes ?? []) as Record<string, unknown>[]).map((x) => String(x.body ?? "")).filter((t) => /trial (booked messages|2-hour|reminder text)/i.test(t)).map((t) => t.slice(0, 260)) }); }
          return json({ ok: true, out });
        }
        if (k === "tctick") { const TP = await import("../_shared/tcplan.ts"); const t0 = Date.now(); try { return json({ ok: true, done: await TP.tcTick(), ms: Date.now() - t0 }); } catch (e) { return json({ ok: false, error: String((e as Error)?.stack ?? e).slice(0, 600) }); } } // 12 Dec 2026: run the after-trial reminder tick now (sends only if AMA OS owns it)
        if (k === "bbcgen") { // 15 Dec 2026 (Mark): write the Black Belt Club and Masters Club courses (background, a few pieces per call)
          if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Mark or Tate only." });
          const BB = await import("../_shared/bbcgen.ts"), op = String(body.op ?? "status");
          if (op === "run") return json(await BB.bbcRun(Number(body.n ?? 6), body.only ? String(body.only) : undefined));
          if (op === "reset") return json(await BB.bbcReset(String(body.only ?? "")));
          if (op === "rewrite") return json(await BB.bbcRewrite()); // 16 Dec 2026: a full rewrite only when Mark or Tate OK it
          if (op === "layout") return json(await BB.bbcLayoutRun(Number(body.n ?? 6)));
          if (op === "items") return json({ ok: true, items: BB.bbcItems().map((x) => x.key) });
          return json(await BB.bbcStatus());
        }
        if (k === "bjjgen") { // 14 Dec 2026 (Mark): write the BJJ Kids and BJJ Adults courses (background, a few pieces per call)
          if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Mark or Tate only." });
          const BG = await import("../_shared/bjjgen.ts"), op = String(body.op ?? "status");
          if (op === "run") return json(await BG.bjjRun(Number(body.n ?? 6), body.only ? String(body.only) : undefined));
          if (op === "reset") return json(await BG.bjjReset(String(body.only ?? "")));
          if (op === "layout") return json(await BG.bjjLayoutRun(Number(body.n ?? 6)));
          if (op === "items") return json({ ok: true, items: BG.bjjItems().map((x) => x.key) });
          return json(await BG.bjjStatus());
        }
        if (k === "mainschool") { // 13 Dec 2026 (Mark): each family's main school from EFC sign-ins (last N days), for school-by-school emails
          const E = await import("../_shared/efc.ts"), CD = await import("../_shared/checkday.ts"), days = Math.min(Number(body.days ?? 28), 42), S = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
          const ymdOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)), jobs: [string, string][] = [];
          for (const sc of S) for (let i = 1; i <= days; i++) jobs.push([sc, ymdOf(Date.now() - i * 864e5)]);
          const att: Record<string, Record<string, number>> = {}; let calls = 0, bad = 0; // member id -> school -> check-ins
          const locs: Record<string, string> = {}; for (const sc of S) locs[sc] = await E.efcLoc(sc);
          for (let i = 0; i < jobs.length; i += 12) await Promise.all(jobs.slice(i, i + 12).map(async ([sc, d]) => {
            const r = await E.efcGet(sc, "/version/1/locations/" + locs[sc] + "/calendar/sessions/" + d + "/bookings"); calls++; if (r.code !== 200) { bad++; return; }
            for (const x of (Array.isArray(r.body) ? r.body as Record<string, unknown>[] : [])) { if (x.status === "cancelled") continue; const mid = String((x.member as Record<string, unknown>)?.id ?? "");
              if (!mid || !(x.attended || (x.checkIn as Record<string, unknown>)?.status === "present")) continue; (att[mid] = att[mid] || {})[sc] = (att[mid][sc] || 0) + 1; } }));
          const fam: Record<string, { parent: string; email: string; mobile: string; students: string[]; by: Record<string, number>; home: string }> = {};
          for (const m of await CD.members()) {
            const mob = String(m["Mobile"] ?? "").replace(/\D/g, "").slice(-9), em = String(m["Email"] ?? "").trim().toLowerCase(), key = mob || em; if (!key) continue;
            const f = fam[key] = fam[key] || { parent: String(m["Parent"] || m["Student"] || ""), email: em, mobile: mob ? "0" + mob : "", students: [], by: {}, home: String(m.school) };
            const st = String(m["Student"] ?? ""); if (st && !f.students.includes(st)) f.students.push(st);
            for (const [sc, n] of Object.entries(att[String(m["Member ID"])] ?? {})) f.by[sc] = (f.by[sc] || 0) + n;
          }
          const rows = Object.values(fam).map((f) => { const best = Object.entries(f.by).sort((a, b) => b[1] - a[1])[0]; return { ...f, main: best ? best[0] : f.home, from: best ? "sign-ins" : "home school" }; });
          const counts: Record<string, { signins: number; home: number }> = {}; for (const r of rows) { const c = counts[r.main] = counts[r.main] || { signins: 0, home: 0 }; if (r.from === "sign-ins") c.signins++; else c.home++; }
          if (body.save) await sql`insert into ama_os.cache (key, data, at) values ('xmas26_families', ${sql.json({ rows, done: {} } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
          return json({ ok: true, days, calls, bad, families: rows.length, counts, rows: body.rows ? rows : undefined });
        }
        if (k === "xmas26tag") { // 13 Dec 2026 (Mark: "tag in ghl"): tag each family's GHL contact "xmas26 <main school>", a batch per call
          if (!["mark", "tate"].includes(me.first)) return json({ ok: false, error: "Mark or Tate only." });
          const c0 = await sql`select data from ama_os.cache where key = 'xmas26_families'`; if (!c0.length) return json({ ok: false, error: "Run mainschool with save first." });
          const D = c0[0].data as { rows: { parent: string; email: string; mobile: string; main: string }[]; done: Record<string, string> };
          const SD = await import("../_shared/send.ts"), G = await import("../_shared/ghl.ts"), t0 = Date.now(), keyOf = (r: { mobile: string; email: string }) => r.mobile || r.email;
          if (body.retry) for (const k2 of Object.keys(D.done)) if (!/^tagged/.test(D.done[k2])) delete D.done[k2]; // try the misses again
          const todo = D.rows.filter((r) => !D.done[keyOf(r)]).slice(0, Number(body.n ?? 120));
          for (let i = 0; i < todo.length && Date.now() - t0 < 100000; i += 5) await Promise.all(todo.slice(i, i + 5).map(async (r) => {
            let cid = r.mobile ? await SD.contactByPhone("+61" + r.mobile.replace(/^0/, "")).catch(() => "") : "";
            if (!cid && r.email) { const q = await G.ghl("/contacts/", { locationId: "mJHWOMMUzCTf7U6UVESA", query: r.email, limit: 5 }).catch(() => ({ contacts: [] })); cid = String(((q.contacts ?? []) as Record<string, unknown>[]).find((x) => String(x.email ?? "").toLowerCase() === r.email)?.id ?? ""); }
            if (!cid && r.email) { const q = await G.ghl("/contacts/search/duplicate", { locationId: "mJHWOMMUzCTf7U6UVESA", email: r.email }).catch(() => ({})); cid = String(((q as Record<string, unknown>).contact as Record<string, unknown> | undefined)?.id ?? ""); } // 13 Dec 2026: exact email match
            if (!cid && r.mobile) { const q = await G.ghl("/contacts/search/duplicate", { locationId: "mJHWOMMUzCTf7U6UVESA", number: "+61" + r.mobile.replace(/^0/, "") }).catch(() => ({})); cid = String(((q as Record<string, unknown>).contact as Record<string, unknown> | undefined)?.id ?? ""); }
            if (!cid) { D.done[keyOf(r)] = "no contact"; return; }
            const t = await SD.ghlPost("/contacts/" + cid + "/tags", { tags: ["xmas26 " + r.main.toLowerCase()] });
            D.done[keyOf(r)] = t.ok ? "tagged " + cid : "failed " + t.status;
          }));
          await sql`update ama_os.cache set data = ${sql.json(D as never)}, at = now() where key = 'xmas26_families'`;
          const vals = Object.values(D.done), left = D.rows.filter((r) => !D.done[keyOf(r)]).length;
          const by: Record<string, number> = {}; for (const r of D.rows) if (/^tagged/.test(D.done[keyOf(r)] ?? "")) by[r.main] = (by[r.main] || 0) + 1;
          return json({ ok: true, left, tagged: vals.filter((v) => /^tagged/.test(v)).length, none: vals.filter((v) => v === "no contact").length, failed: vals.filter((v) => /^failed/.test(v)).length, by,
            noContact: body.list ? D.rows.filter((r) => D.done[keyOf(r)] === "no contact").map((r) => r.parent + " (" + r.main + ")") : undefined });
        }
        if (k === "trialmsg") { const TM = await import("../_shared/trialmsg.ts"); return json({ ok: true, noted: await TM.tmNoted(Number(body.n ?? 40)) }); } // 12 Dec 2026: trial family texts AMA OS would send (shadow)
        if (k === "triallist") { // 12 Dec 2026: today's trial list texts as AMA OS works them out (live roster), and what it has noted
          const TL = await import("../_shared/triallist.ts"), sh = await sql`select data from ama_os.cache where key = 'triallist_shadow'`;
          return json({ ok: true, one: body.loc ? await TL.buildSend(String(body.loc), String(body.slot ?? "15:00"), body.at ? Number(body.at) : undefined) : null, today: body.loc ? null : await TL.tlPlan(body.at ? Number(body.at) : undefined), noted: sh[0]?.data ?? [] });
        }
        if (k === "tcplan") { // 11 Dec 2026: today's after-trial check reminders as AMA OS works them out (shadow), and what it has noted
          const TP = await import("../_shared/tcplan.ts"), sh = await sql`select data from ama_os.cache where key = 'tcplan_shadow'`;
          return json({ ok: true, today: await TP.tcPlan(body.at ? Number(body.at) : undefined), noted: sh[0]?.data ?? [] });
        }
        if (k === "enqalert") { // 11 Dec 2026: enquiry alerts AMA OS would send now (shadow), next to what the hub sent (push_log)
          const EA = await import("../_shared/enqalert.ts"), run = await EA.enqAlertTick(true);
          const shadow = await sql`select data from ama_os.cache where key = 'enqalert_shadow'`, sent = await sql`select * from ama_os.push_log where title like 'New enquiry%' or title like 'Enquiry still%' order by 1 desc limit 10`.catch(() => []);
          return json({ ok: true, run, shadow: shadow[0]?.data ?? [], hubSent: sent, onShift: await EA.onShift() });
        }
        if (k === "mgmt") { // 11 Dec 2026: the management dashboard's numbers, AMA OS vs the hub (fresh), period by period
          const M = await import("../_shared/mgmtbuild.ts"), T0 = Date.now();
          const [os, hub] = await Promise.all([M.mgmtNative(body.week ? String(body.week) : undefined).then((x) => { tm.os = Date.now() - T0; return x; }), hubCall(me.name, String(me.login ?? ""), { kind: "mgmt", fresh: true }).then((x) => { tm.hub = Date.now() - T0; return x; })]);
          if (body.raw) return json({ ok: true, tm, os, hub });
          const H = hub as Record<string, any>, O = os as Record<string, any>, diffs: Record<string, unknown> = {};
          const flat = (x: unknown, pre: string, out: Record<string, unknown>) => { if (x && typeof x === "object") Object.entries(x as Record<string, unknown>).forEach(([k2, v]) => flat(v, pre ? pre + "." + k2 : k2, out)); else out[pre] = x; return out; };
          const cmp = (name: string, a: unknown, b: unknown) => { const fa = flat(a, "", {}), fb = flat(b, "", {}); const ks = new Set([...Object.keys(fa), ...Object.keys(fb)]); const d: Record<string, unknown> = {}; let same = 0;
            ks.forEach((k2) => { if (JSON.stringify(fa[k2]) === JSON.stringify(fb[k2])) same++; else d[k2] = [fa[k2], fb[k2]]; }); /* those three still come from the hub */ diffs[name] = { same, diff: Object.keys(d).length, first: Object.fromEntries(Object.entries(d).slice(0, Number(body.n ?? 25))) }; };
          ["7", "30", "90"].forEach((n) => { cmp("periods." + n, O.periods?.[n], H.periods?.[n]); cmp("prev." + n, O.prev?.[n], H.prev?.[n]); });
          cmp("lastWeek", O.lastWeek, H.lastWeek); cmp("trend", O.trend, H.trend); cmp("monthList", O.monthList, H.monthList);
          cmp("hist", O.histNative?.bySchool, H.hist?.bySchool); cmp("targets", O.targetsNative, H.targets);
          const snapKeys = Object.keys(O.snapshot ?? {}); cmp("snapshot", O.snapshot, Object.fromEntries(snapKeys.map((k2) => [k2, (H.snapshot ?? {})[k2]])));
          return json({ ok: true, tm, counts: O.counts, osNotes: O.notes, hubNotes: H.notes, hubGenerated: H.generatedText, diffs, histDebug: O.histDebug, hubHistMonths: ((H.hist as Record<string, any>)?.bySchool?.["All schools"]?.months ?? []).map((m: Record<string, unknown>) => m.starts), osHistMonths: ((O.histNative as Record<string, any>)?.bySchool?.["All schools"]?.months ?? []).map((m: Record<string, unknown>) => m.starts) });
        }
        if (k === "myday") { // 8 Dec 2026: native My Day vs the hub's, same person, same moment: queue counts and the order of the plan
          const T0 = Date.now(), [parts, hub] = await Promise.all([hubCall(me.name, String(me.login ?? ""), { kind: "mydayparts" }).then((x) => { tm.parts = Date.now() - T0; return x; }), body.nohub ? Promise.resolve({}) : hubCall(me.name, String(me.login ?? ""), { kind: "myday" }).then((x) => { tm.hub = Date.now() - T0; return x; })]);
          if (!parts.ok) return json({ ok: false, error: "mydayparts: " + String(parts.error ?? "no answer"), tm });
          const T1 = Date.now(), nat = await myday(String(me.name), parts as Parts) as Record<string, unknown>; tm.native = Date.now() - T1; const P = (x: Record<string, unknown>) => (x.plan ?? {}) as Record<string, unknown>;
          const qn = (x: Record<string, unknown>) => Object.fromEntries(((x.queues ?? []) as Record<string, unknown>[]).map((g) => [String(g.k), g.n]));
          const keys = (x: Record<string, unknown>) => ((P(x).cards ?? []) as Record<string, unknown>[]).map((c) => String(c.key));
          const a = keys(nat), b = keys(hub as Record<string, unknown>), firstDiff = a.findIndex((v, i) => v !== b[i]);
          return json({ ok: true, list: k, tm, timing: nat.timing, os: { queues: qn(nat), total: P(nat).total, cap: P(nat).cap, role: P(nat).role, partner: P(nat).partner, desk: ((P(nat).desk ?? []) as Record<string, unknown>[]).map((d) => d.k), done: nat.done, team: ((nat.team ?? []) as Record<string, unknown>[]).map((t) => t.name), failed: nat.failed },
            hub: { queues: qn(hub as Record<string, unknown>), total: P(hub as Record<string, unknown>).total, cap: P(hub as Record<string, unknown>).cap, role: P(hub as Record<string, unknown>).role, partner: P(hub as Record<string, unknown>).partner, desk: ((P(hub as Record<string, unknown>).desk ?? []) as Record<string, unknown>[]).map((d) => d.k), done: (hub as Record<string, unknown>).done, team: (((hub as Record<string, unknown>).team ?? []) as Record<string, unknown>[]).map((t) => t.name) },
            onlyOs: a.filter((x) => !b.includes(x)).slice(0, 15), onlyHub: b.filter((x) => !a.includes(x)).slice(0, 15), sameOrder: firstDiff < 0 && a.length === b.length, firstDiff, around: firstDiff < 0 ? null : { os: a.slice(Math.max(0, firstDiff - 1), firstDiff + 3), hub: b.slice(Math.max(0, firstDiff - 1), firstDiff + 3) } });
        }
        const runs: Record<string, () => Promise<unknown>> = { followups: () => followupList(who, { dry: true }), approvals: () => approvalList(who, hubItems), approvals_deputy: () => approvalList(who, hubItems, leaveApprovalItems), payleave: () => leaveScreen(who, tab, day), paycover: () => coverList(tab), payweek: async () => { const x = await payWeek((body.args as Record<string, unknown>) ?? {}, tab) as Record<string, unknown>; x.html = String(x.html).replace(/pulled [^<]*/, "pulled"); return x; }, paystaff: () => staffTab((body.args as Record<string, unknown>) ?? {}, tab), payclosed: () => closedList(tab, day), mywork: async () => { const x = await myworkNative(me, hubRole, async () => ((await approvalList({ first: me.first }, hubItems, leaveApprovalItems)).items ?? []) as Record<string, unknown>[]) as Record<string, unknown>; delete x.timing; return x; }, trialopts: () => trialOpts((body.args as Record<string, unknown>) ?? {}), trialslots: () => trialSlots((body.args as Record<string, unknown>) ?? {}), trialinfo: () => trialInfo({ kind: "trialinfo", ...((body.args as Record<string, unknown>) ?? {}) }, tab), trialinfoev: () => trialInfo({ kind: "trialinfoev", ...((body.args as Record<string, unknown>) ?? {}) }, tab), reqhistory: () => reqHistory((body.args as Record<string, unknown>) ?? {}), cxdone: () => cxDone(who), liveatt: () => liveAtt({ first: me.first, hubRole }, (body.args as Record<string, unknown>) ?? {}, tab), efcatt: () => efcAtt({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? {}, tab), partyhub: async () => partyHub({ name: String(me.name) }, tab, []), trainmine: () => trainMine({ name: String(me.name) }, tab), caudit: async () => (await classAudit({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? { act: "items" }, tab)) ?? { ok: false, error: "not copied yet" }, clog: () => contactLog({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? {}, tab), family: () => familyGet((body.args as Record<string, unknown>) ?? {}, tab, false), famsearch: () => familySearch((body.args as Record<string, unknown>) ?? {}, tab), upclass: () => upClass((body.args as Record<string, unknown>) ?? {}), stuinfo: () => stuInfo(tab), winback: () => winback({ name: String(me.name) }, { op: "list" }, tab), execget: async () => execGet({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? {}, tab, await tab("Hub staff", "Name")), reclast: () => recLast((body.args as Record<string, unknown>) ?? {}, tab), shopsales: async () => (await shopSales({ name: String(me.name) }, tab)) ?? { ok: false, error: "pending: hub" }, help: async () => helpDocs({ name: String(me.name) }), links: () => hubLinks(tab), ionb: () => ionb({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? {}, tab), partners: () => partners({ name: String(me.name) }, { act: "list" }, tab), moves: async () => (await moves({ name: String(me.name) }, (body.args as Record<string, unknown>) ?? {}, tab)) ?? { ok: false }, staffcfg: async () => staffSettings({ name: String(me.name) }, { act: "get" }, tab, (await deputyMeta()).people), holdreport: () => holdReport(who, tab), cxlookup: () => cxLookup((body.args as Record<string, unknown>) ?? {}, tab), mclist: () => mcList((body.args as Record<string, unknown>) ?? {}, tab), payroster: () => rosterWeek((body.args as Record<string, unknown>) ?? {}), shifts: () => shiftsList(who, tab, day, String((body.args as Record<string, unknown> | undefined)?.act ?? "list")), replylist: () => replyList(), printreq: () => printList(who), hubreq: () => hubReqList(who) };
        if (!runs[k]) return json({ ok: false, error: "No native list called " + k });
        const [nat, hub] = await Promise.all([runs[k](), hubCall(me.name, String(me.login ?? ""), { kind: k.replace(/_deputy$/, ""), ...(body.args as Record<string, unknown> ?? {}) })]);
        if (body.raw) return json({ ok: true, os: nat, hub }); // 9 Dec 2026: both answers whole, for one-record screens
        if (body.peek) { const find = (x: unknown) => ((((x as Record<string, unknown>).items ?? (x as Record<string, unknown>).rows ?? (x as Record<string, unknown>).data ?? []) as Record<string, unknown>[]).find((i) => Object.values(i).some((v) => String(v) === String(body.peek)))); return json({ ok: true, os: find(nat), hub: find(hub) }); }
        if (k === "mywork") { const ks = (x: Record<string, unknown>) => ((x.groups ?? []) as Record<string, unknown>[]).flatMap((g) => ((g.items ?? []) as Record<string, unknown>[]).map((i) => g.label + "|" + String(i.stage) + "|" + String(i.who).slice(0, 30) + "|" + String(i.days) + "|" + String(i.due))); const A = ks(nat as Record<string, unknown>), B = ks(hub as Record<string, unknown>);
          return json({ ok: true, list: k, onlyOs: A.filter((x) => !B.includes(x)), onlyHub: B.filter((x) => !A.includes(x)), os: A.length, hub: B.length, sameOrder: JSON.stringify(A) === JSON.stringify(B) }); }
        if (k === "family") for (const x of [nat, hub] as Record<string, unknown>[]) for (const a of ["events", "docs", "msgs", "trials"]) ((x?.[a] ?? []) as Record<string, unknown>[]).forEach((i) => { if (typeof i.t === "number") i.t = Math.floor(i.t / 1000); if (typeof i.signedAt === "number") i.signedAt = Math.floor(i.signedAt / 1000); }); // 9 Dec 2026: AMA OS's copy keeps times to the second
        if (k === "payweek" && typeof (hub as Record<string, unknown>).html === "string") (hub as Record<string, unknown>).html = String((hub as Record<string, unknown>).html).replace(/pulled [^<]*/, "pulled");
        return json({ ok: true, list: k, diff: listDiff(nat as Record<string, unknown>, hub as Record<string, unknown>), payweekSame: k === "payweek" ? (nat as Record<string, unknown>).html === (hub as Record<string, unknown>).html : undefined, payweekAt: k === "payweek" ? firstDiffAt(String((nat as Record<string, unknown>).html), String((hub as Record<string, unknown>).html)) : undefined, copied: (nat as Record<string, unknown>).copied, sample: k === "shifts" ? Object.keys((RAW1 ?? {}) as Record<string, unknown>).map((x) => x + "=" + typeof ((RAW1 as Record<string, unknown>)[x])) : undefined, hubMine: k === "shifts" ? ((hub as Record<string, unknown>).mine as Record<string, unknown>[] ?? []).slice(0, 1).map((o) => ({ date: o.date, start: o.start, status: o.status })) : undefined });
      }
      if (!hubOn && !(HUB_OPEN[kind] && can(me, HUB_OPEN[kind]))) return json({ ok: false, error: "Not switched on for you yet." }, 403);
      if (!HUB_KINDS.includes(kind)) return json({ ok: false, error: "Not available in AMA OS yet." });
      { const need = kindScreens(kind, body); // 8 Dec 2026 (Tate): screen permissions, checked here as well as in the menu
        if (need && !need.some((id) => can(me, "s." + id))) return json({ ok: false, error: "This screen isn't switched on for you. Ask Mark (Staff access)." }, 403); }
      { const ws = hubWriteScreens(kind, body); // 18 Dec 2026 (Tate): View and Edit are separate; a change needs Edit on one of its screens
        if (ws && !(await canEdit(me, ws))) return json({ ok: false, viewOnly: true, error: VIEW_ONLY }, 403); }
      if (kind.startsWith("efc") && (body.run || body.sync)) return json({ ok: false, error: "Running the EFC checks again is still done in the hub. The checks run every night." }); // heavy jobs stay in the hub
      if (kind === "efcuse" && !mgmt) return json({ ok: false, error: "Enrolled vs paying is for Mark, Sarah, Hakan and Ridvan." }, 403);
      if (kind === "staff" && STAFFM_NATIVE(me.first)) { // 29 Dec 2026 (Tate): Staff management run by AMA OS, everyone since Mark's OK
        try { const r = await (await import("../_shared/staffm.ts")).staffApi({ name: String(me.name), first: me.first }, body); if (r) return json(r); }
        catch (e) { console.error("staffm " + String(e)); return json({ ok: false, error: "Couldn't load staff management just now. Try again in a minute." }); }
      }
      if (kind === "newbelts") { // 19 Dec 2026 (Tate): Promotions, New belts: the Toolkit's grading passes (ama_os.grading_new_belts), read only
        try { const N = await import("../_shared/newbelts.ts"); return json(await N.newBeltsList(body)); }
        catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); } }
      if (/^camp(hub|update|edit|move|cash|comp|addday|refund|approve|swap|link|texts|resend|square)$/.test(kind) || (kind === "myavail" && body.act === "savecamp")) { // 22 Dec 2026 (Tate: "put it all in OS"): once the camp switch is on (ama_os.settings camp_native), every camp screen and action is AMA OS's own (_shared/camp.ts) and never goes to the hub. Off: exactly as before.
        const C = await import("../_shared/camp.ts");
        if (await C.campOn()) {
          const m3 = { name: String(me.name), first: me.first, hubRole };
          try {
            const r: Record<string, unknown> = kind === "myavail" ? await C.campStaffMine(String(me.name), { save: true, yes: body.yes ?? [] }) : await C.campKind(kind, m3, body as Record<string, unknown>);
            if (kind !== "camphub" && kind !== "camptexts" && !(kind === "camplink" && body.preview) && !(kind === "campaddday" && !((body.days as unknown[] | undefined)?.length || body.day)) && !(kind === "campresend" && body.preview))
              await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (camp native)"}, ${sql.json({ body, ok: !!r.ok, error: r.error ?? null } as never)})`;
            return json(kind === "camphub" && r.ok ? { ...r, native: true } : r);
          } catch (e) { console.log("camp native " + kind + " failed: " + String((e as Error).message ?? e).slice(0, 200)); return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
        }
      }
      if (kind === "campresend") { // 18 Dec 2026 (Mark): resend the camp payment link to unpaid bookings (AMA OS sends it, the hub's wording)
        try { const W = await import("../_shared/wave3.ts"); return json(await W.campResend({ name: String(me.name), first: me.first, hubRole }, body)); }
        catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); } }
      { // 14 Dec 2026 (wave 3): read-only screens AMA OS builds itself, each live only once its side-by-side check with the hub matched
        const W = await import("../_shared/wave3.ts").catch((e) => { console.log("wave3 load " + String(e).slice(0, 160)); return null; }), e = W?.W3[kind], m3 = { name: String(me.name), first: me.first, hubRole }; // 15 Dec 2026: never let wave 3 stop a hub screen
        if (W) {
        if ((e && !e.read(body)) || W.W3_WRITES.has(kind)) await W.w3Dirty(kind).catch(() => {}); // a change through the hub: read from the hub until it sends the tabs again
        if (e && e.read(body) && !e.skip?.(m3) && (e.own || (kind === "camphub" && me.first === "bianca") /* 22 Dec 2026: the hub's camp page is management only, so Bianca's is always AMA OS's */ || (await W.w3Ok(kind) && await W.freshOk(e.fresh, kind)))) { try { const o = await e.run(m3, body); return json({ ...(kind === "promo" ? await (await import("../_shared/promos.ts")).addEfcJoins(o) : o), native: true }); } catch (err) { console.log("wave3 " + kind + " native failed, hub instead: " + String((err as Error).message ?? err).slice(0, 120)); } }
        }
      }
      // (staff management: the screen check above)
      if (NATIVE.approvals && kind === "approvals") { const ap = await approvalList({ first: me.first }, async () => ((await hubCall(me.name, String(me.login ?? ""), { kind: "approvals" })).items ?? []) as Record<string, unknown>[], NATIVE.leave ? leaveApprovalItems : undefined); try { const so = await (await import("../_shared/social.ts")).socialWaiting(me.first); (ap as Record<string, unknown>).items = so.concat(((ap as Record<string, unknown>).items ?? []) as Record<string, unknown>[]); } catch (e) { console.log("social approvals " + String(e).slice(0, 120)); } return json(ap); } // 23 Dec 2026: stories waiting for Laurie or Mark
      if (NATIVE.deputywrite && kind === "payleaveact" && can(me, "s.pay")) { // 8 Dec 2026 (Mark: "make sure Deputy can write"): AMA OS writes the decision to Deputy itself; if Deputy can't be reached the hub does it as before
        try {
          const r = await leaveAct({ name: String(me.name) }, body, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${me.name})`; });
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"payleaveact (native)"}, ${sql.json({ body, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          return json(r);
        } catch (e) { console.log("payleaveact native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      if (NATIVE.deputywrite && (kind === "payshift" || kind === "payshiftdel") && can(me, "s.pay")) { // 8 Dec 2026: roster changes written to Deputy by AMA OS (the hub does it if Deputy can't be reached)
        try {
          const q = async (t: string, kc: string, id: string, f: Record<string, unknown>) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${me.name})`; };
          const r = kind === "payshift" ? await shiftSave({ name: String(me.name) }, body, q) : await shiftDelete({ name: String(me.name) }, body, q);
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          return json(r);
        } catch (e) { console.log(kind + " native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      const PAYOK = can(me, "s.pay"); // 8 Dec 2026: the Roster, leave and pay screen
      if (NATIVE.leavescreen && PAYOK && kind === "payleave") { try { return json(await leaveScreen({ first: me.first }, tab, day)); } catch (e) { console.log("payleave native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (kind === "trialfind" && hubRole !== "instructor") { // 15 Dec 2026: family search on Book a trial (trials done, booked, credits left)
        try { return json(await trialFind(body, async (cids) => cids.length ? await sql`select id, cid, student, program, size, created_at::text from ama_os.trial_programs where cid in ${sql(cids)} and closed_at is null order by id` as never : [])); }
        catch (e) { return json({ ok: false, error: "Could not search GHL (" + String((e as Error).message ?? e).slice(0, 100) + ")." }); }
      }
      if (NATIVE.trialreads && ["trialopts", "trialslots", "trialinfo", "trialinfoev"].includes(kind)) { try { return json(kind === "trialopts" ? await trialOpts(body) : kind === "trialslots" ? await trialSlots(body) : await trialInfo(body, tab)); } catch (e) { console.log(kind + " native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.trialff && kind === "trialff" && hubRole !== "instructor") { // 8 Dec 2026: confirm and fact find written by AMA OS (GHL fields + note, booking row and contact log through the outbox). Sends no message.
        try {
          const r = await trialFf({ name: String(me.name) }, body, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${me.name})`; });
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"trialff (native)"}, ${sql.json({ cid: body.cid, eventId: body.eventId, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          return json(r);
        } catch (e) { console.log("trialff native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      // 8 Dec 2026: a change saved by AMA OS: ask the hub to copy it now (not just on its 1-minute timer) and keep the audit record
      const wrote = async (r: Record<string, unknown> | null) => { if (r?.ok) await askHubToCopy(String(me.name)).catch(() => {});
        if (r) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " " + String(body.act ?? "") + " (native)"}, ${sql.json({ body, ok: !!r.ok, error: (r as { error?: string }).error ?? null } as never)})`.catch(() => {});
        return json(r); };
      if (NATIVE.stockwrite && kind === "stockmove") return await wrote(await stockMove({ name: String(me.name) }, hubRole, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) }))); // 8 Dec 2026
      if (NATIVE.stockwrite && kind === "stockitem") return await wrote(await stockItem({ name: String(me.name) }, hubRole, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.misc && kind === "caudit") { const r = await classAudit({ name: String(me.name) }, body, tab).catch((e) => String(body.act ?? "") === "add" ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null);
        if (r) return String(body.act ?? "") === "add" ? await wrote(r) : json(r); } // 8 Dec 2026: class audits done by AMA OS
      if (NATIVE.misc && kind === "todo") return json(await todo({ name: String(me.name) }, body, () => hubCall(me.name, String(me.login ?? ""), { kind: "todo", act: "list" }) as Promise<Record<string, unknown>>).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) }))); // 8 Dec 2026: to-do lists owned by AMA OS
      if (kind === "docopen") { try { return json(await (await import("../_shared/gjobs.ts")).docOpen({ hubRole }, body, tab)); } catch (e) { console.log("docopen native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } } // 27 Dec 2026: signed forms opened from Google Drive by AMA OS
      if (NATIVE.misc && kind === "clog") { const op = String(body.op ?? "list"); // 8 Dec 2026: contact log done by AMA OS
        if (op === "add") return await wrote(await contactLog({ name: String(me.name) }, body, tab).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
        try { return json(await contactLog({ name: String(me.name) }, body, tab)); } catch (e) { console.log("clog native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (kind === "eospending") { const r = await sql`select data from ama_os.cache where key = ${"eos_" + me.first}`; const items = (((r[0]?.data as { items?: Record<string, unknown>[] })?.items) ?? []).filter((x) => Date.now() - new Date(String(x.at)).getTime() < 8 * 3600e3); return json({ ok: true, items }); } // 8 Dec 2026
      if (kind === "eosreply") { const r = await (await import("../_shared/send.ts")).owns("shiftend") ? await (await import("../_shared/clock.ts")).eosFromScreen({ name: String(me.name) }, body) : await hubCallAct(String(me.name), { act: "eosreply", text: String(body.text ?? ""), school: String(body.school ?? "") });
        if (r.ok) { const c = await sql`select data from ama_os.cache where key = ${"eos_" + me.first}`; const left = (((c[0]?.data as { items?: Record<string, unknown>[] })?.items) ?? []).filter((x) => body.school && x.school !== body.school);
          await sql`insert into ama_os.cache (key, data, at) values (${"eos_" + me.first}, ${sql.json({ items: left } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"end-of-shift confirm"}, ${sql.json({ school: body.school ?? null, text: String(body.text ?? "").slice(0, 300), ok: !!r.ok, error: r.error ?? null } as never)})`.catch(() => {});
        return json(r); }
      if (NATIVE.family && (FAMILY_ALL || HUB_PREVIEW.includes(me.first)) && (kind === "family" || kind === "famsearch") && await familyReady()) { // 8 Dec 2026: Find a family + the family page built by AMA OS (on once checked against the hub)
        try { return json(kind === "family" ? await familyGet(body, tab, hubRole === "instructor") : await familySearch(body, tab)); } catch (e) { console.log("family native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.upclass && kind === "upclass") { const r = await upClass(body).catch(() => null); if (r) return json(r); } // 9 Dec 2026: who is in a class (upgrades and downgrades), done by AMA OS
      if (NATIVE.stuinfo && kind === "stuinfo") { const r = await stuInfo(tab).catch(() => null); if (r) return json(r); } // 9 Dec 2026: student details for the class lists, done by AMA OS
      if (NATIVE.winback && kind === "winback" && await winbackReady()) { const isW = ["add", "done"].includes(String(body.op ?? "")); // 9 Dec 2026: the win-back list done by AMA OS (the reminder text stays with the hub)
        const r = await winback({ name: String(me.name) }, body, tab).catch((e) => isW ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null); if (r) return isW ? await wrote(r) : json(r); }
      // 12 Dec 2026 (Mark): Start meeting on the executive meeting page: timer, Summary AI transcript to notes/decisions/actions (Claude),
      // audio kept 30 days, search across meetings. Mark and Tate first (preview), then the executive team.
      if (["meetget", "meetstart", "meettiming", "meetai", "meetsearch", "meetdecisions", "meetaudio", "meetpush", "meetattend", "meetrevisit", "meetbrief", "meettodo"].includes(kind)) {
        const EXEC_TEAM = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"], MEET_LIVE = true; // 12 Dec 2026 (Mark): open to the executive team
        if (!(HUB_PREVIEW.includes(me.first) || (MEET_LIVE && EXEC_TEAM.includes(me.first)))) return json({ ok: false, error: "Start meeting is with Mark and Tate first." });
        const MT = await import("../_shared/meeting.ts"), who = { name: String(me.name) };
        try {
          if (kind === "meetget") { const r = await MT.meetingGet(body) as Record<string, unknown>; if (r.ok) Object.assign(r, await MT.meetingExtras(String(body.meeting))); return json(r); }
          if (kind === "meetattend") return json(await MT.meetingAttend(who, body));
          if (kind === "meetrevisit") return json(await MT.meetingRevisit(who, body));
          if (kind === "meettodo") return json(await MT.meetingTodo(String(body.owner ?? ""), String(body.action ?? "")));
          if (kind === "meetbrief") { const mk = /^\d{4}-\d{2}-\d{2}$/.test(String(body.meeting ?? "")) ? String(body.meeting) : "";
            if (!mk) return json({ ok: false, error: "No meeting." });
            const M2 = await import("../_shared/mgmtbuild.ts"), G2 = await import("../_shared/ghl.ts");
            const [g2, nat] = await Promise.all([execGet(who, { meeting: mk }, tab, await tab("Hub staff", "Name")), G2.cached("mgmt_native_v1", 300, () => M2.mgmtNative()).catch(() => null)]) as [Record<string, unknown>, Record<string, unknown> | null];
            const wow = MT.weekOnWeek((nat?.trend ?? []) as Record<string, unknown>[]);
            if (body.wowOnly) return json({ ok: true, wow });
            return json(await MT.meetingBrief(who, mk, g2, wow, !!body.fresh)); }
          if (kind === "meetstart") return json(await MT.meetingStart(who, body));
          if (kind === "meettiming") return json(await MT.meetingTiming(who, body));
          if (kind === "meetsearch") return json(await MT.meetingSearch(String(body.q ?? ""), tab));
          if (kind === "meetdecisions") return json(await MT.decisionsLog(tab));
          if (kind === "meetaudio") return json(await MT.audioUploadLink(who, body));
          if (kind === "meetpush") { // a push to an action's owner when it's added from the meeting notes (staff push, not a text)
            const o = String(body.owner ?? "").trim().toLowerCase(); if (!o) return json({ ok: true, sent: 0 });
            const P = await import("../_shared/push.ts"); const r = await P.notify([o], { title: "New action from the executive meeting", body: String(body.action ?? "").slice(0, 200) + (body.due ? " (due " + String(body.due) + ")" : ""), url: "/#/exec", tag: "exec-action" });
            return json({ ok: true, r }); }
          const g = await execGet(who, { meeting: body.meeting }, tab, await tab("Hub staff", "Name")) as Record<string, any>;
          const open = ((g.actions ?? []) as Record<string, unknown>[]).filter((x) => !["done", "dropped"].includes(String(x.status)));
          const r = await MT.meetingAi(who, body, open);
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"exec meeting AI notes"}, ${sql.json({ meeting: body.meeting, ok: r.ok, pdf: !!body.pdf } as never)})`;
          return json(r);
        } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
      }
      if (NATIVE.exec && ["execget", "execnote", "execaction"].includes(kind) && await execReady()) { const isW = kind !== "execget"; // 9 Dec 2026: the executive meeting page done by AMA OS
        const r = await (kind === "execget" ? execGet({ name: String(me.name) }, body, tab, await tab("Hub staff", "Name")) : kind === "execnote" ? execNote({ name: String(me.name) }, body, tab) : execAction({ name: String(me.name) }, body, tab))
          .catch((e) => isW ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null); if (r) return isW ? await wrote(r) : json(r); }
      if (NATIVE.reclast && kind === "reclast" && await reclastReady()) { const r = await recLast(body, tab).catch(() => null); if (r && (r.found || !r.ok)) return json(r); } // 12 Dec 2026: not in AMA OS's copy yet (a recommendation sent minutes ago reaches the copy later): the hub reads its sheet // 9 Dec 2026: a family's last recommendation, done by AMA OS
      if (kind.startsWith("shop")) { const r = await (await import("../_shared/shoptick.ts")).shop(kind, { name: String(me.name), role: hubRole }, body); if (r) return kind === "shopsales" || kind === "shopstatus" ? json(r) : await wrote(r); } // 27 Dec 2026: the Sell screen, once AMA OS owns it
      if (kind === "efcuse") { const r = await (await import("../_shared/efcuse.ts")).useScreen(); if (r) return json(r); } // 27 Dec 2026: Enrolled vs attending, once AMA OS owns it
      if (kind === "ldg" && ["ask", "candidates"].includes(String(body.act ?? "")) && await (await import("../_shared/send.ts")).owns("ldgask")) { const G = await import("../_shared/ldgask.ts"); // 27 Dec 2026: Little Dragons, ask their instructor
        return body.act === "ask" ? await wrote(await G.ldgAsk({ name: String(me.name) }, body)) : json(await G.ldgMerge(await hubCall(String(me.name), await phoneOf(me.email), body))); }
      if (NATIVE.shopsales && kind === "shopsales" && await shopReady()) { const r = await shopSales({ name: String(me.name) }, tab).catch(() => null); if (r) return json(r); } // 9 Dec 2026: the sales list done by AMA OS (the hub while a sale waits for payment)
      if (NATIVE.hubinfo && kind === "help") return json(helpDocs({ name: String(me.name) })); // 9 Dec 2026: hub help and hub links done by AMA OS
      if (NATIVE.hubinfo && kind === "links" && (await sql`select 1 from ama_os.mirror_runs where source = 'Hub links' limit 1`).length) return json(await hubLinks(tab));
      if (NATIVE.ionb && kind === "ionb" && await ionbReady()) { const isW = ["tick", "paid", "savelist"].includes(String(body.act ?? "")); // 9 Dec 2026: instructor onboarding done by AMA OS
        const r = await ionb({ name: String(me.name) }, body, tab).catch((e) => isW ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null); if (r) return isW ? await wrote(r) : json(r); }
      if (NATIVE.partners && kind === "partners" && await partnersReady()) { const isW = String(body.act ?? "") === "save"; // 9 Dec 2026: community partners done by AMA OS
        const r = await partners({ name: String(me.name) }, body, tab).catch((e) => isW ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null); if (r) return isW ? await wrote(r) : json(r); }
      if (NATIVE.moves && kind === "moves" && await movesReady()) { const isW = ["reason", "checked"].includes(String(body.act ?? "")); // 9 Dec 2026: upgrades and downgrades done by AMA OS
        const r = await moves({ name: String(me.name) }, body, tab).catch((e) => isW ? { ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) } : null); if (r) return isW ? await wrote(r) : json(r); }
      if (NATIVE.misc && kind === "trainmine") return json(await trainMine({ name: String(me.name) }, tab)); // 8 Dec 2026: training access + family notes done by AMA OS
      if (NATIVE.misc && kind === "trainreq") return await wrote(await trainReq({ name: String(me.name), role: hubRole }, body, tab).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.misc && kind === "traindecide") return await wrote(await trainDecide({ name: String(me.name) }, body, tab).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.misc && kind === "ghlcid") { try { const F = await import("../_shared/family.ts"); return json(await F.ghlLink(body)); } catch (e) { console.log("ghlcid native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 100)); } } // 10 Dec 2026: the GHL contact link, done by AMA OS (same three ways as the hub)
      if (NATIVE.misc && kind === "myaccess") { try { const hr = String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? ""); const M = await import("../_shared/misc.ts"); const r = await M.myAccess({ name: String(me.name) }, hr, tab); if (r) return json(r); } catch (e) { console.log("myaccess native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 100)); } } // 11 Dec 2026: instructors still go to the hub (their schools come from the roster)
      if (NATIVE.misc && kind === "trialphones") { try { const M = await import("../_shared/misc.ts"); return json(await M.trialPhones(body)); } catch (e) { console.log("trialphones native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 100)); } } // 11 Dec 2026
      if (NATIVE.misc && kind === "famnote") return await wrote(await famNote({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.parties && kind === "partyhub") { try { return json(await partyHub({ name: String(me.name) }, tab, [])); } catch (e) { console.log("partyhub native failed: " + String((e as Error).message ?? e).slice(0, 160)); return json({ ok: false, error: "Parties did not load. Try again in a minute." }); } } // 8 Dec 2026; 19 Dec 2026: AMA OS is the master now, so no hub fallback
      if (NATIVE.parties && kind === "partysupplier") return await wrote(await partySupplier({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.parties && kind === "partysettings") return await wrote(await partySettings({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.parties && kind === "partyadd") return await wrote(await partyAdd({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.parties && kind === "partylinks") return json(await partyLinks({ name: String(me.name) }, "https://ama-os.train-ama.com"));
      if (NATIVE.parties && kind === "myavail" && body.act === "saveparty") return json(await partyAvailMine(String(me.name), { save: true, yes: body.yes }));
      if (NATIVE.parties && kind === "partyupdate") return await wrote(await partyUpdate({ name: String(me.name) }, body, tab).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      if (NATIVE.staffcfg && kind === "staffcfg") { // 8 Dec 2026: staff settings owned by AMA OS (copied to the hub)
        const act = String(body.act ?? "get");
        if (act === "get") { try { return json(await staffSettings({ name: String(me.name) }, body, tab, (await deputyMeta()).people)); } catch (e) { console.log("staffcfg native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
        else return await wrote(await staffSettings({ name: String(me.name) }, body, tab, (await deputyMeta()).people).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) })));
      }
      if (NATIVE.call24 && kind === "trialcall24") return await wrote(await trialCall24({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not saved: " + String((e as Error).message ?? e).slice(0, 120) }))); // 8 Dec 2026
      if (kind === "trialremove" && !can(me, "trialrm")) return json({ ok: false, error: "Removing trials isn't switched on for you. Ask Mark (Staff access: Remove trials)." }, 403);
      if (NATIVE.trialremove && kind === "trialremove") { // 8 Dec 2026: removing a trial done by AMA OS (GHL event deleted; never retried through the hub)
        return await wrote(await trialRemove({ name: String(me.name) }, body).catch((e) => ({ ok: false, error: "Not removed: " + String((e as Error).message ?? e).slice(0, 120) })));
      }
      if (NATIVE.trialbook && kind === "trialbook" && hubRole !== "instructor") { // 8 Dec 2026: booking done by AMA OS in GHL (GHL sends its own confirmation, as when the hub books)
        try {
          const r = await trialBook({ name: String(me.name) }, body, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${me.name})`; });
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"trialbook (native)"}, ${sql.json({ ok: r.ok, dup: (r as Record<string, unknown>).dup ?? false, n: ((r as Record<string, unknown>).bookings as unknown[] | undefined)?.length ?? 0 } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          if (r.ok && body.program && !body.programFrom && (parseInt(String(body.programOf), 10) || 0) > 1 && (r as Record<string, unknown>).cid) { // 15 Dec 2026: record each student's program so its credits can be shown
            try { for (const st of (Array.isArray(body.students) ? body.students : []) as Record<string, unknown>[]) if (String(st.name ?? "").trim()) await sql`insert into ama_os.trial_programs (cid, student, program, size, booked_by) values (${String((r as Record<string, unknown>).cid)}, ${String(st.name).trim().slice(0, 80)}, ${String(body.program).slice(0, 50)}, ${Math.min(20, parseInt(String(body.programOf), 10))}, ${me.name})`; } catch (e) { console.log("trial_programs: " + e); }
          }
          return json(r);
        } catch (e) { return json({ ok: false, error: "The booking didn't finish (" + String((e as Error).message ?? e).slice(0, 100) + "). Check the family's trials in GHL before booking again." }); } // never retried through the hub: a half-made booking must not be made twice
      }
      if (NATIVE.trialff && hubRole !== "instructor" && (kind === "trialcallback" || kind === "trialmove")) { // 8 Dec 2026: called back / move done by AMA OS; 18 Dec 2026 (Mark OK): the move text too
        try {
          const r = kind === "trialcallback" ? await trialCallback({ name: String(me.name) }, body) : await trialMove({ name: String(me.name) }, body, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'set', ${sql.json(f as never)}, ${me.name})`; });
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          return json(r);
        } catch (e) { console.log(kind + " native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      if (NATIVE.history && kind === "reqhistory") return json(await reqHistory(body));
      if (NATIVE.holds && kind === "holdrecord") { const r = await holdRecord({ name: String(me.name) }, hubRole, body, tab); if (r.ok) { await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"holdrecord (native)"}, ${sql.json({ end: body.end, ok: r.ok } as never)})`; } return json(r); } // 8 Dec 2026: record an existing EFC hold natively (dates only, no message)
      if (NATIVE.chaseact && kind === "chaseaction" && hubRole !== "instructor") { const r = await chaseAction(body, { name: String(me.name) }, tab); if (r) { await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"chaseaction (native)"}, ${sql.json({ act: body.act, opp: body.opp, ok: r.ok } as never)})`; if (r.ok) await askHubToCopy(me.name); return json(r); } } // 8 Dec 2026: Close the sale outcomes by AMA OS (resend/confirm/fixstage stay in the hub)
      if (NATIVE.efcatt && kind === "efcatt") { // 8 Dec 2026: Add missed class + attendance history done by AMA OS. An add never retries through the hub.
        if (String(body.act ?? "") === "add") { const r = await efcAtt({ name: String(me.name) }, body, tab).catch((e) => ({ ok: false, error: "Not added: " + String((e as Error).message ?? e).slice(0, 120) })); if (r) return await wrote(r); }
        else { try { const r = await efcAtt({ name: String(me.name) }, body, tab); if (r) return json(r); } catch (e) { console.log("efcatt native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } } }
      if (NATIVE.liveatt && kind === "liveatt") { try { const r = await liveAtt({ first: me.first, name: String(me.name), hubRole }, body, tab); if (r) return String(body.act ?? "") === "add" ? await wrote(r as Record<string, unknown>) : json(r); } catch (e) { console.log("liveatt native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.holdreport && kind === "holdreport") return json(await holdReport({ first: me.first }, tab));
      if (NATIVE.cxreads && kind === "cxdone") return json(await cxDone({ first: me.first }));
      if (NATIVE.cxreads && kind === "cxlookup") return json(await cxLookup(body, tab));
      if (NATIVE.history && kind === "mclist") return json(await mcList(body, tab));
      if (NATIVE.mywork && kind === "mywork") { try { return json(await myworkNative(me, hubRole, async () => ((await approvalList({ first: me.first }, async () => ((await hubCall(me.name, String(me.login ?? ""), { kind: "approvals" })).items ?? []) as Record<string, unknown>[], NATIVE.leave ? leaveApprovalItems : undefined)).items ?? []) as Record<string, unknown>[])); } catch (e) { console.log("mywork native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.mywork && kind === "mwtick") return json(await myworkTick(me.first, body));
      if (NATIVE.payweek && PAYOK && kind === "payweek") { try { return json(await payWeek(body, tab)); } catch (e) { console.log("payweek native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.paystaff && PAYOK && kind === "paystaff") { try { return json(await staffTab(body, tab)); } catch (e) { console.log("paystaff native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.cover && PAYOK && kind === "paycover") { try { return json(await coverList(tab)); } catch (e) { console.log("paycover native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.leavescreen && PAYOK && kind === "payclosed" && (!body.act || body.act === "list")) return json(await closedList(tab, day));
      if (NATIVE.deputywrite && PAYOK && (kind === "paycoverset" || kind === "payextra")) {
        try {
          const r = await (kind === "payextra" ? extraTime : coverSet)({ name: String(me.name) }, body, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${me.name})`; });
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`;
          if (r.ok) await askHubToCopy(me.name);
          return json(r);
        } catch (e) { console.log(kind + " native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      if (NATIVE.roster && kind === "payroster" && PAYOK) { try { return json(await rosterWeek(body)); } catch (e) { console.log("payroster native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); } }
      if (NATIVE.shifts && kind === "shifts" && (!body.act || body.act === "list" || body.act === "count")) return json(await shiftsList({ name: String(me.name), first: me.first }, tab, day, String(body.act || "list")));
      if (NATIVE.requests2 && kind === "printreq" && (!body.act || body.act === "list")) return json(await printList({ first: me.first, perms: me.perms }));
      if (NATIVE.requests2 && kind === "hubreq" && (!body.act || body.act === "list")) return json(await hubReqList({ name: String(me.name), first: me.first, perms: me.perms }));
      if (kind === "hubreq" && body.act === "set") { // 8 Dec 2026 (Tate): the status of a hub change request, saved by AMA OS for anyone with "Handle hub change requests"
        // (the hub lets only Mark set it). It only writes the sheet (Status, note, Updated); nothing is sent to anyone.
        if (!can(me, "hubreqboss")) return json({ ok: false, error: "Changing the status needs \"Handle hub change requests\" (Staff access)." }, 403);
        const st = ["New", "Approved", "Not now", "Done"].includes(String(body.status)) ? String(body.status) : "New", id = String(body.id ?? "").trim();
        if (!id) return json({ ok: false, error: "Which request?" });
        const f: Record<string, unknown> = { "Status": st, "Updated": { $date: new Date().toISOString() } };
        if (body.note !== undefined) f["Mark's note"] = String(body.note).slice(0, 300); // left alone when no note is given (the hub used to blank it)
        await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${"Hub change requests"}, ${id}, ${"Id"}, 'set', ${sql.json(f as never)}, ${me.name})`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"hubreq status (native)"}, ${sql.json({ id, status: st } as never)})`;
        await askHubToCopy(me.name);
        return json({ ok: true });
      }
      if (NATIVE.replies && kind === "replylist") { // 15 Dec 2026 (Tate): the same list for everyone, so a copy under 90 seconds old (My Day keeps it fresh) is used as is,
        // and only one build runs at a time in this worker (it was rebuilt on every open: ~40 GHL lookups, up to 2 minutes, and it slowed My Day)
        const old = body.fresh ? [] : await sql`select data, at from ama_os.cache where key = 'myday_reply'`.catch(() => [] as Record<string, unknown>[]);
        if (old.length && Date.now() - new Date(String(old[0].at)).getTime() < 90000) return json(old[0].data);
        if (!REPLY_RUN) REPLY_RUN = replyList().then((r) => mydaySave("reply", r)).finally(() => { REPLY_RUN = null; });
        return json(await REPLY_RUN);
      }
      if (NATIVE.replies && (kind === "replydone" || kind === "replyundo")) { const r = kind === "replydone" ? await replyDone(body, { name: String(me.name) }) : await replyUndo(body, { name: String(me.name) }); if (r) { if (r.ok) await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`; return json(r); } }
      if (NATIVE.followups && kind === "followups") return json(await mydaySave("follow", await followupList({ name: String(me.name) })));
      if (NATIVE.myday && kind === "myday" && !/^instructor$/i.test(hubRole)) { // the hub's part is reused for 3 minutes (it changes slowly), and refreshed in the background after that
        const tr: string[] = [], T0 = Date.now(), mk = (x: string) => tr.push(x + "@" + (Date.now() - T0));
        const work = (async () => {
        mk("start");
        // 15 Dec 2026: the hub's part is the same for everyone apart from the name and the grading reviewer flag, so the background job fetches it once every
        // few minutes ("mydayparts:all") and everyone uses that (no 30 second wait on the hub). A person's own copy is the fallback, as before.
        const sh = await sql`select data, at from ama_os.cache where key = 'mydayparts:all' and at > now() - interval '15 minutes'`;
        if (sh.length && (sh[0].data as Record<string, unknown>)?.ok) { mk("shared"); const P = { ...(sh[0].data as Record<string, unknown>), name: String(me.name), gradeCan: GRADE_REVIEWERS.includes(String(me.first).toLowerCase()) };
          const r = await myday(String(me.name), P as Parts, mk); mk("built"); return r; }
        const pk = "mydayparts:" + me.first, saved = await sql`select data, at from ama_os.cache where key = ${pk}`, age = saved.length ? Date.now() - new Date(saved[0].at as string).getTime() : Infinity;
        mk("saved " + Math.round(age / 1000));
        const fetchParts = () => (async () => { const M = await import("../_shared/mdparts.ts"); if (await M.partsOn()) try { return { ...(await M.partsNative()), name: String(me.name), gradeCan: GRADE_REVIEWERS.includes(String(me.first).toLowerCase()) } as Record<string, unknown>; } catch (e) { console.log("mydayparts own: " + String(e).slice(0, 160)); } return await hubCall(me.name, String(me.login ?? ""), { kind: "mydayparts" }) as Record<string, unknown>; })().then(async (p) => { if (p.ok) await hubSave(pk, p); return p; });
        let parts: Record<string, unknown> | null = null;
        if (age < 180000) parts = saved[0].data as Record<string, unknown>;
        else if (age < 3600000) { parts = saved[0].data as Record<string, unknown>; const p = fetchParts().catch(() => null); const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); }
        else parts = await fetchParts();
        mk("parts");
        if (parts?.ok) { const r = await myday(String(me.name), parts as Parts, mk); mk("built"); return r; }
        return null;
        })();
        const out = await Promise.race([work, new Promise<"slow">((ok) => setTimeout(() => ok("slow"), 60000))]);
        if (out === "slow") { await sql`insert into ama_os.slow_log (tag, ms, who) values (${"myday trace"}, 60000, ${(me.first + ": " + tr.join(" ")).slice(0, 900)})`.catch(() => {}); return json({ ok: false, error: "My Day is taking too long. Try again in a minute.", trace: tr }); }
        if (out) { if (Date.now() - T0 > 8000) await sql`insert into ama_os.slow_log (tag, ms, who) values (${"myday trace"}, ${Date.now() - T0}, ${(me.first + ": " + tr.join(" ")).slice(0, 900)})`.catch(() => {}); return json(out); }
      } // 8 Dec 2026: My Day built by AMA OS (falls back to the hub's if the hub can't send its part)
      if (kind === "evcal") { const r = await (await import("../_shared/evpub.ts")).evSave({ name: String(me.name) }, body); if (r) { if (r.ok) { await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'hub evcal (native)', ${sql.json({ body, id: r.id ?? null } as never)})`; } return json(r); } } // 27 Dec 2026: calendar changes by AMA OS
      if (kind === "headleave") { const r = await (await import("../_shared/leavealerts.ts")).headAsk({ name: String(me.name) }, body); if (r) { if (r.ok && !r.preview) { await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'hub headleave (native)', ${sql.json({ body } as never)})`; } return json(r); } } // 27 Dec 2026: asked by AMA OS once it owns leave alerts
      if (kind === "mdspam") { const M = await import("../_shared/mdparts.ts"), { ghlPost } = await import("../_shared/send.ts"); const r = await M.spamMark({ name: String(me.name) }, body, async (cid) => { await ghlPost("/contacts/" + cid + "/tags", { tags: ["spam"] }); return true; }); if (r.native || !r.ok) return json(r); } // 27 Dec 2026: kept in AMA OS too; all of it once My day's parts are ours
      if (kind === "tcabsenttext" && ((await sql`select data from ama_os.cache where key = 'tcabsent_native'`)[0]?.data as { on?: boolean } | undefined)?.on) return json(await (await import("../_shared/trialabsent.ts")).tcAbsentNative(me, body)); // 23 Dec 2026: Send absent text by AMA OS (same words, preview first), once checked identical to the hub
      if (kind === "execemail") return json(await (await import("../_shared/exec.ts")).execEmail(me, body)); // 24 Dec 2026: exec email by AMA OS
      if (kind === "abstext" || kind === "abslogin") { const A = await import("../_shared/absact.ts"); return json(await (kind === "abstext" ? A.absTextNative(me, body) : A.absLoginNative(me, body))); } // 23 Dec 2026: absentee text and check-in reminder by AMA OS
      if (kind === "absnsi") { const r = await (await import("../_shared/absact.ts")).absNsiNative(me, body); if (r) return json(r); } // 23 Dec 2026: training-not-signing-in pause by AMA OS
      if ((kind === "prepadd" || kind === "preppaid") && await (await import("../_shared/wave3.ts")).w3Ok("prepview")) { const P = await import("../_shared/prep.ts"); const r = await (kind === "prepadd" ? P.prepAdd : P.prepPaid)(me, body); if (r) return json(r); } // 23 Dec 2026: by AMA OS while it shows Prep bookings (a booking that texts the pay link still goes to the hub)
      if ((kind === "gradesave" || kind === "gradefix") && await (await import("../_shared/wave3.ts")).w3Ok("gradelist")) { const G = await import("../_shared/gradelist.ts"); return json(await (kind === "gradesave" ? G.gradeSave : G.gradeFix)(me, body)); } // 23 Dec 2026: by AMA OS while it shows the Gradings list
      if (kind === "gcwho") { const G = await import("../_shared/gcwho.ts"); if (await G.gcNative()) return json(await G.gcWho(body)); } // 22 Dec 2026: Message instructor by AMA OS once checked identical to the hub
      if (kind === "curr" || kind === "upd" || kind === "absnsilist") { // 16 Dec 2026 (Mark: "keep going in getting everything moved across"): curriculum saves, Staff updates and the pauses list by AMA OS, once the hub sends its settings
        const H = await import("../_shared/hubset.ts").catch(() => null), W = await import("../_shared/wave3.ts").catch(() => null), m3 = { name: String(me.name), first: me.first, hubRole }, bb = body as Record<string, unknown>;
        try {
          if (H && W && kind === "curr" && bb.act && bb.act !== "list" && await W.w3Ok("curr") && await H.hubSetReady("MHUB_ONBOARD")) { const r = await H.curr(m3, bb); if (r.ok) await askHubToCopy(me.name); return json({ ...r, native: true }); }
          if (H && W && kind === "upd" && await H.hubSetReady("UPD_SEEN") && await W.freshOk(["Staff updates"])) { const r = await H.upd(m3, bb); if (r.ok && bb.act === "handled") await askHubToCopy(me.name); return json({ ...r, native: true }); }
          if (H && kind === "absnsilist" && await H.hubSetReady("ABS_NSI")) return json({ ...(await H.absNsiList()), native: true });
        } catch (e) { console.log(kind + " native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 120)); }
      }
      if (kind === "pnobk") { // 23 Dec 2026: Parents' Night Out bookings run by AMA OS (_shared/pno.ts): list, Paid cash, Comp, Cancel, open bookings
        const P = await import("../_shared/pno.ts"), r = await P.pnoStaff({ name: me.name }, body as Record<string, unknown>) as Record<string, unknown>;
        if (r.ok && String(body.act ?? "list") !== "list") { await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"pnobk " + String(body.act)}, ${sql.json({ id: String(body.id ?? ""), on: body.on ?? null, reason: String(body.reason ?? "").slice(0, 200) } as never)})`.catch(() => {}); askHubToCopy(me.name); }
        return json(r); }
      if (kind === "mktdash") { // 23 Dec 2026 (Tate: "lets redo the marketing screen"): leads, social, promos, referrals, requests in one read
        try { const M = await import("../_shared/mktdash.ts"); return json(await M.mktDash(body as Record<string, unknown>)); } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); } }
      if (kind === "mkreq") { // 23 Dec 2026: a poster or marketing request from AMA OS: the hub emails Laurie (its approved wording) and logs it; AMA OS keeps a copy for the screen
        const r = await hubCall(me.name, String(me.login ?? ""), body as Record<string, unknown>) as Record<string, unknown>;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'marketing request', ${sql.json({ what: String(body.what ?? "").slice(0, 80), school: String(body.school ?? "").slice(0, 60), by: String(body.by ?? ""), ok: !!r.ok } as never)})`.catch(() => {});
        return json(r); }
      if (kind === "campchild") { // 23 Dec 2026 (Tate): add a sibling to a camp booking, by AMA OS through the hub's tab
        const C = await import("../_shared/camp.ts"); if (await C.campOn()) return json({ ok: false, error: "Camp runs in AMA OS now: book them from the camp page." });
        const W3m = await import("../_shared/wave3.ts"); let r: Record<string, unknown>;
        try { r = await W3m.campAddChild({ name: String(me.name), first: me.first, hubRole }, body as Record<string, unknown>); } catch (e) { r = { ok: false, error: String((e as Error).message ?? e).slice(0, 200) }; }
        if (r.ok) await campWritten(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"campchild (native)"}, ${sql.json({ body, ok: r.ok, error: r.error ?? null } as never)})`; return json(r);
      }
      if (kind === "campcoset") { // 23 Dec 2026 (Tate): an unpaid camp checkout booked as cash or comped, by AMA OS through the hub's tabs
        const C = await import("../_shared/camp.ts"); if (await C.campOn()) return json({ ok: false, error: "Camp runs in AMA OS now: book them from the camp page." });
        const W3m = await import("../_shared/wave3.ts"), r = await W3m.campCoSettle({ name: String(me.name), first: me.first, hubRole }, body as Record<string, unknown>);
        if (r.ok) await campWritten(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"campcoset (native)"}, ${sql.json({ body, ok: r.ok, error: r.error ?? null } as never)})`; return json(r);
      }
      if (kind === "camptopup") { // 23 Dec 2026 (Tate): mark a camp top-up paid, by AMA OS through the hub's tab
        const C = await import("../_shared/camp.ts"); if (await C.campOn()) return json({ ok: false, error: "Camp runs in AMA OS now: use Paid cash on the booking." });
        const W3m = await import("../_shared/wave3.ts"), r = await W3m.campTopup({ name: String(me.name), first: me.first, hubRole }, body as Record<string, unknown>);
        if (r.ok) await campWritten(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"camptopup (native)"}, ${sql.json({ body, ok: r.ok, error: r.error ?? null } as never)})`; return json(r);
      }
      if (kind === "campcomp") { // 23 Dec 2026 (Tate): comp a camp booking, done by AMA OS through the hub's tab (no hub deploy needed)
        const W3m = await import("../_shared/wave3.ts"), r = await W3m.campComp({ name: String(me.name), first: me.first, hubRole }, body as Record<string, unknown>);
        if (r.ok) await campWritten(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"campcomp (native)"}, ${sql.json({ body, ok: r.ok, error: r.error ?? null } as never)})`; return json(r);
      }
      if (kind === "campedit" || kind === "campmove") { // 22 Dec 2026 (Tate: "build it out fully into amaos"): done by AMA OS, nothing through the hub
        const W3m = await import("../_shared/wave3.ts"), m3 = { name: String(me.name), first: me.first, hubRole };
        const r = kind === "campedit" ? await W3m.campEdit(m3, body as Record<string, unknown>) : await W3m.campMove(m3, body as Record<string, unknown>);
        if (r.ok) await campWritten(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`; return json(r);
      }
      if (kind === "campupdate") { // 15 Dec 2026 (Mark: "get it across asap"): a camp booking's status, notes and follow-up, saved by AMA OS (hub campUpdate_)
        if (!["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate", "bianca"].includes(String(me.first))) return json({ ok: false, error: "Management only." });
        const W1 = await import("../_shared/wave1.ts"), rows = await W1.tab("Camp bookings", "Booking ID"), r = rows.find((x) => x._row === Number((body as Record<string, unknown>).row));
        const id = r ? String(r["Booking ID"] ?? "") : "";
        if (id) { const allowed = ["Status", "Instructor notes", "Trial offered", "Trial booked", "Follow-up stage", "Notes"], set = ((body as Record<string, unknown>).set ?? {}) as Record<string, unknown>, f: Record<string, string> = {};
          for (const k of Object.keys(set)) if (allowed.includes(k)) f[k] = String(set[k] ?? "").slice(0, 1000);
          if (Object.keys(f).length) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Camp bookings', ${id}, 'Booking ID', 'set', ${sql.json(f as never)}, ${me.name})`;
          await askHubToCopy(me.name); return json({ ok: true }); }
        // no Booking ID on that row: the hub saves it, as before
      }
      if (NATIVE.followups && kind === "followupdone") { const r = await followupDone(body, { name: String(me.name) }); if (r) { if (r.ok) await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"followupdone (native)"}, ${sql.json({ body, ok: r.ok } as never)})`; return json(r); } }
      if (NATIVE.holds && kind === "holdlist") return json(await holdList());
      // 7 Dec 2026 (Mark): wave 1. New-member list for office staff (instructors still use the hub's), requests, referrals.
      if (NATIVE.wave1 && kind === "nmlist" && !/^instructor$/i.test(hubRole)) return json(await newMemberList({ name: String(me.name) }));
      if (NATIVE.wave1 && kind === "reqlist") return json(await requestList(body));
      if (NATIVE.wave1 && kind === "reflist") return json(await referralList());
      if (NATIVE.abs && kind === "abslist") return json(await absentList({ name: String(me.name) }));
      // 10 Dec 2026 (Tate): private lessons run from AMA OS's own tables (copied from the hub once); nothing goes to the hub any more
      const pvOn = NATIVE.pvdb && (PV_ALL || HUB_PREVIEW.includes(me.first)); // Mark and Tate first; everyone when the hub's private lessons close
      if (pvOn && ["pvlist", "pvavail", "pvbook", "pvstatus", "pvaddinst", "pvimport"].includes(kind)) {
        const who = { name: String(me.name) };
        if (kind === "pvlist") return json(await pvList(who));
        if (kind === "pvaddinst" && /^instructor$/i.test(hubRole)) return json({ ok: false, error: "Not available on the instructor view." });
        if (kind === "pvimport" && !HUB_PREVIEW.includes(me.first)) return json({ ok: false, error: "Only Mark or Tate can do this." }, 403);
        const r = kind === "pvavail" ? await pvSaveAvail(who, body) : kind === "pvbook" ? await pvBook(who, body) : kind === "pvstatus" ? await pvStatus(who, body) : kind === "pvaddinst" ? await pvAddInstructor(who, body) : await pvImport(who.name);
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"privates " + kind}, ${sql.json({ body, ok: (r as { ok?: boolean }).ok, error: (r as { error?: string }).error ?? null } as never)})`;
        return json(r);
      }
      if (pvOn && kind === "myavail" && body.act === "savepv") { const r = await pvSaveMine({ name: String(me.name) }, body);
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"privates my availability"}, ${sql.json({ month: body.month, ok: r.ok } as never)})`; return json(r); }
      if (NATIVE.stock && kind === "stocklist") return json(await stockList(hubRole));
      if (NATIVE.chase && kind === "chaselist") return json(await mydaySave("close", await chaseList({ name: String(me.name), first: me.first }, (x) => hubCallAct(String(me.name), x))));
      if (NATIVE.cxlists && kind === "cxlist") return json(await cancelList());
      if (NATIVE.cxlists && kind === "cxsent") return json(await cancelSent());
      if (NATIVE.mgmtpeople && kind === "mgmtpeople" && await mgmtPeopleReady()) { const r = await mgmtPeople({ name: String(me.name) }, body); if (r) return json(r); } // 10 Dec 2026: native (from 26 Oct; earlier periods need the hub's old stats sheet)
      if (NATIVE.wave1 && kind === "reqadd") { const r = await requestAdd(body, { name: String(me.name) }); if (r.ok) await askHubToCopy(me.name); return json(r); } // 10 Dec 2026: native
      if (NATIVE.cancels && kind === "cxdone") { try { const N = await import("../_shared/native.ts"); return json(await N.cancelDone({ name: String(me.name), first: me.first, role: String(me.role) })); } catch (e) { console.log("cxdone native failed, hub instead: " + String((e as Error).message ?? e).slice(0, 100)); } } // 11 Dec 2026
      if (NATIVE.cancels && kind === "cxfast") { const r = await cancelFastTrack(body, { name: String(me.name), first: me.first, role: String(me.role) }); if (r) { if (r.ok) await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'cxfast (native)', ${sql.json({ body, ok: r.ok } as never)})`; return json(r); } } // 10 Dec 2026: native, except requests (R...)
      if (NATIVE.wave1 && kind === "reqact") { const r = await requestAction(body, { name: String(me.name) }); if (r) { if (r.ok) await askHubToCopy(me.name); await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"reqact " + String(body.act) + " (native)"}, ${sql.json({ body, ok: r.ok } as never)})`; return json(r); } }
      // 11 Dec 2026 (Mark): once AMA OS owns the hold messages (Automations: hold_care), approving, declining, resending and
      // extending holds run here too, and AMA OS sends what follows. Until then they stay with the hub (which sends them).
      // 11 Dec 2026 (Mark): cancellations the same way, once AMA OS owns their messages (Automations: cancel_care)
      if (kind === "cxapprove" || kind === "cancel" || (kind === "cxaction" && String(body.act) === "resend")) {
        const SD = await import("../_shared/send.ts");
        if (await SD.owns("cancels")) {
          const CF = await import("../_shared/cxflow.ts"), who = { name: String(me.name), first: me.first, role: String(me.role) };
          let r: Record<string, unknown>;
          if (kind === "cxapprove") r = await CF.cxDecide(who, body);
          else if (kind === "cxaction") r = await CF.cxResend(who, String(body.id ?? ""));
          else { const hr = String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? "").toLowerCase();
            r = await CF.cxLogNew(who, body, ["admin", "head", "owner", "full"].includes(hr) || ["mark", "sarah", "hakan", "ridvan", "busra"].includes(me.first)); }
          if (r.ok) await askHubToCopy(me.name);
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " " + String(body.act ?? "") + " (native)"}, ${sql.json({ id: body.id ?? r.id, ok: r.ok, error: r.error ?? null } as never)})`;
          return json(r);
        }
      }
      // 11 Dec 2026 (Mark): membership changes run in AMA OS (the family's sign-link text goes once 'change_texts' is switched to AMA OS)
      if (kind === "mcstart" || kind === "mcdone") {
        const MF = await import("../_shared/mcflow.ts"), who = { name: String(me.name) };
        const r = kind === "mcstart" ? await MF.mcStart(who, body) : await MF.mcDone(who, body);
        if (r.ok && (kind === "mcdone" || body.send)) await askHubToCopy(me.name);
        if (r.ok && kind === "mcdone" && !body.withdraw && (r as { mobile?: string }).mobile) { // ask the hub to check this family's EFC memberships now (Upgrades and downgrades)
          const fam = (r as { mobile?: string }).mobile, p = (await import("../_shared/send.ts")).owns("efcuse").then(async (own) => own ? await (await import("../_shared/efcuse.ts")).queueFamily(fam) : await hubCallAct(String(me.name), { kind: "moves", act: "recheck", mobile: fam })).catch(() => null);
          const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); }
        return json(r);
      }
      if (kind === "holdpreview") return json(await (await import("../_shared/holdflow.ts")).holdPreview({ name: String(me.name) }, { ...body, staff: String(me.name) })); // 16 Dec 2026 (Tate): preview before saving
      if (kind === "cxpreview") return json((await import("../_shared/cxflow.ts")).cxPreview({ name: String(me.name), first: me.first }, body));
      if (kind === "tidytext") return json(await (await import("../_shared/tidy.ts")).tidyText(body)); // 16 Dec 2026 (Tate): Clean up on the hold and cancel forms
      if (kind === "holdstats" || kind === "holddoneby") { // 17 Dec 2026 (Tate): the holds dashboard, for Sarah, Mark and Tate
        if (!["sarah", "mark", "tate"].includes(String(me.first))) return json({ ok: false, error: "The holds dashboard is for Sarah, Mark and Tate." });
        const HS = await import("../_shared/holdstats.ts");
        if (kind === "holdstats") return json(await HS.holdStats(body));
        const r = await HS.holdSetDoneBy(body, { name: String(me.name) });
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'hold done by', ${sql.json({ id: body.id ?? null, who: body.who ?? null, ok: r.ok } as never)})`.catch(() => {});
        return json(r); }
      if (kind === "holdinv") return json(await (await import("../_shared/holdefc.ts")).holdEfcInvoices(body.members)); // 16 Dec 2026: the family's coming EFC payments for the hold form
      if (kind === "holdefc") return json(await (await import("../_shared/holdefc.ts")).holdEfcFind(body.q)); // 11 Dec 2026 (Tate): fill the hold form from EFC
      if (kind === "holdnew") { // 11 Dec 2026 (Mark): the hold request form inside AMA OS
        const SD = await import("../_shared/send.ts");
        if (!(await SD.owns("holds"))) return json({ ok: false, useOld: true, error: "Holds still run through the hub today, so please use the old hold form for now." });
        const HF = await import("../_shared/holdflow.ts"), r = await HF.holdLogNew({ name: String(me.name) }, { ...body, staff: String(me.name) });
        if (r.ok) await askHubToCopy(me.name);
        if (r.ok && (r as { id?: string }).id && body.doneBy) { const HS = await import("../_shared/holdstats.ts"); // 17 Dec 2026 (Tate): who dealt with the family, if not the person logging it
          if (HS.person(body.doneBy) && HS.person(body.doneBy) !== HS.person(me.name)) await HS.holdSetDoneBy({ id: (r as { id?: string }).id, who: body.doneBy }, { name: String(me.name) }).catch(() => null); }
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'holdnew (native)', ${sql.json({ id: (r as { id?: string }).id, ok: r.ok } as never)})`;
        return json(r);
      }
      if (["apprhold", "holdaction", "holdextend"].includes(kind) && (kind !== "holdaction" || ["approve", "decline", "resend"].includes(String(body.act)))) {
        const HF = await import("../_shared/holdflow.ts"), SD = await import("../_shared/send.ts");
        if (await SD.owns("holds")) {
          const who = { name: String(me.name), first: me.first };
          const r = kind === "holdextend" ? await HF.holdExtendNative(who, body) : String(body.act) === "resend" ? await HF.holdResend(who, String(body.id ?? ""))
            : await HF.holdDecide(who, { ...body, yes: kind === "apprhold" ? body.yes : String(body.act) === "approve" });
          if (r.ok) await askHubToCopy(me.name);
          await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " " + String(body.act ?? "") + " (native)"}, ${sql.json({ id: body.id, ok: r.ok, error: (r as { error?: string }).error ?? null } as never)})`;
          return json(r);
        }
      }
      // 11 Dec 2026 (Mark): the After-trial check screen runs in AMA OS itself (list from AMA OS's own GHL trial copy, save as above), so staff
      // who only use AMA OS (Martyn, Oscar) never need the hub. Mark and Tate first; everyone else once Mark has checked it.
      // 11 Dec 2026 (Mark: "keep going"): the management dashboard's numbers from AMA OS (matched the hub on every period, last week, the trend
      // and the snapshot). Campaigns, Close the sale, referrals, targets, student numbers and the year view still come from the hub's own result.
      // 12 Dec 2026 (Mark: "this is very slow to load"): the management dashboard opens at once from this person's last copy of each part
      // (numbers, money waiting, holiday camp, grading pace, Christmas roster). A copy older than its limit is rebuilt in the background and
      // the next open shows it; Refresh (fresh: true) always rebuilds. The rebuild asks this same function with the person's own sign-in.
      if (kind === "stucard") { // 12 Dec 2026 (Mark: "6 seconds"): the student record from AMA OS's own copies, at once; the hub-only tabs come from its record, kept an hour
        const SC = await import("../_shared/stucard.ts");
        if (SC.VIEW.includes(me.first) || me.role === "owner") {
          const nm = String(body.name ?? ""), nat = await SC.stuCardNative(nm, SC.NOMONEY.includes(me.first), String(body.school ?? "")).catch(() => null);
          if (nat && nat.ok) {
            let ex = await SC.hubExtrasSaved(nm).catch(() => null);
            if (!ex || body.fresh) { const p = (hubCall(me.name, String(me.login ?? ""), { kind: "stucard", name: nm, school: body.school ?? "" }) as Promise<Record<string, unknown>>)
                .then((h) => h && h.ok ? SC.hubExtrasSave(nm, h) : null).catch(() => null);
              if (!ex) (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p); else await p; if (body.fresh) ex = await SC.hubExtrasSaved(nm).catch(() => ex); }
            return json(SC.mergeHubExtras(nat as Record<string, unknown>, ex));
          }
        }
      }
      const MG_SWR: Record<string, number> = { mgmt: 600, mgmtextra: 600, camphub: 60, gradepace: 900, xmashub: 900 };
      if (MG_SWR[kind] && !body._swr && !body.month && !body.week && (MGMT_NATIVE.includes(me.first) || can(me, "mgmt") || me.role === "owner")) {
        const ck = "mgswr:" + kind + ":" + me.first, auth = req.headers.get("authorization") ?? "", apikey = req.headers.get("apikey") ?? "";
        const build = async () => { const r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-dash", { method: "POST", headers: { "content-type": "application/json", authorization: auth, apikey, origin: req.headers.get("origin") ?? "https://ama-os.train-ama.com" }, body: JSON.stringify({ act: "hub", fresh: true, body: { ...body, fresh: true, _swr: true } }) }); // the hub step reads fresh from the outside (b.fresh), not body.fresh // 21 Dec 2026: always fresh, or it re-saved the hub's own old copy (Hakan saw Sunday's camp list on Monday)
          const j = await r.json() as Record<string, unknown>; if (j && j.ok) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(j as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return j; };
        const hit = body.fresh ? [] : await sql`select data, extract(epoch from now() - at)::int as age from ama_os.cache where key = ${ck} and at > now() - interval '2 days'`;
        if (!hit.length) { const j = await build().catch(() => null); if (j && j.ok) return json(j); } // if building through the saved-copy step fails, it is built below as before
        else {
        // 21 Dec 2026 (Mark: Hakan saw 14 kids, Mark 18): on a camp day the camp screen is built fresh once its saved copy is over 2 minutes old
        // 23 Dec 2026 (Tate: "holiday camp screen takes too long to load"): the screen now shows the saved copy at once and asks again a few
        //  seconds later (camp.later), so only an older screen still waits here for the hub (about 10 seconds)
        if (kind === "camphub" && Number(hit[0].age) > 120 && body.later) { const p = build().catch(() => null); (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p);
          return json({ ...(hit[0].data as Record<string, unknown>), savedCopy: true, savedAge: Number(hit[0].age), refreshing: true }); }
        if (kind === "camphub" && Number(hit[0].age) > 120) { const j = await build().catch(() => null); if (j && j.ok) return json(j); }
        if (Number(hit[0].age) > MG_SWR[kind]) { const p = build().catch(() => null); (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p); }
        return json({ ...(hit[0].data as Record<string, unknown>), savedCopy: true, savedAge: Number(hit[0].age) }); }
      }
      if (kind === "amasso" || kind === "bbcalls" || kind === "bbcallout" || kind === "bbcsignup") { // 27 Dec 2026 (Tate): the Toolkit links, by AMA OS
        const TK = await import("../_shared/toolkit.ts");
        if (kind === "amasso") return json(await TK.tkSso({ name: String(me.name), mobile: await phoneOf(me.email) }, body.next));
        if (kind === "bbcalls") return json(await TK.bbCalls());
        if (kind === "bbcallout") { const r = await TK.bbCallOut(body); if (r.ok) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'grading call', ${sql.json({ student: String(body.student), outcome: String(body.outcome) } as never)})`; return json(r); }
        if (await TK.bbcOwned()) return json(await TK.bbcSignups({ name: String(me.name), first: me.first }, body)); // until then the hub keeps the list, so nothing is added twice
      }
      if (kind === "reclog") { const RL = await import("../_shared/reclog.ts"); if (await RL.recOwned()) return json(await RL.recLog(body, { name: String(me.name), first: me.first })); } // 27 Dec 2026: the recommendation log
      if (kind === "refrw") { // 12 Dec 2026 (Mark): referral gift card thank-yous (Referrals screen). Mark and Tate first; everyone with Referrals once switched on.
        const RR = await import("../_shared/refreward.ts");
        if (!HUB_PREVIEW.includes(me.first) && !(await RR.owned())) return json({ ok: false, error: "This is with Mark and Tate first." });
        return json(body.act ? await RR.staffAct({ name: String(me.name) }, body) : await RR.staffList());
      }
      if (kind === "absaction") { // 12 Dec 2026: Absent follow-up actions by AMA OS (the family texts they used to send stay off, as in the hub)
        const AA = await import("../_shared/absact.ts"); const r = await AA.absActionNative({ name: String(me.name), role: String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? "") }, body); if (r.ok) await askHubToCopy(me.name); return json(r);
      }
      if (kind === "refaction") { // 12 Dec 2026: done by AMA OS once it owns the referral texts (switched with the hub's at the same moment); the hub's until then
        const RA = await import("../_shared/refact.ts");
        if (await RA.refOwned()) { const r = await RA.refActionNative({ name: String(me.name) }, body); if (r.ok) await askHubToCopy(me.name); return json(r); }
      }
      // 12 Dec 2026 (Mark: "everything in OS needs to be instant"): screens the hub still builds, read only, answered from a saved copy at once
      // (per person and per request) and refreshed in the background, the same way as the management dashboard. Only plain reads (no act, or a
      // list/get/view act); anything that changes something always goes straight through.
      const RD_SWR: Record<string, number> = { upcoming: 90, evcal: 300, curr: 600, skills: 600, stars: 300, ihub: 300, mhub: 300, instrday: 300, perflog: 300, epblist: 300, gradelist: 120,
        preplist: 300, prepview: 300, partylinks: 600, gcget: 300, gcwho: 300, gnums: 600, gmoney: 600, cgd: 300, pno: 300, promo: 600 };
      if (RD_SWR[kind] && !body._swr && (!body.act || /^(list|get|view|day|load|read|month|week)$/.test(String(body.act)))) {
        const { sha256 } = await import("../_shared/amaos.ts"), { fresh: _f, nonce: _n, ...plain } = body as Record<string, unknown>;
        const ck = "rdswr:" + kind + ":" + String(me.login ?? me.first) + ":" + (await sha256(JSON.stringify(plain))).slice(0, 16), auth = req.headers.get("authorization") ?? "", apikey = req.headers.get("apikey") ?? "";
        const build = async () => { const r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-dash", { method: "POST", headers: { "content-type": "application/json", authorization: auth, apikey, origin: req.headers.get("origin") ?? "https://ama-os.train-ama.com" }, body: JSON.stringify({ act: "hub", fresh: true, body: { ...body, fresh: true, _swr: true } }) }); // the hub step reads fresh from the outside (b.fresh), not body.fresh // 21 Dec 2026: always fresh, or it re-saved the hub's own old copy (Hakan saw Sunday's camp list on Monday)
          const j = await r.json() as Record<string, unknown>; if (j && j.ok) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(j as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return j; };
        const hit = body.fresh ? [] : await sql`select data, extract(epoch from now() - at)::int as age from ama_os.cache where key = ${ck} and at > now() - interval '1 day'`;
        if (!hit.length) { const j = await build().catch(() => null); if (j) return json(j); }
        else {
          if (Number(hit[0].age) > RD_SWR[kind]) { const p = build().catch(() => null); (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(p); }
          return json({ ...(hit[0].data as Record<string, unknown>), savedCopy: true, savedAge: Number(hit[0].age) });
        }
      }
      if (kind === "mgmt" && (MGMT_NATIVE_ALL || MGMT_NATIVE.includes(me.first)) && !body.month && !body.week) {
        const M = await import("../_shared/mgmtbuild.ts");
        const G = await import("../_shared/ghl.ts"), [nat, hub] = await Promise.all([(body.fresh ? M.mgmtNative() : G.cached("mgmt_native_v1", 300, () => M.mgmtNative())).catch(() => null), hubCall(me.name, String(me.login ?? ""), { kind: "mgmt", fresh: !!body.fresh })]) as [Record<string, any>, Record<string, any>];
        if (!hub || !hub.ok || hub.noMoney || !nat || !nat.periods) return json(hub); // AMA OS's numbers failed: the hub's, as before
        const keep = (h: Record<string, any> | undefined, n: Record<string, any>) => ({ ...n, campaigns: n.campaigns ?? h?.campaigns, chase: n.chase ?? h?.chase, referrals: n.referrals ?? h?.referrals }); // 12 Dec 2026: all matched the hub
        const periods: Record<string, unknown> = {}; ["7", "30", "90"].forEach((k2) => { periods[k2] = keep(hub.periods?.[k2], nat.periods[k2]); });
        return json({ ...hub, periods, prev: nat.prev, lastWeek: { ...keep(hub.lastWeek, nat.lastWeek) }, trend: nat.trend, snapshot: { ...hub.snapshot, ...nat.snapshot },
          targets: nat.targetsNative ?? hub.targets, notes: [...(hub.notes ?? []), ...nat.notes], generated: nat.generated, generatedText: nat.generatedText, cached: false, native: true });
      }
      // 12 Dec 2026 (Mark: "build this entire system ... native to the OS"): Money waiting right now and the requests numbers from AMA OS's
      // own lists; grading, team activity and data health still from the hub's result until those are AMA OS's own.
      // 12 Dec 2026 (Mark: "keep going"): these reports matched the hub on Mark's login, so they're AMA OS's for everyone the hub shows them to
      // (hub mgmtCanSee_ / payCan_; Laurie and Phu, who see them without money, still get the hub's stripped version)
      const MG_VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "tate"], PAY_VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "tate"];
      if (kind === "failpay" && PAY_VIEW.includes(me.first)) { // 12 Dec 2026: failed payments done by AMA OS (Mark and Tate first)
        const R = await import("../_shared/reports.ts");
        if (String(body.act ?? "list") === "log") { const r = await R.failPayLog({ name: String(me.name) }, body); if (r.ok) await askHubToCopy(me.name); return json(r); }
        const r = await R.failPayNative(me.first).catch(() => null); if (r && r.ok) return json(r); }
      if (["efclive", "efcchecks", "mediaopt", "retention"].includes(kind) && (MG_VIEW.includes(me.first) || kind === "mediaopt") && !body.fresh && !body.run && !body.sync && !body.act) { // 12 Dec 2026: shown by AMA OS from the tabs the hub sends (Mark and Tate first); the hub's if they haven't arrived
        const R = await import("../_shared/reports.ts"); const r = await (kind === "efclive" ? R.efcLiveNative() : kind === "efcchecks" ? R.efcChecksNative(me.first) : kind === "mediaopt" ? R.mediaoptNative() : R.retentionNative()).catch(() => null); if (r && r.ok) return json(r); }
      if (kind === "ytd" && MG_VIEW.includes(me.first)) { const R = await import("../_shared/reports.ts"); const r = await R.ytdNative().catch(() => null); if (r && r.ok) return json(r); } // 12 Dec 2026: year to date done by AMA OS (the hub's if its Targets tab hasn't arrived)
      if (kind === "mgmtextra" && MGMT_NATIVE.includes(me.first)) {
        const X = await import("../_shared/mgmtextra.ts"), G = await import("../_shared/ghl.ts");
        // 12 Dec 2026 (Mark: "why is this still so glitchy?"): the hub's part (grading, team, data health) can take a minute or more to build, so it waits at most 25 seconds; past that the hub's last answer is used and the new one is saved when it arrives
        const hubP = hubCall(me.name, String(me.login ?? ""), { kind: "mgmtextra", fresh: !!body.fresh }).then(async (h) => { if (h && (h as Record<string, unknown>).ok) await sql`insert into ama_os.cache (key, data, at) values ('mgx_hub', ${sql.json(h as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return h; });
        const hubOr = Promise.race([hubP, new Promise((ok) => setTimeout(() => ok(null), 25000))]).then(async (h) => { if (h) return h; (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(hubP.catch(() => null));
          return (await sql`select data from ama_os.cache where key = 'mgx_hub'`)[0]?.data ?? null; });
        const [nat, hub] = await Promise.all([(body.fresh ? X.mgmtExtraNative() : G.cached("mgmtextra_native_v1", 300, () => X.mgmtExtraNative())).catch(() => null), hubOr]) as [Record<string, any> | null, Record<string, any>];
        if (!hub || !hub.ok) return json(nat ? { ...nat, native: true, hubLate: true } : (hub ?? { ok: false, error: "Still loading. Try again in a minute." }));
        if (!nat) return json(hub);
        const o: Record<string, any> = { ...hub, native: true }; for (const n of ["close", "absent", "newmem", "holds", "req", "team"]) if (nat[n]) o[n] = nat[n];
        return json(o);
      }
      if ((kind === "check" || kind === "checksave") && (HUB_PREVIEW.includes(me.first) || !!PROGRAM_ONLY[me.first] || can(me, "mgmt") || me.role === "owner")) { // 11 Dec 2026: managers and owners too (Mark)
        if (kind === "checksave") return await checkSaveNow({ id: String(body.id ?? ""), attended: String(body.attended ?? ""), rec: body.rec == null ? null : String(body.rec), notes: body.notes == null ? null : String(body.notes) });
        return json(programOnly(me.first, kind, await checkDayNative(String(body.loc ?? ""), String(body.date ?? ""))));
      }
      if ((NATIVE.holds && kind === "holdaction") || (NATIVE.cancels && kind === "cxaction") || (NATIVE.newmembers && kind === "nmaction")) {
        const hr = String((await sql`select coalesce(hub_role, '') as r from ama_os.staff where email = ${me.email}`)[0]?.r ?? ""), who = { name: String(me.name), first: me.first, role: String(me.role) };
        const r = kind === "holdaction" ? await holdAction(body, who) : kind === "cxaction" ? await cancelAction(body, who, hr) : await newMemberAction(body, who, hr);
        if (r && r.ok) { const k = Deno.env.get("AMAOS_SYNC_KEY") ?? ""; // ask the hub to copy the change into its sheet now (it also does every 5 minutes)
          const p = fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key: k, who: me.name, act: "outbox" }) }).then((x) => x.text()).catch(() => "");
          const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); else await p; }
        if (r) { await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${kind + " " + String(body.act) + " (native)"}, ${sql.json({ body, ok: r.ok, error: (r as { error?: string }).error ?? null } as never)})`; return json(r); }
      }
      // 8 Dec 2026 (Tate: "loading families takes forever"): the hub takes 9 to 15 seconds to build a family card, so each staff member's
      // last copy of each card is kept for 7 days and shown at once; the page then asks again with fresh: true and redraws if it changed.
      if (kind === "family" && Object.keys(body).every((k) => k === "kind" || k === "key")) {
        const ck = "famcard:" + me.first + ":" + String(body.key ?? "").slice(0, 120);
        const hit = fresh ? [] : await sql`select data, at from ama_os.cache where key = ${ck} and at > now() - interval '7 days'`;
        const out = hit.length ? { ...(hit[0].data as Record<string, unknown>), cachedAt: new Date(hit[0].at as string).toISOString() } : await hubCall(me.name, String(me.login ?? ""), body);
        if (!hit.length && out.ok) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${hit.length ? "hub family (saved copy)" : "hub family"}, ${sql.json({ body, ok: !!out.ok, error: (out as { error?: string }).error ?? null } as never)})`;
        return json(out);
      }
      const ttl = body.act && body.act !== "list" && !(HUB_READ_ACTS[kind] ?? []).includes(String(body.act)) ? 0 : HUB_READ[kind];
      if (ttl) {
        const ck = hubKey(me.first, body), hit = await sql`select data, at from ama_os.cache where key = ${ck}`;
        const age = hit.length ? Date.now() - new Date(hit[0].at as string).getTime() : Infinity;
        // 27 Nov 2026: always show the saved copy at once (the screen then asks again with fresh: true and redraws if anything changed).
        if (!fresh && hit.length && age < Math.max(ttl, 86400) * 1000) {
          const d = { ...(hit[0].data as Record<string, unknown>) }; delete d._req;
          return json(await promoEfc(kind, programOnly(me.first, kind, await pvMyavail(kind, pvOn, { ...d, cachedAt: new Date(hit[0].at as string).toISOString() }, String(me.name)))));
        }
        const out = await hubCall(me.name, String(me.login ?? ""), body); if (out.ok) await hubSave(ck, { ...out, _req: body }); // _req: what to ask the hub when warming this copy
        return json(await promoEfc(kind, programOnly(me.first, kind, await pvMyavail(kind, pvOn, out, String(me.name)))));
      }
      const out = await promoEfc(kind, await hubCall(me.name, String(me.login ?? ""), body));
      // 7 Dec 2026: a change made through the hub: ask it to send that tab now, so AMA OS's own lists show it straight away
      const PUSH: Record<string, string> = { promo: "Promo hand-outs|Promo attendance|Promo joins|Promo follow-ups|Promotions", prepadd: "Prep bookings", preppaid: "Prep bookings", pno: "PNO events|PNO bookings", cgd: "Community Growth Days|CGD people", epbsave: "Staff documents", epbnewstaff: "Staff documents", evcal: "Events calendar|Community Growth Days", ldg: "LD grading", campupdate: "Camp bookings", campcash: "Camp bookings", campapprove: "Camp roster|Camp roster log", campswap: "Camp roster|Camp roster log", campmove: "Camp bookings", campedit: "Camp bookings", campaddday: "Camp bookings", holdaction: "Holds", holdextend: "Holds", holdrecord: "Holds", cxaction: "Cancellations", cxapprove: "Cancellations", cancel: "Cancellations", cxdone: "Cancellations", cxfast: "Cancellations",
        nmaction: "New members", shifts: "Shift offers", trialbook: "Hub trial bookings", trialff: "Hub trial bookings", trialmove: "Hub trial bookings", payclosed: "Closed dates", headleave: "Head leave", traindecide: "Training requests", reqact: "Requests received", reqadd: "Requests received", refaction: "Referral history", absaction: "Absentees", abstext: "Absentees", absnsi: "Abs extras", checksave: "Trial follow-up", chaseaction: "Sales chase", stockmove: "Stock", stockitem: "Stock", shopcheckout: "Stock", shopcancel: "Stock", pvbook: "Private bookings", pvstatus: "Private bookings", pvavail: "Private availability", pvaddinst: "Private instructors", printreq: "Print requests", hubreq: "Hub change requests", replydone: "Lead sources", replyundo: "Lead sources", followupdone: "Trial follow-up" };
      if (out.ok && PUSH[kind]) { const p = fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow", body: JSON.stringify({ kind: "amaoswrite", key: Deno.env.get("AMAOS_SYNC_KEY") ?? "", who: me.name, act: "push", tabs: PUSH[kind] === "Abs extras" ? ["Absentees", "Abs extras"] : PUSH[kind].split("|") }) }).then((x) => x.text()).catch(() => "");
        const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); else await p; }
      if ((HUB_LOOKUP[kind] ?? []).includes(String(body.act)) || kind === "epbtoken" || kind === "trialinfo" || (kind === "headleave" && body.preview) || (kind === "camplink" && body.preview)) return json(out); // a look-up, not a change
      if (!["trialslots", "trialfind"].includes(kind)) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${"hub " + kind}, ${sql.json({ body: kind === "ppf" && body.data ? { ...body, data: "(their goals)" } : Array.isArray(body.files) ? { ...body, files: (body.files as { name?: string }[]).map((f) => f.name) } : body, ok: !!out.ok, error: out.error ?? null } as never)})`;
      // 27 Nov 2026: saved copies are kept (no longer cleared), so the next screen still opens at once; it refreshes itself straight after.
      return json(out);
    }

    if (b.act === "checksave") {
      // Preview on Mark's login only (26 Nov 2026). Saved by the hub, exactly as if done in the hub.
      if (!hubOn) return json({ ok: false, error: "Not switched on for you yet." }, 403);
      return await checkSaveNow(b as { id?: string; attended?: string; rec?: string; notes?: string });
    }
    if (b.act === "list") return json(await list(String((b as { kind?: string }).kind ?? ""), money, mgmt || me.role === "owner"));
    if (b.act === "photos") { // 8 Dec 2026 (Tate): students' profile photos (from the Toolkit, kept by AMA OS) for any signed-in staff member
      const pb = b as { names?: unknown; refs?: unknown; fam?: unknown };
      if (pb.fam) return json({ ok: true, fam: await famPhotos(String(pb.fam)) });
      return json({ ok: true, photos: await photosFor(Array.isArray(pb.names) ? pb.names as string[] : [], Array.isArray(pb.refs) ? pb.refs as string[] : []) });
    }
    if (b.act === "famq" && !familyOk(me)) return json({ ok: false, error: "Family details need the Family, Trials, Book or Calls screen (Staff access)." }, 403); // 22 Dec 2026 (security review M1)
    if (b.act === "famq") { // 8 Dec 2026 (Tate): Find a family as you type, from AMA OS's own EFC copy (refreshed from EFC through the day and every night)
      // plus the hub's trial bookings, searched in the database so only the matches come back. The family card itself still opens through the hub.
      const q = String((b as { q?: string }).q ?? "").trim(), ql = q.toLowerCase().replace(/[%_\\]/g, ""), qd = q.replace(/\D/g, "");
      if (ql.length < 2 && qd.length < 6) return json({ ok: true, items: [] });
      const like = "%" + ql + "%", dl = "%" + qd.slice(-9) + "%", byNum = qd.length >= 6, byName = ql.replace(/[^a-z]/g, "").length >= 2;
      const rows = await sql`
        select 'efc' as src, m->>'Student' as kid, m->>'Parent' as parent, m->>'Mobile' as mobile, m->>'School' as school, m->>'Email' as email
        from ama_os.cache c cross join lateral jsonb_array_elements(c.data->'rows') m
        where c.key like 'efc_school_%' and ((${byNum} and regexp_replace(coalesce(m->>'Mobile', ''), '[^0-9]', '', 'g') like ${dl})
          or (${byName} and (lower(coalesce(m->>'Student', '')) like ${like} or lower(coalesce(m->>'Parent', '')) like ${like} or lower(coalesce(m->>'Email', '')) like ${like} or lower(coalesce(m->>'Reference', '')) like ${like})))
        union all
        select 'trial', data->>'Child', data->>'Parent', data->>'Mobile', data->>'School', data->>'Email' from ama_os.mirror
        where source = 'Hub trial bookings' and ((${byNum} and regexp_replace(coalesce(data->>'Mobile', ''), '[^0-9]', '', 'g') like ${dl})
          or (${byName} and (lower(coalesce(data->>'Child', '')) like ${like} or lower(coalesce(data->>'Parent', '')) like ${like})))
        limit 300`;
      const fams = new Map<string, { key: string; title: string; mobile: string; school: string; email: string; kids: string[]; srcs: string[]; rank: number }>();
      for (const r of rows) {
        const m9 = last9(r.mobile); if (m9.length !== 9) continue; // the family card is found by mobile
        const f = fams.get(m9) ?? { key: "0" + m9, title: "", mobile: "0" + m9.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3"), school: "", email: "", kids: [], srcs: [], rank: 9 };
        const parent = String(r.parent ?? "").trim(), kid = String(r.kid ?? "").trim();
        if (!f.title || (r.src === "efc" && parent)) f.title = parent || f.title || kid;
        if (!f.school && r.school) f.school = String(r.school);
        if (!f.email && /@/.test(String(r.email ?? ""))) f.email = String(r.email).trim(); // 17 Dec 2026: for "Email them" in the Ctrl+K search
        if (kid && !f.kids.some((k) => k.toLowerCase() === kid.toLowerCase())) f.kids.push(kid);
        const src = r.src === "efc" ? "efcparent" : "trial"; if (!f.srcs.includes(src)) f.srcs.push(src);
        const words = (parent + " " + kid).toLowerCase().split(/\s+/);
        f.rank = Math.min(f.rank, byNum ? 0 : words.some((w) => w.startsWith(ql)) ? 1 : 2) - (r.src === "efc" ? 0.5 : 0);
        fams.set(m9, f);
      }
      const items = [...fams.values()].sort((x, y) => x.rank - y.rank || x.title.localeCompare(y.title)).slice(0, 30).map(({ rank: _r, ...f }) => f);
      return json({ ok: true, items, more: fams.size > 30 });
    }
    if (b.act === "find" && !familyOk(me)) return json({ ok: false, error: "Family details need the Family, Trials, Book or Calls screen (Staff access)." }, 403); // 22 Dec 2026 (security review M1)
    if (b.act === "find") {
      const q = String(b.q ?? "").trim().slice(0, 60);
      if (q.replace(/\s/g, "").length < 2) return json({ ok: false, error: "Type at least 2 letters, or a mobile number." });
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'lookup', ${sql.json({ q })})`;
      return json({ ok: true, ...(await find(q, money)) });
    }
    return json({ ok: true, me: { name: me.name, role: me.role, check: hubOn, hub: hubOn }, ...(await dashFast(money)) });
  } catch (e) {
    return json({ ok: false, error: "Something went wrong. Please try again.", detail: String((e as Error).message ?? e).slice(0, 200) }, 500);
  }
});

/** 8 Dec 2026: compare two list answers. Arrays are matched on id / key / cid / opp; reports counts, ids on one side only, fields that differ and whether the order matches. */
function listDiff(a: Record<string, unknown>, b: Record<string, unknown>) {
  const out: Record<string, unknown> = {}, idOf = (x: Record<string, unknown>) => String(x.id ?? x.key ?? x.opp ?? x.cid ?? JSON.stringify(x).slice(0, 60));
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k], y = b[k];
    if (Array.isArray(x) || Array.isArray(y)) {
      const xa = (Array.isArray(x) ? x : []) as Record<string, unknown>[], ya = (Array.isArray(y) ? y : []) as Record<string, unknown>[];
      const xm = new Map(xa.map((r) => [idOf(r), r])), ym = new Map(ya.map((r) => [idOf(r), r]));
      const onlyOs = [...xm.keys()].filter((i) => !ym.has(i)), onlyHub = [...ym.keys()].filter((i) => !xm.has(i)), fields: Record<string, string[]> = {};
      for (const [i, r] of xm) { const h = ym.get(i); if (!h) continue; for (const f of new Set([...Object.keys(r), ...Object.keys(h)])) if (JSON.stringify(r[f] ?? "") !== JSON.stringify(h[f] ?? "")) (fields[f] ??= []).push(i); }
      const same = xa.map(idOf).filter((i) => ym.has(i)).join("|") === ya.map(idOf).filter((i) => xm.has(i)).join("|");
      out[k] = { os: xa.length, hub: ya.length, onlyOs: onlyOs.slice(0, 15), onlyHub: onlyHub.slice(0, 15), fields: Object.fromEntries(Object.entries(fields).map(([f, ids]) => [f, { n: ids.length, ids: ids.slice(0, 5) }])), sameOrder: same };
    } else if (k !== "native" && k !== "cachedAt" && JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)) out[k] = { os: typeof x === "object" ? "object" : x, hub: typeof y === "object" ? "object" : y };
  }
  return out;
}
