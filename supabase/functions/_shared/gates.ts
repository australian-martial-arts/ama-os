// 22 Dec 2026 (security review): permission checks for amaos-dash acts, kept here (not in index.ts) so they can be tested on their own.
import { can } from "./amaos.ts";
type Me = { first?: string; role?: string; perms?: string[] };
const OWNERS = ["mark", "tate"], MGMT = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"]; // hub MGMT.viewers

/** H1 Family emails: anything that reaches families, changes who gets them, or costs AI money needs Mark, Tate or "Send family emails".
 *  Writing, saving drafts, previewing, sending a test to yourself and reading status stay open to everyone (Mark's OK, 18 Dec). */
const FM_LOCKED = ["send", "resend", "stop", "suppress", "design", "refresh"];
export const famMailOk = (me: Me, op: string) => !FM_LOCKED.includes(op) || OWNERS.includes(String(me.first ?? "")) || can(me, "fammail");

/** M2 KPI targets and taking a family out of the GHL enquiry workflow: management only. Reading your own board stays open. */
export const mgmtOk = (me: Me) => MGMT.includes(String(me.first ?? "")) || can(me, "admin");

/** H2 Script texts: only to an Australian mobile (sendSms then only sends to a contact already in GHL), and at most 30 an hour per
 *  staff member (counted by the caller with hitLimit). */
export const scriptSmsOk = (to: string) => /^(\+?61|0)4\d{8}$/.test(to.replace(/[\s()-]/g, ""));

/** M1 Family details (parent name, mobile, email, children): staff who can open the Family screen, trials or bookings. */
export const familyOk = (me: Me) => ["s.family", "s.trials", "s.book", "s.calls", "hub"].some((p) => can(me, p));

/** 31 Dec 2026 (Tate: "for all admins"): the weekly breakdown of what a family pays for: admin staff and up, who can open the family page.
 *  Only the breakdown; every other money figure still needs the "Money figures" permission. */
export const splitOk = (me: Me) => familyOk(me) && (["admin", "full", "owner"].includes(String(me.role ?? "")) || can(me, "admin"));
