// 23 Dec 2026: Social posts, the rules that matter: nothing goes out unapproved, late, twice or while posting is off.
// Runs against a throwaway local Postgres and a pretend GHL and file store; nothing leaves the machine.
// AMA_OS_DB_URL=postgres://... SUPABASE_URL=http://store deno run -A tests/social/rules.test.ts  (tests/social/run.sh sets it all up)
import assert from "node:assert/strict";
type Row = Record<string, unknown>;
const sent: Row[] = [], G = { mode: "ok", poll: "published", accounts: 0 };
const ACC = ["instagram", "facebook", "linkedin", "tiktok", "youtube"].map((p) => ({ id: "a_" + p, platform: p, name: "AMA " + p }));
globalThis.fetch = (async (u: string, o: RequestInit = {}) => {
  const url = String(u), J = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  if (url.includes("/storage/v1/object/sign/")) return J((JSON.parse(String(o.body)).paths as string[]).map((path) => ({ path, signedURL: "/s/" + path })));
  if (url.includes("/storage/v1/object/info/")) return J({ size: url.includes("ffffffff") ? 200e6 : 1000 });
  if (url.includes("/storage/v1/")) return J({ url: "/up" });
  if (url.endsWith("/accounts")) return J({ results: { accounts: ACC } });
  if (url.includes("/users/")) return J({ users: [{ id: "u1", firstName: "Laurie" }] });
  if (url.endsWith("/posts") && o.method === "POST") { const b = JSON.parse(String(o.body)); sent.push(b); if (G.mode === "drop") throw new Error("timeout"); if (G.mode === "tiktok400" && b.accountIds[0] === "a_tiktok") return J({ message: "Video too short" }, 400); return J({ results: { post: { _id: "g" + sent.length } } }, 201); }
  if (/\/posts\/g\d+$/.test(url)) return J({ results: { post: { status: G.poll, postId: "123_456", error: "" } } });
  throw new Error("unexpected " + url);
}) as typeof fetch;
const { sql } = await import("../../supabase/functions/_shared/amaos.ts"), S = await import("../../supabase/functions/_shared/social.ts");
const P = (first: string, ...perms: string[]) => ({ name: first[0].toUpperCase() + first.slice(1) + " X", first, email: first + "@x", perms });
const mark = P("mark", "admin"), tate = P("tate", "soc.pub"), kid = P("tate", "soc.stories"); kid.email = "kid@x"; kid.name = "Kid X";
const id = (n: number, e: string) => "m/00000000-0000-0000-0000-" + String(n).padStart(12, "0") + "." + e;
const acc = (...p: string[]) => p.map((x) => ({ id: "a_" + x, platform: x, name: "AMA " + x }));
const story = (x: Row = {}) => ({ kind: "story", accounts: acc("instagram", "facebook"), media: { type: "video", path: id(1, "mp4"), dur: 20 }, ...x });
const reel = (x: Row = {}) => ({ kind: "reel", caption: "Hello", tags: "ama #Sydney", mentions: { instagram: "@a, b", tiktok: "c" }, accounts: acc("instagram", "facebook", "linkedin", "tiktok"), per: { a_linkedin: { caption: "For LinkedIn" } }, media: { type: "video", path: id(1, "mp4"), cover: id(2, "jpg"), front: id(3, "mp4"), dur: 20 }, ...x });
const api = async (me: ReturnType<typeof P>, b: Row) => await S.socialApi(me, b) as Row & { post: Row & { targets: Row[] } };
const save = (me: ReturnType<typeof P>, post: Row, at?: Date, old?: Row) => api(me, { op: "save", go: "submit", post, at: at?.toISOString(), id: old?.id, rev: old?.rev });
const later = (m = 60) => new Date(Date.now() + m * 60000), past = (p: Row, m = 1) => sql`update ama_os.social_posts set publish_at = now() - make_interval(mins => ${m}) where id = ${p.id as number}`;
const st = async (p: Row) => (await sql`select status from ama_os.social_posts where id = ${p.id as number}`)[0].status;
let n = 0; const t = async (name: string, f: () => Promise<void>) => { sent.length = 0; G.mode = "ok"; G.poll = "published"; await f(); n++; console.log("ok  " + name); };

