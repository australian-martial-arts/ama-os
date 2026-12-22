// Training paths (14 Dec 2026, Mark: "aim for every feature on that list"): role courses in the same engine and layout as Staff
// Onboarding (ama_os.onb_course / onb_progress / onb_signoff), each with lessons, a knowledge check in every lesson, "what would you do?"
// judgement calls, a module sign-off and a signed, dated certificate. Child safety stays in Staff Onboarding (module 3, re-signed yearly).
// Claude writes each module from the AMA Playbook (pbdata.ts, the same words staff already use), one module at a time in the
// background (the scheduled refresh), into the course row with live=false. Only Mark and Tate see a path until Mark switches it on.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { PB } from "./pbdata.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
type Mod = { title: string; tag: string; pb: string[] };
export type Path = { id: string; title: string; who: string; roles: string[]; renewDays: number; blurb: string; modules: Mod[] };
const pb = (id: string) => Object.values(PB).flat().find((x) => x.id === id);
export const PATHS: Path[] = [
  { id: "desk", title: "Front Desk Pathway", who: "Front desk and admin", roles: ["Front desk and admin"], renewDays: 0, blurb: "Everything the front desk does, from the first call to the family's first 90 days.", modules: [
    { title: "Speed to lead and the booking call", tag: "Call every new enquiry within 5 minutes and book the trial on the call.", pb: ["speed", "trialcall", "walkin"] },
    { title: "Trial day and the enrolment", tag: "Confirm the day before, run the trial welcome and enrol on the night.", pb: ["confirm", "enrol", "siblings"] },
    { title: "Handling objections", tag: "Price, time, \"we'll think about it\" and the other common ones.", pb: ["objections"] },
    { title: "Keeping families: holds, cancellations and payments", tag: "Find the reason first, save what can be saved, log it the same day.", pb: ["hold", "cancel", "failpay"] },
    { title: "Referrals, win-backs and reviews", tag: "Ask every happy family, bring back the ones who left.", pb: ["referral", "winback", "reviews"] },
    { title: "Running the desk: open, close, parties and complaints", tag: "The daily routine and the moments that need care.", pb: ["open", "close", "parties", "complaint"] },
  ] },
  { id: "instructor", title: "Instructor Pathway", who: "Instructors", roles: ["Instructor", "Head instructor"], renewDays: 0, blurb: "Teaching, keeping students and growing them through the belts.", modules: [
    { title: "The first 90 days of a new student", tag: "What every new student and parent needs from you in their first three months.", pb: ["first90", "progress"] },
    { title: "Absent students and staying connected", tag: "Notice early, call on the day, book the return class.", pb: ["absent"] },
    { title: "Recommendations and the trial class", tag: "Give every trial family a specific win and a clear next step.", pb: ["enrol", "trialcall"] },
    { title: "Grading and Class of the Grand Dragon", tag: "Getting students ready, nominating and running the day.", pb: ["grading", "cgd"] },
    { title: "Incidents, complaints and the team on shift", tag: "Stay calm, protect, escalate, and work as one team.", pb: ["incident", "complaint", "huddle", "sick"] },
  ] },
  { id: "lead", title: "Head Instructor and Leadership", who: "Head instructors and managers", roles: ["Head instructor"], renewDays: 0, blurb: "Leading the team: huddles, one-on-ones, performance and new staff.", modules: [
    { title: "Leading the shift", tag: "The huddle, the Monday routine and setting the standard.", pb: ["huddle", "monday", "open", "close"] },
    { title: "One-on-ones and performance", tag: "Regular, specific and kind; and what to do when it isn't working.", pb: ["oneonone", "perf", "annual"] },
    { title: "Bringing on new staff", tag: "From the first shift to floor ready.", pb: ["newstaff", "recog"] },
    { title: "Retention as a leader", tag: "The numbers that matter and how the team moves them.", pb: ["first90", "absent", "hold", "cancel"] },
  ] },
];
const MODEL = "claude-opus-5-5";
const SYSTEM = `You write AMA (Australian Martial Arts Academy) staff training modules in AMA's voice: plain, warm, direct Australian English, short sentences, no emoji, no MAM or ADA branding. Base everything on the AMA Playbook entries you are given; never invent prices, policies, names of tools or rules that the Playbook doesn't state. Output ONLY a JSON object, no fences:
{"title": string, "mins": number (8 to 15), "tag": string, "key": "", "lessons": [lesson x 4 to 6], "ack": [3 to 5 short first-person sign-off statements, e.g. "I will call every new enquiry within 5 minutes"]}
lesson = {"title": string, "blocks": [block...]}; each lesson 5 to 9 blocks and ENDS with exactly one block of kind "q" (a knowledge check); at least two lessons in the module also include a kind "s" judgement call before the "q".
Block kinds:
{"k":"p","t":text} paragraph · {"k":"h","t":text} small heading · {"k":"l","h":heading,"items":[..]} list · {"k":"steps","h":heading,"items":[..]} numbered steps · {"k":"is","items":[..]} what good looks like · {"k":"isnot","items":[..]} what to avoid · {"k":"rule","t":text} a rule that is never broken · {"k":"mind","t":text} one-line mindset · {"k":"quote","items":["exact words to say"]} script lines (use the Playbook script, with [parent], [child], [your name], [school] placeholders) · {"k":"check","h":heading,"items":[..]} a checklist · {"k":"roles","h":role,"items":[..]}
{"k":"q","q":question,"opts":[{"t":..,"ok":true},{"t":..,"ok":false},{"t":..,"ok":false}],"why":one line} knowledge check: three options, exactly one right, wrong options plausible, right option NOT always first.
{"k":"s","q":"a real situation at the desk or on the mat","opts":[3 options as above],"why":one line} what would you do.`;

