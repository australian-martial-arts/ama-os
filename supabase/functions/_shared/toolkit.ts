// 27 Dec 2026 (Tate): the hub's links to the AMA Toolkit, done by AMA OS, so the Toolkit doesn't break when the hub goes.
//  tkSso       sign in to the Toolkit (hub amaSso_): the same short-lived signed link, one use, 2 minutes
//  bbCalls     black belt grading calls due, and bbCallOut their outcome (hub bbCalls_ / bbCallOut_)
//  skipTick    families cancelling, on hold or no longer enrolled, so they aren't invited to grade (hub cbSkipSync, 6am and 1pm)
//  tkReply     a family's text reply passed to the Toolkit (hub cbReply_): it finds YES to a grading invite
//  bbcList...  Black Belt Club and Masters Club sign-ups (hub bbcf_ / bbcfPull_)
// The Toolkit's keys stay in its own database: supabase/owner/0201_toolkit_links.sql has the functions AMA OS may run.
import { sql } from "./amaos.ts";
import { AU } from "./au.ts";
import { membersSaved, SCHOOLS } from "./efc.ts";
import { pauses, tab } from "./wave1.ts";
import { owns } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const err = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 200);

// ---------- Sign in to the Toolkit
export const SSO_PATHS = ["/", "/grading/", "/grading/coloured-belts/", "/grading/coloured-belts/ready", "/grading/coloured-belts/grading-days", "/Black-belt-prep-system/"];
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function tkSso(me: { name: string; mobile: string }, next: unknown) {
  const secret = Deno.env.get("SSO_SECRET") ?? ""; // the Toolkit's own (same Supabase project)
  if (!secret) return { ok: false, error: "The Toolkit sign-in isn't set up yet." };
  const m = last9(me.mobile); if (m.length !== 9) return { ok: false, error: "No mobile on your staff record, so the Toolkit can't sign you in." };
  const p: Row = { m, exp: Math.floor(Date.now() / 1000) + 120, jti: crypto.randomUUID(), name: me.name, iss: "ama-hub" }; // same name as the hub's links: the Toolkit may only accept that one
  const n = s(next); if (SSO_PATHS.includes(n) || /^\/grading\/floor\/\?day=[0-9a-f-]{36}$/.test(n)) p.next = n;
  const bytes = new TextEncoder().encode(JSON.stringify(p)), k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return { ok: true, url: "https://app.train-ama.com/sso/#token=" + b64u(bytes) + "." + b64u(new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes))) };
}

// ---------- Black belt grading calls
const OUTCOMES = ["enrolling", "will_enrol", "not_grading", "no_answer", "wrong_number"];
export async function bbCalls() {
  const r = await sql`select cycle_id, student_id, full_name, mobile, belt, reason, note, callback_on::text as callback from ama_os.tk_calls_due()`;
  return { ok: true, native: true, rows: r.map((x) => ({ cycle: x.cycle_id, student: x.student_id, name: x.full_name, mobile: s(x.mobile), belt: s(x.belt), reason: s(x.reason), note: s(x.note), callback: s(x.callback) })) };
}
export async function bbCallOut(b: Row) {
  if (!OUTCOMES.includes(s(b.outcome))) return { ok: false, error: "Choose what happened on the call." };
  if (!/^[0-9a-f-]{36}$/i.test(s(b.cycle)) || !s(b.student)) return { ok: false, error: "The list changed. Reload and try again." };
  const cb = /^\d{4}-\d{2}-\d{2}$/.test(s(b.callback)) ? s(b.callback) : null;
  const r = await sql`select ama_os.tk_call_outcome(${s(b.cycle)}::uuid, ${s(b.student)}, ${s(b.outcome)}, ${s(b.note).slice(0, 500) || null}, ${cb}::date) as n`;
  return { ok: true, native: true, updated: Number(r[0]?.n ?? 0) };
}

