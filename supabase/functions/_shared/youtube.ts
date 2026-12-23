// 23 Dec 2026 (Laurie's brief stage 3, via Tate): YouTube Shorts, posted straight to AMA's channel so the thumbnail can be set.
// Connected once by an admin through Google's own sign-in, with its own Google app (YT_CLIENT_ID / YT_CLIENT_SECRET). The info@ inbox's app
// (gmail.ts) is only the fallback: it is staff-only, and Google counts AMA's channel (a brand account) as outside AMA. The refresh token is kept in
// ama_os.connections (YT_REFRESH) and never shown; the channel's name is in ama_os.settings (social_youtube).
// A Short is uploaded PRIVATE in pieces, and only made public after YouTube has processed it and taken the thumbnail. If the thumbnail
// can't be set it stays private and "Try again" carries on from there, so nothing is uploaded twice or goes public without its thumbnail.
// Disconnecting only forgets the token. Never revoke it at Google: that would also sign out the info@ inbox if it's the same login.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
export const YT_ID = "youtube"; // the channel's id in social_posts.accounts
export const YT_REDIRECT = "https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/amaos-sync?youtube=cb";
const SCOPE = "https://www.googleapis.com/auth/youtube", API = "https://www.googleapis.com/youtube/v3", UP = "https://www.googleapis.com/upload/youtube/v3", TOKEN = "https://oauth2.googleapis.com/token";
const CHUNK = 8 * 1048576, RUN_MS = 45000, LEASE_S = 150, PROCESS_H = 3;
let tok = { v: "", exp: 0 };

