// 11 Dec 2026 (Mark: "keep going"): the hub's enquiry alerts (enquiryAlerts, every 15 minutes) built by AMA OS.
// A new enquiry with no reply from a person after 60 minutes: an alert to whoever is working (the "Enquiry alerts" tab's hours);
// still none an hour later: an alert to Mark. Quiet 9pm to 7am. Same rules and words as the hub.
// SHADOW: until the switch-over, AMA OS only works out what it WOULD send and keeps a log (cache 'enqalert_shadow'), so it can be
// checked against what the hub actually sent (push_log, tags staff-enq / staff-enq-esc). Nothing is sent while SEND is false.
import { canSend, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { ghl, replyTrialCids } from "./ghl.ts";
import { hubSetting } from "./deputy.ts";

export const SEND = false;
const LOCATION = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney";
const ALERT = { firstMins: 60, escalateMins: 60, escalateTo: ["mark"], quietFrom: 21, quietTo: 7, link: "https://train.australianmartialarts.com.au/admin#followup" };
type Item = { cid: string; at: number; name: string; phone: string; channel?: string };
const s = (v: unknown) => String(v ?? "");
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(s(v));
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(ms));

/** hub leadChannel_ */
export function leadChannel(a: Record<string, unknown>) {
  const url = s(a.url), p = (k: string) => { const m = url.match(new RegExp("[?&]" + k + "=([^&#]*)", "i")); if (!m) return ""; try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (_) { return m[1]; } };
  const src = s(a.utmSource || p("utm_source")).toLowerCase(), med = s(a.utmMedium || p("utm_medium")).toLowerCase(), sess = s(a.sessionSource);
  const gclid = a.gclid || p("gclid"), fbclid = a.fbclid || p("fbclid");
  if (/paid_social|paid-social|cpm|paidsocial/.test(med) || (/^(meta|fb|facebook)$/.test(src) && /paid|ad/.test(med))) return "Meta ads";
  if (/cpc|ppc|paid_search|paidsearch/.test(med) || gclid || /paid search/i.test(sess)) return "Google ads";
  if (/qr/.test(med) || /banner|flyer|poster/.test(src)) return "Banners and QR codes";
  if (/^(ig|instagram|fb|facebook|meta|tiktok)$/.test(src) || /social/i.test(sess) || fbclid) return "Social (not paid)";
  if (/email|sms/.test(med)) return "Email or SMS";
  if (/organic search/i.test(sess)) return "Google search (not paid)";
  if (/referral/i.test(sess)) return "Website or link";
  if (/direct/i.test(sess)) return "Direct";
  return "Unknown";
}

/** Reply status of one enquiry, as the hub's leadSync_: the first outbound after the enquiry from a person (a call, or not automatic). */
async function replyType(cid: string, at: number) {
  const cs = await ghl("/conversations/search", { locationId: LOCATION, contactId: cid }) as { conversations?: { id: string }[] };
  let human = 0, any = 0;
  for (const cv of (cs.conversations ?? []).slice(0, 2)) {
    const m = await ghl("/conversations/" + cv.id + "/messages", { limit: 100 }) as { messages?: { messages?: Record<string, unknown>[] } | Record<string, unknown>[] };
    const list = (Array.isArray(m.messages) ? m.messages : (m.messages?.messages ?? [])) as Record<string, unknown>[];
    for (const x of list) {
      if (x.direction !== "outbound") continue;
      const d = new Date(s(x.dateAdded)).getTime(); if (at && d < at - 60000) continue;
      const mt = s(x.messageType), srcx = s(x.source); if (/ACTIVITY/.test(mt)) continue;
      const isCall = /CALL/.test(mt);
      const auto = /workflow|api|campaign|bulk|automation|trigger/i.test(srcx) || /confirming your trial|reminder|is tomorrow|is today/i.test(s(x.body)) || (at && d - at < 90000 && !isCall);
      if ((isCall || !auto) && (!human || d < human)) human = d;
      if (!any || d < any) any = d;
    }
  }
  return human ? "staff" : any ? "automatic only" : "none yet";
}

