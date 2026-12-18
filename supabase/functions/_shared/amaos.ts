// Shared helpers for AMA OS edge functions. Uses the ama_os_app database login only (never service role).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import postgres from "npm:postgres@3.4.4";

export const sql = postgres(Deno.env.get("AMA_OS_DB_URL") ?? "", { max: 5, prepare: false, idle_timeout: 20, connect_timeout: 10, max_lifetime: 300 }); // 8 Dec 2026: connections renewed every 5 minutes (a connection cut by the database could leave a request waiting)
const ALLOWED = [/^https:\/\/ama-os\.train-ama\.com$/, /^https:\/\/([a-z0-9-]+\.)?ama-os\.pages\.dev$/, /^https:\/\/australian-martial-arts\.github\.io$/]; // 10 Dec 2026 (Tate): Matside (GitHub Pages)

export function cors(origin: string | null) {
  const ok = !!origin && ALLOWED.some((r) => r.test(origin));
  return {
    ok,
    headers: {
      "Access-Control-Allow-Origin": ok ? origin! : "https://ama-os.train-ama.com",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-amaos-event, x-amaos-stepup",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  };
}

export function claims(authHeader: string): Record<string, unknown> {
  try { const p = authHeader.replace(/^Bearer\s+/i, "").split(".")[1]; return JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))); }
  catch { return {}; }
}

export async function getUser(authHeader: string) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data, error } = await sb.auth.getUser();
  if (error || !data?.user) return null;
  const email = (data.user.email ?? "").toLowerCase();
  let digits = (data.user.phone ?? "").replace(/\D/g, "");
  // Toolkit logins are named after the mobile: hub-<9 digits>@staff.amatoolkit.local (0412 345 678 -> hub-412345678).
  const hub = email.match(/^hub-(\d{9})@staff\.amatoolkit\.local$/);
  if (!digits && hub) digits = "61" + hub[1];
  return { id: data.user.id, email: hub ? "" : email, digits };
}

/** 26 Nov 2026: signing in with a passkey (Supabase Auth passkeys, shared with the Toolkit) is itself a strong sign-in
 *  (the device plus face/fingerprint/PIN), so it counts as the second step for owners and admins. */
export function passkeySignIn(authHeader: string) {
  const amr = (claims(authHeader).amr ?? []) as ({ method?: string } | string)[];
  return Array.isArray(amr) && amr.some((x) => /passkey|webauthn/i.test(typeof x === "string" ? x : String(x?.method ?? "")));
}
export async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** True if this request carries a valid confirmed second step (passkey) for this user. */
export async function hasStepUp(req: Request, userId: string) {
  const t = req.headers.get("x-amaos-stepup"); if (!t) return false;
  const rows = await sql`select 1 from ama_os.stepup where token_hash = ${await sha256(t)} and user_id = ${userId} and expires_at > now()`;
  return rows.length > 0;
}

const SECOND_STEP = ["owner", "full", "admin"];
export type Staff = { name: string; role: string; email: string; first: string; login: string; perms: string[] };
/** 8 Dec 2026 (Tate): AMA OS permissions (ama_os.permissions). 'admin' means every permission.
 *  Two kinds: a switch for each screen in the menu ("s.<menu id>"), and actions/data inside screens. Edited on Staff access. */