// ---------- The skip list
/** Never skipped (Mark, 25 Nov 2026, hub CBSKIP_KEEP). */
const KEEP = new Set(["077ddba7-06ce-4a1f-9bb1-d8381ceacb5b", "6308fd1a-ca67-4ebb-9914-17d7dd08f333", "4f4bbb27-4372-4b64-9ffe-55040beb51ce", "6f308a2f-3118-45b4-a0ec-6f79416cf787"]);
export type Skip = { efc_id: string; name: string; reason: string };
/** Pure, so it can be tested: who the Toolkit should skip and why, by the hub's rules. */
export function skipList(students: Row[], enrolled: Map<string, { name: string; mobile: string }>, P: ReturnType<typeof pauses>): Skip[] {
  const out = new Map<string, Skip>();
  for (const x of students) {
    const id = s(x.efc_id); if (!id || out.has(id) || KEEP.has(id) || /^test:/i.test(id)) continue; // test: the Toolkit's own test students aren't in EFC
    const e = enrolled.get(id); let why = "";
    for (const m of [last9(e?.mobile), last9(x.phone)]) {
      if (why || m.length !== 9) continue;
      if (P.can[m]) why = "Cancelled"; else if (P.hold[m]?.active) why = P.hold[m].text || "On hold";
    }
    if (!why && !e) why = "Not enrolled in EFC";
    if (why) out.set(id, { efc_id: id, name: s(x.full_name) || e?.name || "", reason: why.slice(0, 120) });
  }
  return [...out.values()];
}
/** Everyone to check. The Toolkit takes a skipped student off its own list, so that list alone would let everyone on the skip list back in:
 *  the hub's grading list and the people on the skip list now are checked too (2 Jan 2027). */
export function skipWho(students: Row[], grading: Row[], now: Row[]): Row[] {
  return [...students, ...grading.map((r) => ({ efc_id: r["Member ID"], full_name: (s(r["First name"]) + " " + s(r["Last name"])).trim(), phone: r["Mobile"] })), ...now];
}
export async function skipRows(): Promise<{ ok: true; rows: Skip[] } | { ok: false; error: string }> {
  // The list replaces the Toolkit's whole list, so a school whose EFC copy is missing or old would skip everyone there: stop instead.
  const have = await sql`select key, at, jsonb_array_length(data->'rows') as n from ama_os.cache where key like 'efc_school_%'`;
  for (const sc of SCHOOLS) { const h = have.find((x) => x.key === "efc_school_" + sc);
    if (!h || !Number(h.n) || Date.now() - new Date(h.at as string).getTime() > 864e5) return { ok: false, error: "The EFC list for " + sc + " is missing or more than a day old, so the skip list was left as it is." }; }
  const m = await membersSaved({}), enrolled = new Map<string, { name: string; mobile: string }>();
  for (const r of m?.rows ?? []) enrolled.set(s(r["Member ID"]), { name: s(r["Student"]), mobile: s(r["Mobile"]) });
  if (enrolled.size < 500) return { ok: false, error: "Only " + enrolled.size + " enrolled students came back from EFC, so the skip list was left as it is." };
  const [st, ge, cur, holds, cx] = await Promise.all([sql`select efc_id, full_name, phone from ama_os.tk_students()`, tab("Grading EFC", "Member ID", true), sql`select efc_id, full_name from ama_os.tk_skip_now() where source = 'hub'`, tab("Holds", "Request ID", true), tab("Cancellations", "Request ID", true)]);
  if (!holds.length && !cx.length) return { ok: false, error: "No holds or cancellations could be read, so the skip list was left as it is." };
  return { ok: true, rows: skipList(skipWho(st as unknown as Row[], ge, cur as unknown as Row[]), enrolled, pauses(holds, cx, new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()))) };
}
/** Checked before the switch: AMA OS's list next to the one the Toolkit has now (names only for the differences). */
export async function skipCompare() {
  const r = await skipRows(); if (!r.ok) return r;
  const now = await sql`select efc_id, full_name, reason, source, updated_at from ama_os.tk_skip_now() where source = 'hub'`;
  const A = new Map(r.rows.map((x) => [x.efc_id, x])), B = new Map(now.map((x) => [s(x.efc_id), x]));
  return { ok: true, ours: A.size, toolkit: B.size, toolkitAt: now[0]?.updated_at ?? null,
    onlyOurs: [...A.values()].filter((x) => !B.has(x.efc_id)).map((x) => x.name + ": " + x.reason), onlyToolkit: [...B.values()].filter((x) => !A.has(s(x.efc_id))).map((x) => s(x.full_name) + ": " + s(x.reason)),
    otherReason: [...A.values()].filter((x) => B.has(x.efc_id) && s(B.get(x.efc_id)!.reason) !== x.reason).length };
}
/** 6am and 1pm, as the hub; a run that is missed or fails is tried again until it works. */
export async function skipTick() {
  if (!(await owns("tkskip"))) return { off: true };
  const now = new Date(), h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now)); if (h < 6) return { off: true };
  const slot = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now) + (h < 13 ? " am" : " pm");
  if ((await sql`select 1 from ama_os.cache where key = 'tkskip' and data->>'slot' = ${slot}`).length) return { done: true };
  const r = await skipRows(); if (!r.ok) return r;
  const x = (await sql`select ama_os.tk_skip_sync(${sql.json(r.rows as never)}) as j`)[0]?.j as Row;
  await sql`insert into ama_os.cache (key, data, at) values ('tkskip', ${sql.json({ slot, n: r.rows.length } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, sent: x?.skipped ?? r.rows.length };
}

// ---------- A family's reply, passed on
export async function tkReply(b: Row) {
  const key = s((await sql`select ama_os.tk_reply_key() as k`)[0]?.k); if (!key) return { ok: false, error: "no key" };
  const r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/cb", { method: "POST", signal: AbortSignal.timeout(25000), headers: { "content-type": "application/json", apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" },
    body: JSON.stringify({ action: "reply", key, phone: s(b.phone), message: s(b.message).slice(0, 500), channel: s(b.channel), email: s(b.email) }) });
  if (!r.ok) console.log("tk reply " + r.status + " " + (await r.text()).slice(0, 160)); // never the message or the number
  return { ok: r.ok };
}

// ---------- Black Belt Club and Masters Club sign-ups
export const BBC_TAB = "BBC sign-ups", BBC_WHO = ["mark", "sarah", "busra", "bianca", "mady", "tate", "dilek", "di"];
export async function bbcOwned() { return (await sql`select 1 from ama_os.tab_owner where tab = ${BBC_TAB} and owner = 'amaos'`.catch(() => [])).length > 0; }
/** New sign-ups from the Toolkit into AMA OS's own list. Only once AMA OS is the master of the tab. */
export async function bbcPull() {
  if (!(await bbcOwned())) return { off: true };
  const got = await sql`select member_key, name, phone, email, signed_at, uniform, weekly, day_id from ama_os.tk_bbc_signups(now() - interval '60 days') order by signed_at`;
  const fresh: string[] = [];
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('bbcpull'))`; // two pulls at once can't add the same sign-up twice
    const have = new Set((await tx`select data->>'Member key' as k from ama_os.mirror where source = ${BBC_TAB}`).map((r) => s(r.k)));
    for (const g of got) { const k = s(g.member_key); if (!k || have.has(k)) continue; have.add(k); fresh.push(k);
      await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${BBC_TAB}, ${k}, 'Member key', 'add', ${tx.json({ Name: s(g.name), Phone: s(g.phone), Email: s(g.email), "Signed at": { $date: new Date(g.signed_at as string).toISOString() },
        "Uniform ($65)": g.uniform ? "Yes" : "No", "+$20/week agreed": g.weekly ? "Yes" : "No", "Grading day ID": s(g.day_id), "Received at": { $date: new Date().toISOString() } } as never)}, 'AMA OS')`; }
  });
  if (fresh.length) await sql`select ama_os.tk_bbc_seen(${fresh})`;
  return { ok: true, n: fresh.length };
}
const at = (v: unknown) => { const t = s(v); if (!/^\d{4}-\d{2}-\d{2}T/.test(t)) return t; // hub 'EEE d MMM h:mma'
  const p = Object.fromEntries(AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.hour}:${p.minute}${s(p.dayPeriod).toUpperCase()}`; };