/** Newest enquiries (last 2 days) still waiting for a reply from a person (hub alertWaitingList_). */
export async function waitingList(sinceMs = 0) {
  const now = Date.now();
  const p = await ghl("/opportunities/pipelines", { locationId: LOCATION }) as { pipelines?: { id: string; name: string }[] };
  const pipe = (p.pipelines ?? []).find((x) => /enquir/i.test(x.name)); if (!pipe) return [] as Item[];
  const r = await ghl("/opportunities/search", { location_id: LOCATION, pipeline_id: pipe.id, limit: 50 }) as { opportunities?: Record<string, unknown>[] };
  const items: Item[] = (r.opportunities ?? []).map((o) => { const c = (o.contact ?? {}) as Record<string, unknown>;
    return { cid: s(o.contactId || c.id), at: new Date(s(o.createdAt || o.dateAdded) || 0).getTime(), name: s(c.name || o.name) || "No name", phone: s(c.phone) }; })
    .filter((x) => x.cid && x.at >= sinceMs && now - x.at < 2 * 864e5 && !isTest(x.name)).sort((a, b) => a.at - b.at);
  if (!items.length) return items;
  const tb = await replyTrialCids().catch(() => new Set<string>());
  const out: Item[] = [];
  for (const x of items) {
    if (tb.has(x.cid)) continue;
    const rt = await replyType(x.cid, x.at).catch(() => ""); if (!rt || rt === "staff") continue;
    try { const c = await ghl("/contacts/" + x.cid) as { contact?: Record<string, unknown> }; const a = (c.contact?.attributionSource || c.contact?.lastAttributionSource || {}) as Record<string, unknown>; x.channel = leadChannel(a); } catch (_) { /* no channel */ }
    out.push(x);
  }
  return out;
}

/** hub alertParseHours_: "3-7pm, 9:30am-12" -> [[from, to] in minutes]. */
function parseHours(v: unknown) {
  return s(v).split(/,|;|&| and /).map((part) => {
    const m = part.trim().toLowerCase().replace(/\s+/g, "").match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm)?(?:-|–|to)(\d{1,2})(?:[:.](\d{2}))?(am|pm)?$/); if (!m) return null;
    const t = (h: string, mi: string | undefined, ap: string | undefined) => { let n = Number(h); if (ap === "pm" && n < 12) n += 12; if (ap === "am" && n === 12) n = 0; return n * 60 + Number(mi || 0); };
    let a = t(m[1], m[2], m[3]), b = t(m[4], m[5], m[6]);
    if (!m[3] && m[6] === "pm" && a + 720 < b) a += 720; if (!m[3] && !m[6] && b <= a) b += 720;
    return b > a ? [a, b] : null;
  }).filter((x): x is number[] => !!x);
}
/** First names of who is working now (the "Enquiry alerts" tab, a column per day Mon..Sun). */
export async function onShift(now = Date.now()) {
  const rows = await tab("Enquiry alerts", "_row").catch(() => [] as Record<string, unknown>[]); if (!rows.length) return null;
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dname = fmt(now, { weekday: "long" }), parts = fmt(now, { hour: "numeric", minute: "numeric", hour12: false }).split(":"), mins = (Number(parts[0]) % 24) * 60 + Number(parts[1]);
  const nameCol = "Name", dayCol = dname.slice(0, 3); void days; // the tab's columns are Name, Mon .. Sun (AMA OS keeps them by name)
  return rows.filter((r) => { const nm = s(r[nameCol]).trim(); return nm && !/^working hours/i.test(nm) && parseHours(r[dayCol]).some((x) => mins >= x[0] && mins < x[1]); }).map((r) => s(r[nameCol]).trim().toLowerCase().split(" ")[0]);
}
const waited = (ms: number) => { const h = ms / 36e5; return h < 1 ? Math.max(1, Math.round(h * 60)) + " min" : h < 48 ? Math.round(h) + (Math.round(h) === 1 ? " hr" : " hrs") : Math.round(h / 24) + " days"; };
export function staffText(list: Item[], now: number) {
  if (list.length === 1) { const x = list[0]; return "AMA: new enquiry with no reply from a person yet: " + x.name + (x.channel ? " (" + x.channel + ")" : "") + ", waiting " + waited(now - x.at) + (x.phone ? ". " + x.phone : "") + ". Please call or text now, from GHL if you can. List: " + ALERT.link; }
  return "AMA: " + list.length + " new enquiries have no reply from a person yet: " + list.slice(0, 6).map((x) => x.name + " (" + waited(now - x.at) + ")").join(", ") + (list.length > 6 ? " and " + (list.length - 6) + " more" : "") + ". Please call or text them now, from GHL if you can. List: " + ALERT.link;
}
export function markText(list: Item[], st: Record<string, { a: number; to?: string }>) {
  return "AMA: still no reply from a person to " + list.slice(0, 6).map((x) => x.name + " (enquired " + fmt(x.at, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap]m)$/i, (m) => " " + m.trim().toUpperCase()) + ")").join(", ") + (list.length > 6 ? " and " + (list.length - 6) + " more" : "") + ". " +
    (st[list[0].cid]?.to || "Staff") + " got a text about " + (list.length === 1 ? "it" : "them") + " an hour ago. List: " + ALERT.link;
}

