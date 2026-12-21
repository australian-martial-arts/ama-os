/** 21 Dec 2026 (Tate: "when a ivr call has been completed we need it so that it marks it as read in ghl / go thru and mark all calls in ghl as
 * read"): every 2 minutes, GHL conversations whose last message is a call and that are still unread are marked read in GHL (unreadCount 0),
 * once the call is over. A call still ringing or in progress (AMA OS's copy of GHL's calls) is left until it ends. Missed calls still show
 * on AMA OS Home ("Urgent: call back now"), which doesn't use GHL's unread mark. Texts and emails are left alone. */
import { sql } from "./amaos.ts";
import { ghl, GHL_LOCATION, ghlPut } from "./ghl.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));

export async function ghlCallsRead(budgetMs = 50000) {
  const t0 = Date.now(); let done = 0, kept = 0, failed = 0, pages = 0;
  while (Date.now() - t0 < budgetMs && pages < 20) {
    pages++;
    const d = await ghl("/conversations/search", { locationId: GHL_LOCATION, lastMessageType: "TYPE_CALL", status: "unread", limit: 100, sortBy: "last_message_date", sort: "desc" });
    const L = ((d.conversations ?? []) as Row[]).filter((c) => s(c.lastMessageType) === "TYPE_CALL" && Number(c.unreadCount) > 0);
    if (!L.length) break;
    const ids = L.map((c) => s(c.id));
    const live = new Set((await sql`select distinct conv_id from ama_os.calls where conv_id = any(${ids}) and status ~ 'ringing|in-progress|initiated|queued' and coalesce(duration, 0) = 0 and at > now() - interval '2 hours'`).map((r) => s(r.conv_id)));
    const go = ids.filter((id) => !live.has(id)); kept += ids.length - go.length;
    if (!go.length) break;
    for (let i = 0; i < go.length; i += 10) {
      const r = await Promise.all(go.slice(i, i + 10).map((id) => ghlPut("/conversations/" + id, { locationId: GHL_LOCATION, unreadCount: 0 }).catch(() => ({ code: 0 }))));
      for (const x of r) { if (x.code >= 200 && x.code < 300) done++; else failed++; }
    }
    if (failed && !done) break; // GHL refused them all: try again next time rather than loop
  }
  if (done || failed) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('AMA OS (GHL calls read)', '', 'system', 'ghl calls marked read', ${sql.json({ done, kept, failed } as never)})`.catch(() => {});
  return { ok: true, done, kept, failed };
}
