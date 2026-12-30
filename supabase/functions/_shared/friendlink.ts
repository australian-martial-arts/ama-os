// 30 Dec 2026 (Tate: "a bring a friend link where it has same time they just put in info"): one link per booking. A free trial's link opens
// the free trial page and a class pass's link opens the class pass page, on the same school, class and time.
// The link goes in the booking text and email only once ama_os.settings 'friend_link' is 'on' (Mark's OK on the words) AND the page it
// opens is on. The thank-you page always offers it.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), SITE = "https://ama-os.train-ama.com", ABC = "abcdefghjkmnpqrstuvwxyz23456789";
export type Link = { kind: "trial" | "pass"; calendarId: string; slot: string; slot2?: string; first: string; name?: string; cid?: string; eventId?: string; src?: string; web?: boolean };
export const friendUrl = (kind: string, code: string) => SITE + (kind === "pass" ? "/class-pass/" : "/trial/") + "?f=" + code;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => ABC[x % ABC.length]).join("");
/** The link for a booking: made once, and the same one every time after. "" if it can't be made: a booking never fails over this. */
export async function makeLink(l: Link): Promise<string> {
  try {
    const r = await sql`insert into ama_os.friend_links (code, kind, event_id, src, web, cid, first, name, calendar_id, slot, slot2)
      values (${newCode()}, ${l.kind}, ${l.eventId || null}, ${l.src ?? ""}, ${!!l.web}, ${l.cid ?? ""}, ${l.first.slice(0, 40)}, ${(l.name ?? "").slice(0, 90)}, ${l.calendarId}, ${new Date(l.slot).toISOString()}, ${l.slot2 ? new Date(l.slot2).toISOString() : null})
      on conflict (event_id) do update set event_id = excluded.event_id returning code, kind`;
    return friendUrl(s(r[0].kind), s(r[0].code));
  } catch (e) { console.log("friend link: " + e); return ""; }
}
/** For the booking text: "" until Mark's OK, or while the page it opens is still in preview. */
export async function textLink(l: Link): Promise<string> {
  const on = new Set((await sql`select key from ama_os.settings where key in ('friend_link', 'trial_page', 'class_pass') and value = 'on'`.catch(() => [])).map((r) => s(r.key)));
  return on.has("friend_link") && on.has(l.kind === "pass" ? "class_pass" : "trial_page") && await pageCal(l.calendarId).catch(() => "") ? await makeLink(l) : "";
}
export async function readLink(code: unknown): Promise<Row | null> {
  const c = s(code); if (!/^[a-z2-9]{10}$/.test(c)) return null; return (await sql`select * from ama_os.friend_links where code = ${c}`)[0] as Row ?? null;
}
/** The page's own id for a class (one class can be a few GHL calendars), or "" when the page doesn't offer it. */
async function pageCal(id: string): Promise<string> { const { receptionistCalendars } = await import("./trials.ts"); return (await receptionistCalendars()).find((c) => c.id === id || c.ids.includes(id))?.id ?? ""; }
/** What the friend's page is told. */
export async function friendInfo(code: unknown): Promise<Row> {
  const r = await readLink(code); if (!r) return { ok: false }; const iso = (v: unknown) => v ? new Date(v as string).toISOString() : "";
  return { ok: true, kind: r.kind, first: r.first, calendarId: await pageCal(s(r.calendar_id)), slot: iso(r.slot), slot2: iso(r.slot2) };
}
/** A friend booked with a link: counted, and noted on the GHL contact of whoever sent it, so staff can see both are owed the offer. */
export async function friendBooked(code: unknown, who: string, cid: string) {
  try { const r = await readLink(code); if (!r || (r.cid && r.cid === cid)) return; await sql`update ama_os.friend_links set friends = friends + 1 where code = ${s(r.code)}`;
    if (s(r.cid)) { const { ghlSend } = await import("./trials.ts"); await ghlSend("POST", "/contacts/" + s(r.cid) + "/notes", { body: who + " booked with this family's bring-a-friend link. If they both join, each gets $50 off sign up." }); }
  } catch (e) { console.log("friend booked: " + e); }
}
/** Web bookings made in the last few hours, so a confirmation goes out however far ahead the class is. */
export const webEvents = async () => new Set((await sql`select event_id from ama_os.friend_links where web and event_id is not null and at > now() - interval '7 hours' and slot > now() + interval '13 days'`.catch(() => [])).map((r) => s(r.event_id)));

/** Families who paid for a class pass online: they're never told about a "free trial". Last 9 digits of each mobile. */
export const passMobiles = async () => new Set((await sql`select right(regexp_replace(ask->>'mobile', '\\D', '', 'g'), 9) m from ama_os.class_passes where paid_at > now() - interval '120 days'`.catch(() => [])).map((r) => s(r.m)));
export const m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