export async function bbcSignups(me: { name: string; first: string }, b: Row) {
  if (!BBC_WHO.includes(me.first)) return { ok: false, error: "Black Belt Club sign-ups are for the front desk team, Mark, Sarah and Busra." };
  if (b.act === "done") {
    const k = s(b.key); if (!(await tab(BBC_TAB, "Member key")).some((r) => s(r["Member key"]) === k)) return { ok: false, error: "Not found" };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${BBC_TAB}, ${k}, 'Member key', 'set', ${sql.json({ "Done at": { $date: new Date().toISOString() }, "Done by": me.name, Note: s(b.note).slice(0, 300) } as never)}, ${me.name})`;
    return { ok: true, native: true };
  }
  if (b.pull) await bbcPull().catch((e) => console.log("bbc pull " + err(e)));
  // The hub's sheet lost the "+$20/week agreed" heading (it reads #ERROR!), so its own list always said no. The answers are still there.
  return { ok: true, native: true, rows: (await tab(BBC_TAB, "Member key")).filter((x) => s(x["Member key"])).map((x) => ({ key: s(x["Member key"]), name: s(x["Name"]), phone: s(x["Phone"]), email: s(x["Email"]), at: at(x["Signed at"]),
    uniform: x["Uniform ($65)"] === "Yes", weekly: (x["+$20/week agreed"] ?? x["#ERROR!"]) === "Yes", done: at(x["Done at"]), by: s(x["Done by"]), note: s(x["Note"]) })).reverse() };
}