export const SCREENS: [string, string, string][] = [ // [menu id, label, menu group]; keep in step with the menu (I and GROUPS) in site/index.html
  ["myday", "My Day", "My work"], ["team", "Team (chat and projects)", "My work"], ["xmasroster", "Christmas roster (Dec–Jan), view", "Team"], ["incidents", "Incidents", "Team"], ["myshift", "My shift (top of Home)", "My work"], ["email", "Email (info@ inbox)", "My work"], ["texts", "Texts (family SMS)", "My work"], ["today", "Today's trials", "My work"], ["check", "After-trial check", "My work"], ["appr", "Approvals", "My work"],
  ["family", "Find a family", "Families"], ["book", "Book a trial", "Families"], ["trials", "Trials", "Families"], ["close", "Close the sale", "Families"],
  ["newmem", "New members", "Families"], ["referrals", "Referrals", "Families"], ["absent", "Absent follow-up", "Families"], ["requests", "Requests to log", "Families"],
  ["holds", "Holds", "Families"], ["cancels", "Cancels", "Families"], ["changes", "Membership changes", "Families"], ["absvideo", "Absentee videos", "Families"],
  ["attendance", "Live attendance", "Classes"], ["promos", "Promotions", "Classes"], ["grading", "Gradings", "Classes"],
  ["ldg", "Little Dragons gradings", "Classes"], ["prep", "Prep sessions", "Classes"], ["prepday", "Prep check-in", "Classes"],
  ["parties", "Birthday parties", "Events"], ["camp", "Holiday camp", "Events"], ["evck", "Event check-in", "Events"], ["evcal", "Events calendar", "Events"],
  ["privates", "Private lessons", "Classes"], ["shop", "Shop and stock", "Classes"], ["pno", "Parents' Night Out", "Events"],
  ["cgd", "Christmas grading day", "Events"],
  ["ihub", "Instructor Hub", "Team"], ["revcal", "My review calendar", "Team"], ["playbook", "AMA Playbook", "Team"], ["shifts", "Extra shifts", "Team"],
  ["hubreq", "Hub change requests", "Team"], ["printreq", "Print requests", "Team"], ["updates", "Staff updates", "Team"],
  ["bjjcurr", "BJJ curriculum", "Team"], ["bbccurr", "Black Belt Club and Masters Club curriculum", "Team"], // 15 Dec 2026 (Mark): switches in Staff access for who sees these courses in Curriculum
  ["clock", "Clock on (Deputy)", "Links"], ["efc", "Log into EFC", "Links"], ["ghl", "Log into GHL", "Links"], ["toolkit", "AMA Toolkit", "Links"],
  ["matside", "Matside (roster, timesheets, leave)", "Staff and pay"], ["pay", "Roster, leave and pay", "Staff and pay"], ["failpay", "Failed payments", "Staff and pay"], ["epb", "Employment packs", "Staff and pay"],
  ["staffm", "Staff", "Staff and pay"], ["skillq", "Training and sign-off", "Staff and pay"], ["staffcfg", "Staff settings", "Staff and pay"],
  ["mgmtd", "Management dashboard", "Business"], ["efcchk", "EFC checks", "Business"], ["students", "Students (EFC)", "Business"], ["sales", "Sales", "Business"],
  ["marketing", "Marketing", "Business"], ["mediaopt", "Media opt-outs", "Business"], ["retention", "Retention", "Business"], ["stars", "AMA Stars", "Testing"],
  ["mhub", "Member Hub", "Business"], ["partners", "Partners", "Business"], ["moves", "Upgrades and downgrades", "Business"], ["gnums", "Grading numbers", "Business"],
  ["conns", "Connections", "Settings"], ["autos", "Automations", "Settings"],
  ["lsa", "Service awards", "Classes"], // 14 Dec 2026 (Tate): service award presentations booked through the Toolkit
  ["displays", "TV and tablet displays", "Classes"], // 15 Dec 2026 (Tate): the dojang TV and tablet slideshow, moved from the Toolkit (setting up screens needs dispboss)
  ["ckadmin", "Check-in tablets", "Classes"], // 8 Dec 2026 (Tate): the class sign-in tablets (13 Dec: moved from Testing; setting up needs ckboss)
  ["mhadmin", "Member Hub admin", "Testing"], ["control", "Control (screens)", "Testing"], ["replace", "Replacements", "Staff and pay"], // 9 Dec 2026 (Tate): offer a shift in Deputy to one type of teacher (10 Dec: live, out of Testing) // 8 Dec 2026 (Tate): mock-ups being tried out; off for everyone but admins until switched on
];
export const PERMS: { key: string; label: string; what: string; group: string }[] = [
  { key: "admin", label: "Admin", what: "Every screen and every action", group: "Admin" },
  ...SCREENS.map(([id, label, group]) => ({ key: "s." + id, label, what: "", group: "Screens: " + group })),
  { key: "hub", label: "Hub work in AMA OS", what: "Run hub screens and actions inside AMA OS (their hub permissions still apply)", group: "Actions" },
  { key: "pay", label: "Money figures", what: "Takings, overdue and next invoices on the dashboard, family money and money columns in lists", group: "Actions" },
  { key: "mgmt", label: "Management data", what: "Enrolled vs paying, staff and media opt-out lists, EFC tools", group: "Actions" },
  { key: "recsend", label: "Send recommendations", what: "Send a recommendation from a trial", group: "Actions" },
  { key: "trialrm", label: "Remove trials", what: "Remove a trial from the list", group: "Actions" },
  { key: "printboss", label: "Approve print requests", what: "Approve and send print requests", group: "Actions" },
  { key: "hubreqboss", label: "Handle hub change requests", what: "Decide hub change requests", group: "Actions" },
  { key: "access", label: "Staff access", what: "Change everyone's sign-in and permissions (this screen)", group: "Actions" },
  { key: "ckboss", label: "Set up check-in tablets", what: "Connect and disconnect check-in tablets, set the tablets' staff PIN, tablet rules and how each class checks in", group: "Actions" },
  { key: "clockboss", label: "Clock staff in on the tablets", what: "Clock other staff in and out of Deputy on the check-in tablets, with their own PIN (managers)", group: "Actions" },
  { key: "dispboss", label: "Set up displays", what: "Screen codes, the staff code for the TV and tablets, and bringing the slides over from the Toolkit", group: "Actions" },
  { key: "xmasedit", label: "Edit the Christmas roster", what: "Change shifts on the Christmas roster. Without it the roster is view only (managers can always edit)", group: "Actions" }, // 18 Dec 2026 (Tate)
  { key: "diag", label: "Diagnostics", what: "Checks, diagnostics and the move progress bar", group: "Actions" },
];
/** Screens someone gets when none have been set for them yet (a new staff member): the hub's menu for their hub role. */
const ROLE_SCREENS: Record<string, string[]> = {
  instructor: ["myday", "today", "attendance", "check", "newmem", "absvideo", "book", "shifts", "clock", "ihub", "revcal", "playbook", "toolkit"],
  junior: ["myday", "today", "check", "book", "trials", "close", "newmem", "referrals", "family", "attendance", "absvideo", "promos", "shop", "ihub", "revcal", "playbook", "clock", "shifts", "efc", "ghl", "hubreq", "printreq", "toolkit"],
  other: ["myday", "today", "check", "appr", "family", "book", "trials", "close", "newmem", "referrals", "absent", "requests", "holds", "cancels", "absvideo", "attendance", "promos", "grading", "ldg", "prep", "prepday", "parties", "camp", "privates", "shop", "ihub", "revcal", "playbook", "shifts", "hubreq", "printreq", "clock", "efc", "ghl", "toolkit", "students"],
};
export function effectivePerms(perms: string[], hubRole: string): string[] {
  if (perms.some((p) => p.startsWith("s."))) return perms;
  const r = String(hubRole || "").toLowerCase();
  return perms.concat((ROLE_SCREENS[r === "instructor" || r === "junior" ? r : "other"]).map((id) => "s." + id));
}
export function can(s: { perms?: string[] } | null | undefined, perm: string) { const p = s?.perms ?? []; return p.includes("admin") || p.includes(perm); }
/** Signed-in, active, preview staff only; owners/full/admins must have done their second step. Returns staff or an error. */
export async function requireStaff(req: Request): Promise<{ staff?: Staff; error?: string; status?: number }> {
  const auth = req.headers.get("authorization") ?? "";
  const u = await getUser(auth);
  if (!u) return { error: "Please sign in again.", status: 401 };
  const rows = await sql`select name, role, preview, email, phone, coalesce(hub_role, '') as hub_role, array(select perm from ama_os.permissions p where p.email = staff.email) as perms from ama_os.staff
    where active and ((${u.digits} <> '' and regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = ${u.digits})
                      or (${u.email} <> '' and email = ${u.email}))
    order by (role = 'full') desc, preview desc limit 1`;
  if (!rows.length || !rows[0].preview) return { error: "Not allowed.", status: 403 };
  const s = rows[0];
  if (SECOND_STEP.includes(s.role) && String(claims(auth).aal ?? "aal1") !== "aal2" && !passkeySignIn(auth) && !(await hasStepUp(req, u.id))) return { error: "Confirm it's you first.", status: 403 };
  return { staff: { name: s.name, role: s.role, email: s.email, first: String(s.name).trim().split(/\s+/)[0].toLowerCase(), login: u.digits || String(s.phone ?? "").replace(/\D/g, "") || u.email, perms: effectivePerms((s.perms ?? []) as string[], String(s.hub_role ?? "")) } };
}

/** The ONLY way AMA OS may send a text/email or write to GHL/EFC/calendars: the master switch must be on AND
 *  this automation must be owned by AMA OS (not the hub). Anything else is refused, so nothing is ever doubled up. */
export async function canSend(automation: string): Promise<boolean> {
  const r = await sql`select (select value from ama_os.settings where key = 'sending') = 'on' and exists
    (select 1 from ama_os.automations where key = ${automation} and owner = 'amaos') as ok`;
  return !!r[0]?.ok;
}