// ---------- connecting ----------
/** The Google app to sign in with: YouTube's own when both halves are saved, else the info@ one. Read fresh, so a key just saved works at once. */
async function app(): Promise<{ id: string; secret: string }> {
  const r = await sql`select name, value from ama_os.connections where name in ('YT_CLIENT_ID', 'YT_CLIENT_SECRET')`, v = (n: string) => s(r.find((x) => x.name === n)?.value), id = v("YT_CLIENT_ID"), secret = v("YT_CLIENT_SECRET");
  return id && secret ? { id, secret } : { id: await key("GMAIL_CLIENT_ID"), secret: await key("GMAIL_CLIENT_SECRET") };
}
async function hmac(msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode((await app()).secret + ":amaos-youtube"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
const saveChannel = (v: Row, by: string) => sql`insert into ama_os.settings (key, value, set_by, set_at) values ('social_youtube', ${JSON.stringify(v)}, ${by}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
/** The connected channel: {id, title, expired}. Empty if it was never connected. */
export async function ytChannel(): Promise<Row> {
  const r = await sql`select value from ama_os.settings where key = 'social_youtube'`;
  try { return r.length ? JSON.parse(s(r[0].value) || "{}") : {}; } catch { return {}; }
}
/** The Google sign-in link an admin opens (signed; ends after 15 minutes). */
export async function ytConnectUrl(by: string): Promise<Row> {
  const { id, secret } = await app(); if (!id || !secret) return { ok: false, error: "AMA's Google app isn't saved yet (Settings > Connections)." };
  const st = Date.now().toString(36) + "." + encodeURIComponent(by.split(" ")[0]).replace(/\./g, ""), u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  Object.entries({ client_id: id, redirect_uri: YT_REDIRECT, response_type: "code", scope: SCOPE, access_type: "offline", prompt: "consent select_account", state: st + "." + (await hmac(st)) }).forEach(([k, v]) => u.searchParams.set(k, v));
  return { ok: true, url: u.toString() };
}
/** Google sends the admin back here. Saves the token and the channel's name, then goes back to Social posts. */
export async function ytCallback(url: URL): Promise<Response> {
  const page = (msg: string) => new Response(null, { status: 302, headers: { location: "https://ama-os.train-ama.com/?yt=" + encodeURIComponent(msg) + "#/social" } });
  const code = url.searchParams.get("code") ?? "", p = (url.searchParams.get("state") ?? "").split(".");
  if (!code) return page("YouTube didn't connect (" + (url.searchParams.get("error") ?? "no code").slice(0, 60) + ").");
  if (p.length !== 3 || (await hmac(p[0] + "." + p[1])) !== p[2] || Date.now() - parseInt(p[0], 36) > 900000) return page("That link has expired. Press Connect YouTube again.");
  const g = await app(), r = await fetch(TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: g.id, client_secret: g.secret, redirect_uri: YT_REDIRECT, grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok || !j.refresh_token) return page("Google didn't hand over access (" + s(j.error_description || j.error || "no refresh token").slice(0, 120) + ").");
  const c = await fetch(API + "/channels?part=snippet,status&mine=true", { headers: { Authorization: "Bearer " + s(j.access_token) } }), cj = await c.json().catch(() => ({})) as Row, ch = ((cj.items ?? []) as Row[])[0];
  if (!c.ok) return page("Google signed in, but YouTube said: " + why(cj, c.status) + " Check YouTube Data API v3 is turned on in the Google project.");
  if (!ch) return page("That Google login has no YouTube channel. Sign in again and pick AMA's channel.");
  const by = decodeURIComponent(p[1]), title = s((ch.snippet as Row)?.title), phone = s((ch.status as Row)?.longUploadsStatus) === "allowed";
  await sql`insert into ama_os.connections (name, value, set_by) values ('YT_REFRESH', ${s(j.refresh_token)}, ${by + " (YouTube sign-in: " + title.slice(0, 60) + ")"}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await saveChannel({ id: s(ch.id), title, phone }, by);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'youtube connected', ${sql.json({ channel: title } as never)})`.catch(() => {});
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 };
  return page("Connected to the YouTube channel \"" + title + "\"." + (phone ? "" : " It isn't phone verified yet, so thumbnails won't work. Do that at youtube.com/verify."));
}
export async function ytDisconnect(by: string) { await sql`update ama_os.connections set value = '', set_by = ${by + " (disconnected)"}, set_at = now() where name = 'YT_REFRESH'`; await saveChannel({}, by); tok = { v: "", exp: 0 }; }

const SIGNED_OUT = "YouTube is signed out. An admin can press Connect YouTube on Social posts, then try again.";
class Stop extends Error {} // a clear no: stop and tell someone. Any other error is tried again next minute
async function access(): Promise<string> {
  if (tok.v && Date.now() < tok.exp) return tok.v;
  const rt = s((await sql`select value from ama_os.connections where name = 'YT_REFRESH'`)[0]?.value); if (!rt) throw new Stop(SIGNED_OUT);
  const g = await app(), r = await fetch(TOKEN, { method: "POST", signal: AbortSignal.timeout(20000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ refresh_token: rt, client_id: g.id, client_secret: g.secret, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({})) as Row;
  if (j.error === "invalid_grant" || j.error === "unauthorized_client") { await saveChannel({ ...(await ytChannel()), expired: true }, "system"); throw new Stop(SIGNED_OUT); }
  if (!r.ok || !j.access_token) throw new Error("Google sign-in answered " + r.status);
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 }; return tok.v;
}
const reason = (j: Row) => s((((j.error as Row)?.errors ?? []) as Row[])[0]?.reason);
const why = (j: Row, st: number) => (s((j.error as Row)?.message).replace(/<[^>]+>/g, "") || "answered " + st).slice(0, 220).replace(/\.?$/, ".");
async function yt(method: string, url: string, body?: BodyInit, type = "application/json"): Promise<{ status: number; j: Row; h: Headers }> {
  const r = await fetch(url, { method, headers: { Authorization: "Bearer " + await access(), ...(body == null ? {} : { "content-type": type }) }, body, signal: AbortSignal.timeout(60000) });
  const j = await r.json().catch(() => ({})) as Row;
  if (r.status === 401) { tok = { v: "", exp: 0 }; throw new Error("YouTube answered 401"); }
  if (r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(reason(j))) throw new Error("YouTube is busy (" + r.status + ")");
  return { status: r.status, j, h: r.headers };
}

// ---------- the words ----------
const cut = (t: string, n: number) => [...t.replace(/[<>]/g, "")].reduce((a, c) => (a + c).length > n ? a : a + c, "").trim();
/** The Short's title: its own, else the first line of the caption, else the words on the thumbnail. */
export function ytTitle(p: Row): string {
  const o = ((p.per ?? {}) as Record<string, Row>)[YT_ID] ?? {};
  return cut([s(o.title), s(o.caption ?? p.caption).split("\n")[0], s((p.thumb as Row)?.title)].map((x) => x.replace(/\s+/g, " ").replace(/[<>]/g, "").trim()).find(Boolean) ?? "", 100);
}
export const ytVideo = (p: Row, description: string): Row => ({
  snippet: { title: ytTitle(p), description: cut(description, 5000), categoryId: "17" }, // 17 = Sport
  status: { privacyStatus: "private", selfDeclaredMadeForKids: false, embeddable: true, publicStatsViewable: true },
});

// ---------- posting: one step after another, picked up again next minute wherever it got to ----------
export type YtJob = { post: Row; target: Row; description: string; video: string; cover: string }; // video and cover: links to the files
/** Moves one Short along. What it knows is kept in the target's detail, so another run can carry on. */
export async function ytStep(job: YtJob) {
  const { post, target } = job, d = { ...((target.detail ?? {}) as Row) }, end = Date.now() + RUN_MS, own = target.lease as Date;
  const put = async (status: string, error = "", link = "") => {
    const r = await sql`update ama_os.social_targets set status = ${status}, error = ${error.slice(0, 400)}, ghl_id = ${s(d.video)}, link = ${link}, detail = ${sql.json(d as never)}, lease = null, updated_at = now()
      where post_id = ${Number(target.post_id)} and account_id = ${s(target.account_id)} and lease = ${own} returning 1`; return r.length > 0; };
  /** Keeps what we know now and holds the job a little longer. False: another run has it, so stop. */
  const hold = async () => { const r = await sql`update ama_os.social_targets set detail = ${sql.json(d as never)}, ghl_id = ${s(d.video)}, lease = date_trunc('milliseconds', now() + make_interval(secs => ${LEASE_S})), updated_at = now() where post_id = ${Number(target.post_id)} and account_id = ${s(target.account_id)} and lease = ${own} returning lease`;
    if (!r.length) throw new Lost(); own.setTime(+new Date(r[0].lease as string)); };
  try {
    if (!d.video) await upload(job, d, hold, end);
    if (!d.video) return await put("sending");
    await hold();
    if (!d.ready) {
      const r = await yt("GET", API + "/videos?part=status,processingDetails&id=" + encodeURIComponent(s(d.video))), v = ((r.j.items ?? []) as Row[])[0]; if (r.status !== 200) throw new Stop("YouTube said: " + why(r.j, r.status));
      const st = (v?.status ?? {}) as Row, up = s(st.uploadStatus), pr = s((v?.processingDetails as Row)?.processingStatus);
      if (!v || ["rejected", "failed", "deleted"].includes(up) || pr === "failed") { // this copy is no good, so trying again starts a new one
        for (const k of Object.keys(d)) delete d[k]; throw new Stop(!v ? "The video isn't on YouTube any more." : "YouTube turned the video down" + (s(st.rejectionReason || st.failureReason) ? " (" + s(st.rejectionReason || st.failureReason) + ")." : ".")); }
      if (pr !== "succeeded" && !(up === "processed" && (!pr || pr === "terminated"))) { if (Date.now() - Number(d.at) > PROCESS_H * 36e5) { d.at = Date.now(); throw new Stop("YouTube is taking too long to process it. It's on YouTube as private. Try again later."); } return await put("sent"); }
      d.ready = true; await hold();
    }
    if (!d.thumb) {
      const pic = await fetch(job.cover, { signal: AbortSignal.timeout(20000) }); if (!pic.ok) throw new Error("cover " + pic.status);
      const r = await yt("POST", UP + "/thumbnails/set?uploadType=media&videoId=" + encodeURIComponent(s(d.video)), await pic.arrayBuffer(), "image/jpeg");
      if (r.status !== 200) throw new Stop((r.status === 403 ? "YouTube wouldn't take the thumbnail, so the Short is still private. Check the channel is phone verified (youtube.com/verify), then try again." : "The Short is still private because its thumbnail didn't work. YouTube said: " + why(r.j, r.status)));
      d.thumb = true; await hold();
    }
    // an update clears anything left out, so the same settings go again with only the privacy changed
    const r = await yt("PUT", API + "/videos?part=status", JSON.stringify({ id: d.video, status: { ...(ytVideo(post, "").status as Row), privacyStatus: "public" } }));
    if (r.status !== 200) throw new Stop("The Short is on YouTube but still private. YouTube said: " + why(r.j, r.status));
    if (s((r.j.status as Row)?.privacyStatus) !== "public") throw new Stop("YouTube kept the Short private. Look at it in YouTube Studio.");
    const m = post.media as Row, short = Number(m.h) >= Number(m.w) && Number(m.dur) <= 180;
    await put("live", "", short ? "https://www.youtube.com/shorts/" + s(d.video) : "https://www.youtube.com/watch?v=" + s(d.video));
  } catch (e) {
    if (e instanceof Lost) return;
    if (e instanceof Stop) { await put("failed", e.message); return; }
    console.log("youtube " + s((e as Error).message).slice(0, 160));
    d.tries = (Number(d.tries) || 0) + 1;
    if (Number(d.tries) >= 30) { d.tries = 0; await put("failed", "YouTube kept not answering." + (d.video ? " The Short is on YouTube as private." : "") + " Try again."); }
    else await put(d.video ? "sent" : "sending");
  }
}
class Lost extends Error {}

/** Sends the file in pieces. YouTube only makes the video when the last piece lands, and says so if asked again, so it can't be doubled up. */
async function upload(job: YtJob, d: Row, hold: () => Promise<void>, end: number) {
  if (!d.up) {
    const head = await fetch(job.video, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(20000) }); await head.body?.cancel();
    const size = Number(/\/(\d+)$/.exec(head.headers.get("content-range") ?? "")?.[1]); if (!size) throw new Error("file size " + head.status);
    const r = await fetch(UP + "/videos?uploadType=resumable&part=snippet,status", { method: "POST", signal: AbortSignal.timeout(30000), headers: { Authorization: "Bearer " + await access(), "content-type": "application/json; charset=UTF-8", "X-Upload-Content-Length": String(size), "X-Upload-Content-Type": "video/mp4" }, body: JSON.stringify(ytVideo(job.post, job.description)) });
    const j = await r.json().catch(() => ({})) as Row, loc = r.headers.get("location") ?? "";
    if (/quotaExceeded|uploadLimitExceeded/.test(reason(j))) throw new Stop("AMA's YouTube upload limit for today is used up. Try again tomorrow.");
    if (r.status === 401) { tok = { v: "", exp: 0 }; throw new Error("YouTube answered 401"); }
    if (r.status >= 400 && r.status < 500 && r.status !== 429) throw new Stop("YouTube said: " + why(j, r.status));
    if (!r.ok || !/^https:\/\/[a-z0-9.-]+\.googleapis\.com\//.test(loc)) throw new Error("upload start " + r.status);
    d.up = loc; d.size = size; d.off = 0; d.last = false; await hold();
  } else await piece(d, null, "bytes */" + d.size); // carrying on: ask YouTube how much it already has
  while (!d.video && Date.now() < end) {
    const off = Number(d.off), to = Math.min(off + CHUNK, Number(d.size)) - 1;
    const r = await fetch(job.video, { headers: { Range: "bytes=" + off + "-" + to }, signal: AbortSignal.timeout(30000) }), buf = await r.arrayBuffer(); if (r.status !== 206 || buf.byteLength !== to - off + 1) throw new Error("file piece " + r.status);
    if (to + 1 === Number(d.size)) d.last = true; await hold();
    await piece(d, buf, "bytes " + off + "-" + to + "/" + d.size); await hold();
  }
}
async function piece(d: Row, body: ArrayBuffer | null, range: string) {
  const r = await fetch(s(d.up), { method: "PUT", headers: { "content-range": range, ...(body ? { "content-type": "video/mp4" } : {}) }, body: body ?? new Uint8Array(0), signal: AbortSignal.timeout(60000) });
  const t = await r.text(); let j: Row = {}; try { j = JSON.parse(t); } catch { /* no words */ }
  if (r.status === 308) { const m = /-(\d+)$/.exec(r.headers.get("range") ?? ""); d.off = m ? Number(m[1]) + 1 : 0; return; }
  if (r.ok && s(j.id)) { d.video = s(j.id); d.at = Date.now(); d.tries = 0; delete d.up; return; }
  if (r.status === 404 || r.status === 410) { // the upload link ended. If the last piece had gone, the video may exist, so a person looks first
    if (d.last) throw new Stop("AMA OS lost track of the upload. Look in YouTube Studio first: if the Short is there, finish it there."); delete d.up; throw new Error("upload link ended"); }
  if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) { delete d.up; throw new Stop(/quotaExceeded|uploadLimitExceeded/.test(reason(j)) ? "AMA's YouTube upload limit for today is used up. Try again tomorrow." : "YouTube said: " + why(j, r.status)); }
  throw new Error("upload answered " + r.status);
}

/** Every minute: takes up to two Shorts nobody else is working on and moves them along. job() gives the files and words. */
export async function ytTick(job: (t: Row) => Promise<YtJob>) {
  const T = await sql`update ama_os.social_targets set status = case when status = 'queued' then 'sending' else status end, sent_at = coalesce(sent_at, now()), lease = date_trunc('milliseconds', now() + make_interval(secs => ${LEASE_S})), updated_at = now()
    where (post_id, account_id) in (select post_id, account_id from ama_os.social_targets where platform = 'youtube' and status in ('queued', 'sending', 'sent') and (lease is null or lease < now()) order by post_id limit 2 for update skip locked) returning *`;
  await Promise.all(T.map(async (t) => ytStep(await job(t as unknown as Row)))); return T.length;
}
