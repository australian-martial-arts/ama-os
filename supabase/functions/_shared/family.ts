// 8 Dec 2026 (Mark): the family page and Find a family, built by AMA OS (hub familySearch_ / familyGet_ / famSourcesRaw_ / familyGetRaw_ /
// famMergeAlt_ / famTidy_ / docsFor_ / shopFamEvents_). Same sources as the hub (its tabs, copied to AMA OS), plus the family's GHL contact,
// recent messages and booked trials straight from GHL. Read only. Switched on once it matches the hub (NATIVE.family).
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
type Src = { src: string; names: string[]; m9: string; row: Row };
const TZ = "Australia/Sydney", LOC = "mJHWOMMUzCTf7U6UVESA", s = (v: unknown) => String(v ?? "");
const m9Of = (m: unknown) => { const d = s(m).replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
const norm = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const fmt = (v: unknown) => { const t = (v as Row)?.$date ?? v; if (!t) return ""; const d = new Date(s(t)); return isNaN(d.getTime()) ? "" : AU({ timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d); };
const ms = (v: unknown) => { const t = s((v as Row)?.$date ?? v);
  const lm = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(t); // a date and time with no zone (GHL appointments) is Sydney time
  if (lm) { const u = new Date(lm[1] + "T" + lm[2] + "Z").getTime(), off = new Date(new Date(u).toLocaleString("en-US", { timeZone: TZ })).getTime() - new Date(new Date(u).toLocaleString("en-US", { timeZone: "UTC" })).getTime(); return u - off; }
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) { const u = new Date(t + "T00:00:00Z").getTime(), off = new Date(new Date(u).toLocaleString("en-US", { timeZone: TZ })).getTime() - new Date(new Date(u).toLocaleString("en-US", { timeZone: "UTC" })).getTime(); return u - off; } // a plain date is midnight in Sydney (as the hub's sheet holds it)
  const d = new Date(t || 0); return isNaN(d.getTime()) ? NaN : d.getTime(); };
const LOCS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
export const FAMILY_SOURCES = ["Enrolments", "EFC parents", "Grading EFC", "EFC students", "Requests received", "Cancellations", "Holds", "Parties", "Trial follow-up", "Membership changes", "Shop sales"];

/** hub famSourcesRaw_: every row, from every family source, as names + mobile. */
let SRC: { at: number; v: Src[] } | null = null;
async function sources(tab: Tab): Promise<Src[]> { // 9 Dec 2026: kept for a minute (the tabs only change when the hub sends them)
  if (SRC && Date.now() - SRC.at < 60000) return SRC.v;
  const v = await sourcesRaw(tab); SRC = { at: Date.now(), v }; return v;
}
async function sourcesRaw(tab: Tab): Promise<Src[]> {
  const out: Src[] = [];
  const add = async (src: string, source: string, nameCols: (string | string[])[], mobCols: string[]) => {
    const rows = (await tab(source, "_none")).sort((a, b) => a._row - b._row);
    const mc = mobCols.find((c) => rows.some((r) => r[c] !== undefined && r[c] !== ""));
    rows.forEach((r) => {
      const names = nameCols.map((n) => ([] as string[]).concat(n).map((c) => s(r[c]).trim()).filter(Boolean).join(" ").trim()).filter(Boolean)
        .reduce((acc: string[], n) => acc.concat(n.split(/\s*(?:,|&|\band\b|\/)\s*/i)), []).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
      const m9 = mc ? m9Of(r[mc]) : "";
      if (!names.length && !m9) return;
      out.push({ src, names, m9, row: r });
    });
  };
  await add("enrol", "Enrolments", ["Student name", "Parent name", "Account holder"], ["Mobile"]);
  await add("efcparent", "EFC parents", [["Parent first name", "Parent last name"]], ["Parent mobile"]);
  await add("grading", "Grading EFC", [["First name", "Last name"]], ["Mobile"]);
  await add("efc", "EFC students", [["First name", "Last name"]], ["Mobile", "Parent mobile", "Phone", "Contact mobile"]);
  // 19 Dec 2026 (Tate: "why is it showing no students"): AMA OS's own copy of every EFC member (ama_os.cache efc_school_*), which has the
  // account's mobile. The hub's EFC students tab has none, so a child only in EFC (not on Enrolments or Grading EFC) was never found by mobile.
  for (const h of await sql`select key, data from ama_os.cache where key like 'efc_school_%'`) for (const r of ((h.data as { rows?: Row[] })?.rows ?? [])) {
    const st = s(r["Student"]).replace(/\s+/g, " ").trim(), m9 = m9Of(r["Mobile"]); if (!st || !m9) continue;
    out.push({ src: "efcm", names: [st], m9, row: { ...r, School: s(r["School"]) || s(h.key).replace("efc_school_", "") } as Row });
  }
  await add("request", "Requests received", ["From", "Students"], ["Mobile"]);
  await add("cancel", "Cancellations", ["Account holder", "Students"], ["Mobile"]);
  await add("hold", "Holds", ["Account holder", "Students"], ["Mobile"]);
  await add("party", "Parties", ["Parent", "Child"], ["Mobile"]);
  await add("trial", "Trial follow-up", ["Parent", "Child"], ["Mobile"]);
  try { await add("rec", "Recommendations", [["Parent first", "Parent last"]], ["Mobile"]); } catch (_e) { /* 10 Dec 2026: recommendations sent (if AMA OS has the tab) */ }
  return out;
}

/** Find a family (hub familySearchRaw_). */
export async function familySearch(b: Row, tab: Tab) {
  const q = s(b.q).trim().toLowerCase(); if (q.length < 3) return { ok: true, items: [] };
  const qd = q.replace(/\D/g, ""), qn = q.replace(/[\d+()]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const byKey: Record<string, { key: string; names: string[]; m9: string; srcs: string[]; alt?: string[] }> = {};
  // 18 Dec 2026 (Mark: "Why is Rajini not showing up in family search - it says they are in GHL"): GHL contacts too, so a family that is
  // only in GHL (an enquiry, a lead, a new contact) is found. Name or mobile, up to 15, kept 5 minutes.
  const ghlHits: Src[] = await (async () => { try { const { cached } = await import("./ghl.ts");
    return await cached("famghl2_" + q, 300, async () => { // POST /contacts/search (the GET contacts list with a query returns nothing for this location)
      const r = await fetch("https://services.leadconnectorhq.com/contacts/search", { method: "POST", signal: AbortSignal.timeout(12000), headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ locationId: LOC, pageLimit: 15, query: qd.length >= 6 ? qd : qn }) });
      if (!r.ok) throw new Error("GHL search " + r.status); const j = await r.json() as Row;
      return ((j.contacts ?? []) as Row[]).map((c) => ({ src: "ghl", names: [[s(c.firstName), s(c.lastName)].join(" ").replace(/\s+/g, " ").trim() || s(c.contactName) || s(c.email)].filter(Boolean), m9: m9Of(c.phone), row: { ghlId: s(c.id) } as Row })); }); }
    catch (e) { console.log("family ghl search " + String(e).slice(0, 100)); return []; } })();
  for (const x of (await sources(tab)).concat(ghlHits)) {
    const hay = " " + x.names.join(" | ").toLowerCase().replace(/[^a-z0-9| ]/g, " ").replace(/ +/g, " ");
    const hit = (qd.length >= 6 && x.m9 && x.m9.indexOf(qd.length > 9 ? qd.slice(-9) : qd.replace(/^0/, "")) > -1) || (qn.length >= 3 && hay.indexOf(" " + qn.replace(/[^a-z0-9 ]/g, " ")) > -1);
    if (!hit) continue;
    const key = x.m9 || ("n:" + (x.names[0] || "").toLowerCase());
    const f = byKey[key] || (byKey[key] = { key, names: [], m9: x.m9, srcs: [] });
    x.names.forEach((n) => { if (!f.names.includes(n) && f.names.length < 6) f.names.push(n); });
    if (!f.srcs.includes(x.src)) f.srcs.push(x.src);
  }
  for (const k of Object.keys(byKey)) { if (!k.startsWith("n:")) continue; const f = byKey[k], nm = k.slice(2), mine = f.names.map((n) => n.toLowerCase()).concat([nm]);
    const home = Object.keys(byKey).find((k2) => !k2.startsWith("n:") && byKey[k2].names.some((n) => mine.includes(n.toLowerCase())));
    if (home) { f.srcs.forEach((x) => { if (!byKey[home].srcs.includes(x)) byKey[home].srcs.push(x); }); delete byKey[k]; } }
  { const seen: Record<string, string> = {}; // the same student under two parent mobiles (joining form vs EFC) is one family
    for (const k of Object.keys(byKey).filter((k) => !k.startsWith("n:"))) {
      const f = byKey[k]; if (!f) continue; let home = "";
      f.names.forEach((n) => { const z = norm(n); if (!home && z.split(" ").length >= 2 && seen[z] && seen[z] !== k && byKey[seen[z]]) home = seen[z]; });
      if (!home) { f.names.forEach((n) => { const z = norm(n); if (!seen[z]) seen[z] = k; }); continue; }
      const h = byKey[home];
      f.names.forEach((n) => { if (!h.names.some((x) => norm(x) === norm(n)) && h.names.length < 6) h.names.push(n); });
      f.srcs.forEach((x) => { if (!h.srcs.includes(x)) h.srcs.push(x); });
      h.alt = (h.alt || []).concat([k], f.alt || []);
      f.names.forEach((n) => { seen[norm(n)] = home; });
      delete byKey[k];
    } }
  const items = Object.values(byKey).sort((a, c) => (c.m9 ? 1 : 0) - (a.m9 ? 1 : 0)).slice(0, 20);
  return { ok: true, items: items.map((f) => ({ key: f.alt && f.alt.length ? [f.key].concat(f.alt).join("|") : f.key, title: f.names.slice(0, 4).join(", "), mobile: f.m9 ? "0" + f.m9 : "", srcs: f.srcs })) };
}

