// 27 Dec 2026 (Tate picked "member details in the staff whisper"): who is calling, said to staff before they are joined, without a webhook while
// the caller waits. AMA OS keeps a GHL contact field "AMA caller" filled in ahead of time on every current member family (EFC live list),
// every family with a trial in the last 14 days or the next 14, and staff. The Phone call workflow's whisper reads it:
// "Call for AMA. {{contact.ama_caller}} {{contact.ama_call_brief}} Connecting you in 3, 2, 1." A number with nothing on it (a new caller) just
// hears "Call for AMA." Only changes are written: a few dozen contacts a minute, so the first fill takes a while and after that it is quiet.
// It writes data onto GHL contacts only; nothing is sent to anyone.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const LOC = "mJHWOMMUzCTf7U6UVESA", BASE = "https://services.leadconnectorhq.com", NAME = "AMA caller", GREET = "AMA greet", TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim(), d9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const NOT = /^(birthday parties|holds|manual payment|old leads|ndis)$/i;
const H = async () => ({ Authorization: "Bearer " + await key("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" });
async function get(k: string) { return (await sql`select data from ama_os.cache where key = ${k}`)[0]?.data as Row | undefined; }
async function put(k: string, v: unknown) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** The contact field's id (made by AMA OS if GHL lets the key make fields, else made by hand in GHL with this name). */
export async function callerField(name = NAME, ck = "ghl_caller_field"): Promise<string> {
  const had = s((await get(ck))?.id); if (had) return had;
  const h = await H(), r = await fetch(BASE + "/locations/" + LOC + "/customFields?model=contact", { headers: h, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("GHL custom fields " + r.status);
  let id = s(((await r.json()).customFields ?? []).find((f: { name?: string }) => s(f.name).toLowerCase() === name.toLowerCase())?.id);
  if (!id) { const c = await fetch(BASE + "/locations/" + LOC + "/customFields", { method: "POST", headers: h, signal: AbortSignal.timeout(10000), body: JSON.stringify({ name, dataType: "TEXT", model: "contact", placeholder: "Kept up to date by AMA OS" }) });
    if (!c.ok) throw new Error("make the GHL contact field \"" + name + "\" by hand (" + c.status + ")"); id = s((await c.json()).customField?.id); }
  if (id) await put(ck, { id }); return id;
}

const tidyGroup = (g: string) => g.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
const dayOf = (t: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(t));

/** What staff should hear for each mobile (last 9 digits), and a GHL contact id where we already know it. */
// 2 Jan 2027 (Tate, after Kate said "Hi, Luna" to Luna's dad: "use the contact name for phone calls from EFC if possible"): Kate's welcome says
// "Hi {{contact.ama_greet}}": the EFC contact (account holder, "Parent") on that mobile, else the parent on a trial booking, or the staff member.
// Nothing for a number AMA doesn't know ("Hi,").
export async function callerTexts(): Promise<Map<string, { text: string; cid: string; greet: string }>> {
  const out = new Map<string, { text: string; cid: string; greet: string }>();
  // Staff (they get the staff menu, but a whisper can still name them)
  for (const x of await sql`select name, phone from ama_os.staff where coalesce(phone, '') <> '' and active`) { const m = d9(x.phone); if (m.length === 9) out.set(m, { text: "AMA staff: " + s(x.name).split(/\s+/)[0] + ".", cid: "", greet: s(x.name).split(/\s+/)[0] ?? "" }); }
  // Current members, one line per family
  const fam = new Map<string, { parent: string; self: string; kids: { first: string; group: string; school: string }[] }>();
  for (const r of await sql`select data->>'Student' as st, data->>'Groups' as g, data->>'School' as sc, data->>'Parent' as p, data->>'Mobile' as m, data->>'Age' as age from ama_os.mirror where source = 'EFC live'`) {
    const m = d9(r.m); if (m.length !== 9 || out.has(m)) continue;
    const f = fam.get(m) ?? { parent: "", self: "", kids: [] }; if (!f.parent && s(r.p)) f.parent = s(r.p);
    const nk = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim(); if (!f.self && s(r.st) && (nk(s(r.st)) === nk(s(r.p)) || Number(r.age) >= 18)) f.self = s(r.st).split(/\s+/)[0] ?? "";
    const first = s(r.st).split(/\s+/)[0] ?? ""; if (first && !f.kids.some((k) => k.first === first)) f.kids.push({ first, group: tidyGroup(s(r.g).split(",").map((g) => g.trim()).find((g) => g && !NOT.test(g)) ?? ""), school: s(r.sc) });
    fam.set(m, f);
  }
  for (const [m, f] of fam) {
    const schools = [...new Set(f.kids.map((k) => k.school).filter(Boolean))], one = schools.length === 1;
    const kids = f.kids.slice(0, 3).map((k) => [k.first, k.group, one ? "" : k.school].filter(Boolean).join(", ")).join(". ");
    out.set(m, { text: ("Member" + (one ? " at " + schools[0] : "") + (f.parent ? ": " + f.parent : "") + ". " + kids + ".").replace(/\.\./g, ".").slice(0, 220), cid: "", greet: (f.parent || f.self).split(/\s+/)[0] ?? "" });
  }
  // Trials in the last 14 days or the next 14 (not members yet)
  const now = Date.now(), DAY = 864e5, tb = await tab("Hub trial bookings", "Event ID").catch(() => [] as Row[]);
  const trials = tb.map((r) => ({ parent: s(r["Parent"]).split(/\s+/)[0] ?? "", m: d9(r["Mobile"]), t: Date.parse(s(r["Trial"])) || 0, child: s(r["Child"]).split(/\s+/)[0] ?? "", cls: tidyGroup(s(r["Class"])), school: s(r["School"]), cid: s(r["Contact ID"]) }))
    .filter((x) => x.m.length === 9 && x.t > now - 14 * DAY && x.t < now + 14 * DAY && !out.has(x.m)).sort((a, b) => Math.abs(a.t - now) - Math.abs(b.t - now));
  for (const x of trials) { if (out.has(x.m)) continue;
    out.set(x.m, { text: (x.t > now ? "Trial booked " : "Had a trial ") + dayOf(x.t) + ": " + [x.child, x.cls, x.school].filter(Boolean).join(", ") + ".", cid: x.cid, greet: x.parent }); }
  return out;
}

type Sent = Record<string, { h: string; c: string; t: number }>; // mobile -> what was written (hash), the contact, when
async function contactFor(m: string): Promise<string> {
  const r = await fetch(BASE + "/contacts/search/duplicate?locationId=" + LOC + "&number=" + encodeURIComponent("+61" + m), { headers: await H(), signal: AbortSignal.timeout(8000) });
  if (r.status === 429) throw new Error("GHL busy"); if (!r.ok) throw new Error("GHL contact " + r.status); return s((await r.json()).contact?.id);
}
async function write(cid: string, field: string, text: string, gField: string, greet: string) {
  const r = await fetch(BASE + "/contacts/" + cid, { method: "PUT", headers: await H(), signal: AbortSignal.timeout(8000), body: JSON.stringify({ customFields: [{ id: field, field_value: text }, { id: gField, field_value: greet }] }) });
  if (r.status === 429) throw new Error("GHL busy"); if (!r.ok) throw new Error("GHL contact update " + r.status + " " + (await r.text()).slice(0, 100));
}

/** Every minute: up to `max` contacts whose line changed (or that should now be blank). */
export async function callerTick(max = 60, budgetMs = 25000) {
  const t0 = Date.now(), field = await callerField(), gField = await callerField(GREET, "ghl_greet_field"), want = await callerTexts(), sent = ((await get("caller_sent"))?.m ?? {}) as Sent;
  const todo: { m: string; text: string; cid: string; greet: string }[] = [];
  for (const [m, w] of want) { const had = sent[m]; if (!had || had.h !== hash(w.text + "|" + w.greet) || (!had.c && Date.now() - had.t > 864e5)) todo.push({ m, ...w }); }
  for (const m of Object.keys(sent)) if (!want.has(m) && sent[m].h !== "") todo.push({ m, text: "", cid: sent[m].c, greet: "" });
  let done = 0, none = 0, err = "";
  for (const x of todo.slice(0, max)) {
    if (Date.now() - t0 > budgetMs) break;
    try {
      const cid = sent[x.m]?.c || x.cid || await contactFor(x.m);
      if (cid) { await write(cid, field, x.text, gField, x.greet); done++; } else none++;
      if (!x.text && !cid) delete sent[x.m]; else sent[x.m] = { h: x.text ? hash(x.text + "|" + x.greet) : "", c: cid, t: Date.now() };
    } catch (e) { err = String((e as Error)?.message ?? e).slice(0, 120); if (/busy/.test(err)) break; }
  }
  if (done || none) await put("caller_sent", { m: sent });
  return { done, none, left: Math.max(0, todo.length - done - none), err };
}
/** For Mark or Tate: how far the fill has got, and a few example lines (no numbers). */
export async function callerStatus() {
  const want = await callerTexts(), sent = ((await get("caller_sent"))?.m ?? {}) as Sent;
  let ok = 0, noContact = 0; for (const [m, w] of want) { const x = sent[m]; if (x && x.h === hash(w.text + "|" + w.greet)) { if (x.c) ok++; else noContact++; } }
  const ex = [...want.values()].map((w) => w.text); return { ok: true, numbers: want.size, written: ok, noGhlContact: noContact, waiting: want.size - ok - noContact, examples: [ex.find((t) => t.startsWith("Member at")), ex.find((t) => /^Member\./.test(t) || /^Member:/.test(t)), ex.find((t) => t.startsWith("Trial booked")), ex.find((t) => t.startsWith("Had a trial"))].filter(Boolean) };
}