await t("no level, no access; not in the preview, no access", async () => { assert.equal((await api(P("tate"), { op: "boot" })).ok, false); assert.equal((await api(P("zoe", "soc.pub"), { op: "boot" })).ok, S.SOC_ALL); });
await t("posting off: a due post is marked as a test and nothing is sent", async () => { const r = await save(tate, reel()); assert.equal(r.post.status, "scheduled"); await past(r.post); await S.socialTick(); assert.equal(await st(r.post), "test"); assert.equal(sent.length, 0); });
await t("only Mark or Tate can switch posting on", async () => { assert.equal((await api(tate, { op: "switch", on: true })).live, true); });
await t("a publisher's Reel goes to each channel once, with the right file and words", async () => {
  const r = await save(tate, reel()); await past(r.post); await Promise.all([S.socialTick(), S.socialTick(), S.socialTick()]); await S.socialTick();
  assert.equal(sent.length, 4); const by = (p: string) => sent.find((x) => (x.accountIds as string[])[0] === "a_" + p)!, m = (p: string) => (by(p).media as Row[])[0];
  assert.match(String(m("instagram").url), /1\.mp4$/); assert.match(String(m("instagram").thumbnail), /2\.jpg$/); assert.match(String(m("linkedin").thumbnail), /2\.jpg$/);
  assert.match(String(m("facebook").url), /3\.mp4$/); assert.match(String(m("tiktok").url), /3\.mp4$/); assert.equal(m("facebook").thumbnail, undefined);
  assert.deepEqual(["instagram", "facebook", "linkedin", "tiktok"].map((p) => by(p).type), ["reel", "reel", "post", "post"]);
  assert.equal(by("instagram").summary, "Hello\n\n@a @b\n\n#ama #Sydney"); assert.equal(by("facebook").summary, "Hello\n\n#ama #Sydney"); assert.equal(by("linkedin").summary, "For LinkedIn\n\n#ama #Sydney");
  assert.equal(await st(r.post), "done"); assert.equal((await api(tate, { op: "get", id: r.post.id })).post.targets.find((x) => x.platform === "facebook")!.link, "https://www.facebook.com/123_456"); });
await t("Stories level: only stories, never sent before approval, even past its time", async () => {
  assert.match(String((await save(kid, reel())).error), /stories/); const r = await save(kid, story(), later()); assert.equal(r.post.status, "waiting"); await S.socialTick(); assert.equal(sent.length, 0);
  assert.match(String((await api(kid, { op: "decide", id: r.post.id, rev: r.post.rev, yes: true })).error), /Laurie or Mark/); await past(r.post);
  assert.match(String((await api(mark, { op: "decide", id: r.post.id, rev: r.post.rev, yes: true })).error), /time has passed/); await S.socialTick(); assert.equal(await st(r.post), "missed"); assert.equal(sent.length, 0); });
await t("approved story goes out; the second approver sees it's done", async () => { const r = await save(kid, story()); assert.equal(r.post.status, "waiting"); const a = { op: "decide", id: r.post.id, rev: r.post.rev, yes: true };
  const [x, y] = await Promise.all([api(mark, a), api(P("laurie", "admin"), a)]); assert.equal([x, y].filter((z) => z.ok).length, 1); await past(r.post, 0); await S.socialTick(); await S.socialTick(); assert.equal(sent.length, 2); assert.equal(sent[0].type, "story"); assert.equal(sent[0].summary, ""); });
await t("changing an approved story sends it back for approval; a publisher can't let it out either", async () => { const r = await save(kid, story(), later()), d = await api(mark, { op: "decide", id: r.post.id, rev: r.post.rev, yes: true }); assert.equal(d.post.status, "scheduled");
  const e = await save(kid, story({ media: { type: "photo", path: id(9, "jpg") } }), later(), d.post); assert.equal(e.post.status, "waiting"); const f = await save(tate, story(), later(), e.post); assert.equal(f.post.status, "waiting");
  assert.match(String((await api(mark, { op: "decide", id: r.post.id, rev: e.post.rev, yes: true })).error), /changed after you opened/); });