async function ghl(path: string) {
  const r = await fetch("https://services.leadconnectorhq.com" + path, { signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json" } });
  if (!r.ok) throw new Error("GHL " + r.status); return await r.json() as Row;
}
async function cidByPhone(e164: string) {
  const { cached } = await import("./ghl.ts");
  return await cached("famcid_" + e164, 3600, async () => { const j = await ghl("/contacts/search/duplicate?locationId=" + LOC + "&number=" + encodeURIComponent(e164)); return s((j.contact as Row)?.id); }).catch(() => "");
}
const time12 = (v: unknown) => { const m = /T(\d{2}):(\d{2})/.exec(s((v as Row)?.$date ?? v)); if (!m) return s(v); const h = +m[1]; return ((h + 11) % 12 + 1) + ":" + m[2] + (h < 12 ? "AM" : "PM"); };

/** One family (hub familyGetRaw_). */
async function familyRaw(key: string, all: Src[], withGhl: boolean): Promise<Row> {
  if (!key) return { ok: false, error: "Choose a family." };
  const m9 = key.startsWith("n:") ? "" : m9Of(key), nm = key.startsWith("n:") ? key.slice(2) : "";
  const src = all.filter((x) => m9 ? x.m9 === m9 : x.names.some((n) => n.toLowerCase() === nm));
  if (m9) { const known: Record<string, 1> = {}; src.forEach((x) => x.names.forEach((n) => { if (n.indexOf(" ") > 0) known[n.toLowerCase()] = 1; })); all.forEach((x) => { if (!x.m9 && x.names.some((n) => known[n.toLowerCase()])) src.push(x); }); }
  const g = (x: Src, h: string) => { const v = x.row[h]; return v === undefined || v === null ? "" : v; };
  const names: string[] = [], students: Record<string, Row> = {}, events: Row[] = [], trials: Row[] = [];
  let email = "", school = ""; const recKids: string[] = [];
  const addName = (n: unknown) => { const t = s(n).trim(); if (t && !names.includes(t)) names.push(t); };
  for (const x of src) {
    if (x.src === "enrol") {
      const st = s(g(x, "Student name")).trim(); if (st) students[st.toLowerCase()] = Object.assign(students[st.toLowerCase()] || { name: st }, { school: g(x, "Location"), joined: fmt(g(x, "Enrolled date")), pkg: g(x, "Package"), signedFor: s(g(x, "Days and times")).replace(/\s+/g, " ").trim().slice(0, 120) });
      school = school || s(g(x, "Location"));
      events.push({ t: ms(g(x, "Enrolled date")) || 0, when: fmt(g(x, "Enrolled date")), area: "Joined", text: st + " enrolled" + (g(x, "Location") ? " at " + g(x, "Location") : "") + (g(x, "Package") ? " (" + g(x, "Package") + ")" : "") });
    } else if (x.src === "efc") { // 19 Dec 2026 (Tate: "on the family page show what classes they are in"): their usual classes, from EFC
      const st = (s(g(x, "First name")) + " " + s(g(x, "Last name"))).replace(/\s+/g, " ").trim(); if (!st) continue;
      const cl = s(g(x, "Usual classes")).split(/\s*;\s*/).map((c) => c.trim()).filter(Boolean), o = students[st.toLowerCase()] || { name: st };
      if (cl.length || !o.classes) students[st.toLowerCase()] = Object.assign(o, { classes: cl, perWeek: s(g(x, "Sessions per week")), lastAtt: fmt(g(x, "Last attended")) }, o.school ? {} : { school: g(x, "School") });
    } else if (x.src === "efcm") { // 19 Dec 2026: a child in EFC under this mobile
      const st = s(g(x, "Student")).replace(/\s+/g, " ").trim(), o = students[st.toLowerCase()] || { name: st };
      students[st.toLowerCase()] = Object.assign(o, o.mid ? {} : { mid: s(g(x, "Member ID")) }, o.school ? {} : { school: g(x, "School") }, o.age ? {} : { age: g(x, "Age") }, o.lastAtt ? {} : { lastAtt: fmt(g(x, "Last attended")) }, o.joined ? {} : { joined: fmt(g(x, "Enrolled on")) });
      addName(g(x, "Parent")); email = email || s(g(x, "Email")); school = school || s(g(x, "School"));
    } else if (x.src === "efcparent") { addName(s(g(x, "Parent first name")) + " " + s(g(x, "Parent last name"))); email = email || s(g(x, "Parent email")); }
    else if (x.src === "grading") {
      const st = (s(g(x, "First name")) + " " + s(g(x, "Last name"))).trim();
      students[st.toLowerCase()] = Object.assign(students[st.toLowerCase()] || { name: st }, { mid: s(g(x, "Member ID")), school: g(x, "School"), belt: g(x, "Belt"), program: g(x, "Programme"), last: fmt(g(x, "Last attended")), lastMonth: g(x, "Classes last month"), age: g(x, "Age") });
      school = school || s(g(x, "School")); email = email || s(g(x, "Email"));
    } else if (x.src === "request") {
      addName(g(x, "From"));
      events.push({ t: ms(g(x, "Received at")) || 0, when: fmt(g(x, "Received at")), area: g(x, "Type") === "hold" ? "Hold" : g(x, "Type") === "cancel" ? "Cancel" : "Message", text: "Request (" + s(g(x, "Source")) + "): " + s(g(x, "Summary")).slice(0, 220) + " · " + s(g(x, "Status")), link: s(g(x, "Link")) });
    } else if (x.src === "cancel") {
      addName(g(x, "Account holder")); email = email || s(g(x, "Email"));
      events.push({ t: ms(g(x, "Logged at")) || 0, when: fmt(g(x, "Logged at")), area: "Cancel", text: "Cancellation " + s(g(x, "Request ID")) + " (" + s(g(x, "Status")) + ")" + (g(x, "Reason") ? ": " + s(g(x, "Reason")) : "") + (g(x, "Notice ends") ? ". Last payment " + fmt(g(x, "Notice ends")) : "") + (g(x, "Last class") ? ", last class " + fmt(g(x, "Last class")) : "") + ". Logged by " + (s(g(x, "Taken by")) || "-") });
    } else if (x.src === "hold") {
      addName(g(x, "Account holder"));
      events.push({ t: ms(g(x, "Logged at")) || 0, when: fmt(g(x, "Logged at")), area: "Hold", text: "Hold " + s(g(x, "Request ID")) + " (" + s(g(x, "Status")) + "): " + fmt(g(x, "Freeze starts")) + " to " + fmt(g(x, "Freeze ends")) + (g(x, "Reason") ? ", " + s(g(x, "Reason")) : "") + ". Logged by " + (s(g(x, "Taken by")) || "-") });
    } else if (x.src === "trial") {
      addName(g(x, "Parent"));
      const ch = s(g(x, "Child")).trim(); if (ch && !students[ch.toLowerCase()]) students[ch.toLowerCase()] = { name: ch, school: g(x, "Location"), program: g(x, "Class"), trial: true };
      school = school || s(g(x, "Location"));
      const td = g(x, "Trial date"), tt = g(x, "Trial time");
      trials.push({ id: s(g(x, "Event ID")), child: ch, loc: s(g(x, "Location")), cls: s(g(x, "Class")), t: ms(td) || 0, date: fmt(td), attended: s(g(x, "Attended")), rec: s(g(x, "Recommendation sent")) });
      events.push({ t: (ms(td) || 0) + 1, when: fmt(td), area: "Trial", text: "Trial: " + ch + ", " + s(g(x, "Class")) + " at " + s(g(x, "Location")) + (tt ? " " + (/^\d{4}-\d{2}-\d{2}T/.test(s(tt)) ? time12(tt) : s(tt)) : "") + ". " + (g(x, "Attended") ? s(g(x, "Attended")) : "Not marked yet") +
        (g(x, "Recommendation sent") ? ", recommendation " + (g(x, "Recommendation sent") === "Yes" ? "sent" : "not sent") : "") + (g(x, "Notes") ? ". " + s(g(x, "Notes")).slice(0, 200) : "") + (g(x, "Reported by") ? " (" + s(g(x, "Reported by")) + ")" : "") +
        (g(x, "Follow-up") ? ". Follow-up: " + s(g(x, "Follow-up")) + (g(x, "Follow-up note") ? ", " + s(g(x, "Follow-up note")).slice(0, 160) : "") : "") });
    } else if (x.src === "rec") { // 10 Dec 2026 (Mark): the recommendation itself, and the trial it belongs to marked as sent
      addName(s(g(x, "Parent first")) + " " + s(g(x, "Parent last"))); email = email || s(g(x, "Email"));
      const at = g(x, "Logged at") || g(x, "Date"), kids = s(g(x, "Students"));
      events.push({ t: ms(at) || 0, when: fmt(at), area: "Trial", text: "Recommendation sent" + (g(x, "Staff member") ? " by " + s(g(x, "Staff member")) : "") + ": " + kids.slice(0, 200) + (g(x, "Location") ? " (" + s(g(x, "Location")) + ")" : "") + (s(g(x, "Correction")) ? ". " + s(g(x, "Correction")).slice(0, 120) : "") });
      school = school || s(g(x, "Location"));
      recKids.push(kids.toLowerCase());
    } else if (x.src === "party") {
      addName(g(x, "Parent"));
      events.push({ t: ms(g(x, "Created")) || 0, when: fmt(g(x, "Created")), area: "Party", text: "Birthday party " + s(g(x, "Id")) + " (" + s(g(x, "Stage")) + ")" + (g(x, "Date") ? " on " + fmt(s(g(x, "Date")).replace(/^'/, "")) : "") });
    }
  }
  // a trial whose child has a recommendation logged counts as recommended (the hub only marks it when sent from the trial)
  trials.forEach((t) => { if (s(t.rec) !== "Yes" && s(t.child) && recKids.some((k) => k.includes(s(t.child).toLowerCase().split(" ")[0]))) t.rec = "Yes"; });
  // the same child recommended under another parent's name or mobile: shown here so the two can be matched up
  const ours = Object.keys(students).filter((n) => n.indexOf(" ") > 0);
  if (ours.length) for (const x of all) { if (x.src !== "rec" || src.includes(x)) continue; const kids = s(g(x, "Students")).toLowerCase();
    if (!ours.some((n) => kids.includes(n))) continue; const at = g(x, "Logged at") || g(x, "Date");
    events.push({ t: ms(at) || 0, when: fmt(at), area: "Trial", text: "Recommendation sent under a different parent: " + (s(g(x, "Parent first")) + " " + s(g(x, "Parent last"))).trim() + ", " + s(g(x, "Mobile")) + " (" + s(g(x, "Students")).slice(0, 120) + (g(x, "Location") ? ", " + s(g(x, "Location")) : "") + (g(x, "Staff member") ? ", by " + s(g(x, "Staff member")) : "") + "). Check which details are right." });
    trials.forEach((t) => { if (s(t.child) && kids.includes(s(t.child).toLowerCase())) t.rec = "Yes"; }); }
  const msgs: Row[] = []; let contactUrl = "";
  if (m9 && withGhl) {
    try {
      const cid = await cidByPhone("+61" + m9);
      if (cid) {
        contactUrl = "https://app.gohighlevel.com/v2/location/" + LOC + "/contacts/detail/" + cid;
        const conv = await ghl("/conversations/search?locationId=" + LOC + "&contactId=" + cid);
        for (const c of ((conv.conversations as Row[]) || []).slice(0, 1)) {
          const j = await ghl("/conversations/" + s(c.id) + "/messages?limit=15"), mm = j.messages as Row | Row[], list = ((mm as Row)?.messages as Row[]) || (Array.isArray(mm) ? mm : []);
          list.forEach((x) => { if (!x.body) return; const ty = s(x.messageType || x.type).replace(/^TYPE_/, "").toLowerCase(), em = /email/.test(ty);
            const subj = s(((x.meta as Row)?.email as Row)?.subject); // 9 Dec 2026 (Mark): emails read cleanly (no logo or link clutter); the kind of message is shown
            const txt = s(x.body).replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\[(?:https?:)?\/\/[^\]]*\]/g, " ").replace(/\bDefault Logo\b/gi, " ").replace(/https?:\/\/\S{40,}/g, "(link)").replace(/\s+/g, " ").trim();
            msgs.push({ t: ms(x.dateAdded), when: fmt(x.dateAdded), dir: (x.direction === "inbound" ? "From family" : "From AMA") + (em ? " · email" : /sms|call|whatsapp/.test(ty) ? " · " + (ty === "sms" ? "text" : ty) : ""), type: ty, text: ((em && subj ? subj + ": " : "") + txt).slice(0, 300) }); });
        }
      }
    } catch (e) { console.log("family ghl " + String((e as Error).message ?? e).slice(0, 120)); }
  }
  msgs.sort((a, c) => Number(c.t) - Number(a.t)); events.sort((a, c) => Number(c.t) - Number(a.t));
  try { const { latestBelt } = await import("./newbelts.ts"), nb = await latestBelt(); // 19 Dec 2026: a grading pass in the Toolkit is newer than Grading EFC
    for (const st of Object.values(students)) { const b = st.mid ? nb[s(st.mid)] : undefined; if (b && b.belt) { st.belt = b.belt; st.graded = b.date; } } } catch (_e) { /* belts as the hub has them */ }
  const stuList = Object.values(students);
  return { ok: true, title: names[0] || (stuList[0] ? s(stuList[0].name) + "'s family" : "Family"), names, mobile: m9 ? "0" + m9 : "", email, school,
    students: stuList, events: events.slice(0, 40), msgs: msgs.slice(0, 15), ghl: contactUrl, cid: contactUrl ? contactUrl.split("/").pop() : "", trials: trials.sort((p, q) => Number(q.t) - Number(p.t)) };
}
function tidy(r: Row) { // hub famTidy_: one line per student; a trial line naming students already listed is dropped
  const st = (r.students as Row[]) || []; const full = st.filter((x) => !x.trial).map((x) => norm(x.name)), first = full.map((n) => n.split(" ")[0]), kept: string[] = [];
  r.students = st.filter((x) => { const z = norm(x.name); if (kept.includes(z)) return false;
    if (x.trial) { const parts = s(x.name).split(/\s*(?:&|,|\band\b)\s*/i).map(norm).filter(Boolean); if (parts.length && parts.every((p) => full.includes(p) || first.includes(p))) return false; }
    kept.push(z); return true; });
  return r;
}
async function docs(m9: string, tab: Tab) { // hub docsFor_: signed hold, cancellation and membership change agreements
  if (!m9) return [];
  const out: Row[] = [];
  for (const [kind, source] of [["cancel", "Cancellations"], ["hold", "Holds"], ["change", "Membership changes"]]) for (const r of await tab(source, "_none")) {
    const signed = r["Signed at"]; if (!signed || m9Of(r["Mobile"]) !== m9) continue;
    const url = s(r["Agreement PDF"]), f = /\/d\/([\w-]{20,})/.exec(url) || /[?&]id=([\w-]{20,})/.exec(url), d = (v: unknown, y: boolean) => AU({ timeZone: TZ, day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}) }).format(new Date(s(v)));
    out.push({ kind, id: s(r["Request ID"]), signedAt: ms(signed), when: fmt(signed), signedBy: s(r["Signed name"]), fileId: f ? f[1] : "", os: /^amaos:/.test(url) ? url : "",
      detail: kind === "hold" && r["Freeze starts"] ? d(r["Freeze starts"], false) + " to " + d(r["Freeze ends"], true) : kind === "change" ? s(r["Current membership"]) + " to " + s(r["New membership"]) + (r["Starts"] ? " from " + d(r["Starts"], true) : "") : kind === "cancel" && r["Last class"] ? "last class " + d(r["Last class"], true) : "" });
  }
  // 3 Jan 2027 (Tate): the signed joining forms too, kept by AMA OS
  for (const r of await sql`select id, at, data, coalesce(pdf_path, '') <> '' as pdf from ama_os.joins where result like 'ok%' and right(regexp_replace(coalesce(data->>'phone', ''), '\\D', '', 'g'), 9) = ${m9} order by at desc limit 20`.catch(() => [] as Row[])) { const d = (r.data ?? {}) as Row, at = new Date(r.at as string).toISOString();
    out.push({ kind: "join", id: "", signedAt: ms(at), when: fmt(at), signedBy: s(d.sig_name) || (s(d.first_name) + " " + s(d.last_name)).trim(), fileId: "", os: r.pdf ? "join:" + r.id : "", detail: ((d.names ?? []) as unknown[]).slice(0, Math.max(1, Number(d.count) || 1)).map(s).filter(Boolean).join(", ") }); }
  return out.sort((a, c) => Number(c.signedAt) - Number(a.signedAt));
}
async function shopEvents(r: Row, tab: Tab) { // hub shopFamEvents_: paid shop sales
  const m9 = r.mobile ? m9Of(r.mobile) : ""; if (!m9) return;
  const ev = (r.events as Row[]) || (r.events = []) as Row[];
  for (const x of await tab("Shop sales", "_none")) {
    if (s(x["Status"]) !== "Paid" || m9Of(s(x["Mobile"]).replace(/^'/, "")) !== m9) continue;
    const t = ms(x["Paid at"] || x["Created"]);
    ev.push({ t, when: fmt(new Date(t).toISOString()), area: "Shop", text: "Bought " + s(x["Items"]) + " - $" + (Number(x["Total"]) || 0).toFixed(2) + " incl. GST (" + s(x["Sale ID"]) + ", " + s(x["Location"]) + ", " + s(x["Staff"]) + ")" });
  }
  ev.sort((p, q) => Number(q.t) - Number(p.t));
}

/** The family page (hub familyGet_): main key + second mobiles, signed documents, GHL contact, booked trials, shop purchases. */
/** 12 Dec 2026 (Tate): the family with its grading and Black Belt Club invites (from the Toolkit). */
export async function familyGet(b: Row, tab: Tab, instructor: boolean): Promise<Row> {
  const r = await familyGet0(b, tab, instructor);
  if (r && r.ok && r.mobile) { const { familyInvites } = await import("./invites.ts"); r.invites = await familyInvites(r.mobile); }
  if (r && r.ok && r.mobile && !instructor) { // 16 Dec 2026 (Tate): each student's next EFC payment (from AMA OS's copy of EFC)
    try { const m9 = String(r.mobile).replace(/\D/g, "").slice(-9), { sql } = await import("./amaos.ts");
      const efc = await sql`select x->>'Student' as name, x->>'School' as school, x->>'Member ID' as id, x->>'Next invoice' as next, x->>'Next amount' as amt from ama_os.cache c, jsonb_array_elements(c.data->'rows') x
        where c.key like 'efc_school_%' and right(regexp_replace(coalesce(x->>'Mobile', ''), '\\D', '', 'g'), 9) = ${m9}`;
      const low = (v: unknown) => s(v).toLowerCase().replace(/[^a-z ]/g, "").trim();
      if (efc.some((e) => !e.next)) { const { efcFillNext } = await import("./holdefc.ts"); await efcFillNext(efc as unknown as Row[], 4); } // 17 Dec 2026: EFC's roster often has no date; ask EFC itself
      for (const e of efc) { if (!e.next) continue; const st = ((r.students as Row[]) || []).find((x) => low(x.name) === low(e.name) || low(x.name).split(" ")[0] === low(e.name).split(" ")[0]);
        if (st) { st.nextPay = s(e.next); st.nextAmt = s(e.amt); if (e.payer) st.nextPayer = s(e.payer); } }
      const due = efc.filter((e) => e.next).sort((a, c) => s(a.next).localeCompare(s(c.next)));
      if (due.length) r.nextPay = { date: s(due[0].next), amt: due.filter((e) => e.next === due[0].next).filter((e, i, all) => !e.payerId || all.findIndex((x) => x.payerId === e.payerId) === i).reduce((a, e) => a + (Number(e.amt) || 0), 0) /* one account paying for two children counts once */, who: due.filter((e) => e.next === due[0].next).map((e) => s(e.name).split(" ")[0]), payer: [...new Set(due.filter((e) => e.next === due[0].next).map((e) => s(e.payer)).filter(Boolean))].join(", ") }; // 17 Dec 2026 (Tate): who pays, when it is another account
    } catch (e) { console.log("family nextPay " + String((e as Error)?.message ?? e).slice(0, 100)); } }
  return r;
}
async function familyGet0(b: Row, tab: Tab, instructor: boolean): Promise<Row> {
  // 10 Dec 2026: "c:<GHL contact id>" opens the family by the contact's mobile (a recommendation with no trial, an email...)
  if (/^c:[A-Za-z0-9]{8,}$/.test(s(b.key))) { try { const c = await ghl("/contacts/" + s(b.key).slice(2)); const ph = m9Of(((c.contact ?? c) as Row).phone); if (ph) b = { ...b, key: "0" + ph }; } catch (_e) { /* not found */ } }
  const keys = s(b.key).split("|").filter(Boolean), m0 = /^n:/.test(keys[0] || "") ? "" : m9Of(keys[0]);
  // 9 Dec 2026 (Mark: slow to load): the GHL contact, its appointments and the calendar names are fetched while the family is put together
  const { cached } = await import("./ghl.ts");
  const early = (m0 ? cidByPhone("+61" + m0) : Promise.resolve("")).then((cid) => cid ? Promise.all([ghl("/contacts/" + cid).catch(() => ({})), ghl("/contacts/" + cid + "/appointments").catch(() => ({})),
    cached("fam_calnames", 21600, async () => { const c = await ghl("/calendars/?locationId=" + LOC); const o: Record<string, string> = {}; ((c.calendars as Row[]) || []).forEach((x) => { o[s(x.id)] = s(x.name); }); return o; }).catch(() => ({} as Record<string, string>)), cid] as const) : null);
  const all = await sources(tab);
  const r = await familyRaw(keys[0] || "", all, true);
  const pre = await early.catch(() => null), preOk = pre && pre[3] === s(r.cid);
  if (keys.length > 1 && r.ok) for (const k of keys.slice(1)) { // hub famMergeAlt_
    const o = await familyRaw(k, all, true); if (!o.ok) continue;
    ((o.names as string[]) || []).forEach((n) => { if (!(r.names as string[]).includes(n)) (r.names as string[]).push(n); });
    ((o.students as Row[]) || []).forEach((x) => { if (!((r.students as Row[]) || []).some((y) => norm(y.name) === norm(x.name))) (r.students as Row[]).push(x); });
    ((o.trials as Row[]) || []).forEach((t) => { if (!((r.trials as Row[]) || []).some((y) => y.id === t.id)) (r.trials as Row[]).push(t); });
    ((o.events as Row[]) || []).forEach((e) => { if (!((r.events as Row[]) || []).some((y) => y.when === e.when && y.text === e.text)) (r.events as Row[]).push(e); });
    if ((o.msgs as Row[])?.length) r.msgs = ((r.msgs as Row[]) || []).concat(o.msgs as Row[]);
    if (!r.email && o.email) r.email = o.email; if (!r.cid && o.cid) r.cid = o.cid;
    if (o.mobile && o.mobile !== r.mobile) (r.events as Row[]).push({ t: Date.now(), when: "Note", area: "Family", text: "This family is also under a second mobile, " + s(o.mobile) + " (the joining form and EFC have different numbers). Both are shown here." });
    (r.events as Row[]).sort((p, q) => (Number(q.t) || 0) - (Number(p.t) || 0));
  }
  if (r.ok && r.mobile && !instructor) r.docs = await docs(m9Of(r.mobile), tab);
  if (!r.ok || !r.cid) { if (r.ok) await shopEvents(r, tab); return tidy(r); }
  try { // the GHL contact: name, email, children named on it
    const c = ((preOk ? pre![0] : await ghl("/contacts/" + s(r.cid))) as Row).contact as Row || {}, name = [c.firstName, c.lastName].filter(Boolean).join(" ") || s(c.name) || "Unknown";
    if (name && name !== "Unknown") { if (!(r.names as string[]).includes(name)) (r.names as string[]).unshift(name); if (!r.title || r.title === "Family" || /'s family$/.test(s(r.title))) r.title = name; }
    if (!r.email && c.email) r.email = c.email;
    const cf: Record<string, string> = {}; ((c.customFields as Row[]) || []).forEach((f) => { cf[s(f.id)] = s(f.value).trim(); });
    // 10 Dec 2026 (Mark): what they were offered, at a glance (the recommendation tool saves it on the GHL contact)
    const RF = { summary: "JOTO7ZiazslBKzZpSQen", memberships: "dnzz95LxLHj3ks8rt25I", weekly: "QMD6qJroUahqukBeNrGc", today: "u8qWQTnSFyXGWkNmMPVW", promo: "cS1VKS2J3Lu9USdNy7Jt", loc: "xM7ipPRLADGnUba0UWYP", staff: "4Kju42sAiEeqIz7NOTOT",
      why: "XRepRs2KmpAjwZ6qzoRl", whyNow: "AWJI6DZK2UUhnQjPPsQB", timeframe: "UpIxFBNdvA86S2XYUMpr", referral: "SVyKGUyVzZDHQKOMw3qs", referredBy: "X4IK5ALLuEj7ycDLW0RT", manual: "bOeX84FOpkswU8hbwlnQ" };
    const PK = ["O0htSbSSrCxkNVMrmRBe", "2oL5eUAco68KAOHasSkK", "ICXrijQjlJjLKMIY61tc", "zO0NTgw3mBcPCcjBWPG0"], WR = ["iV39ioGPWuqx9qIYR3Lo", "vI0uRqA8PDk9JKgjilFh", "e1DhGx4dqD2imeUbj24w", "XkRVEIyu1d2KFb9Im9vi"];
    if (cf[RF.summary] || cf[PK[0]]) r.rec = { summary: cf[RF.summary] || "", memberships: cf[RF.memberships] || "", weekly: cf[RF.weekly] || "", today: cf[RF.today] || "", promo: cf[RF.promo] || "", loc: cf[RF.loc] || "",
      staff: cf[RF.staff] || "", why: cf[RF.why] || "", whyNow: cf[RF.whyNow] || "", timeframe: cf[RF.timeframe] || "", referral: cf[RF.referral] || "", referredBy: cf[RF.referredBy] || "", manual: cf[RF.manual] || "",
      students: PK.map((k, i) => ({ pkg: cf[k] || "", rate: cf[WR[i]] || "" })).filter((x) => x.pkg) };
    [cf["8QGGhG1QgsH3ru76Xbfk"], cf["BiDFU9Nl0hcpAvCxDjAV"]].filter(Boolean).forEach((k) => {
      if (!(r.students as Row[]).some((x) => s(x.name).toLowerCase().split(" ")[0] === k.toLowerCase().split(" ")[0])) (r.students as Row[]).push({ name: k, trial: true }); });
  } catch (e) { console.log("family contact " + String((e as Error).message ?? e).slice(0, 100)); }
  try { // trials booked in GHL (last 21 days on), not yet on the after-trial list
    const have = new Set(((r.trials as Row[]) || []).map((t) => s(t.id))), since = Date.now() - 21 * 864e5;
    const calName: Record<string, string> = preOk ? pre![2] as Record<string, string> : {};
    if (!preOk) { const cals = await ghl("/calendars/?locationId=" + LOC).catch(() => ({ calendars: [] })) as Row; ((cals.calendars as Row[]) || []).forEach((c) => { calName[s(c.id)] = s(c.name); }); }
    for (const e of ((((preOk ? pre![1] : await ghl("/contacts/" + s(r.cid) + "/appointments")) as Row).events as Row[]) || [])) {
      const st = s(e.appointmentStatus || e.status).toLowerCase(); if (/cancel|invalid/.test(st) || have.has(s(e.id))) continue;
      const t = ms(e.startTime); if (isNaN(t) || t < since) continue;
      const cn = calName[s(e.calendarId)] || "", loc = LOCS.find((l) => cn.indexOf(l) > -1) || "";
      let kids = s(e.title).split(" - ")[0].trim();
      if (!kids || (r.names as string[]).includes(kids) || /trial$/i.test(kids)) kids = ((r.students as Row[]).filter((x) => x.trial).map((x) => s(x.name)).join(" & ")) || kids;
      const parts = cn.split("|").map((x) => x.trim()), cls = !cn ? "Trial" : parts.length >= 3 ? parts.slice(2).join(" ") : parts.length === 2 ? parts[1] : "Trial";
      (r.trials as Row[]).push({ id: e.id, child: kids, loc, cls, t, date: fmt(new Date(t).toISOString()), attended: /noshow|no-show/.test(st) ? "Absent" : "", rec: "", booked: true });
      const tm = AU({ timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(t)).replace(",", "").replace(/\s?(am|pm)$/i, (x) => x.trim().toLowerCase());
      (r.events as Row[]).unshift({ t, when: fmt(new Date(t).toISOString()), area: "Trial", text: "Trial booked: " + kids + ", " + cls + (loc ? " at " + loc : "") + " " + tm + (st ? " (" + st + ")" : "") });
      if (!r.school && loc) r.school = loc;
    }
    (r.trials as Row[]).sort((p, q) => Number(q.t) - Number(p.t)); (r.events as Row[]).sort((p, q) => Number(q.t) - Number(p.t));
  } catch (e) { console.log("family appts " + String((e as Error).message ?? e).slice(0, 100)); }
  await shopEvents(r, tab);
  return tidy(r);
}
/** Ready only when every source has reached AMA OS. */
export async function familyReady() { const r = await sql`select count(distinct source)::int as n from ama_os.mirror_runs where source = any(${FAMILY_SOURCES})`; return Number(r[0]?.n) >= FAMILY_SOURCES.length; }

/** The family's GHL contact link (hub hubGhlLink_): by contact id, a trial booking id, or a mobile. Read only. */
export async function ghlLink(b: Row) {
  let cid = s(b.cid);
  if (!cid && b.id) { try { const ev = await ghl("/calendars/events/appointments/" + encodeURIComponent(s(b.id))); cid = s(((ev.appointment ?? ev.event ?? ev) as Row).contactId); } catch (_e) { /* not found */ } }
  if (!cid && b.phone) { const m = m9Of(b.phone); if (m.length === 9) cid = await cidByPhone("+61" + m); }
  if (!cid) return { ok: false, error: "Not found in GHL" };
  return { ok: true, cid, url: "https://app.gohighlevel.com/v2/location/" + LOC + "/contacts/detail/" + cid };
}
