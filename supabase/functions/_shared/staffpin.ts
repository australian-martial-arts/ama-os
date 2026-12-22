// 9 Dec 2026 (Tate): staff PINs and staff from Deputy, from AMA OS's Staff access screen.
// - A manager sets someone's PIN: it goes in the hub's "New PIN" column (through the outbox), the way the hub itself issues PINs;
//   the hub hashes it and clears it at their first sign-in. AMA OS strips the PIN from the outbox once the hub has it.
// - A one-time link (72 hours) for the person to choose their own PIN at /pin/. The manager can copy it, or have AMA OS text it
//   through GHL to the person's existing GHL contact (never creates one). Texting stays off until Mark OKs PIN_SMS (Mark or Tate
//   switch it on; setting 'staffpin_sms').
// - "Text a new PIN": the hub's own Forgot PIN text (the hub owns that text; it's the same as the person tapping Forgot PIN).
// - Deputy staff not on Hub staff yet, with the mobile Deputy has for them, to add in one go.
import { sha256, sql } from "./amaos.ts";
import { pinRemember } from "./pinstore.ts";
import { dep, meta } from "./deputy.ts";
import { key as secretKey } from "./keys.ts";

export const PIN_SMS = "AMA: Hi {first}, choose your AMA staff PIN here: {link} The link works once and runs out in 3 days.";
// 11 Dec 2026: Mark OK'd this exact text ("yes send that") for staff set up on AMA OS who are choosing their first PIN.
export const PIN_WELCOME = "AMA: Hi {first}, Mark has set you up on AMA OS, AMA's new staff app. You'll use it for the after-trial check on your BJJ trials, and to clock in. First, choose your staff PIN here: {link} The link works once and runs out in 3 days. Then sign in at https://ama-os.train-ama.com with your mobile and that PIN.";
const BOSSES = ["mark", "tate"];
async function smsOn() { const r = await sql`select value from ama_os.settings where key = 'staffpin_sms'`; try { return !!JSON.parse(s(r[0]?.value) || "{}").on; } catch (_) { return false; } }
export async function pinSmsCfg(me: { name: string; first: string }, b: Record<string, unknown>) {
  if (b.on !== undefined) {
    if (!BOSSES.includes(s(me.first).toLowerCase())) return { ok: false, error: "Only Mark or Tate can switch this on or off." };
    await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('staffpin_sms', ${JSON.stringify({ on: !!b.on })}, ${me.name}, now())
      on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', '', 'staff pin text setting', ${sql.json({ on: !!b.on } as never)})`.catch(() => {});
  }
  return { ok: true, on: await smsOn(), text: PIN_SMS, boss: BOSSES.includes(s(me.first).toLowerCase()) };
}
async function ghlText(m9: string, message: string) { // the person's existing GHL contact (never creates one), then an SMS in that conversation
  const tok = await secretKey("GHL_TOKEN"), H = { Authorization: "Bearer " + tok, Accept: "application/json", "content-type": "application/json" };
  const f = await fetch("https://services.leadconnectorhq.com/contacts/search/duplicate?locationId=mJHWOMMUzCTf7U6UVESA&number=" + encodeURIComponent("+61" + m9), { headers: { ...H, Version: "2021-07-28" }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!f || !f.ok) return "GHL didn't answer.";
  const cid = s(((await f.json().catch(() => ({}))) as { contact?: { id?: string } }).contact?.id);
  if (!cid) return "They aren't a contact in GHL, so copy the link and send it yourself.";
  const m = await fetch("https://services.leadconnectorhq.com/conversations/messages", { method: "POST", headers: { ...H, Version: "2021-04-15" }, body: JSON.stringify({ type: "SMS", contactId: cid, message }), signal: AbortSignal.timeout(12000) }).catch(() => null);
  return m && m.ok ? "" : "GHL didn't send it (" + (m ? m.status : "no answer") + ").";
}

const s = (v: unknown) => String(v ?? "");
const m9of = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const HUB_EXEC = "https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec";
const nk = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** The Hub staff row for a staff member (by their AMA OS email), with the Mobile exactly as the hub keeps it (the outbox key). */
async function hubRow(email: string) {
  const st = await sql`select email, name, phone from ama_os.staff where email = ${email}`;
  if (!st.length) return null;
  const m9 = m9of(st[0].phone);
  const r = await sql`select data from ama_os.mirror where source = 'Hub staff' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${m9} limit 1`;
  if (!r.length || m9.length !== 9) return null;
  return { email: s(st[0].email), name: s(st[0].name), phone: s(st[0].phone), m9, key: s((r[0].data as Record<string, unknown>)["Mobile"]) };
}
async function writePin(row: { m9: string; key: string; name: string; phone: string }, pin: string, actor: string) {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Hub staff', ${row.key}, 'Mobile', 'set', ${sql.json({ "New PIN": pin, "Failed tries": 0, "Locked until": "" } as never)}, ${actor})`;
  // 12 Dec 2026 (Tate): keep AMA OS's hashed copy of the new PIN at once (it replaces the old one, so the tablet stops taking the old PIN),
  // rather than dropping it until their next sign-in
  await sql`delete from ama_os.staff_pins where right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${row.m9} and phone <> ${row.phone}`.catch(() => {});
  await pinRemember(row.phone, pin);
}
const pinOkShape = (p: string) => /^\d{4}$|^\d{6}$/.test(p) && !/^(\d)\1+$/.test(p) && !["1234", "123456", "654321", "4321"].includes(p);
const PIN_RULE = "Use 4 or 6 digits, not all the same and not 1234 or 123456.";

export async function pinSet(me: { name: string; login: string; role: string }, b: Record<string, unknown>) {
  const row = await hubRow(s(b.email)); if (!row) return { ok: false, error: "That person isn't on Hub staff with a mobile yet." };
  const pin = s(b.pin).replace(/\D/g, ""); if (!pinOkShape(pin)) return { ok: false, error: PIN_RULE };
  await writePin(row, pin, me.name);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff pin set', ${sql.json({ who: row.name } as never)})`;
  // 22 Dec 2026 (Tate: "how can we fix that"): AMA OS checks the PIN itself when it already knows the person's sign-in, so it works now;
  // otherwise their first sign-in still goes through the hub, which is asked to copy the PIN straight away (amaos-dash pinset).
  let now = (await sql`select 1 from ama_os.staff_pins where phone = ${row.phone} and coalesce(login_email, '') <> '' and user_id is not null`).length > 0;
  if (!now) try { // a sign-in account already made for their staff email: AMA OS's sign-in uses it straight away (amaos-signin fast)
    const { createClient } = await import("npm:@supabase/supabase-js@2.45.4"), admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
    for (let page = 1; page <= 10 && !now; page++) { const l = await admin.auth.admin.listUsers({ page, perPage: 1000 }); if (l.error) break; now = l.data.users.some((u) => (u.email ?? "").toLowerCase() === row.email.toLowerCase()); if (l.data.users.length < 1000) break; }
  } catch (_) { /* the message just says "about a minute" */ }
  const held = (await sql`select 1 from ama_os.staff where email = ${row.email} and not preview`).length > 0; // 22 Dec 2026: AMA OS not open for them yet
  const f = row.name.split(" ")[0];
  return { ok: true, now, msg: "Saved. " + (held ? f + "'s PIN is ready for when AMA OS opens for them (their sign-in is off on Staff access)." : f + (now ? " can sign in with the new PIN now." : "'s new PIN works in about a minute.")) + " Tell them in person." };
}

export async function pinLink(me: { name: string; login: string; role: string }, b: Record<string, unknown>, origin: string) {
  const row = await hubRow(s(b.email)); if (!row) return { ok: false, error: "That person isn't on Hub staff with a mobile yet." };
  const t = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
  await sql`insert into ama_os.cache (key, data, at) values (${"pinlink_" + await sha256("pin:" + t)}, ${sql.json({ email: row.email, name: row.name, by: me.name } as never)}, now())`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff pin link', ${sql.json({ who: row.name } as never)})`;
  const base = /^https:\/\/[a-z0-9.-]+$/.test(origin) ? origin : "https://ama-os.train-ama.com", link = base + "/pin/#" + t;
  if (b.send) {
    if (!b.welcome && !(await smsOn())) return { ok: true, link, name: row.name, msg: "Link made. Texting it is off until Mark OKs the message, so copy it and send it yourself." };
    if (b.welcome && !BOSSES.includes(s(me.name).split(" ")[0].toLowerCase())) return { ok: false, error: "Only Mark or Tate can send the welcome text." };
    const why = await ghlText(row.m9, (b.welcome ? PIN_WELCOME : PIN_SMS).replace("{first}", row.name.split(" ")[0]).replace("{link}", link));
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff pin link texted', ${sql.json({ who: row.name, ok: !why } as never)})`;
    return { ok: true, link, name: row.name, sent: !why, msg: why ? "Link made, but not texted: " + why : "Texted " + row.name + " the link through GHL. It works once, for 3 days." };
  }
  return { ok: true, link, name: row.name, msg: "Link made for " + row.name + ". It works once, for 3 days." };
}

/** The /pin/ page (no sign-in): look up the link, then save the PIN they chose. */
export async function pinPublic(b: Record<string, unknown>) {
  const t = s(b.t).replace(/[^0-9a-f]/g, ""); if (t.length !== 48) return { ok: false, error: "This link isn't right. Ask your manager for a new one." };
  const key = "pinlink_" + await sha256("pin:" + t);
  const r = await sql`select data from ama_os.cache where key = ${key} and at > now() - interval '72 hours'`;
  if (!r.length) return { ok: false, error: "This link has been used or has run out. Ask your manager for a new one." };
  const d = r[0].data as { email: string; name: string };
  if (!b.pin) return { ok: true, name: s(d.name).split(" ")[0] };
  const pin = s(b.pin).replace(/\D/g, ""); if (!pinOkShape(pin)) return { ok: false, error: PIN_RULE };
  const row = await hubRow(d.email); if (!row) return { ok: false, error: "Your staff record isn't ready. Ask your manager." };
  const used = await sql`delete from ama_os.cache where key = ${key} returning key`; if (!used.length) return { ok: false, error: "This link has just been used." };
  await writePin(row, pin, row.name + " (own link)");
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${row.name}, ${row.email}, 'staff', 'staff pin chosen', ${sql.json({ via: "link" } as never)})`;
  // 22 Dec 2026 (Tate): staff choosing a PIN ahead of AMA OS opening for them aren't told to sign in yet
  if ((await sql`select 1 from ama_os.staff where email = ${row.email} and not preview`).length) return { ok: true, held: true, msg: "Your PIN is saved. AMA OS isn't open for you yet, so there's nothing else to do. We'll let you know when it's ready." };
  return { ok: true, msg: "Done. Sign in with your mobile and this PIN." };
}

/** The hub's own Forgot PIN text to this person's mobile. */
export async function pinText(me: { name: string; login: string; role: string }, b: Record<string, unknown>) {
  const row = await hubRow(s(b.email)); if (!row) return { ok: false, error: "That person isn't on Hub staff with a mobile yet." };
  const r = await fetch(Deno.env.get("HUB_URL") || HUB_EXEC, { method: "POST", headers: { "content-type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ kind: "pinreset", mobile: "0" + row.m9 }) }).catch(() => null);
  const j = r ? await r.json().catch(() => null) as { ok?: boolean; error?: string } | null : null;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, 'staff pin texted', ${sql.json({ who: row.name, ok: !!(j && j.ok) } as never)})`;
  return j && j.ok ? { ok: true, msg: "Saved. The hub is texting " + row.name + " a new PIN." } : { ok: false, error: (j && j.error) || "The hub didn't answer. Try again." };
}

