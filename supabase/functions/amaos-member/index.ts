// amaos-member: the AMA Member Hub (9 Dec 2026, Tate). Migration 0031.
// Family actions (no AMA OS sign-in; deployed with --no-verify-jwt): a family signs in once with a one-time code made by staff
//   (given in person; texting codes stays off until Mark approves the wording) and the app keeps a device key (only its hash
//   is stored). The family sees their children (from AMA OS's copy of EFC), belts (EFC), AMA Stars, grading videos, can send a
//   practice video, and plays Dojo Quest, whose new levels and worlds open from real life: classes, watching the grading video,
//   sending a practice video, grading. Game coins are unlimited (they cost nothing); real AMA Stars from the game are capped
//   (gameStars in _shared/stars.ts) and only given while AMA Stars is on.
// Staff actions (signed in to AMA OS, screen permission s.mhadmin): settings, sign-in codes, view as a family (read-only),
//   sessions, grading videos, practice videos to watch and reply to. Opening the Member Hub to families needs an admin.
// Sends no texts or emails. Uses the ama_os_app login, and the service key only for its own private video bucket.
import { aiAllowed, limits } from "../_shared/costguard.ts";
import { can, cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";
import { clientIp, hitLimit, overLimit } from "../_shared/seclimit.ts";
import { efcGet, efcLoc } from "../_shared/efc.ts";
import { latestBelt } from "../_shared/newbelts.ts";
import { groupsOf, members, type Row, s, ymdNow } from "../_shared/checkday.ts";
import { famKey, famWallet, gameStars, starsCfg, studentGame } from "../_shared/stars.ts";
import { key as secretKey } from "../_shared/keys.ts";
import Anthropic from "npm:@anthropic-ai/sdk@1.18.0";
import { PV_ONLINE, pvPublic, pvPublicBook } from "../_shared/privates.ts";
import { AGREE as IDM_AGREE, allKeys as idmKeys, ASK as IDM_ASK, content as idmContent, LEVELS as IDM_LEVELS, STEPS as IDM_STEPS } from "../_shared/idm.ts";

const BUCKET = "amaos-member-videos";
const BELTS = ["white", "yellow", "orange", "green", "blue", "purple", "brown", "red", "black"];
const GAME_DEF = { start: 10, perClass: 10, worldStarEvery: 25, bossStars: 5, weekCap: 3, coinMax: 60 };
// the game shop: coins only (unlimited, cost AMA nothing). Some items are opened by real life instead of coins.
const SHOP: Record<string, { t: string; kind: string; c: number; v: string; needs?: string }> = {
  gi_blue: { t: "Blue uniform", kind: "gi", c: 120, v: "#2f7de1" }, gi_red: { t: "Red uniform", kind: "gi", c: 150, v: "#d8302a" },
  gi_purple: { t: "Purple uniform", kind: "gi", c: 200, v: "#8e5cf7" }, gi_black: { t: "Black uniform", kind: "gi", c: 300, v: "#1b1b1b" },
  gi_gold: { t: "Golden uniform", kind: "gi", c: 0, v: "#e0b030", needs: "practice" }, gi_streak: { t: "Champion uniform", kind: "gi", c: 0, v: "#14a39a", needs: "streak" },
  band_gold: { t: "Gold headband", kind: "band", c: 80, v: "#ffc83d" }, band_blue: { t: "Blue headband", kind: "band", c: 60, v: "#2f7de1" },
  band_green: { t: "Green headband", kind: "band", c: 60, v: "#2fb35a" }, band_black: { t: "Black headband", kind: "band", c: 100, v: "#151515" },
  mv_kick: { t: "Front snap kick", kind: "move", c: 0, v: "kick" }, mv_spin: { t: "Whirlwind kick", kind: "move", c: 250, v: "spin" }, mv_fly: { t: "Flying side kick", kind: "move", c: 400, v: "fly" }, mv_power: { t: "Power punch", kind: "move", c: 180, v: "power" },
  // 10 Dec 2026 (Tate): energy specials (each works from a real belt, as the others do)
  mv_blast: { t: "Energy blast", kind: "move", c: 150, v: "blast" }, mv_volley: { t: "Energy volley", kind: "move", c: 220, v: "volley" }, mv_wave: { t: "Spirit wave", kind: "move", c: 320, v: "wave" },
  mv_flash: { t: "Flash step", kind: "move", c: 380, v: "flash" }, mv_meteor: { t: "Meteor smash", kind: "move", c: 450, v: "meteor" }, mv_aura: { t: "Golden aura", kind: "move", c: 520, v: "aura" }, mv_orb: { t: "Sky orb", kind: "move", c: 600, v: "orb" },
  // 10 Dec 2026 (Tate): golden-chest finds (never sold: a chest opened with a golden key, or a golden door's first win)
  gi_silver: { t: "Silver uniform", kind: "gi", c: 0, v: "#c3cad4", needs: "vault" }, gi_jade: { t: "Jade uniform", kind: "gi", c: 0, v: "#1fae7a", needs: "vault" },
  gi_sakura: { t: "Sakura uniform", kind: "gi", c: 0, v: "#f28cb4", needs: "vault" }, gi_midnight: { t: "Midnight uniform", kind: "gi", c: 0, v: "#24317a", needs: "vault" },
  band_flame: { t: "Flame headband", kind: "band", c: 0, v: "#ff5a1f", needs: "vault" }, band_ice: { t: "Ice headband", kind: "band", c: 0, v: "#7fd6ff", needs: "vault" },
  band_purple: { t: "Royal headband", kind: "band", c: 0, v: "#8e5cf7", needs: "vault" }, band_silver: { t: "Silver headband", kind: "band", c: 0, v: "#d6dce4", needs: "vault" },
  dj_lantern: { t: "Dojo lanterns", kind: "dojo", c: 90, v: "lantern" }, dj_trophy: { t: "Trophy shelf", kind: "dojo", c: 150, v: "trophy" }, dj_dragon: { t: "Dragon banner", kind: "dojo", c: 220, v: "dragon" } };

const beltIx = (name: unknown) => { const n = s(name).toLowerCase(); let best = -1; BELTS.forEach((b, i) => { if (new RegExp("\\b" + b + "\\b").test(n)) best = Math.max(best, i); }); return Math.max(0, best); };
const txt = (v: unknown, n: number) => s(v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const int = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
function newToken(n = 32) { const b = new Uint8Array(n); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
// 9 Dec 2026: signing in with the family's mobile and a 6-digit code by text (sent through GHL). Off until Mark approves the
// wording (mh_settings.send_codes). Only a number already on a child's record in EFC gets a text, and only to a contact already in GHL.
export const SMS_TEXT = "AMA Member Hub: your sign-in code is {code}. It expires in 10 minutes. If you didn't ask for this, you can ignore this message.";
const e164 = (fk: string) => "+61" + fk;
async function ghlSms(fk: string, message: string) { // the family's existing GHL contact (never creates one), then an SMS in that conversation
  const tok = await secretKey("GHL_TOKEN"), H = { Authorization: "Bearer " + tok, Accept: "application/json", "content-type": "application/json" };
  const f = await fetch("https://services.leadconnectorhq.com/contacts/search/duplicate?locationId=mJHWOMMUzCTf7U6UVESA&number=" + encodeURIComponent(e164(fk)), { headers: { ...H, Version: "2021-07-28" }, signal: AbortSignal.timeout(12000) });
  if (!f.ok) return { ok: false, why: "GHL search " + f.status };
  const cid = s((((await f.json()) as Row).contact as Row | undefined)?.id);
  if (!cid) return { ok: false, why: "no GHL contact" };
  const m = await fetch("https://services.leadconnectorhq.com/conversations/messages", { method: "POST", headers: { ...H, Version: "2021-04-15" }, body: JSON.stringify({ type: "SMS", contactId: cid, message }), signal: AbortSignal.timeout(12000) });
  return m.ok ? { ok: true, why: "" } : { ok: false, why: "GHL send " + m.status };
}
function newCode6() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 1000000).padStart(6, "0"); }
function newCode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 100000000).padStart(8, "0"); }

async function settings() {
  const r = await sql`select is_open, send_codes, game, updated_by, updated_at, testers from ama_os.mh_settings where id = 1`;
  const x = r[0] ?? { is_open: false, send_codes: false, game: {} }, g = (x.game ?? {}) as Row;
  return { open: !!x.is_open, sendCodes: !!x.send_codes, testers: ((x as Row).testers ?? []) as string[], updatedBy: s(x.updated_by), game: { start: int(g.start ?? GAME_DEF.start, 1, 100), perClass: int(g.perClass ?? GAME_DEF.perClass, 1, 100), worldStarEvery: int(g.worldStarEvery ?? GAME_DEF.worldStarEvery, 5, 500), bossStars: int(g.bossStars ?? GAME_DEF.bossStars, 0, 50), weekCap: int(g.weekCap ?? GAME_DEF.weekCap, 0, 20), coinMax: GAME_DEF.coinMax } };
}
// 9 Dec 2026 (Tate): the move check from the hub's Member Hub (mvAi_), same wording. Frames are JPEGs the family's phone takes from
// the video; nothing is kept but the verdict and feedback. "achieved" signs the move off (as in the hub); instructors can change it.
// 9 Dec 2026 (Tate): on Anthropic's SDK. The current models put their thinking before the answer, so the answer is read from the text
// blocks (not the first block), and the reply is held to a JSON schema. A refused check falls back to Anthropic's recommended model.
const MV_MODEL = "claude-opus-5-5";
const MV_FORMAT: Anthropic.Beta.BetaJSONOutputFormat = { type: "json_schema", schema: { type: "object", additionalProperties: false, required: ["verdict", "feedback"],
  properties: { verdict: { type: "string", enum: ["achieved", "work", "unclear"] }, feedback: { type: "string" } } } };
