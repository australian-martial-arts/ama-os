// 18 Dec 2026 (Tate: "separate all permissions to view and edit"): every screen has View ("s.<id>") and Edit ("e.<id>").
// View lets someone open a screen; Edit lets them change anything on it. The server refuses a change on a screen someone can only view.
// Managers (role full/owner) and anyone with Admin can always edit. The whole check is off until Mark (or Tate) switches it on in
// Staff access (setting 'edit_perms'), so Edit can be ticked for people first and nobody is stopped mid-shift.
import { sql } from "./amaos.ts";

type Me = { role?: string; perms?: string[] };
let ON: { v: boolean; at: number } = { v: false, at: 0 };

const EDIT_LIVE = false; // 18 Dec 2026 (Tate): held off in code while Edit is ticked for people (the switch in Staff access didn't save)
export async function editOn(fresh = false): Promise<boolean> {
  if (!EDIT_LIVE) return false;
  if (!fresh && Date.now() - ON.at < 30000) return ON.v;
  const r = await sql`select value from ama_os.settings where key = 'edit_perms'`.catch(() => []);
  ON = { v: String(r[0]?.value ?? "") === "on", at: Date.now() };
  return ON.v;
}
export async function editSet(on: boolean, by: string) {
  await sql`insert into ama_os.settings (key, value, set_by) values ('edit_perms', ${on ? "on" : "off"}, ${by})
    on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  ON = { v: on, at: Date.now() };
}
export function editFree(me: Me) { const p = me.perms ?? []; return p.includes("admin") || ["full", "owner"].includes(String(me.role ?? "")); }
/** True if this person may change things on any one of these screens. */
export async function canEdit(me: Me, ids: string[]) {
  if (editFree(me) || !(await editOn())) return true;
  const p = me.perms ?? []; return ids.some((id) => p.includes("e." + id));
}
export const VIEW_ONLY = "View only: you can look at this screen but not change it. Ask Mark to tick Edit for you (Staff access).";

const lc = (v: unknown) => String(v ?? "").toLowerCase();
const TRIALS = ["book", "trials", "today", "check", "close", "family"];
/** Hub kinds that only ever change something, and the screens they belong to (Edit on any one of them is enough). */
const WRITE: Record<string, string[]> = {
  holdnew: ["holds", "appr", "family"], holdefc: ["holds", "appr", "family"], holdinv: ["holds", "appr", "family"], holddoneby: ["holds", "appr", "family"],
  holdaction: ["holds", "appr", "family"], holdextend: ["holds", "appr", "family"], holdrecord: ["holds", "appr", "family"], apprhold: ["appr", "holds"],
  cxapprove: ["cancels", "appr", "family"], cxsent: ["cancels", "appr", "family"], cxaction: ["cancels", "appr", "family"], cancel: ["cancels", "appr", "family"],
  cxdone: ["cancels", "appr", "family"], cxfast: ["cancels", "appr", "family"],
  mcdone: ["changes", "holds", "cancels", "family"], mcstart: ["changes", "holds", "cancels", "family"], upclass: ["moves", "changes"],
  eosreply: ["appr"], traindecide: ["appr", "skillq"],
  partyupdate: ["parties"], partyadd: ["parties"], partysettings: ["parties"], partysupplier: ["parties"],
  checksave: ["check", "today"], reqact: ["requests"], reqadd: ["requests", "family", "email", "texts"], mkreq: ["requests", "family", "email", "texts"],
  trialbook: TRIALS, trialcallback: TRIALS, trialcall24: TRIALS, trialmove: TRIALS, trialremove: TRIALS, trialff: TRIALS, tcabsenttext: TRIALS, tcresend: TRIALS,
  reclog: TRIALS, stockmove: ["shop"], stockitem: ["shop"], shopcancel: ["shop"], shopcheckout: ["shop"],
  epbtoken: ["epb"], epbnewstaff: ["epb"], epbsave: ["epb"],
  payshift: ["pay", "matside"], payshiftdel: ["pay", "matside"], payextra: ["pay", "matside"], payleaveact: ["pay", "matside", "appr"], paycoverset: ["pay", "matside"],
  chaseaction: ["myday", "family"], followupdone: ["myday", "family"], replydone: ["myday", "texts", "email"], replyundo: ["myday", "texts", "email"],
  nmaction: ["newmem"], refaction: ["referrals"],
  absaction: ["absent"], abstext: ["absent"], abslogin: ["absent"], absnsi: ["absent"],
  gradesave: ["grading", "ldg", "cgd"], gradefix: ["grading", "ldg", "cgd"], gradesend: ["grading", "ldg", "cgd"], gcans: ["grading", "cgd"], gcask: ["grading", "cgd"],
  pvbook: ["privates"], pvstatus: ["privates"], pvaddinst: ["privates"],
  campupdate: ["camp"], campapprove: ["camp"], campswap: ["camp"], campmove: ["camp"], camplink: ["camp"], campcash: ["camp"], campcomp: ["camp"], camptopup: ["camp"], campcoset: ["camp"], campchild: ["camp"], campresend: ["camp"], camprefund: ["camp"],
  camptexts: ["camp"], campaddday: ["camp"], campedit: ["camp"],
  mdspam: ["myday"], prepadd: ["prep", "prepday"], preplink: ["prep", "prepday"], preppaid: ["prep", "prepday"], prepsess: ["prep", "prepday"],
  pnotexts: ["pno"], execaction: ["mgmtd"], execemail: ["mgmtd"], execnote: ["mgmtd"], famnote: ["family"],
};
/** Hub kinds that read or change depending on body.act (or body.op): the reads are listed, anything else is a change. */
const MIXED: Record<string, { field?: string; reads: string[]; mine?: string[]; screens: string[] }> = {
  pno: { reads: ["", "list", "event", "member", "units"], screens: ["pno"] },
  cgd: { reads: ["", "list", "event", "member", "units"], screens: ["cgd"] },
  upd: { reads: ["", "list"], screens: ["updates"] },
  moves: { reads: ["", "list", "revenue"], screens: ["moves"] },
  evcal: { reads: ["", "list", "msgs", "themes"], screens: ["evcal"] },
  promo: { reads: ["", "list", "people", "pinfo", "briefing", "checks", "day", "recinfo", "wins"], screens: ["promos"] },
  partners: { reads: ["", "list"], screens: ["partners"] },
  mhub: { reads: ["", "find", "family", "makeups", "photos", "photo", "extra", "team"], screens: ["mhub", "mhadmin"] },
  stars: { reads: ["", "cfg", "family"], screens: ["stars", "mhub"] },
  staff: { reads: ["", "list", "get", "me"], screens: ["staffm", "staffcfg", "epb", "skillq"] },
  staffcfg: { reads: ["", "get"], screens: ["staffcfg"] },
  ldg: { reads: ["", "list", "candidates"], screens: ["ldg"] },
  hubreq: { reads: ["", "list"], mine: ["add"], screens: ["hubreq"] },
  printreq: { reads: ["", "list", "preview"], mine: ["add"], screens: ["printreq"] },
  failpay: { reads: ["", "list"], screens: ["failpay"] },
  shifts: { reads: ["", "list", "count"], mine: ["claim", "withdraw"], screens: ["shifts", "replace", "pay"] },
  curr: { reads: ["", "list"], screens: ["ihub", "bjjcurr", "bbccurr"] },
  skills: { reads: ["", "mine", "queue"], mine: ["request"], screens: ["skillq"] },
  ppf: { reads: ["", "mine", "get", "cal"], mine: ["book", "cancelbook"], screens: ["staffm", "skillq", "pay"] },
  winback: { field: "op", reads: ["", "list"], screens: ["retention"] },
  bbcsignup: { reads: ["", "list"], screens: ["grading", "ldg"] },
  // 18 Dec 2026 (Tate: "make sure they all work"): checked against every button that calls the hub
  refrw: { reads: ["", "options"], screens: ["referrals"] }, // referral gift cards: picking from the options only reads
  liveatt: { reads: ["", "day", "search"], screens: ["attendance"] }, // add / miss change attendance
  efcatt: { reads: ["", "classes", "history", "members"], screens: ["attendance", "students", "family"] },
  payclosed: { reads: [""], screens: ["pay", "matside"] }, // add / remove a closed day
  caudit: { reads: ["", "items", "mine"], screens: ["skillq", "ihub", "staffm"] }, // class audits
  ionb: { reads: ["", "mine", "team"], mine: ["tick"], screens: ["ihub", "staffm"] }, // instructor onboarding: ticking your own steps is yours
  mvid: { reads: ["", "queue", "watch", "watchmine", "moves", "kid"], mine: ["consent", "upstart", "upchunk", "submit"], screens: ["mhadmin", "mhub", "absvideo"] },
  pnobk: { reads: ["", "list"], screens: ["pno"] }, // 23 Dec 2026: Parents' Night Out bookings in AMA OS
  clog: { field: "op", reads: ["", "list"], screens: ["myday", "family", "trials", "close", "book"] }, // call notes
};
/** The screens a hub request changes, or null if it only reads (or is someone's own: their availability, requests, My work ticks). */
export function hubWriteScreens(kind: string, body: Record<string, unknown>): string[] | null {
  if (WRITE[kind]) return WRITE[kind];
  const m = MIXED[kind]; if (!m) return null;
  const a = lc(body[m.field ?? "act"]);
  if (m.reads.includes(a) || (m.mine ?? []).includes(a)) return null;
  return m.screens;
}

/** AMA OS's own screens (not through the hub): which operations only read. Anything else is a change. */
const NATIVE: Record<string, { field?: string; reads: string[]; mine?: string[]; screens: string[] }> = {
  texts: { reads: ["", "list", "thread", "family", "calls", "why", "refresh", "read", "unread", "callaudio", "callalert", "counts", "tidy"], screens: ["texts"] },
  email: { reads: ["", "status", "list", "thread", "attachment", "suggest", "draft", "meta", "queue", "sync", "counts", "draftbyid", "draftget", "drafts", "famemails", "family", "insight", "links", "people", "tpl", "work", "replying"], screens: ["email"] },
  evck: { reads: [""], screens: ["evck", "camp", "pno"] },
  xmasroster: { reads: ["", "editors"], mine: ["myavail"], screens: ["xmasroster"] }, // saying when you can work is yours
  incidents: { reads: ["", "list", "get", "photos", "file"], mine: ["add"], screens: ["incidents"] },
  team: { reads: ["", "boot", "browse", "msgs", "thread", "search", "files", "file", "pins", "saved", "tasks", "mytasks", "activity", "guests", "task"],
    mine: ["prefs", "sub", "react", "join", "leave", "save", "post", "dm", "edit", "del", "taskupd"], screens: ["team"] }, // talking in Team is everyone's; setting it up isn't
  repl: { reads: ["", "home", "types"], screens: ["replace"] },
  lsa: { reads: [""], screens: ["lsa", "attendance"] },
};
export function nativeWriteScreens(act: string, body: Record<string, unknown>): string[] | null {
  if (act === "checksave") return ["check", "today"];
  const m = NATIVE[act]; if (!m) return null;
  const op = lc(body[m.field ?? "op"]);
  if (act === "email" && op === "modify" && ["read", "unread"].includes(lc(body.action ?? body.a))) return null; // opening a message marks it read
  if (m.reads.includes(op) || (m.mine ?? []).includes(op)) return null;
  return m.screens;
}
/** 18 Dec 2026 (Tate: "if the permission doesn't have edit things no point needing a button for edit"): the screens with anything to change. */
export const EDITABLE: string[] = [...new Set([...Object.values(WRITE).flat(), ...Object.values(MIXED).flatMap((m) => m.screens), ...Object.values(NATIVE).flatMap((m) => m.screens), "check", "today"])].sort();