/** Deputy staff (active) not on Hub staff, with the mobile Deputy has. Matched by mobile, then by name (first names and nicknames). */
export async function deputyMissing() {
  const m = await meta(), hub = await sql`select data->>'Name' as n, data->>'Mobile' as mob from ama_os.mirror where source = 'Hub staff'`;
  const hubM = new Set(hub.map((h) => m9of(h.mob))), hubF = hub.map((h) => nk(h.n).split(" ")[0]);
  const NICK: Record<string, string> = { madeleine: "mady", gericho: "geri", jin: "jinwoo" };
  const emps = await dep("resource/Employee/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Active", type: "eq", data: true } }, max: 500 }) }) as Record<string, unknown>[];
  const cids = emps.map((e) => Number(e.Contact)).filter(Boolean);
  const cons = cids.length ? await dep("resource/Contact/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Id", type: "in", data: cids } }, max: 500 }) }) as Record<string, unknown>[] : [];
  const C = new Map(cons.map((c) => [Number(c.Id), c]));
  const out: { id: number; name: string; mobile: string; first: string }[] = [];
  for (const e of emps) {
    const name = s(e.DisplayName), c = C.get(Number(e.Contact)) ?? {}, mob = [c.Phone1, c.Phone2, c.Phone].map(m9of).find((x) => /^4\d{8}$/.test(x)) ?? "";
    const f = nk(name).split(" ")[0];
    if (mob && hubM.has(mob)) continue;
    if (hubF.some((h) => h === f || h === NICK[f] || (h.length >= 3 && f.length >= 3 && (h.startsWith(f) || f.startsWith(h))))) continue;
    out.push({ id: Number(e.Id), name, mobile: mob ? "0" + mob : "", first: name.split(" ")[0] });
  }
  void m;
  return { ok: true, people: out.sort((a, b) => a.name.localeCompare(b.name)) };
}

