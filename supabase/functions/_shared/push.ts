// 8 Dec 2026 (Mark): staff alerts as push notifications (free) instead of SMS. Web Push with VAPID keys AMA OS makes for itself on first use;
// the private key stays in the database (ama_os.connections) and never leaves the server.
import { tidyAlert } from "./alerttidy.ts";
import webpush from "npm:web-push@3.6.7";
import { sql } from "./amaos.ts";

const SUBJECT = "mailto:info@australianmartialarts.com.au";
async function keys() {
  const r = await sql`select name, value from ama_os.connections where name in ('VAPID_PUBLIC', 'VAPID_PRIVATE')`;
  const m = Object.fromEntries(r.map((x) => [String(x.name), String(x.value)]));
  if (m.VAPID_PUBLIC && m.VAPID_PRIVATE) return { publicKey: m.VAPID_PUBLIC, privateKey: m.VAPID_PRIVATE };
  const k = webpush.generateVAPIDKeys();
  await sql`insert into ama_os.connections (name, value, set_by) values ('VAPID_PUBLIC', ${k.publicKey}, 'AMA OS'), ('VAPID_PRIVATE', ${k.privateKey}, 'AMA OS') on conflict (name) do nothing`;
  const again = await sql`select name, value from ama_os.connections where name in ('VAPID_PUBLIC', 'VAPID_PRIVATE')`; // another request may have won the race
  const a = Object.fromEntries(again.map((x) => [String(x.name), String(x.value)]));
  return { publicKey: a.VAPID_PUBLIC, privateKey: a.VAPID_PRIVATE };
}
export async function pushPublicKey() { return (await keys()).publicKey; }

export async function saveSub(me: { email: string; first: string }, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, device: string) {
  const ep = String(sub?.endpoint ?? ""), p = String(sub?.keys?.p256dh ?? ""), a = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(ep) || !p || !a) return { ok: false, error: "This device didn't give a proper alert address. Try again." };
  await sql`insert into ama_os.push_subs (staff_email, first, endpoint, p256dh, auth, device) values (${me.email}, ${me.first}, ${ep}, ${p}, ${a}, ${device.slice(0, 80)})
    on conflict (endpoint) do update set staff_email = excluded.staff_email, first = excluded.first, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, fails = 0`;
  return { ok: true };
}
export async function dropSub(me: { email: string }, endpoint: string) { await sql`delete from ama_os.push_subs where staff_email = ${me.email} and endpoint = ${endpoint}`; return { ok: true }; }
export async function mySubs(me: { email: string }) { return (await sql`select device, created_at, last_ok_at from ama_os.push_subs where staff_email = ${me.email} order by created_at`).map((r) => ({ device: r.device, since: r.created_at, lastOk: r.last_ok_at })); }

/** 15 Dec 2026 (Tate): alerts for the Double class app's devices (ama_os.dbl_push), by school; skips disconnected devices. */
export async function saveDblSub(dev: { id: string }, school: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }) {
  const ep = String(sub?.endpoint ?? ""), p = String(sub?.keys?.p256dh ?? ""), a = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(ep) || !p || !a) return { ok: false, error: "This device didn't give a proper alert address. Try again." };
  await sql`insert into ama_os.dbl_push (endpoint, device_id, school, p256dh, auth) values (${ep}, ${dev.id}, ${school}, ${p}, ${a})
    on conflict (endpoint) do update set device_id = excluded.device_id, school = excluded.school, p256dh = excluded.p256dh, auth = excluded.auth, fails = 0`;
  return { ok: true };
}
export async function dropDblSub(dev: { id: string }, endpoint: string) { await sql`delete from ama_os.dbl_push where device_id = ${dev.id} and endpoint = ${endpoint}`; return { ok: true }; }
export async function notifyDblDevices(school: string, msg: { title: string; body: string; url?: string; tag?: string }) {
  const k = await keys();
  const subs = await sql`select p.endpoint, p.p256dh, p.auth from ama_os.dbl_push p join ama_os.checkin_devices d on d.id = p.device_id where p.school = ${school} and d.revoked_at is null`;
  const payload = JSON.stringify({ title: msg.title.slice(0, 80), body: msg.body.slice(0, 300), url: msg.url ?? "/double/", tag: msg.tag ?? "" });
  let sent = 0;
  await Promise.all(subs.map(async (x) => {
    let result = "";
    try {
      const d = webpush.generateRequestDetails({ endpoint: String(x.endpoint), keys: { p256dh: String(x.p256dh), auth: String(x.auth) } }, payload, { vapidDetails: { subject: SUBJECT, ...k }, TTL: 1800, urgency: "high" });
      const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Record<string, string>, body: d.body as unknown as BodyInit });
      result = String(r.status);
      if (r.status === 404 || r.status === 410) await sql`delete from ama_os.dbl_push where endpoint = ${x.endpoint}`;
      else if (r.ok) { sent++; await sql`update ama_os.dbl_push set last_ok_at = now(), fails = 0 where endpoint = ${x.endpoint}`; }
      else await sql`update ama_os.dbl_push set fails = fails + 1 where endpoint = ${x.endpoint}`;
    } catch (e) { result = "error " + String((e as Error).message ?? e).slice(0, 80); }
    await sql`insert into ama_os.push_log (first, title, body, result) values (${"double:" + school}, ${msg.title.slice(0, 80)}, ${msg.body.slice(0, 300)}, ${result})`;
  }));
  return { devices: subs.length, sent };
}