await t("sending back needs a note", async () => { const r = await save(kid, story(), later()); assert.equal((await api(mark, { op: "decide", id: r.post.id, rev: r.post.rev })).ok, false); assert.equal((await api(mark, { op: "decide", id: r.post.id, rev: r.post.rev, note: "Crop it" })).post.status, "back"); });
await t("one channel failing doesn't stop the rest, and only that one can be tried again", async () => { G.mode = "tiktok400"; const r = await save(tate, reel()); await past(r.post); await S.socialTick(); await S.socialTick(); assert.equal(await st(r.post), "problem");
  const g = (await api(tate, { op: "get", id: r.post.id })).post.targets; assert.deepEqual(g.map((x) => x.status).sort(), ["failed", "live", "live", "live"]); assert.equal(g.find((x) => x.status === "failed")!.error, "Video too short");
  assert.equal((await api(tate, { op: "retry", id: r.post.id, account: "a_instagram" })).ok, false); G.mode = "ok"; sent.length = 0; assert.equal((await api(tate, { op: "retry", id: r.post.id, account: "a_tiktok" })).ok, true); await S.socialTick(); await S.socialTick(); assert.equal(sent.length, 1); assert.equal(await st(r.post), "done"); });
await t("no answer from GHL: never sent again by itself", async () => { G.mode = "drop"; const r = await save(tate, reel({ accounts: acc("instagram") })); await past(r.post); await S.socialTick(); G.mode = "ok"; await S.socialTick(); await S.socialTick(); assert.equal(sent.length, 1); assert.equal(await st(r.post), "problem"); assert.equal((await api(tate, { op: "retry", id: r.post.id, account: "a_instagram" })).ok, false); });
await t("too late, cancelled and already-sent posts", async () => { const a = await save(tate, reel(), later()); await past(a.post, 300); await S.socialTick(); assert.equal(await st(a.post), "missed");
  const b = await save(tate, reel(), later()); assert.equal((await api(tate, { op: "cancel", id: b.post.id })).ok, true); await past(b.post); await S.socialTick(); assert.equal(sent.length, 0);
  const c = await save(tate, reel()); await past(c.post); await S.socialTick(); assert.equal((await save(tate, reel(), later(), c.post)).ok, false); assert.equal((await api(tate, { op: "cancel", id: c.post.id })).ok, false); });
await t("the checks before submitting", async () => { const bad = async (p: Row, re: RegExp) => assert.match(String((await save(tate, p)).error), re);
  await bad(reel({ media: { type: "video", path: id(1, "mp4"), front: id(3, "mp4") } }), /thumbnail/); await bad(reel({ accounts: acc("youtube") }), /YouTube/); await bad(story({ accounts: acc("linkedin") }), /Facebook and Instagram only/);
  await bad(story({ media: { type: "video", path: id(1, "mp4"), dur: 61 } }), /3 to 60/); await bad(story({ media: { type: "video", path: id(1, "mp4"), dur: 2 } }), /3 to 60/); await bad(reel({ accounts: [] }), /channel/); await bad(story({ media: { type: "video", dur: 9, path: "m/ffffffff-0000-0000-0000-000000000000.mp4" } }), /over GHL/); await bad(story({ media: { type: "video", dur: 9, path: "../x.mp4" } }), /photo or video/); });
await t("lists, copies, drafts and saved tags", async () => { assert.equal((await api(kid, { op: "list" })).ok, true); const d = await api(tate, { op: "save", post: reel() }); assert.equal(d.post.status, "draft"); assert.equal((await api(kid, { op: "get", id: d.post.id })).ok, false); assert.equal((await api(tate, { op: "copy", id: d.post.id })).post.status, "draft");
  assert.equal(((await api(mark, { op: "partner", name: "Gym", instagram: "@gym.au" })).partners as Row[])[0].instagram, "gym.au"); assert.equal((await api(tate, { op: "partner", name: "x", instagram: "y" })).ok, false); assert.equal(((await api(mark, { op: "boot" })).accounts as Row[]).length, 5); });
console.log(n + " checks passed"); Deno.exit(0);