/** 22 Dec 2026 (Tate: "check deputy for staff on deputy not on ama os"): read-only. Deputy's active staff that AMA OS's staff list doesn't have
 *  (matched by mobile, then first name), and whether they're on Hub staff or switched off in AMA OS. Saved to ama_os.cache 'depvsos'. */
export async function deputyVsOs() {
  const st = await sql`select name, phone, active from ama_os.staff`, hub = await sql`select data->>'Name' as n, data->>'Mobile' as mob from ama_os.mirror where source = 'Hub staff'`;
  const NICK: Record<string, string> = { madeleine: "mady", gericho: "geri", jin: "jinwoo" };
  const emps = await dep("resource/Employee/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Active", type: "eq", data: true } }, max: 500 }) }) as Record<string, unknown>[];
  const cids = emps.map((e) => Number(e.Contact)).filter(Boolean);
  const cons = cids.length ? await dep("resource/Contact/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "Id", type: "in", data: cids } }, max: 500 }) }) as Record<string, unknown>[] : [];
  const C = new Map(cons.map((c) => [Number(c.Id), c]));
  const fm = (f: string, list: string[]) => list.some((h) => h === f || h === NICK[f] || (h.length >= 3 && f.length >= 3 && (h.startsWith(f) || f.startsWith(h))));
  const missing: Record<string, unknown>[] = [], inactive: string[] = [];
  for (const e of emps) {
    const name = s(e.DisplayName), c = C.get(Number(e.Contact)) ?? {}, mob = [c.Phone1, c.Phone2, c.Phone].map(m9of).find((x) => /^4\d{8}$/.test(x)) ?? "", f = nk(name).split(" ")[0];
    const hit = st.find((x) => mob && m9of(x.phone) === mob) ?? st.find((x) => fm(f, [nk(x.name).split(" ")[0]]));
    if (hit) { if (!hit.active) inactive.push(name + " (AMA OS: " + s(hit.name) + ", switched off)"); continue; }
    const onHub = (mob && hub.some((h) => m9of(h.mob) === mob)) || fm(f, hub.map((h) => nk(h.n).split(" ")[0]));
    missing.push({ name, hasMobile: !!mob, onHubStaff: onHub, ...(e.Company ? { company: e.Company } : {}) });
  }
  const out = { ok: true, at: new Date().toISOString(), deputyActive: emps.length, missing: missing.sort((a, b) => s(a.name).localeCompare(s(b.name))), inactive };
  await sql`insert into ama_os.cache (key, data, at) values ('depvsos', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}

// 22 Dec 2026: Mark OK'd this exact text (via Tate, "yes send") for staff choosing a PIN before AMA OS opens for them. No emoji.
export const PIN_PREP = "AMA: Hi {first}, please set your staff PIN for AMA OS here: {link} We're just getting things ready before AMA OS goes live, so there's nothing else you need to do yet. The link works once and runs out in 3 days.";
const PREP_24 = ["Arsh", "Asia", "Beatrix", "Blake", "Dali", "Derya", "Harrison", "Harry O’Reilly", "James", "Josh", "Kai", "Lara Greaves", "Louise", "Maxie Hayes", "Nicole", "Shelby",
  "Bella", "Claire Passmore", "Isabella Roch", "Jinwoo Chu", "Martyn Smith", "Oscar Loudon", "Scarlett Turnbull", "Ting"];
/** The one-off PIN text to these 24 (22 Dec 2026, Mark's OK via Tate). Each person once only (ama_os.flow_sends 'pinprep'); someone with a PIN by now is skipped.
 *  Results (names, sent or why not; never the links) in ama_os.cache 'pinprep'. */
export async function pinPrepSend() {
  const res: { name: string; sent: boolean; why?: string }[] = [];
  for (const nm of PREP_24) {
    const st = (await sql`select email, name, phone from ama_os.staff where active and name = ${nm} limit 1`)[0];
    if (!st) { res.push({ name: nm, sent: false, why: "not on AMA OS staff" }); continue; }
    const done = await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, status) values (${"pinprep:" + s(st.email)}, 'pinprep', ${s(st.email)}, 'link', 'sms', ${s(st.name)}, 'sent') on conflict do nothing returning key`;
    if (!done.length) { res.push({ name: nm, sent: false, why: "already sent" }); continue; }
    if ((await sql`select 1 from ama_os.staff_pins where phone = ${s(st.phone)}`).length) { res.push({ name: nm, sent: false, why: "has a PIN already" }); continue; }
    const row = await hubRow(s(st.email)); if (!row) { res.push({ name: nm, sent: false, why: "not on Hub staff with a mobile" }); continue; }
    const tk = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await sql`insert into ama_os.cache (key, data, at) values (${"pinlink_" + await sha256("pin:" + tk)}, ${sql.json({ email: row.email, name: row.name, by: "Tate (PIN text)" } as never)}, now())`;
    const why = await ghlText(row.m9, PIN_PREP.replace("{first}", row.name.split(" ")[0]).replace("{link}", "https://ama-os.train-ama.com/pin/#" + tk));
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Tate', '', 'owner', 'staff pin link texted', ${sql.json({ who: row.name, ok: !why, batch: "pinprep" } as never)})`;
    res.push({ name: nm, sent: !why, ...(why ? { why } : {}) });
  }
  const out = { ok: true, at: new Date().toISOString(), sent: res.filter((r) => r.sent).length, res };
  await sql`insert into ama_os.cache (key, data, at) values ('pinprep', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}