async function claude(user: string) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(300000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 16000, system: SYSTEM, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error(j.error?.message ?? "AI " + r.status);
  if (j.stop_reason === "max_tokens") throw new Error("too long");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join("\n").trim();
}
const KINDS = new Set(["p", "h", "l", "steps", "is", "isnot", "rule", "mind", "quote", "check", "roles", "q", "s"]);
function valid(m: Row): string {
  const L = m.lessons as Row[]; if (!Array.isArray(L) || L.length < 3) return "lessons";
  for (const l of L) { const B = l.blocks as Row[]; if (!Array.isArray(B) || !B.length) return "blocks";
    if (B[B.length - 1].k !== "q") return "no check at the end of " + l.title;
    for (const b of B) { if (!KINDS.has(String(b.k))) return "kind " + b.k;
      if (b.k === "q" || b.k === "s") { const o = b.opts as Row[]; if (!Array.isArray(o) || o.filter((x) => x.ok === true).length !== 1) return "options"; } } }
  if (!Array.isArray(m.ack) || !(m.ack as unknown[]).length) return "ack";
  if (/\p{Extended_Pictographic}/u.test(JSON.stringify(m))) return "emoji";
  return "";
}
// shuffle the options so the right one isn't always first (the writer tends to put it there)
function shuffle(m: Row) { for (const l of m.lessons as Row[]) for (const b of l.blocks as Row[]) if (Array.isArray(b.opts)) { const o = b.opts as Row[]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } } return m; }

type St = { st: "run" | "done" | "err"; at: number; err?: string; mod?: Row };
const ck = (p: string, i: number) => "pathg:" + p + ":" + i;
async function states() { const r = await sql`select key, data from ama_os.cache where key like 'pathg:%'`; const o: Record<string, St> = {}; for (const x of r) o[String(x.key).slice(6)] = x.data as St; return o; }
const put = (k: string, v: St) => sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;