/** One run (every 15 minutes). In shadow mode it records what it would send. */
export async function enqAlertTick(force = false) {
  const last = await sql`select at from ama_os.cache where key = 'enqalert_state'`;
  if (!force && last.length && Date.now() - new Date(last[0].at as string).getTime() < 14 * 60000) return { skipped: true };
  const now = Date.now(), hr = Number(fmt(now, { hour: "numeric", hour12: false })) % 24;
  const prev = await sql`select data from ama_os.cache where key = 'enqalert_state'`;
  const st = ((prev[0]?.data ?? {}) as Record<string, { a: number; to?: string; e?: number }>);
  const hs = await hubSetting(tab as never, "enq_alert").catch(() => ({} as Record<string, unknown>)); // the hub's switch and start time (sent with its settings)
  if (s(hs.on) && s(hs.on) !== "1") return { off: true };
  const waiting = await waitingList(Number(hs.start || 0));
  const live = new Set(waiting.map((x) => x.cid)); Object.keys(st).forEach((c) => { if (!live.has(c)) delete st[c]; });
  const log: Record<string, unknown>[] = [];
  if (!(hr >= ALERT.quietFrom || hr < ALERT.quietTo)) {
    const first = waiting.filter((x) => !st[x.cid] && now - x.at >= ALERT.firstMins * 60000);
    const crew = first.length ? (await onShift(now)) ?? [] : [];
    if (first.length && crew.length) { const txt = staffText(first, now), to = crew.map((c) => c.charAt(0).toUpperCase() + c.slice(1)).join(" and ");
      log.push({ at: now, kind: "staff-enq", to: crew, text: txt }); first.forEach((x) => { st[x.cid] = { a: now, to }; }); }
    const esc = waiting.filter((x) => st[x.cid] && !st[x.cid].e && now - st[x.cid].a >= ALERT.escalateMins * 60000);
    if (esc.length) { log.push({ at: now, kind: "staff-enq-esc", to: ALERT.escalateTo, text: markText(esc, st) }); esc.forEach((x) => { st[x.cid].e = now; }); }
  }
  const owned = await canSend("enquiry_alerts");
  if (force && owned) return { waiting: waiting.map((x) => ({ name: x.name, at: x.at, channel: x.channel })), would: log, dry: true }; // a check run never sends or marks anything once AMA OS sends for real
  await sql`insert into ama_os.cache (key, data, at) values ('enqalert_state', ${sql.json(st as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  // 12 Dec 2026: once AMA OS owns enquiry alerts (Automations), it sends them: an AMA OS alert, a text for anyone without alerts on
  if (log.length && owned) {
    const { notify } = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts");
    for (const l of log) {
      const to = (l.to as string[]).map((x) => String(x).toLowerCase()), body = String(l.text).replace(ALERT.link, "https://ama-os.train-ama.com");
      const r = await notify(to, { title: l.kind === "staff-enq" ? "New enquiry waiting for a reply" : "Enquiry still waiting", body, url: "/", tag: String(l.kind) }).catch(() => ({ sent: [] as string[] }));
      const got = new Set(((r as { sent?: string[] }).sent ?? []).map((x) => x.toLowerCase()));
      for (const p of to) if (!got.has(p)) { const m = await staffMobile(p); if (m) await sendSms(m, body).catch(() => ""); }
      l.sent = true;
    }
  }
  if (log.length) await sql`insert into ama_os.cache (key, data, at) values ('enqalert_shadow', ${sql.json(log as never)}, now())
    on conflict (key) do update set data = (case when jsonb_typeof(ama_os.cache.data) = 'array' then ama_os.cache.data else '[]'::jsonb end || excluded.data), at = now()`;
  return { waiting: waiting.map((x) => ({ name: x.name, at: x.at, channel: x.channel })), would: log };
}