let mvClient: Anthropic | null = null, mvKey = "";
const img = (f: string): Anthropic.Beta.BetaContentBlockParam => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: f.replace(/^data:image\/\w+;base64,/, "") } });
const okFrames = (x: unknown) => (Array.isArray(x) ? (x as unknown[]) : []).map(s).filter((f) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 400000).slice(0, 10);
// 9 Dec 2026 (Tate): Claude marks first and compares with the example of the move (if there is one); an instructor approves.
async function moveCheck(p: string, g: string, move: string, subs: string[], frames: string[], ref: string[] = [], memRef = ""): Promise<{ verdict: string; feedback: string } | null> {
  const k = await secretKey("ANTHROPIC_API_KEY"); if (!k || !frames.length) return null;
  if (!mvClient || mvKey !== k) { mvClient = new Anthropic({ apiKey: k, timeout: 100000, maxRetries: 1 }); mvKey = k; }
  const R = ref.slice(0, 8), K = frames.slice(0, 10), content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (R.length) { content.push({ type: "text", text: "EXAMPLE: " + R.length + " frames, in order, of this move done properly at AMA:" }); R.forEach((f) => content.push(img(f))); content.push({ type: "text", text: "STUDENT: " + K.length + " frames, in order, of the student:" }); }
  K.forEach((f) => content.push(img(f)));
  content.push({ type: "text", text: (R.length ? "Above are an example of the move and then " : "These are ") + K.length + " frames, in order, from a short video of a martial arts student at Australian Martial Arts (AMA) doing one move from their " + p + " " + g + " curriculum.\n\nThe move: " + move + (subs.length ? "\nDetails: " + subs.join("; ") : "") +
    (R.length ? "\n\nCompare the student with the example: same technique, stance, chamber and target? Ignore differences in camera angle, size, clothing and speed." : "") +
    "\n\nYou are giving a friendly first mark; an instructor looks at it before the move is signed off. Say achieved only when it is clearly recognisable. Judge the intention of the move: is it recognisably the right technique, with the right stance, chamber and target? Do not expect black belt perfection from a junior.\n" +
    "If the frames do not show the move clearly (too dark, cut off, wrong move, nobody in frame) say unclear.\n" +
    "verdict is achieved, work or unclear. feedback is one or two short, encouraging sentences written to the student; if work, name the one thing to fix first." });
  try {
    const r = await mvClient.beta.messages.create({ model: MV_MODEL, max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: MV_FORMAT }, messages: [{ role: "user", content }] });
    try { const u = r.usage as unknown as Row; await sql`insert into ama_os.ai_usage (model, purpose, ref, in_tok, out_tok, cache_read, cache_write) values (${s(r.model) || MV_MODEL}, 'mh:move', ${memRef}, ${Number(u.input_tokens) || 0}, ${Number(u.output_tokens) || 0}, ${Number(u.cache_read_input_tokens) || 0}, ${Number(u.cache_creation_input_tokens) || 0})`; } catch (_) { /* logging never stops the check */ }
    if (r.stop_reason === "refusal" || r.stop_reason === "max_tokens") { console.log("move check stopped: " + r.stop_reason); return { verdict: "error", feedback: "" }; }
    const t = r.content.map((b) => b.type === "text" ? b.text : "").join(""), o = JSON.parse(t) as Row;
    return { verdict: /^(achieved|work|unclear)$/.test(s(o.verdict)) ? s(o.verdict) : "unclear", feedback: s(o.feedback).slice(0, 500) };
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.log("move check " + e.status + " " + String(e.message).slice(0, 120));
    else console.log("move check failed " + String((e as Error).message ?? e).slice(0, 120));
    return { verdict: "error", feedback: "" };
  }
}
async function markMove(p: Row, frames: string[]) { // Claude's first mark on a move video (never signs it off: an instructor approves)
  // 22 Dec 2026 (bill review, approved limits): an off switch, 3 checks per child a day, 100 a day in all, and the app's AI budget.
  // Over a limit the video still goes to the instructor; there's just no first mark from Claude.
  const L = await limits(); if (!L.mh_ai_on) return null;
  const mem = s((await sql`select member_id from ama_os.mh_practice where id = ${s(p.id)}`)[0]?.member_id);
  const used = await sql`select count(*) filter (where ref = ${mem})::int as me, count(*)::int as n from ama_os.ai_usage where purpose = 'mh:move' and at > now() - interval '1 day'`;
  if (used[0].me >= L.mh_ai_child_day || used[0].n >= L.mh_ai_day) { console.log("move check: daily limit"); return null; }
  if (await aiAllowed("")) { console.log("move check: app AI limit"); return null; }
  p = { ...p, _mem: mem };
  const cur = await sql`select moves from ama_os.mh_curriculum where programme = ${s(p.programme)} and belt = ${s(p.belt)}`;
  const hit = ((cur[0]?.moves ?? []) as Row[]).find((x) => s(x.key) === s(p.move_key));
  const rf = await sql`select frames from ama_os.mh_move_refs where programme = ${s(p.programme)} and belt = ${s(p.belt)} and move_key = ${s(p.move_key)}`, ref = okFrames(rf[0]?.frames);
  const ai = await moveCheck(s(p.programme), s(p.belt), s(p.move), ((hit?.subs ?? []) as unknown[]).map(s), frames, ref, s(p._mem));
  if (ai) await sql`update ama_os.mh_practice set ai_verdict = ${ai.verdict}, ai_feedback = ${ai.feedback}, ai_ref = ${ref.length > 0} where id = ${s(p.id)}`;
  return ai;
}
// 9 Dec 2026 (Tate): test children (ama_os.mh_test_kids), never in EFC, added to the family with that mobile
const isTest = (id: unknown) => s(id).startsWith("TEST-");
// 9 Dec 2026 (Tate): IDM (the helper / Leadership Development Program). Where a student is up to: getting started, then the first level not yet passed.
const mlt = (v: unknown, n: number) => s(v).replace(/[\u0000-\u0009\u000b-\u001f<>]/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
function idmWhere(r: Row) { const st = (r.steps ?? {}) as Row, ps = (r.passed ?? {}) as Row;
  const ready = IDM_STEPS.every((k) => st[k]), lv = IDM_LEVELS.find((l) => !ps[l.k]);
  return { ready, nsteps: IDM_STEPS.filter((k) => st[k]).length, level: lv ? lv.k : "done", done: IDM_LEVELS.filter((l) => ps[l.k]).map((l) => l.k) }; }
async function testKids(fk: string): Promise<(Row & { school: string })[]> {
  const r = await sql`select * from ama_os.mh_test_kids`.catch(() => []);
  return r.filter((t) => famKey(t.mobile) === fk).map((t) => ({ "Member ID": s(t.member_id), Student: s(t.student), Parent: s(t.parent), Mobile: s(t.mobile), Age: s(t.age), Email: "",
    school: s(t.school), _prog: s(t.programme), _belt: s(t.belt) }));
}
async function family(fk: string) { // the family's children from AMA OS's copy of EFC (one row per child)
  const rows = [...(await members()).filter((m) => famKey(m["Mobile"]) === fk), ...(await testKids(fk))];
  return [...new Map(rows.map((m) => [s(m["Member ID"]), m])).values()];
}
type Enrol = { programme: string; belt: string; since: string; ready: boolean };
async function enrolment(m: Row & { school: string }): Promise<Enrol[]> { // EFC's belts with any newer grading pass from the Toolkit on top
  const out = await enrolEfc(m); if (isTest(m["Member ID"])) return out;
  const nb = await latestBelt().catch(() => ({} as Awaited<ReturnType<typeof latestBelt>>)), id = s(m["Member ID"]);
  return out.map((p) => { const b = nb[id + "|" + p.programme.toLowerCase()];
    return b && b.date && (!p.since || p.since < b.date) && b.belt !== p.belt ? { ...p, belt: b.belt, since: b.date, ready: false } : p; });
}
async function enrolEfc(m: Row & { school: string }): Promise<Enrol[]> { // belts from EFC, kept 6 hours
  if (isTest(m["Member ID"])) return [{ programme: s(m._prog), belt: s(m._belt), since: "", ready: false }];
  const id = s(m["Member ID"]), k = "mh_enrol_" + id, hit = await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '6 hours'`;
  if (hit.length) return hit[0].data as { programme: string; belt: string; since: string; ready: boolean }[];
  try {
    const loc = await efcLoc(m.school), r = await efcGet(m.school, "/version/1/locations/" + loc + "/members/" + id + "/enrolment");
    if (r.code !== 200) return [];
    const out = (((r.body as Row)?.programmes ?? []) as Row[]).filter((p) => (p.grade as Row)?.name).map((p) => ({ programme: s(p.name), belt: s((p.grade as Row).name), since: s((p.grade as Row).promoted).slice(0, 10), ready: !!p.readyToPromote }));
    await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return out;
  } catch { return []; }
}
// 10 Dec 2026 (Tate: golden keys "for instructor only"): a key is earned only when an instructor replies to a practice video in AMA OS
// (not from Claude's check), at most one a week. Spent keys are kept in the game state (keyLog).
const KEY_USES = ["door", "chest", "bridge", "trial", "revive"];
function chestRoll(owned: string[]) {
  const left = Object.keys(SHOP).filter((k) => SHOP[k].needs === "vault" && !owned.includes(k));
  if (left.length && Math.random() < .75) { const id = left[Math.floor(Math.random() * left.length)]; return { item: id, t: SHOP[id].t, kind: SHOP[id].kind, v: SHOP[id].v, coins: 0 }; }
  return { item: "", t: "", kind: "coins", v: "", coins: 80 + 10 * Math.floor(Math.random() * 13) };
}
const event = (mid: string, fk: string, kind: string, ref: string, data: Row = {}) =>
  sql`insert into ama_os.mh_events (member_id, fam_key, kind, ref, data) values (${mid}, ${fk}, ${kind}, ${ref}, ${sql.json(data as never)}) on conflict (ref) do nothing returning id`;

/** The child's game, with what real life has opened. Notices a new belt (a new world and its boss) and keeps the class count each world started from. */
async function gameOf(m: Row & { school: string }, fk: string, belts: { belt: string }[], G: Awaited<ReturnType<typeof settings>>["game"], save: boolean) {
  const mid = s(m["Member ID"]), r = await sql`select state from ama_os.mh_game where member_id = ${mid}`, st = (r[0]?.state ?? {}) as Row;
  const total = int(m["Total classes"], 0, 1e6), belt = belts.length ? Math.max(...belts.map((b) => beltIx(b.belt))) : 0;
  const worlds = (st.worlds ?? {}) as Record<string, { base: number; open?: number; extra?: number }>;
  let changed = !r.length;
  if (!worlds[belt]) { // a new belt (or the first time): the old world keeps the levels it had, the new one starts fresh with a boss waiting
    for (const [k, w] of Object.entries(worlds)) if (w.open === undefined) w.open = G.start + G.perClass * Math.max(0, total - w.base);
    worlds[belt] = { base: total }; changed = true;
    if (r.length) await event(mid, fk, "grade", "grade:" + mid + ":" + belt, { belt: BELTS[belt] });
  }
  const ev = await sql`select kind, ref, data from ama_os.mh_events where member_id = ${mid}`;
  const openOf = (w: string) => (worlds[w].open ?? (G.start + G.perClass * Math.max(0, total - worlds[w].base))) + (worlds[w].extra ?? 0);
  const kr = await sql`select count(distinct date_trunc('week', seen_at at time zone 'Australia/Sydney'))::int as n from ama_os.mh_practice
    where member_id = ${mid} and seen_at is not null and coalesce(by_who, '') <> '' and (coach_verdict is not null or status = 'seen')`;
  const keysEver = int(kr[0]?.n, 0, 1e4), keyLog = (st.keyLog ?? []) as Row[];
  const out = { belt, beltName: BELTS[belt], total, coins: int(st.coins, 0, 1e9), best: (st.best ?? {}) as Record<string, number>, owned: (st.owned ?? []) as string[], wear: (st.wear ?? {}) as Row,
    daily: s(st.daily), bossDone: (st.bossDone ?? []) as number[], worlds: Object.fromEntries(Object.keys(worlds).map((w) => [w, openOf(w)])),
    bonus: ev.filter((e) => e.kind === "video").map((e) => int((e.data as Row).belt, 0, 8)), keys: Math.max(0, keysEver - keyLog.length), keysEver, doors: (st.doors ?? []) as string[],
    streak: ev.some((e) => e.kind === "streak"), classesHere: Math.max(0, total - worlds[belt].base), rules: G, shop: SHOP };
  if (changed && save) await sql`insert into ama_os.mh_game (member_id, fam_key, state) values (${mid}, ${fk}, ${sql.json({ ...st, worlds } as never)}) on conflict (member_id) do update set state = excluded.state, updated_at = now()`;
  return { out, st: { ...st, worlds } };
}

async function storage(path: string, body: unknown) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const r = await fetch(url + "/storage/v1" + path, { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(body) });
  return { code: r.status, body: await r.json().catch(() => ({})) as Row, base: url + "/storage/v1" };
}
let bucketOk = false;
async function ensureBucket() { if (bucketOk) return; const r = await storage("/bucket", { id: BUCKET, name: BUCKET, public: false, file_size_limit: 157286400, allowed_mime_types: ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"] }); if (r.code < 300 || r.code === 409 || /exist/i.test(JSON.stringify(r.body))) bucketOk = true; }
async function viewUrl(path: string) { const r = await storage("/object/sign/" + BUCKET + "/" + path, { expiresIn: 3600 }); return r.body.signedURL ? r.base + s(r.body.signedURL) : ""; }

// ---------- 9 Dec 2026: the rest of the hub's Member Hub preview (Mark, 26 Nov): payments, attendance, coming up, documents, requests ----------
const ABS_REASONS = ["Sick", "Injured", "Holiday", "School or family commitment", "Other"];
const REQ: Record<string, { f: string[]; msg: string }> = {
  absence: { f: ["date", "reason"], msg: "Thanks. We've let the team know." },
  makeup: { f: ["when"], msg: "Thanks. The front desk will confirm your make-up class." },
  details: { f: ["field", "value"], msg: "Thanks. The office will update it." },
  guardian: { f: ["name", "mobile"], msg: "Thanks. The office will add them and may call to check." },
  pv: { f: ["when"], msg: "Thanks. The office will call you to book the private lesson." },
  party: { f: ["when", "turning"], msg: "Thanks. Our parties team will be in touch about the party." },
  pno: { f: ["when"], msg: "Thanks. The office will confirm your Parents' Night Out place." },
  camp: { f: ["when"], msg: "Thanks. The office will be in touch about holiday camp." },
  claim: { f: ["reward"], msg: "Thanks. Collect your reward at the front desk; they'll check your stars." },
  deletion: { f: ["confirm"], msg: "Thanks. The office will remove your Member Hub login. This doesn't cancel your membership." },
  friend: { f: ["friend", "mobile"], msg: "Thanks! The front desk will call your friend to book their free class." } }; // 15 Dec 2026: news card "bring a friend" (a referral)
/** 15 Dec 2026: the news cards this family sees: live (drafts too for staff preview and testers), in date, for their schools and programmes. */
async function newsFor(kids: Row[], out: { school?: unknown; groups?: unknown; belts?: unknown }[], drafts: boolean) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
  const rows = await sql`select id, title, body, img, button, label, link, schools, programmes, starts, ends, live from ama_os.mh_news where archived_at is null and (live or ${drafts}) and (starts is null or starts <= ${today}::date) and (ends is null or ends >= ${today}::date) order by coalesce(starts, created_at::date) desc, id desc limit 6`.catch(() => []);
  const sch = new Set([...kids.map((k) => s(k.school)), ...out.map((k) => s(k.school))].filter(Boolean).map((x) => x.toLowerCase()));
  const progs = out.flatMap((k) => [...((k.groups ?? []) as unknown[]).map(s), ...((k.belts ?? []) as Row[]).map((b) => s(b.programme))]).map((x) => x.toLowerCase());
  return rows.filter((r) => { const S = (r.schools as string[]) ?? [], P = (r.programmes as string[]) ?? [];
    return (!S.length || S.some((x) => sch.has(x.toLowerCase()))) && (!P.length || P.some((p) => progs.some((g) => g.includes(p.toLowerCase())))); })
    .map((r) => ({ id: Number(r.id), t: s(r.title), b: s(r.body), img: s(r.img), button: s(r.button), label: s(r.label), link: s(r.link), draft: !r.live }));
}
const ymdOf = (v: unknown) => { const x = s(v); return /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : ""; };
async function mirrorRows(source: string) { return (await sql`select data from ama_os.mirror where source = ${source}`).map((r) => r.data as Row); }
async function famInfo(fk: string, kids: Row[]) { // payments due (EFC live copy), documents, photo consent, oaths, notices, this family's requests
  const ids = new Set(kids.map((k) => s(k["Member ID"]))), refs = new Set(kids.map((k) => s(k["Reference"])).filter(Boolean)), today = ymdNow();
  const [live, opt, docs, closed, oaths, reqs] = await Promise.all([mirrorRows("EFC live"), mirrorRows("Media opt-out"), mirrorRows("Member docs"), mirrorRows("Closed dates"),
    refs.size ? sql`select efc_reference, full_name, rank, grading_date, status, signed_name, signed_date from ama_os.bb_oath where efc_reference = any(${[...refs]})` : Promise.resolve([] as Row[]),
    sql`select at, what, student, status from ama_os.mh_requests where fam_key = ${fk} order by at desc limit 20`]);
  const kid: Record<string, Row> = {};
  for (const k of kids) { const id = s(k["Member ID"]), L = live.find((r) => s(r["Member ID"]) === id) ?? {};
    kid[id] = { ref: s(k["Reference"]) || s(L["Reference"]), since: ymdOf(L["Enrolled on"]), next: ymdOf(L["Next invoice"]), nextAmt: Number(L["Next amount"]) || 0, overdue: Number(k["Overdue"] ?? L["Overdue"]) || 0,
      media: !opt.some((r) => s(r["Member ID"]) === id) }; }
  const cl = closed.map((r) => ({ d: ymdOf(r["Date"]), why: s(r["Reason"]) })).filter((r) => r.d && r.d >= today && r.d <= new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10)).sort((a, b) => a.d.localeCompare(b.d));
  return { kid,
    docs: docs.filter((r) => famKey(r["Family key"]) === fk).map((r) => ({ form: s(r["Form"]), at: ymdOf(r["Signed at"]), photos: s(r["Photos"]) })).sort((a, b) => b.at.localeCompare(a.at)),
    notices: cl.length ? [{ t: "AMA is closed on these days", b: cl.map((c) => new Date(c.d + "T12:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }) + (c.why ? " (" + c.why + ")" : "")).join(", ") + "." }] : [],
    oaths: oaths.map((o) => ({ kid: s(o.full_name), rank: s(o.rank), grading: ymdOf(o.grading_date), status: s(o.status), name: s(o.signed_name), date: ymdOf(o.signed_date) })),
    requests: reqs.map((r) => ({ at: r.at, what: s(r.what), student: s(r.student), status: s(r.status) })), ids };
}
async function efcExtra(m: Row & { school: string }) { // classes booked ahead, attendance and payments from EFC (view only), kept 10 minutes
  if (isTest(m["Member ID"])) return { upcoming: [], att: [], payments: [], err: "Test child: nothing from EFC." };
  const id = s(m["Member ID"]), k = "mh_extra_" + id, hit = await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '10 minutes'`;
  if (hit.length) return hit[0].data as Row;
  const today = ymdNow(), from = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10), to = new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);
  const out: Row = { upcoming: [], att: [], payments: [], err: "" };
  try {
    const loc = await efcLoc(m.school), base = "/version/1/locations/" + loc + "/members/" + encodeURIComponent(id);
    const [bk, pay] = await Promise.all([efcGet(m.school, base + "/bookings?startDate=" + from + "&endDate=" + to), efcGet(m.school, base + "/payments?limit=50")]);
    const B = Array.isArray(bk.body) ? bk.body as Row[] : (((bk.body as Row)?.records ?? (bk.body as Row)?.items ?? []) as Row[]);
    if (bk.code !== 200) out.err = "EFC didn't return classes just now.";
    const up: Row[] = [], att: Row[] = [];
    for (const x of B) { if (x.status === "cancelled") continue; const bb = (x.bookable ?? {}) as Row, d = s(x.date).slice(0, 10), row = { d, t: s(x.startTime ?? bb.startTime).slice(0, 5), n: s(bb.name), p: s((bb.programme as Row)?.name) };
      if (d >= today) up.push(row); else if (x.attended || (x.checkIn as Row)?.status === "present") att.push(row); }
    up.sort((a, b) => (s(a.d) + s(a.t)).localeCompare(s(b.d) + s(b.t))); att.sort((a, b) => (s(b.d) + s(b.t)).localeCompare(s(a.d) + s(a.t)));
    const P = Array.isArray(pay.body) ? pay.body as Row[] : (((pay.body as Row)?.records ?? (pay.body as Row)?.items ?? []) as Row[]);
    const dOf = (p: Row) => s(p.dateProcessed ?? p.dateFailed ?? p.dueDate ?? p.date).slice(0, 10);
    out.upcoming = up.slice(0, 8); out.att = att.slice(0, 40);
    out.payments = P.slice().sort((a, b) => dOf(b).localeCompare(dOf(a))).slice(0, 8).map((p) => { const st = s(p.status); return { d: dOf(p), amt: Number(p.amount) || 0, st: st === "failed" ? "Failed" : /success|processed|paid|settled/i.test(st) ? "Paid" : st ? st.charAt(0).toUpperCase() + st.slice(1) : "" }; });
  } catch { out.err = "EFC isn't answering just now."; }
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Row, act = s(b.act);

    // ---------- signing in (families) ----------
    if (act === "redeem") {
      const set = await settings(), code = s(b.code).replace(/\D/g, "");
      // 22 Dec 2026 (security review): a limit per address counted before the check, and the shared wrong-code counter now resets properly
      const fk0 = "mh_codefail";
      if (!(await hitLimit(sql, "mh_code_ip_" + clientIp(req), 10, 900)) || (await overLimit(sql, fk0, 40, 900))) return json({ ok: false, error: "Too many tries. Wait 15 minutes, then try again." });
      if (!set.open && !set.testers.length) return json({ ok: false, error: "The AMA Member Hub opens soon. We'll let you know when it's ready." });
      const r = code.length === 8 ? await sql`update ama_os.mh_codes set used_at = now() where code_hash = ${await sha256("mh:" + code)} and used_at is null and expires_at > now() returning fam_key, family` : [];
      if (!r.length) { await hitLimit(sql, fk0, 40, 900); return json({ ok: false, error: "That code didn't work. Ask the front desk for a new one." }); }
      if (!set.open && !set.testers.includes(s(r[0].fam_key))) return json({ ok: false, error: "The AMA Member Hub opens soon. We'll let you know when it's ready." });
      const token = newToken();
      await sql`insert into ama_os.mh_sessions (token_hash, fam_key, family, via, device) values (${await sha256(token)}, ${r[0].fam_key}, ${r[0].family}, 'code', ${txt(b.device, 80)})`;
      return json({ ok: true, token });
    }

    // ---------- private lessons, booked by families (site/privates, also inside the Member Hub's Book tab; no sign-in needed) ----------
    // Online booking is off until the hub's private lessons close (PV_ONLINE), except for Member Hub testers (mh_settings.testers),
    // who see it and can book while signed in to the Member Hub (10 Dec 2026, Tate).
    if (act === "pvopen" || act === "pvbook") {
      const t = s(b.t), ses = t.length >= 30 ? await sql`select fam_key, family, via from ama_os.mh_sessions where token_hash = ${await sha256(t)} and revoked_at is null` : [];
      const tester = !!ses.length && ses[0].via !== "staff" && (await settings()).testers.includes(s(ses[0].fam_key));
      if (act === "pvopen") { const o = await pvPublic(); return json({ ...o, online: o.online || tester, tester }); }
      if (ses.length && ses[0].via === "staff") return json({ ok: false, preview: true, error: "Staff preview: nothing is booked." });
      const by = ses.length ? "Member Hub (" + (s(ses[0].family) || "family") + (tester && !PV_ONLINE ? ", tester" : "") + ")" : "Online booking";
      return json(await pvPublicBook(b, { by, source: ses.length ? "memberhub" : "online", allowOff: tester }));
    }

    if (act === "signin") { const set = await settings(); return json({ ok: true, open: set.open, sms: set.sendCodes && (set.open || set.testers.length > 0) }); } // testers can sign in by text while the hub is closed
    if (act === "textcode") { // a 6-digit code by text to a mobile on a child's record (lasts 10 minutes)
      const set = await settings(), fk = famKey(b.mobile);
      if (!set.open && !set.testers.includes(fk)) return json({ ok: false, error: "The AMA Member Hub opens soon. We'll let you know when it's ready." });
      if (!set.sendCodes) return json({ ok: false, error: "Signing in by text isn't switched on yet. Ask the front desk for a code." });
      if (!fk || !/^4/.test(fk)) return json({ ok: false, error: "Type your mobile number, e.g. 0412 345 678." });
      const lim = await sql`select count(*)::int as n, max(created_at) as last from ama_os.mh_codes where fam_key = ${fk} and created_by = 'Text' and created_at > now() - interval '1 hour'`;
      if (lim[0].n >= 5) return json({ ok: false, error: "Too many codes for this number. Wait an hour, or ask the front desk." });
      if (lim[0].last && Date.now() - new Date(lim[0].last as string).getTime() < 45000) return json({ ok: true, sent: true, again: true });
      const all = await sql`select count(*)::int as n from ama_os.mh_codes where created_by = 'Text' and created_at > now() - interval '1 hour'`;
      if (all[0].n >= 200) return json({ ok: false, error: "Signing in by text is busy. Please try again later or ask the front desk." });
      { // 22 Dec 2026 (bill review, approved limits): per number a day, per internet address an hour, and the whole app a day
        const L = await limits();
        const dayN = await sql`select count(*) filter (where fam_key = ${fk})::int as me, count(*)::int as n from ama_os.mh_codes where created_by = 'Text' and created_at > now() - interval '1 day'`;
        if (dayN[0].me >= L.textcode_num_day) return json({ ok: false, error: "Too many codes for this number today. Try again tomorrow, or ask the front desk." });
        if (dayN[0].n >= L.textcode_day) return json({ ok: false, error: "Signing in by text is busy today. Please ask the front desk for a code." });
        if (!(await hitLimit(sql, "mh_textcode_ip_" + clientIp(req), L.textcode_ip_hour, 3600))) return json({ ok: false, error: "Too many codes asked for from here. Wait an hour, or ask the front desk." });
      }
      const kids = await family(fk);
      if (!kids.length) return json({ ok: false, error: "We couldn't find that number on a child's record. Use the mobile you gave AMA, or ask the front desk." });
      const code = newCode6(), fam = s(kids[0]["Parent"]) || s(kids[0]["Student"]);
      const r = await ghlSms(fk, SMS_TEXT.replace("{code}", code)).catch((e) => ({ ok: false, why: String((e as Error).message ?? e) }));
      if (!r.ok) { console.error("member text", r.why); return json({ ok: false, error: "We couldn't send a text to that number just now. Ask the front desk for a code." }); }
      await sql`insert into ama_os.mh_codes (code_hash, fam_key, family, created_by, expires_at) values (${await sha256("mht:" + fk + ":" + code)}, ${fk}, ${fam}, 'Text', now() + interval '10 minutes')`;
      return json({ ok: true, sent: true });
    }
    if (act === "textsignin") {
      const set = await settings(), fk = famKey(b.mobile), code = s(b.code).replace(/\D/g, "");
      if (!set.open && !set.testers.includes(fk)) return json({ ok: false, error: "The AMA Member Hub opens soon." });
      // 22 Dec 2026 (security review): each try counted before the check, per mobile and per address
      const fkey = "mh_textfail_" + fk;
      if (!fk || !(await hitLimit(sql, fkey, 6, 900)) || !(await hitLimit(sql, "mh_text_ip_" + clientIp(req), 20, 900))) return json({ ok: false, error: "Too many tries. Ask for a new code in 15 minutes." });
      const r = fk && code.length === 6 ? await sql`update ama_os.mh_codes set used_at = now() where code_hash = ${await sha256("mht:" + fk + ":" + code)} and used_at is null and expires_at > now() returning fam_key, family` : [];
      if (!r.length) {
        return json({ ok: false, error: "That code didn't work. Check the text, or ask for a new code." }); }
      const token = newToken();
      await sql`insert into ama_os.mh_sessions (token_hash, fam_key, family, via, device) values (${await sha256(token)}, ${r[0].fam_key}, ${r[0].family}, 'text', ${txt(b.device, 80)})`;
      return json({ ok: true, token });
    }

    // ---------- the family app ----------
    if (["me", "watched", "upload", "uploaded", "game", "gamesave", "shop", "wear", "signout", "extra", "request", "idm", "idmstep", "idmself", "idmlog"].includes(act)) {
      const t = s(b.t), ses = t.length >= 30 ? await sql`select id, fam_key, family, via, staff from ama_os.mh_sessions where token_hash = ${await sha256(t)} and revoked_at is null` : [];
      if (!ses.length) return json({ ok: false, signedOut: true, error: "Please sign in again." }, 401);
      const S = ses[0], fk = s(S.fam_key), view = S.via === "staff";
      await sql`update ama_os.mh_sessions set last_seen = now() where id = ${S.id} and (last_seen is null or last_seen < now() - interval '5 minutes')`;
      if (act === "signout") { await sql`update ama_os.mh_sessions set revoked_at = now(), revoked_by = 'Signed out' where id = ${S.id}`; return json({ ok: true }); }
      const set = await settings();
      if (!set.open && !view && !set.testers.includes(fk)) return json({ ok: false, signedOut: true, error: "The AMA Member Hub is closed just now." }, 401);
      const kids = await family(fk);
      if (!kids.length) return json({ ok: false, error: "We couldn't find your family in our records. Please talk to the front desk." });
      const kid = (id: unknown) => kids.find((k) => s(k["Member ID"]) === s(id));
      if (view && ["watched", "upload", "uploaded", "gamesave", "shop", "wear", "keyuse", "request", "idmstep", "idmself", "idmlog"].includes(act)) return json({ ok: true, preview: true, note: "Staff preview: nothing is saved." });

      if (act === "me") {
        const cfg = await starsCfg(), wallet = cfg.on ? await famWallet(fk, cfg) : null;
        const vids = await sql`select id, programme, belt, title, url, notes from ama_os.mh_belt_videos where archived_at is null`;
        const currs = await sql`select programme, belt, video, published, towards, min_classes, moves from ama_os.mh_curriculum where published or ${view || kids.some((k) => isTest(k["Member ID"]))}`; // families see a belt once it is published (as in the hub); staff preview sees every belt, marked Draft
        const prac = await sql`select id, at, member_id, status, feedback, note, programme, belt, move_key, move, ai_verdict, ai_feedback, coach_verdict, signed from ama_os.mh_practice where fam_key = ${fk} and status <> 'uploading' order by at desc limit 200`;
        const watched = new Set((await sql`select ref from ama_os.mh_events where fam_key = ${fk} and kind = 'video'`).map((r) => s(r.ref)));
        const out = await Promise.all(kids.map(async (m) => {
          const mid = s(m["Member ID"]), belts = await enrolment(m), game = cfg.on ? await studentGame(mid, cfg) : null;
          return { id: mid, name: s(m["Student"]), age: s(m["Age"]), school: m.school, groups: groupsOf(m), last: s(m["Last attended"]).slice(0, 10), total: int(m["Total classes"], 0, 1e6), month: int(m["Classes this month"], 0, 999),
            belts: belts.map((x) => { const v = vids.find((v) => s(v.programme).toLowerCase() === x.programme.toLowerCase() && s(v.belt).toLowerCase() === x.belt.toLowerCase());
              const c = currs.find((c) => s(c.programme).toLowerCase() === x.programme.toLowerCase() && s(c.belt).toLowerCase() === x.belt.toLowerCase());
              return { ...x, video: v ? { id: v.id, title: s(v.title) || x.belt + " grading video", url: s(v.url), notes: s(v.notes), watched: watched.has("video:" + mid + ":" + v.id) } : null,
                curr: c ? { video: s(c.video), draft: !c.published, towards: s(c.towards), min: Number(c.min_classes) || 0, moves: c.moves } : null }; }),
            stars: game, practice: prac.filter((p) => s(p.member_id) === mid) };
        }));
        const fam = await famInfo(fk, kids);
        out.forEach((k) => Object.assign(k, fam.kid[k.id] ?? {}));
        const idm = await sql`select member_id, steps, passed from ama_os.mh_idm where status = 'active' and member_id = any(${out.map((k) => k.id)})`.catch(() => []);
        out.forEach((k) => { const r = idm.find((x) => s(x.member_id) === k.id); if (r) Object.assign(k, { idm: idmWhere(r) }); });
        { // 12 Dec 2026 (Tate): grading and Black Belt Club invites from the Toolkit, under each child (with the Toolkit's own booking link)
          const { familyInvites } = await import("../_shared/invites.ts"), inv = await familyInvites(kids[0]["Mobile"], out.map((k) => k.id));
          out.forEach((k) => { const g = inv.grading.filter((x) => s(x.member).toLowerCase() === k.id.toLowerCase()), c = inv.bbc.filter((x) => s(x.member).toLowerCase() === k.id.toLowerCase());
            if (!g.length && !c.length && isTest(k.id)) { // 12 Dec 2026 (Tate): test children show a sample of each, so the cards can be seen. Made up here,
              // never written to the Toolkit (the Toolkit texts every real invite it holds). The buttons open the Toolkit's pages without a booking.
              const d = new Date(Date.now() + 864e5 * (((6 - new Date().getDay() + 7) % 7) + 7)).toISOString().slice(0, 10), bl = (k.belts as Row[] | undefined)?.[0];
              g.push({ member: k.id, name: k.name, from: s(bl?.belt) || "Current belt", to: "Next belt", where: s(k.school), date: d, time: "10:00", bb: false, status: "Invited", sample: true, link: "https://app.train-ama.com/b" });
              c.push({ member: k.id, name: k.name, status: "active", label: "Invited", sample: true, started: new Date().toISOString(), link: "https://app.train-ama.com/black-belt-club/" }); }
            if (g.length || c.length) Object.assign(k, { invites: { grading: g, bbc: c } }); }); }
        return json({ ok: true, view, family: s(kids[0]["Parent"]) || s(S.family), mobile: s(kids[0]["Mobile"]), email: s(kids[0]["Email"]), kids: out, wallet, rewards: cfg.on ? cfg.rewards : [], starsOn: cfg.on, pvOnline: PV_ONLINE || set.testers.includes(fk), today: ymdNow(),
          docs: fam.docs, notices: fam.notices, oaths: fam.oaths, requests: fam.requests, absReasons: ABS_REASONS, news: await newsFor(kids, out, view || kids.some((k) => isTest(k["Member ID"])) || set.testers.includes(fk)) });
      }
      const m = kid(b.member) ?? (act === "request" && !b.member ? kids[0] : undefined); if (!m) return json({ ok: false, error: "Choose your child." });
      const mid = s(m["Member ID"]), who = { fam: fk, family: s(m["Parent"]), mid, student: s(m["Student"]), school: m.school };
      if (act === "extra") return json({ ok: true, ...(await efcExtra(m)) });
      if (act.startsWith("idm")) { // 9 Dec 2026: IDM, only for students staff have added
        const r = (await sql`select * from ama_os.mh_idm where member_id = ${mid} and status = 'active'`)[0];
        if (!r) return json({ ok: false, error: "IDM isn't open for " + (who.student.split(" ")[0] || "this student") + ". Ask your instructor." });
        const age = parseInt(s(m["Age"]), 10), adult = age >= 18;
        if (act === "idm") { const logs = await sql`select id, d, start_t, end_t, class, reflection, reply, reply_by, reply_at, at from ama_os.mh_idm_log where member_id = ${mid} order by d desc, id desc limit 40`;
          return json({ ok: true, content: idmContent(), adult, state: { steps: r.steps, ticks: r.ticks, self: r.self, passed: r.passed, ...idmWhere(r) }, logs }); }
        if (act === "idmstep") { const step = s(b.step), d = (b.d ?? {}) as Row, st = { ...(r.steps as Row) };
          if (!(IDM_STEPS as readonly string[]).includes(step)) return json({ ok: false, error: "Unknown step." });
          const student = txt(d.student, 80), parent = txt(d.parent, 80);
          if (step !== "course") { if (student.length < 2) return json({ ok: false, error: "Type your name to sign." }); if (!adult && parent.length < 2) return json({ ok: false, error: "A parent types their name to sign too." }); }
          const rec: Row = { at: new Date().toISOString(), student, parent };
          if (step === "welcome") { const ans: Row = {}; for (const q of IDM_ASK) { ans[q.k] = mlt((d.answers as Row ?? {})[q.k], 800); if (s(ans[q.k]).length < 3) return json({ ok: false, error: "Answer: " + q.t } ); }
            const ag = (d.agree ?? {}) as Row; if (!IDM_AGREE.every((x) => ag[x.k])) return json({ ok: false, error: "Tick each statement you agree with. Talk to your instructor if you're not sure." });
            const days = txt(d.days, 200); if (days.length < 3) return json({ ok: false, error: "Add the days and times you'll come each week." });
            Object.assign(rec, { answers: ans, days }); }
          if (step === "course") { if (!st.safety) return json({ ok: false, error: "Read and sign the student safety page first." }); delete rec.student; delete rec.parent; }
          st[step] = rec;
          await sql`update ama_os.mh_idm set steps = ${sql.json(st as never)}, updated_at = now() where member_id = ${mid}`;
          return json({ ok: true, state: idmWhere({ ...r, steps: st }) }); }
        if (act === "idmself") { const k = s(b.key); if (!idmKeys().has(k)) return json({ ok: false, error: "Unknown item." });
          const sf = { ...(r.self as Row) }; if (b.on) sf[k] = new Date().toISOString(); else delete sf[k];
          await sql`update ama_os.mh_idm set self = ${sql.json(sf as never)}, updated_at = now() where member_id = ${mid}`; return json({ ok: true, self: sf }); }
        if (act === "idmlog") { const dd = s(b.date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(dd) || dd > ymdNow()) return json({ ok: false, error: "Pick the date (today or before)." });
          const refl = mlt(b.reflection, 2000); if (refl.length < 5) return json({ ok: false, error: "Write a few words about how it went." });
          const n = await sql`select count(*)::int as n from ama_os.mh_idm_log where member_id = ${mid} and at > now() - interval '1 day'`; if (n[0].n >= 10) return json({ ok: false, error: "That's 10 entries today. Add more tomorrow." });
          await sql`insert into ama_os.mh_idm_log (member_id, d, start_t, end_t, class, reflection) values (${mid}, ${dd}, ${txt(b.start, 10)}, ${txt(b.end, 10)}, ${txt(b.cls, 80)}, ${refl})`;
          return json({ ok: true }); }
      }
      if (act === "request") { // the office actions it in AMA OS (Member Hub admin); nothing is texted or emailed
        const what = s(b.what), d = (b.d ?? {}) as Row, need = REQ[what];
        if (!need) return json({ ok: false, error: "Unknown request." });
        const clean: Row = {}; for (const [k, v] of Object.entries(d).slice(0, 20)) clean[txt(k, 30)] = txt(v, 600);
        const miss = need.f.filter((k) => !s(clean[k]).trim()); if (miss.length) return json({ ok: false, error: "Please fill in: " + miss.join(", ") + "." });
        const n = await sql`select count(*)::int as n from ama_os.mh_requests where fam_key = ${fk} and at > now() - interval '1 day'`; if (n[0].n >= 20) return json({ ok: false, error: "That's a lot of requests today. Please call the front desk." });
        await sql`insert into ama_os.mh_requests (fam_key, family, member_id, student, school, what, data) values (${fk}, ${who.family}, ${mid}, ${who.student}, ${m.school}, ${what}, ${sql.json(clean as never)})`;
        return json({ ok: true, msg: need.msg });
      }
      if (act === "watched") { // the grading video for their belt: opens that belt's bonus world in the game
        const v = await sql`select id, belt from ama_os.mh_belt_videos where id = ${int(b.video, 0, 2e12)} and archived_at is null`; if (!v.length) return json({ ok: false, error: "Video not found." });
        const e = await event(mid, fk, "video", "video:" + mid + ":" + v[0].id, { belt: beltIx(v[0].belt) });
        return json({ ok: true, first: e.length > 0 });
      }
      if (act === "upload") { // a practice video: the app uploads straight to private storage with a one-time link
        const mime = s(b.mime), size = Number(b.size) || 0;
        if (!/^video\/(mp4|quicktime|webm|3gpp)$/.test(mime)) return json({ ok: false, error: "Please choose a video (MP4 or MOV)." });
        if (size > 150 * 1024 * 1024) return json({ ok: false, error: "That video is too big. Keep it under 2 minutes." });
        const n = await sql`select count(*)::int as n from ama_os.mh_practice where fam_key = ${fk} and at > now() - interval '1 day'`; if (n[0].n >= 10) return json({ ok: false, error: "You've sent 10 videos today. Try again tomorrow." });
        await ensureBucket();
        const path = fk + "/" + mid + "/" + Date.now() + "-" + newToken(6) + "." + (mime.split("/")[1] === "quicktime" ? "mov" : mime.split("/")[1]);
        const sg = await storage("/object/upload/sign/" + BUCKET + "/" + path, {});
        if (!sg.body.url) return json({ ok: false, error: "Uploads aren't working just now. Please try later." });
        const belts = await enrolment(m);
        let mv = { p: "", g: belts.map((x) => x.belt).join(", "), key: "", text: "" };
        if (s(b.move)) { // sent under one move of the child's current belt
          const cur = await sql`select programme, belt, moves from ama_os.mh_curriculum where lower(programme) = lower(${s(b.programme)}) and lower(belt) = lower(${s(b.belt)})`;
          const ok = cur.length && belts.some((x) => x.programme.toLowerCase() === s(cur[0].programme).toLowerCase() && x.belt.toLowerCase() === s(cur[0].belt).toLowerCase());
          const hit = ok ? ((cur[0].moves ?? []) as Row[]).find((x) => s(x.key) === s(b.move)) : undefined;
          if (!hit) return json({ ok: false, error: "That move isn't on " + (s(who.student).split(" ")[0] || "your child") + "'s belt." });
          mv = { p: s(cur[0].programme), g: s(cur[0].belt), key: s(hit.key), text: s(hit.text) };
        }
        const row = await sql`insert into ama_os.mh_practice (member_id, fam_key, student, school, belt, programme, move_key, move, path, note, status) values (${mid}, ${fk}, ${who.student}, ${m.school}, ${mv.g}, ${mv.p}, ${mv.key}, ${mv.text}, ${path}, ${txt(b.note, 300)}, 'uploading') returning id`;
        return json({ ok: true, id: row[0].id, put: sg.base + s(sg.body.url) });
      }
      if (act === "uploaded") {
        const r = await sql`update ama_os.mh_practice set status = 'new' where id = ${int(b.id, 0, 2e12)} and fam_key = ${fk} and status = 'uploading' returning id, programme, belt, move_key, move`;
        if (!r.length) return json({ ok: false, error: "Upload not found." });
        await event(mid, fk, "practice", "practice:" + r[0].id);
        let ai: { verdict: string; feedback: string } | null = null;
        const frames = okFrames(b.frames);
        if (frames.length) await sql`update ama_os.mh_practice set frames = ${sql.json(frames as never)} where id = ${r[0].id}`;
        if (s(r[0].move_key) && frames.length >= 3) ai = await markMove(r[0] as Row, frames);
        return json({ ok: true, ai: ai && ai.verdict !== "error" ? ai : null });
      }
      const G = set.game, { out, st } = await gameOf(m, fk, await enrolment(m), G, true);
      if (act === "game") return json({ ok: true, game: out, name: who.student });
      const put = (x: Row) => sql`update ama_os.mh_game set state = ${sql.json(x as never)}, updated_at = now() where member_id = ${mid}`;
      if (act === "gamesave") { // a finished level: coins always; a real star every few levels finished and for each belt boss (capped, only while Stars is on)
        const w = int(b.world, 0, 8), lvl = int(b.level, 0, 100000), kind = s(b.kind), win = !!b.win;
        const opened = kind === "boss" ? w === out.belt && !out.bossDone.includes(w) : kind === "bonus" ? out.bonus.includes(w) && lvl <= 20 : kind === "daily" ? out.daily !== ymdNow() : kind === "door" ? out.doors.includes(w + ":" + lvl) : kind === "level" && (out.worlds[w] ?? 0) >= lvl;
        if (!opened) return json({ ok: false, error: "That level isn't open yet." });
        const coins = win ? int(b.coins, 0, G.coinMax) + (kind === "daily" ? 40 : kind === "door" ? 50 : 0) : int(b.coins, 0, 10), best = { ...out.best }, key = kind + ":" + w + ":" + lvl;
        let stars = 0;
        const isNew = win && !best[key];
        if (win) best[key] = Math.max(best[key] ?? 0, int(b.score, 1, 3));
        const ns: Row = { ...st, coins: out.coins + coins, best };
        if (kind === "daily" && win) ns.daily = ymdNow();
        if (kind === "boss" && win) { ns.bossDone = [...out.bossDone, w]; stars = await gameStars(who, "game:" + mid + ":boss:" + w, G.bossStars, "Beat the " + BELTS[w] + " belt boss", G.weekCap + G.bossStars); }
        let prize: ReturnType<typeof chestRoll> | null = null;
        if (isNew && kind === "door") { prize = chestRoll(out.owned); if (prize.item) ns.owned = [...out.owned, prize.item]; else ns.coins = (ns.coins as number) + prize.coins; }
        if (isNew && kind === "level") { const done = Object.keys(best).filter((k) => k.startsWith("level:")).length; if (done % G.worldStarEvery === 0) stars = await gameStars(who, "game:" + mid + ":levels:" + done, 1, done + " levels finished", G.weekCap); }
        await put(ns);
        return json({ ok: true, coins: ns.coins, stars, prize });
      }
      if (act === "keyuse") { // spend a golden key: open a golden door, open a chest, build a bridge (+5 levels), try a special early, or keep a Dojo Rush going
        const use = s(b.use); if (!KEY_USES.includes(use)) return json({ ok: false, error: "Unknown key." });
        if (out.keys < 1) return json({ ok: false, error: "No golden keys yet. Send a practice video: when your instructor checks it, you get a key." });
        let ref = "", prize: ReturnType<typeof chestRoll> | null = null;
        const ns: Row = { ...st };
        if (use === "door") {
          const w = int(b.world, 0, 8), n = int(b.level, 0, 100000); ref = w + ":" + n;
          if (!n || n % 10 || n > (out.worlds[w] ?? 0)) return json({ ok: false, error: "That golden door isn't on your map yet." });
          if (out.doors.includes(ref)) return json({ ok: true, keys: out.keys, coins: out.coins });
          ns.doors = [...out.doors, ref];
        } else if (use === "chest") {
          prize = chestRoll(out.owned); ref = prize.item || "coins:" + prize.coins;
          if (prize.item) ns.owned = [...out.owned, prize.item]; else ns.coins = out.coins + prize.coins;
        } else if (use === "bridge") {
          const ws = { ...(st.worlds as Row) } as Record<string, { base: number; open?: number; extra?: number }>, w = String(out.belt);
          ws[w] = { ...ws[w], extra: (ws[w].extra ?? 0) + 5 }; ns.worlds = ws; ref = w;
        } else if (use === "trial") {
          ref = s(b.move); if (!Object.values(SHOP).some((it) => it.kind === "move" && it.v === ref)) return json({ ok: false, error: "Not a special." });
        }
        ns.keyLog = [...(((st as Row).keyLog ?? []) as Row[]), { u: use, ref, at: new Date().toISOString() }];
        await put(ns);
        return json({ ok: true, keys: out.keys - 1, coins: int(ns.coins, 0, 1e9), prize, worlds: use === "bridge" ? { ...out.worlds, [out.belt]: (out.worlds[out.belt] ?? 0) + 5 } : undefined });
      }
      if (act === "shop" || act === "wear") {
        const it = SHOP[s(b.item)]; if (!it) return json({ ok: false, error: "Not in the shop." });
        const has = out.owned.includes(s(b.item)) || (!it.c && !it.needs) || (it.needs === "practice" && out.keysEver > 0) || (it.needs === "streak" && out.streak);
        if (act === "shop") { if (has) return json({ ok: true, coins: out.coins }); if (it.needs || out.coins < it.c) return json({ ok: false, error: it.needs === "vault" ? "Found only in golden chests." : it.needs ? "Unlocked in real life, not with coins." : "Not enough coins yet." });
          await put({ ...st, coins: out.coins - it.c, owned: [...out.owned, s(b.item)] }); return json({ ok: true, coins: out.coins - it.c }); }
        if (!has) return json({ ok: false, error: "You don't have that yet." });
        await put({ ...st, wear: { ...out.wear, [it.kind]: s(b.item) } }); return json({ ok: true });
      }
    }

    // ---------- staff, in AMA OS ----------
    const a = await requireStaff(req);
    if (!a.staff) return json({ ok: false, error: a.error }, a.status ?? 401);
    const me = a.staff;
    if (!can(me, "s.mhadmin")) return json({ ok: false, error: "Member Hub admin isn't switched on for you. Ask Mark (Staff access)." }, 403);
    const audit = (action: string, detail: Row) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${action}, ${sql.json(detail as never)})`;
    if (act === "admin") { // 9 Dec 2026: one query at a time (six at once could queue behind the five-connection pool and hang)
      const set = await settings();
      const sess = await sql`select id, fam_key, family, via, staff, device, created_at, last_seen from ama_os.mh_sessions where revoked_at is null order by coalesce(last_seen, created_at) desc limit 100`;
      const prac = await sql`select id, at, member_id, student, school, programme, belt, move_key, note, status, feedback, by_who, move, ai_verdict, ai_feedback, ai_ref, coach_verdict, signed, jsonb_array_length(frames) > 2 as has_frames from ama_os.mh_practice where status in ('new', 'seen') order by (status = 'new') desc, at desc limit 60`;
      const vids = await sql`select id, programme, belt, title, url, notes, updated_by from ama_os.mh_belt_videos where archived_at is null order by programme, belt`;
      const ev = await sql`select e.at, e.kind, e.member_id, e.data, coalesce(p.student, '') as student from ama_os.mh_events e left join lateral (select student from ama_os.mh_practice x where x.member_id = e.member_id limit 1) p on true order by e.id desc limit 40`;
      const games = await sql`select count(*)::int as n from ama_os.mh_game`;
      const refs = await sql`select programme, belt, move_key, move, source, set_by, set_at from ama_os.mh_move_refs order by programme, belt, move`;
      const curr = await sql`select programme, belt, published, jsonb_array_length(moves)::int as moves, (select count(*)::int from jsonb_array_elements(moves) x where coalesce(x->>'video', '') <> '') as clips, video <> '' as has_video, updated_by, updated_at from ama_os.mh_curriculum order by programme, ord, belt`;
      const reqs = await sql`select id, at, family, student, school, what, data, status, done_by from ama_os.mh_requests where status = 'new' or at > now() - interval '14 days' order by (status = 'new') desc, at desc limit 80`;
      const need = ev.filter((e) => !e.student).length ? new Set(ev.filter((e) => !e.student).map((e) => s(e.member_id))) : null;
      const byId: Record<string, string> = {};
      if (need) for (const m of await members()) if (need.has(s(m["Member ID"]))) byId[s(m["Member ID"])] = s(m["Student"]);
      return json({ ok: true, settings: set, sessions: sess, practice: prac, refs, videos: vids, events: ev.map((e) => ({ ...e, student: s(e.student) || byId[s(e.member_id)] || "" })), players: Number(games[0]?.n ?? 0), curriculum: curr, canOpen: can(me, "admin"), defaults: GAME_DEF, smsText: SMS_TEXT, requests: reqs });
    }
    if (act.startsWith("idm")) { // 9 Dec 2026: IDM (helper program) admin: add a student, sign items off, pass a level, reply to a log
      if (act === "idmlist") { const rows = await sql`select member_id, student, school, status, steps, ticks, self, passed, added_by, added_at, updated_at from ama_os.mh_idm order by status, student`;
        const logs = await sql`select id, member_id, d, start_t, end_t, class, reflection, reply, reply_by, reply_at, at from ama_os.mh_idm_log order by at desc limit 120`;
        return json({ ok: true, content: idmContent(), rows: rows.map((r) => ({ ...r, ...idmWhere(r) })), logs }); }
      if (act === "idmfind") { const q = s(b.q).toLowerCase().trim(); if (q.length < 2) return json({ ok: true, found: [] });
        const tk = (await sql`select * from ama_os.mh_test_kids`.catch(() => [])).map((t) => ({ "Member ID": s(t.member_id), Student: s(t.student) + " (test)", school: s(t.school), Age: "" } as Row & { school: string }));
        const found = [...tk, ...(await members())].filter((m) => s(m["Student"]).toLowerCase().includes(q)).slice(0, 12).map((m) => ({ id: s(m["Member ID"]), name: s(m["Student"]), school: s(m.school), age: s(m["Age"]) }));
        return json({ ok: true, found }); }
      const mid = s(b.member); if (!mid) return json({ ok: false, error: "Choose a student." });
      if (act === "idmadd") { const tk = (await sql`select member_id, student, school from ama_os.mh_test_kids where member_id = ${mid}`.catch(() => []))[0];
        const m = tk ? { Student: s(tk.student), school: s(tk.school) } : (await members()).find((x) => s(x["Member ID"]) === mid); if (!m) return json({ ok: false, error: "Student not found." });
        await sql`insert into ama_os.mh_idm (member_id, student, school, added_by) values (${mid}, ${s(m["Student"])}, ${s((m as Row).school)}, ${me.name}) on conflict (member_id) do update set status = 'active', updated_at = now()`;
        await audit("idm add", { member: mid, student: s(m["Student"]) }); return json({ ok: true }); }
      const r = (await sql`select * from ama_os.mh_idm where member_id = ${mid}`)[0]; if (!r) return json({ ok: false, error: "Not in IDM." });
      if (act === "idmpause") { await sql`update ama_os.mh_idm set status = ${b.on ? "paused" : "active"}, updated_at = now() where member_id = ${mid}`; await audit("idm " + (b.on ? "pause" : "resume"), { member: mid }); return json({ ok: true }); }
      if (act === "idmtick") { const k = s(b.key); if (!idmKeys().has(k)) return json({ ok: false, error: "Unknown item." });
        const tk = { ...(r.ticks as Row) }; if (b.on) tk[k] = { by: me.name, at: new Date().toISOString() }; else delete tk[k];
        await sql`update ama_os.mh_idm set ticks = ${sql.json(tk as never)}, updated_at = now() where member_id = ${mid}`; await audit("idm sign off", { member: mid, item: k, on: !!b.on }); return json({ ok: true, ticks: tk }); }
      if (act === "idmpass") { const lv = IDM_LEVELS.find((l) => l.k === s(b.level)); if (!lv) return json({ ok: false, error: "Unknown level." });
        const ps = { ...(r.passed as Row) }, tk = (r.ticks ?? {}) as Row;
        if (b.on) { const left = lv.items.filter((i) => !tk[i.k]).length; if (left && !b.force) return json({ ok: false, left, error: left + " " + lv.t + " item" + (left === 1 ? " isn't" : "s aren't") + " signed off yet." });
          ps[lv.k] = { by: me.name, at: new Date().toISOString(), note: txt(b.note, 300) }; } else delete ps[lv.k];
        await sql`update ama_os.mh_idm set passed = ${sql.json(ps as never)}, updated_at = now() where member_id = ${mid}`; await audit("idm level " + (b.on ? "passed" : "unpassed"), { member: mid, level: lv.k }); return json({ ok: true, passed: ps }); }
      if (act === "idmreply") { const x = await sql`update ama_os.mh_idm_log set reply = ${mlt(b.text, 1000)}, reply_by = ${me.name}, reply_at = now() where id = ${int(b.id, 0, 2e12)} and member_id = ${mid} returning id`;
        await audit("idm log reply", { member: mid, log: int(b.id, 0, 2e12) }); return json({ ok: !!x.length }); }
      return json({ ok: false, error: "Unknown IDM action." });
    }
    if (act === "testcoins") { // 9 Dec 2026 (Tate): Mark or Tate add coins to a TEST- game account only (never a real family's)
      if (!["mark", "tate"].includes(s(me.first).toLowerCase())) return json({ ok: false, error: "Only Mark or Tate can do this." }, 403);
      const mid = s(b.member), n = int(b.coins, 1, 100000);
      if (!isTest(mid)) return json({ ok: false, error: "Only test accounts (TEST-...)." });
      const r = await sql`update ama_os.mh_game set state = jsonb_set(state, '{coins}', to_jsonb(coalesce((state->>'coins')::int, 0) + ${n}::int)), updated_at = now() where member_id = ${mid} returning (state->>'coins')::int as coins`;
      if (!r.length) return json({ ok: false, error: "No game for that test account yet. Play one level first." });
      await audit("test coins", { member: mid, coins: n });
      return json({ ok: true, coins: r[0].coins });
    }
    if (act === "tester") { // 9 Dec 2026: let a family test the Member Hub while it is closed (or take them off)
      const fk = s(b.key).replace(/\D/g, ""); if (!/^4\d{8}$/.test(fk)) return json({ ok: false, error: "Pick a family." });
      if (b.on) await sql`update ama_os.mh_settings set testers = array(select distinct unnest(testers || array[${fk}]::text[])) where id = 1`;
      else await sql`update ama_os.mh_settings set testers = array_remove(testers, ${fk}) where id = 1`;
      await audit("member hub tester", { fam: fk, on: !!b.on });
      return json({ ok: true });
    }
    if (act === "currsave") { // 9 Dec 2026 (Tate): the belt curriculum copied from the hub by the admin screen (hub "curr" list + "mvid" moves, run as this staff member)
      const list = Array.isArray(b.belts) ? (b.belts as Row[]).slice(0, 400) : []; if (!list.length) return json({ ok: false, error: "Nothing to save." });
      const url = (u: unknown) => { const x = s(u).trim().slice(0, 600); return /^https:\/\//.test(x) ? x : ""; };
      let n = 0;
      for (const [i, x] of list.entries()) {
        const prog = txt(x.p, 80), belt = txt(x.g, 120); if (!prog || !belt) continue;
        const moves = (Array.isArray(x.moves) ? (x.moves as Row[]) : []).slice(0, 120).map((m) => ({ key: txt(m.key, 40), sec: txt(m.sec, 120), text: txt(m.text, 400),
          subs: (Array.isArray(m.subs) ? (m.subs as unknown[]) : []).slice(0, 12).map((y) => txt(y, 300)), cls: !!m.cls, video: url(m.video) }));
        await sql`insert into ama_os.mh_curriculum (programme, belt, ord, content, video, published, towards, min_classes, moves, source, updated_by, updated_at)
          values (${prog}, ${belt}, ${i}, ${s(x.content).replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").slice(0, 20000)}, ${url(x.video)}, ${!!x.pub}, ${txt(x.towards, 200)}, ${int(x.min, 0, 999)}, ${sql.json(moves as never)}, 'hub', ${me.name}, now())
          on conflict (programme, belt) do update set ord = excluded.ord, content = excluded.content, video = excluded.video, published = excluded.published, towards = excluded.towards,
            min_classes = excluded.min_classes, moves = excluded.moves, source = 'hub', updated_by = excluded.updated_by, updated_at = now()`;
        n++;
      }
      await audit("member hub curriculum copied", { belts: n });
      return json({ ok: true, saved: n });
    }
    if (act === "famfind") {
      const q = s(b.q).toLowerCase().trim(), qd = q.replace(/\D/g, ""), fams = new Map<string, { key: string; family: string; students: string[]; school: string }>();
      if (q.length < 2) return json({ ok: true, families: [] });
      const tk = (await sql`select * from ama_os.mh_test_kids`.catch(() => [])).map((t) => ({ "Member ID": s(t.member_id), Student: s(t.student), Parent: s(t.parent) + " (test)", Mobile: s(t.mobile), school: s(t.school) } as Row & { school: string }));
      for (const m of [...tk, ...(await members())]) { const fk = famKey(m["Mobile"]); if (!fk) continue;
        const hit = (qd.length >= 4 && s(m["Mobile"]).replace(/\D/g, "").includes(qd)) || (qd.length < 4 && (s(m["Student"]) + " " + s(m["Parent"])).toLowerCase().includes(q)); if (!hit) continue;
        const f = fams.get(fk) ?? { key: fk, family: s(m["Parent"]) || s(m["Student"]), students: [], school: m.school }; if (!f.students.includes(s(m["Student"]))) f.students.push(s(m["Student"])); fams.set(fk, f); if (fams.size >= 15) break; }
      return json({ ok: true, families: [...fams.values()] });
    }
    const fk = famKey(b.key);
    if (act === "code") { // a sign-in code for one family, given in person (lasts 7 days, works once)
      const kids = fk ? await family(fk) : []; if (!kids.length) return json({ ok: false, error: "Family not found." });
      const code = newCode(), fam = s(kids[0]["Parent"]) || s(kids[0]["Student"]);
      await sql`insert into ama_os.mh_codes (code_hash, fam_key, family, created_by, expires_at) values (${await sha256("mh:" + code)}, ${fk}, ${fam}, ${me.name}, now() + interval '7 days')`;
      await audit("member hub sign-in code", { fam: fk });
      return json({ ok: true, code, family: fam, days: 7 });
    }
    if (act === "viewas") { // a read-only session so staff can see the app as this family sees it (signed out after 2 hours)
      const kids = fk ? await family(fk) : []; if (!kids.length) return json({ ok: false, error: "Family not found." });
      await sql`update ama_os.mh_sessions set revoked_at = now(), revoked_by = 'Preview ended' where via = 'staff' and created_at < now() - interval '2 hours' and revoked_at is null`;
      const token = newToken();
      await sql`insert into ama_os.mh_sessions (token_hash, fam_key, family, via, staff, device) values (${await sha256(token)}, ${fk}, ${s(kids[0]["Parent"])}, 'staff', ${me.name}, 'AMA OS preview')`;
      await audit("member hub view as family", { fam: fk });
      return json({ ok: true, token });
    }
    if (act === "reqdone") { const r = await sql`update ama_os.mh_requests set status = ${b.undo ? "new" : "done"}, done_by = ${b.undo ? null : me.name}, done_at = ${b.undo ? null : new Date()} where id = ${int(b.id, 0, 2e12)} returning id`; return json({ ok: !!r.length }); }
    if (act === "revoke") { const r = await sql`update ama_os.mh_sessions set revoked_at = now(), revoked_by = ${me.name} where id = ${s(b.id)} and revoked_at is null returning id`; return json({ ok: !!r.length }); }
    if (act === "news" || act === "newssave" || act === "newsarchive") { // 15 Dec 2026: Member Hub news cards (staff side)
      if (act === "news") return json({ ok: true, news: await sql`select * from ama_os.mh_news where archived_at is null order by id desc limit 60`, schools: ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"] });
      if (act === "newsarchive") { await sql`update ama_os.mh_news set archived_at = now(), updated_by = ${me.name} where id = ${int(b.id, 0, 2e12)}`; await audit("member hub news archived", { id: b.id }); return json({ ok: true }); }
      const title = txt(b.title, 80), button = ["friend", "link", "none"].includes(s(b.button)) ? s(b.button) : "none", link = s(b.link).trim(), img = s(b.img).trim();
      if (!title) return json({ ok: false, error: "Add a title." });
      if (button === "link" && !/^https:\/\/[^\s<>"]+$/.test(link)) return json({ ok: false, error: "Add the button's link (https://...)." });
      if (img && !/^https:\/\/[^\s<>"]+$/.test(img)) return json({ ok: false, error: "The picture needs to be a link starting https://." });
      const day = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? s(v) : null, starts = day(b.starts), ends = day(b.ends);
      if (starts && ends && ends < starts) return json({ ok: false, error: "The end date is before the start date." });
      const live = !!b.live; if (live && !can(me, "admin") && !["mark", "tate"].includes(s(me.name).toLowerCase().split(" ")[0])) return json({ ok: false, error: "Mark switches news cards on for families." }, 403);
      const arr = (v: unknown) => ((Array.isArray(v) ? v : []) as unknown[]).map((x) => txt(x, 60)).filter(Boolean).slice(0, 20);
      const vals = { title, body: txt(b.body, 600), img, button, label: txt(b.label, 40), link: button === "link" ? link : "", schools: arr(b.schools), programmes: arr(b.programmes), starts, ends, live };
      const id = int(b.id, 0, 2e12);
      if (id) await sql`update ama_os.mh_news set title = ${vals.title}, body = ${vals.body}, img = ${vals.img}, button = ${vals.button}, label = ${vals.label}, link = ${vals.link}, schools = ${vals.schools}, programmes = ${vals.programmes}, starts = ${vals.starts}, ends = ${vals.ends}, live = ${vals.live}, updated_by = ${me.name}, updated_at = now() where id = ${id}`;
      else await sql`insert into ama_os.mh_news (title, body, img, button, label, link, schools, programmes, starts, ends, live, created_by, updated_by) values (${vals.title}, ${vals.body}, ${vals.img}, ${vals.button}, ${vals.label}, ${vals.link}, ${vals.schools}, ${vals.programmes}, ${vals.starts}, ${vals.ends}, ${vals.live}, ${me.name}, ${me.name})`;
      await audit("member hub news saved", { id, title, live });
      return json({ ok: true });
    }
    if (act === "settings") {
      const cur = await settings(), g = (b.game ?? {}) as Row;
      const open = b.open === undefined ? cur.open : !!b.open;
      if (open !== cur.open && !can(me, "admin")) return json({ ok: false, error: "Only an admin can open or close the Member Hub." }, 403);
      const sendCodes = b.sendCodes === undefined ? cur.sendCodes : !!b.sendCodes;
      if (sendCodes !== cur.sendCodes && !can(me, "admin")) return json({ ok: false, error: "Only an admin can switch sign-in texts on or off." }, 403);
      const game = { start: int(g.start ?? cur.game.start, 1, 100), perClass: int(g.perClass ?? cur.game.perClass, 1, 100), worldStarEvery: int(g.worldStarEvery ?? cur.game.worldStarEvery, 5, 500), bossStars: int(g.bossStars ?? cur.game.bossStars, 0, 50), weekCap: int(g.weekCap ?? cur.game.weekCap, 0, 20) };
      await sql`update ama_os.mh_settings set is_open = ${open}, send_codes = ${sendCodes}, game = ${sql.json(game as never)}, updated_by = ${me.name}, updated_at = now() where id = 1`;
      await audit("member hub settings", { open, sendCodes, game });
      return json({ ok: true });
    }
    if (act === "video") { // add or change a grading video for a programme and belt; archive one (never deleted)
      if (b.archive) { await sql`update ama_os.mh_belt_videos set archived_at = now(), updated_by = ${me.name} where id = ${int(b.id, 0, 2e12)}`; return json({ ok: true }); }
      const prog = txt(b.programme, 60), belt = txt(b.belt, 60), url = s(b.url).trim();
      if (!prog || !belt) return json({ ok: false, error: "Add the programme and the belt, as EFC names them." });
      if (!/^https:\/\/[^\s<>"]+$/.test(url)) return json({ ok: false, error: "Add the video link (https://...)." });
      await sql`insert into ama_os.mh_belt_videos (programme, belt, title, url, notes, updated_by) values (${prog}, ${belt}, ${txt(b.title, 80)}, ${url}, ${txt(b.notes, 400)}, ${me.name})
        on conflict (programme, belt) do update set title = excluded.title, url = excluded.url, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now(), archived_at = null`;
      await audit("member hub grading video", { prog, belt });
      return json({ ok: true });
    }
    if (act === "beltlist") { // programme and belt names as EFC has them, from the belts AMA OS has fetched for families
      const r = await sql`select data from ama_os.cache where key like 'mh_enrol_%'`, seen = new Set<string>();
      for (const x of r) for (const p of (x.data as { programme: string; belt: string }[])) seen.add(p.programme + "|" + p.belt);
      return json({ ok: true, list: [...seen].sort().map((x) => ({ programme: x.split("|")[0], belt: x.split("|")[1] })) });
    }
    if (act === "watch") { const r = await sql`select path from ama_os.mh_practice where id = ${int(b.id, 0, 2e12)}`; if (!r.length) return json({ ok: false, error: "Not found." }); return json({ ok: true, url: await viewUrl(s(r[0].path)) }); }
    if (act === "recheck") { // 9 Dec 2026: Claude marks a move video again (e.g. once there is an example of the move)
      const q = await sql`select id, programme, belt, move_key, move, frames from ama_os.mh_practice where id = ${int(b.id, 0, 2e12)}`;
      const fr = okFrames(q[0]?.frames); if (!q.length || !s(q[0].move_key) || fr.length < 3) return json({ ok: false, error: "This video can't be marked again (it was sent before Claude kept the frames)." });
      const ai = await markMove(q[0] as Row, fr); if (!ai || ai.verdict === "error") return json({ ok: false, error: "Claude didn't answer just now. Try again in a minute." });
      return json({ ok: true, ai });
    }
    if (act === "refuse" || act === "refset") { // 9 Dec 2026: the example of a move Claude compares with: a signed-off child's video, or frames from an instructor's clip
      let prog = txt(b.programme, 80), belt = txt(b.belt, 120), key = txt(b.move_key, 40), fr = okFrames(b.frames), src = "upload";
      if (act === "refuse") { const q = await sql`select id, programme, belt, move_key, frames from ama_os.mh_practice where id = ${int(b.id, 0, 2e12)}`;
        if (!q.length) return json({ ok: false, error: "Not found." }); prog = s(q[0].programme); belt = s(q[0].belt); key = s(q[0].move_key); fr = okFrames(q[0].frames); src = "practice:" + q[0].id; }
      if (!prog || !belt || !key) return json({ ok: false, error: "Pick the move." });
      if (fr.length < 3) return json({ ok: false, error: "Couldn't take pictures from that video. Try another clip (mp4 or mov, under a minute)." });
      const cur = await sql`select moves from ama_os.mh_curriculum where programme = ${prog} and belt = ${belt}`, hit = ((cur[0]?.moves ?? []) as Row[]).find((x) => s(x.key) === key);
      if (!hit) return json({ ok: false, error: "That move isn't in the curriculum." });
      await sql`insert into ama_os.mh_move_refs (programme, belt, move_key, move, frames, source, set_by, set_at) values (${prog}, ${belt}, ${key}, ${txt(hit.text, 400)}, ${sql.json(fr as never)}, ${src}, ${me.name}, now())
        on conflict (programme, belt, move_key) do update set move = excluded.move, frames = excluded.frames, source = excluded.source, set_by = excluded.set_by, set_at = now()`;
      await audit("move example", { programme: prog, belt, move: key, source: src });
      return json({ ok: true });
    }
    if (act === "currmoves") { // 9 Dec 2026: the moves of one belt, for choosing which move an example clip shows
      const cur = await sql`select moves from ama_os.mh_curriculum where programme = ${txt(b.programme, 80)} and belt = ${txt(b.belt, 120)}`;
      return json({ ok: true, moves: ((cur[0]?.moves ?? []) as Row[]).filter((x) => !x.cls).map((x) => ({ key: s(x.key), text: s(x.text), sec: s(x.sec) })) });
    }
    if (act === "refframes") { // 9 Dec 2026: show the example pictures of a move
      const r = await sql`select frames from ama_os.mh_move_refs where programme = ${txt(b.programme, 80)} and belt = ${txt(b.belt, 120)} and move_key = ${txt(b.move_key, 40)}`;
      return json({ ok: true, frames: okFrames(r[0]?.frames) });
    }
    if (act === "practice") { // staff reply to a practice video: shown to the family in the Member Hub (not texted or emailed)
      const status = ["seen", "archived", "new"].includes(s(b.status)) ? s(b.status) : "seen";
      let cv = ["achieved", "work"].includes(s(b.verdict)) ? s(b.verdict) : null; // instructor's sign-off for a move video (overrides the Claude check)
      if (b.approve) { // 9 Dec 2026: the instructor agrees with Claude's mark (Claude's note becomes the reply unless they wrote one)
        const q = await sql`select ai_verdict, ai_feedback, feedback from ama_os.mh_practice where id = ${int(b.id, 0, 2e12)}`;
        if (!q.length || !["achieved", "work"].includes(s(q[0].ai_verdict))) return json({ ok: false, error: "There's no Claude mark to approve. Choose Sign off or Keep practising." });
        cv = s(q[0].ai_verdict); if (b.feedback === undefined) b.feedback = s(q[0].feedback) || s(q[0].ai_feedback);
      }
      const r = cv ? await sql`update ama_os.mh_practice set status = ${status}, feedback = ${b.feedback === undefined ? sql`feedback` : txt(b.feedback, 600)}, coach_verdict = ${cv}, signed = ${cv === "achieved"}, by_who = ${me.name}, seen_at = now() where id = ${int(b.id, 0, 2e12)} returning id`
        : await sql`update ama_os.mh_practice set status = ${status}, feedback = ${txt(b.feedback, 600)}, by_who = ${me.name}, seen_at = now() where id = ${int(b.id, 0, 2e12)} returning id`;
      return json({ ok: !!r.length });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    console.error("member", String((e as Error).message ?? e));
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
});