/** Send one alert to each named staff member (first names) on every device they turned alerts on for.
 *  Returns who got it and who has no device set up (the caller decides whether they still need a text). */
export async function notify(to: string[], msg: { title: string; body: string; url?: string; tag?: string; act?: { k: "hold" | "cx"; id: string } }) {
  const k = await keys(), firsts = [...new Set(to.map((x) => String(x).trim().toLowerCase()).filter(Boolean))];
  const subs = firsts.length ? await sql`select id, first, endpoint, p256dh, auth from ama_os.push_subs where first in ${sql(firsts)}` : [];
  { const ta = tidyAlert(msg.title, msg.body, msg.url); msg = { ...msg, title: ta.title, body: ta.body, url: ta.url }; } // 27 Dec 2026: read as a phone alert, not a text
  // 27 Dec 2026 (Tate: "notification stacking doesnt work in ios"): a shared tag makes each alert replace the last, so iPhones showed
  // "5 notifications" with only one left inside. Only tags naming one thing (a class, a school's list, a trial) replace; the rest are unique.
  const ONE_OF_MANY = new Set(["", "staff-sms", "staff-alert", "staff-trialcheck"]);
  const tag0 = String(msg.tag ?? ""), tag = ONE_OF_MANY.has(tag0) ? (tag0 || "amaos") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : tag0;
  const base = { title: msg.title.slice(0, 80), body: msg.body.slice(0, 300), url: msg.url ?? "/", tag };
  // 13 Dec 2026 (Mark): Approve / Decline buttons, with a one-off code for each staff member (Android and computers show them; iPhones open the request)
  const AT = msg.act ? await import("./acttoken.ts") : null, actUrl = (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-act";
  const payloadFor = async (first: string) => !msg.act || !AT ? JSON.stringify(base)
    : JSON.stringify({ ...base, act: { t: await AT.actSign(msg.act.k, msg.act.id, first), u: actUrl, yes: AT.ACT_LABELS[msg.act.k].yes, no: AT.ACT_LABELS[msg.act.k].no } });
  const got = new Set<string>();
  await Promise.all(subs.map(async (s) => {
    let result = "";
    try {
      const payload = await payloadFor(String(s.first));
      const d = webpush.generateRequestDetails({ endpoint: String(s.endpoint), keys: { p256dh: String(s.p256dh), auth: String(s.auth) } }, payload, { vapidDetails: { subject: SUBJECT, ...k }, TTL: 6 * 3600, urgency: "high" });
      const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Record<string, string>, body: d.body as unknown as BodyInit });
      result = String(r.status);
      if (r.status === 404 || r.status === 410) await sql`delete from ama_os.push_subs where id = ${s.id}`; // that device turned alerts off or the browser was reset
      else if (r.ok) { got.add(String(s.first)); await sql`update ama_os.push_subs set last_ok_at = now(), fails = 0 where id = ${s.id}`; }
      else await sql`update ama_os.push_subs set fails = fails + 1 where id = ${s.id}`;
    } catch (e) { result = "error " + String((e as Error).message ?? e).slice(0, 80); }
    await sql`insert into ama_os.push_log (first, title, body, result) values (${s.first}, ${msg.title.slice(0, 80)}, ${msg.body.slice(0, 300)}, ${result})`;
  }));
  return { ok: true, sent: [...got], none: firsts.filter((f) => !got.has(f)) };
}