async function one(p: Path, i: number) {
  const m = p.modules[i], k = ck(p.id, i);
  try {
    const entries = m.pb.map(pb).filter(Boolean);
    const user = `COURSE: ${p.title} (for ${p.who}). ${p.blurb}\nThe course's modules: ${p.modules.map((x, j) => (j + 1) + ". " + x.title).join("; ")}.\n\nWRITE MODULE ${i + 1}: "${m.title}". ${m.tag}\n\nAMA PLAYBOOK ENTRIES FOR THIS MODULE (the source; keep its words, steps and scripts):\n${JSON.stringify(entries, null, 1)}`;
    let out: Row | null = null, why = "";
    for (let t = 0; t < 2 && !out; t++) { const txt = await claude(user + (why ? `\n\nYour last try was rejected (${why}). Fix that.` : "")); const s = txt.indexOf("{"), e = txt.lastIndexOf("}");
      try { const j = JSON.parse(txt.slice(s, e + 1)) as Row; why = valid(j); if (!why) out = j; } catch (_) { why = "not valid JSON"; } }
    if (!out) throw new Error(why);
    out.title = m.title; out.key = ""; await put(k, { st: "done", at: Date.now(), mod: shuffle(out) });
    await assemble(p);
  } catch (e) { await put(k, { st: "err", at: Date.now(), err: String((e as Error).message ?? e).slice(0, 300) }); }
}
/** When every module of a path is written, put the course into onb_course (live false until Mark switches it on). */
async function assemble(p: Path) {
  const S = await states(), mods = p.modules.map((_, i) => S[p.id + ":" + i]);
  if (!mods.every((x) => x?.st === "done")) return false;
  const old = (await sql`select data from ama_os.onb_course where id = ${p.id}`)[0]?.data as Row | undefined;
  const data = { title: p.title, version: "2027.1", who: p.who, roles: p.roles, blurb: p.blurb, renewDays: p.renewDays, live: !!old?.live, modules: mods.map((x) => x.mod) };
  await sql`insert into ama_os.onb_course (id, data) values (${p.id}, ${sql.json(data as never)}) on conflict (id) do update set data = excluded.data, updated_at = now()`;
  return true;
}
/** Scheduled refresh: start up to 3 modules not yet written (or stuck for 15 minutes), in the background. */
export async function pathsTick() {
  if (!(await (await import("./costguard.ts")).buildersOn())) return null; // 22 Dec 2026 (bill review): off switch
  const S = await states(), busy = Object.values(S).filter((x) => x.st === "run" && Date.now() - x.at < 900000).length, todo: [Path, number][] = [];
  for (const p of PATHS) p.modules.forEach((_, i) => { const x = S[p.id + ":" + i]; if (!x || (x.st === "run" && Date.now() - x.at >= 900000)) todo.push([p, i]); });
  // 22 Dec 2026 (bill review): at most builder_tries automatic tries per module, then it waits for a person; off switch builders_on
  const CG = await import("./costguard.ts"), allowed: [Path, number][] = [];
  for (const [p, i] of todo) { if (allowed.length >= Math.max(0, 3 - busy)) break; if (await CG.builderOk("paths:" + p.id + ":" + i)) allowed.push([p, i]); }
  const go = allowed, rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;
  for (const [p, i] of go) { await put(ck(p.id, i), { st: "run", at: Date.now() }); const job = one(p, i); if (rt) rt.waitUntil(job); else await job; }
  const total = PATHS.reduce((n, p) => n + p.modules.length, 0), done = Object.values(S).filter((x) => x.st === "done").length;
  return go.length || done < total ? { started: go.length, done, total, err: Object.entries(S).filter(([, x]) => x.st === "err").map(([k, x]) => k + ": " + x.err) } : null;
}
export async function pathsStatus() { const S = await states(); return { ok: true, paths: PATHS.map((p) => ({ id: p.id, title: p.title, modules: p.modules.map((m, i) => ({ title: m.title, st: S[p.id + ":" + i]?.st ?? "", err: S[p.id + ":" + i]?.err ?? "" })) })) }; }
/** Rewrite one module (or a whole path) from scratch. */
export async function pathsReset(id: string, i?: number) { const p = PATHS.find((x) => x.id === id); if (!p) return { ok: false };
  for (const [j] of p.modules.entries()) if (i === undefined || i === j) { await sql`delete from ama_os.cache where key = ${ck(id, j)}`; await sql`delete from ama_os.cache where key = ${"aitries:paths:" + id + ":" + j}`; }
  return { ok: true }; }
/** Errors get one automatic retry an hour later. */
export async function pathsRetry() { const S = await states(); for (const [k, x] of Object.entries(S)) if (x.st === "err" && Date.now() - x.at > 3600000) await sql`delete from ama_os.cache where key = ${"pathg:" + k}`; }
