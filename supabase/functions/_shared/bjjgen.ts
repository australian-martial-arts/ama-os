// 14 Dec 2026 (Mark: "take the AMA BJJ curriculum and split it out so that it can be placed into the AMA OS format, exactly the same as
// Taekwondo"): writes the BJJ Kids and BJJ Adults courses into ama_os.instr_course (source 'bjj-2027'), in the same shape as the
// Little Dragons, Dragons and Ninjas courses: overview, Start Here guides, a year map, a month pack per month, a lesson plan per week,
// and for kids a take-home worksheet per week and a send-home sheet per month. Claude writes each piece from the AMA BJJ Program
// Guide v2.0 (bjjspec.ts) and the week's row of the year map, using the Taekwondo pieces as the pattern. Runs in the background a few
// at a time (Mark and Tate start it from nativecheck "bjjgen"). Only Mark and Tate see the BJJ courses until Mark approves them.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { BJJ_ADULT_FACTS, BJJ_KIDS_FACTS, BJJ_SRC_ADULTS, BJJ_SRC_KIDS, BJJ_WEEKS } from "./bjjspec.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
type Item = { key: string; programme: string; kind: string; month: number; week: number; ord: number; title: string; body?: string; brief?: string; sample?: string[] };
const SRC = "bjj-2027", MODEL = "claude-opus-5-5";
export const BJJ_PROGS = ["BJJ Kids", "BJJ Adults"];
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const W = BJJ_WEEKS as unknown as Row[];
const wk = (w: number) => W[w - 1] as Row & { kids: Row; adults: Row };
const KID_FOOT = "Australian Martial Arts Academy · BJJ Kids Curriculum (5–12 years)", AD_FOOT = "Australian Martial Arts Academy · BJJ Adults Curriculum (13+)";

function yearMap(kids: boolean) {
  const L = ["2027 Year Map", "All 52 weeks", "Depth · Build · Grading", ""];
  for (const r of W) { const x = (kids ? r.kids : r.adults) as Row;
    L.push("Week " + r.w + " · " + String(r.date).replace(/^Mon /, "") + " · " + r.value + " · " + r.type + (kids ? "" : " · " + x.block + " block"));
    L.push(String(x.title)); L.push(String(x.main)); L.push(""); }
  L.push(kids ? "Gradings: most locations grade in weeks 13, 25, 37 and 49; Marrickville grades in weeks 14, 26, 38 and 50. Every white belt goes up one stripe per grading; after 4 stripes, Grey belt."
    : "Stripe checks: most locations in weeks 13, 25, 37 and 49; Marrickville in weeks 14, 26, 38 and 50. Blocks: Mount (weeks 1-13), Guard (14-25), Side Mount (26-37), Standing (38-49). Blue belts work the matching Blue to Purple stripe: chokes and armlocks, leg locks and passes, sweeps, throws and wrestling.");
  L.push("", kids ? KID_FOOT : AD_FOOT, "Start here · Year Map");
  return L.join("\n");
}
const INTRO_KIDS = `Australian Martial Arts Academy (AMA) BJJ Kids curriculum, 2027 year. 52 weekly lessons across the same 12 monthly values as the AMA Taekwondo kids classes (Goal Setting, Confidence, Bully Protection, Responsibility, Kindness, Respect, Focus, Perseverance, Leadership, Health & Nutrition, Positivity, Generosity), with grading build weeks 10–13, 22–25, 34–37 and 46–49 (most locations grade in weeks 13/25/37/49; Marrickville in 14/26/38/50).

Program: BJJ Kids, ages 5–12. 45-minute classes in three tiers taught at once: Beginner (White belt, 0–1 stripe, games against an adult instructor only), Intermediate (White belt, 2–4 stripes, partner games) and Advanced (Grey belt and up: Grey Belt Games, the Core Curriculum and positional sparring). Built on AMA's anti-bully program: the six T's (Talk, Tell, Tackle, Trip, Teach, Tap) and the four bully scenarios, one per white belt stripe. Each week has a lesson plan and a take-home worksheet; each month has a month pack and a send-home sheet.

---`;
const INTRO_AD = `Australian Martial Arts Academy (AMA) BJJ Adults curriculum, 2027 year. 52 weekly lessons in four blocks that match the four stripe checks a year: Mount, Guard, Side Mount and Standing for white belts (the Core Curriculum), with blue belts working the matching Blue to Purple stripe (chokes and armlocks, leg locks and passes, sweeps, throws and wrestling) and purple belts and up leading, sparring for proficiency and working the Master Text self defence.

Program: BJJ Adults, ages 13 and up (teens 13–17 train in the adult belts with teen rules). 60-minute classes in three tiers: Beginner (White), Intermediate (Blue), Advanced (Purple and up). Every lesson carries a concept of the week, positional sparring and rolling under AMA's Rules of Engagement, and a Lab minute. Tests: Blue belt Combat Readiness, Purple belt Sparring Proficiency, Brown and Black belt Self Defence Mastery (the 75-technique Master Text). Specialist classes: Women's Only and the Lab Class.

---`;

const KG = [
  ["Program Guide", "How BJJ Kids works: purpose (anti-bully and character), the 45-minute class formula with timings, the three tiers, what's in each weekly pack (class plan, teaching tools, set-up, Mat Chat) plus the weekly take-home worksheet and the month pack, how the year works (depth, build and grading weeks, four gradings), the 12 monthly values, the Junior Student Creed."],
  ["Stripe and Belt Reference", "Every white belt stripe (scenario and its four games, what the instructor checks for each), Grey Belt Games, when a child moves to the Core Curriculum, the kids belt colours after grey, who plays whom (instructor only until 2 stripes), submissions rules, a one-page grading checklist per stripe."],
  ["The Six T's and Verbal Jiu-Jitsu", "Talk, Tell, Tackle, Trip, Teach, Tap explained for instructors, with the words children are taught to say, how each T maps to the stripes and games, and four role-play scripts (Verbal, Physical, Abductor and Friendly Bully) with what the instructor-bully does and what good looks like."],
  ["Teaching Kids BJJ: Games First", "Ecological, games-based teaching for 5–12 year olds: show, say, go; constraints that make the game teach; being the 'giant' safely as the adult instructor; running three tiers on one mat; praise and correction; behaviour on the mat; keeping 5 year olds and 12 year olds both engaged."],
  ["Safety Rules", "Mat rules, hygiene (nails, gi, rash guard, feet), tapping and the word 'tap', instructor-only play until 2 stripes, no submissions between children until 12 or Grey belt with 2 years, pairing by size, breakfalls first, neck and spine rules, injury steps and who to tell."],
  ["Mat Chat and Grading Day", "How to run the 3-minute Mat Chat on the month's value; how stripe gradings run (stations, the scenario role-play, belt ceremony, certificates), a run sheet for grading day, what to tell families."],
  ["Parent Guide to Kids BJJ", "For instructors to use with families: what BJJ is, why the gi, the anti-bully program and the six T's, how stripes and grey belt work, what to practise at home safely, what to expect in the first month."],
];
const AG = [
  ["Program Guide", "How BJJ Adults works: AMA's self-defence first philosophy and ecological learning, the 60-minute class formula with timings, the three tiers, the four blocks and stripe checks, the concept of the week, sparring under the Rules of Engagement, the Lab minute, what's in each weekly lesson and month pack."],
  ["Belt Path and Tests", "White to black at AMA: each white belt stripe (Core Curriculum) and blue stripe (Blue to Purple), the Blue belt Combat Readiness test (8 items, how to run and score it), the Purple belt Sparring Proficiency test (two techniques per position), Purple to Brown by classes attended or taught, the Brown and Black Self Defence Mastery (Master Text, 75 techniques, grouped), a checklist per test."],
  ["Rules of Engagement and Injury Prevention", "The five sparring rules word for word, the three-strike injury system and how instructors apply it fairly, the common causes of injury and how each class prevents them, warm-up standards, pairing by size and skill, what to do when someone is hurt."],
  ["Concepts Library", "Every concept with a two-line explanation, one drill or game that teaches it and the question to ask students: the 10 beginner concepts, the 20 blue belt concepts, the 11 purple belt concepts. Note that blue and purple concepts are AMA's own."],
  ["Teens in Adult BJJ", "How 13–17 year olds train in the adult program: adult belts and curriculum, teen pairing and submission rules, never with children, parents and consent, coaching teens, moving up from BJJ Kids (grey belt and up to the adult belt system)."],
  ["Women's Only and Lab Classes", "The Women's Only class (purpose, sparring strategy for closing the size and skill gap, self defence from the Master Text, a 60-minute formula) and the Lab Class (informal questions, how to research and answer next week, sparring proficiency focus, a 60-minute formula)."],
  ["Teaching Adult BJJ", "Coaching adults: show, drill, resist; constraint games; teaching the concept of the week in 3 minutes; running three tiers; keeping beginners safe in their first month; purple belts teaching (it counts towards brown); demonstrating partners."],
];

/** Every piece of both courses, in course order. */
export function bjjItems(): Item[] {
  const out: Item[] = [];
  for (const kids of [true, false]) {
    const P = kids ? "BJJ Kids" : "BJJ Adults"; let ord = 0;
    out.push({ key: P + "|intro", programme: P, kind: "intro", month: 0, week: 0, ord: ord++, title: P + " overview", body: kids ? INTRO_KIDS : INTRO_AD });
    const G = kids ? KG : AG;
    out.push({ key: P + "|g|" + G[0][0], programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: G[0][0], brief: G[0][1], sample: ["Ninjas|guide|Program Guide"] });
    out.push({ key: P + "|g|Year Map", programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: "Year Map", body: yearMap(kids) });
    for (const g of G.slice(1)) out.push({ key: P + "|g|" + g[0], programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: g[0], brief: g[1], sample: ["Ninjas|guide|Teaching 9-12 Year Olds"] });
    for (let m = 1; m <= 12; m++) {
      out.push({ key: P + "|m|" + m, programme: P, kind: "month", month: m, week: 0, ord: ord++, title: MON[m - 1] + " month pack", sample: ["Ninjas|month|2"] });
      if (kids) out.push({ key: P + "|ms|" + m, programme: P, kind: "sheet", month: m, week: 0, ord: ord++, title: MON[m - 1] + " send-home sheet", sample: ["Ninjas|sheet|February send-home sheet"] });
      for (const r of W.filter((x) => Number(x.month) === m)) {
        const w = Number(r.w), x = (kids ? r.kids : r.adults) as Row;
        out.push({ key: P + "|l|" + w, programme: P, kind: "lesson", month: m, week: w, ord: ord++, title: String(x.title), sample: ["Ninjas|lesson|6"] });
        if (kids) out.push({ key: P + "|ws|" + w, programme: P, kind: "sheet", month: m, week: w, ord: ord++, title: "Week " + w + " take-home worksheet", sample: ["Dragons|sheet|Week 6 take-home sheet", "Ninjas|sheet|Week 6 family info page"] });
      }
    }
  }
  return out;
}

async function sampleText(ref: string) {
  const [p, k, t] = ref.split("|");
  const r = k === "lesson" ? await sql`select body from ama_os.instr_course where programme = ${p} and kind = 'lesson' and week = ${Number(t)} limit 1`
    : k === "month" ? await sql`select body from ama_os.instr_course where programme = ${p} and kind = 'month' and month = ${Number(t)} limit 1`
    : await sql`select body from ama_os.instr_course where programme = ${p} and kind = ${k} and title = ${t} limit 1`;
  return String(r[0]?.body ?? "").slice(0, 16000);
}
const SYSTEM = `You write AMA's instructor curriculum. AMA is Australian Martial Arts Academy, a martial arts school in Sydney with five schools (Marrickville, Sydenham, Concord, Auburn, Sylvania).
You are turning AMA's BJJ Program Guide into AMA OS courses that look and read exactly like AMA's Taekwondo kids courses. You are given AMA's program facts, AMA's own BJJ source document, the year map and one or two finished Taekwondo pieces as the pattern.
Rules:
- Follow the pattern's layout exactly: the same kind of headings, timing lines ("0–3" then "3 MIN"), tier columns (Beginner · Intermediate · Advanced with their belts underneath), "Say:" scripts, "Goal:" lines, "Why this game:" lines and the page footer lines. Plain text only, no markdown, no asterisks, no tables drawn with symbols.
- Use AMA's own names for things (the kids game names, the six T's, the stripe scenarios, the Core Curriculum, the Rules of Engagement). Never contradict the facts. Never invent belt requirements.
- Safety is non-negotiable: kids Beginners play against an adult instructor only; no submissions between children; adults follow the Rules of Engagement; teens never roll with children.
- Australian spelling, plain warm words, AMA's own voice. No emoji. Never mention other schools, brands or affiliations (mention the Gracie family only as history).
- Messages to families inside month packs are drafts: keep the pattern's "Check with Mark before sending" line.
- Write the full piece, complete, ready for an instructor to teach from. Reply with the text only.`;

function userFor(it: Item, samples: string[]) {
  const kids = it.programme === "BJJ Kids", facts = kids ? BJJ_KIDS_FACTS : BJJ_ADULT_FACTS, src = kids ? BJJ_SRC_KIDS : BJJ_SRC_ADULTS, foot = kids ? KID_FOOT : AD_FOOT;
  const months = it.month ? W.filter((x) => Number(x.month) === it.month).map((x) => ({ week: x.w, date: x.date, value: x.value, type: x.type, ...((kids ? x.kids : x.adults) as Row) })) : [];
  let task = "";
  if (it.kind === "guide") task = `Write the Start Here guide "${it.title}" for ${it.programme}. It should cover: ${it.brief} Use the pattern guide's layout. End each page with the footer lines "${foot}" and "Start here · ${it.title} · page N".`;
  else if (it.kind === "month") task = `Write the ${it.title} for ${it.programme} (month ${it.month}, value ${months[0]?.value}). Like the pattern: page 1 the month overview (why this value matters at this age, technique focus, grading focus built in quietly, the weeks table with each week's title, type, date, mission or concept line and main skill, four instructor tips) then page 2 the ${kids ? "Parent Pack (email to families and SMS, home challenges)" : "Member Pack (email to members and SMS, training challenges for the month)"}, marked "Check with Mark before sending". The weeks this month: ${JSON.stringify(months)}. Footer: "${foot}" and "Month ${it.month} · page N".`;
  else if (it.kind === "lesson") { const r = wk(it.week), x = (kids ? r.kids : r.adults) as Row;
    task = `Write the full weekly lesson pack for ${it.programme}, week ${it.week} "${it.title}". Week row: ${JSON.stringify({ date: r.date, month: r.monthName, value: r.value, type: r.type, ...x })}. Neighbouring weeks for flow: ${JSON.stringify([it.week - 1, it.week + 1].filter((n) => n >= 1 && n <= 52).map((n) => ({ week: n, title: ((kids ? wk(n).kids : wk(n).adults) as Row).title })))}.
Pages like the pattern: page 1 Class plan (header lines: "Week ${it.week} · ${it.title}", "${r.monthName} · ${r.value} · ${r.date}", "${r.type === "Build" ? "Grading build week" : r.type === "Grading" ? "Grading week" : "Depth week"}", ${kids ? `a "BJJ MISSION" with a one-line pledge in quotes, "Up to 30 · 3 tiers", "45 min · Ages 5–12"` : `"Concept of the week" (the three concepts), "Up to 30 · 3 tiers", "60 min · Ages 13+"`}, main skill and equipment, then the minute-by-minute plan using the ${kids ? "45" : "60"}-minute class formula with each tier's version and goal), page 2 Teaching tools (four word-for-word scripts, teaching order by tier, a ${kids ? "stripe-by-stripe" : "belt-by-belt"} table, safety notes), page 3 Set-up (mat layout for each block, staffing${kids ? " (Beginners need an adult instructor for every 4 to 6 children because they play against the instructor)" : ""}, before-class notes), page 4 ${kids ? "Mat Chat (script on the month's value linked to the week's skill, three questions, a weekly challenge)" : "Coach's Corner (the concept of the week explained, the Lab minute question, rolling rounds and pairings under the Rules of Engagement, stated exactly: white belts are never submitted; no submissions between white belts; blue belts and up may submit blue belts and up; white belts may attempt to submit a higher belt in positional sparring; the bigger or more skilled partner plays bottom and defence only)"}. Footer on each page: "${foot}" then "Week ${it.week} · page N · <page name>".${r.type === "Build" ? " This is a grading build week: every child or student works their own next stripe list." : ""}`; }
  else if (it.kind === "sheet" && it.week) { const r = wk(it.week), x = r.kids as Row;
    task = `Write the week ${it.week} take-home worksheet for BJJ Kids, "${x.title}" (${r.value}). One page for children and families combining the two patterns: a fun activity card (bingo, tick chart, maze of moves or colour-in challenge, matched to the week's skill and value, safe to do at home without a partner or with a parent gently), "This week we learned", "Ask your child" questions, a 5-minute safe home practice (no chokes or locks at home), the Mat Chat challenge, a parent tip, and "Coming up". Week row: ${JSON.stringify({ date: r.date, value: r.value, type: r.type, ...x })}. Footer: "Australian Martial Arts Academy · BJJ Kids (5–12 years)" and "Take-home".`; }
  else task = `Write the ${it.title} for BJJ Kids families (month ${it.month}). One page like the pattern: what we're training this month by tier, home training plan by week (tick boxes), the month's value challenge, dates to know (grading build and grading weeks if in this month), please note (gi, rash guard, nails, water), the Junior Student Creed line. The weeks: ${JSON.stringify(months)}. Footer: "Australian Martial Arts Academy · BJJ Kids (5–12 years)" and "${it.title}".`;
  return `AMA PROGRAM FACTS:\n${facts}\n\nAMA BJJ PROGRAM GUIDE (source, for reference):\n${src.slice(0, 30000)}\n\nTHE PATTERN (finished Taekwondo piece${samples.length > 1 ? "s" : ""}; copy the layout, not the content):\n${samples.join("\n\n=====\n\n")}\n\nTASK:\n${task}`;
}

async function claude(user: string) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(330000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 20000, system: SYSTEM, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error(j.error?.message ?? "AI " + r.status);
  if (j.stop_reason === "max_tokens") throw new Error("too long");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join("\n").trim();
}
// One cache row per piece (key "bjjg:<piece>"), so pieces finishing at the same moment never overwrite each other.
type St = { st: "run" | "done" | "err"; at: number; n?: number; err?: string };
async function states(): Promise<Record<string, St>> { const r = await sql`select key, data from ama_os.cache where key like 'bjjg:%'`; const o: Record<string, St> = {}; for (const x of r) o[String(x.key).slice(5)] = x.data as St; return o; }
const put = (k: string, v: St) => sql`insert into ama_os.cache (key, data, at) values (${"bjjg:" + k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
async function one(it: Item) {
  try {
    const body = it.body ?? await claude(userFor(it, await Promise.all((it.sample ?? []).map(sampleText))));
    if (body.length < 400) throw new Error("came back too short");
    await sql`delete from ama_os.instr_course where source = ${SRC} and programme = ${it.programme} and ord = ${it.ord}`;
    await sql`insert into ama_os.instr_course (programme, kind, month, week, ord, title, body, source) values (${it.programme}, ${it.kind}, ${it.month}, ${it.week}, ${it.ord}, ${it.title}, ${body}, ${SRC})`;
    await put(it.key, { st: "done", at: Date.now(), n: body.length });
  } catch (e) { await put(it.key, { st: "err", at: Date.now(), err: String((e as Error).message ?? e).slice(0, 160) }); }
}
/** Start the next n pieces in the background (only = one piece again). */
export async function bjjRun(n = 6, only?: string) {
  const S = await states(), all = bjjItems(), now = Date.now();
  const todo = all.filter((it) => { const x = S[it.key]; return only ? it.key === only : !(x && (x.st === "done" || (x.st === "run" && now - x.at < 9 * 60000))); }).slice(0, Math.max(1, Math.min(8, n)));
  // 22 Dec 2026 (bill review): at most builder_tries automatic tries per piece, then it waits for a person; off switch builders_on
  const CG = await import("./costguard.ts"); if (only) await CG.builderReset("bjj:" + only);
  const ok: Item[] = []; for (const it of todo) if (await CG.builderOk("bjj:" + it.key)) ok.push(it); todo.length = 0; todo.push(...ok);
  for (const it of todo) await put(it.key, { st: "run", at: now });
  const job = Promise.all(todo.map(one)); // all at once, so one call finishes inside the function's time limit
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(job); else await job;
  return { ...(await bjjStatus()), started: todo.map((x) => x.key) };
}
export async function bjjStatus() {
  const S = await states(), all = bjjItems(), v = Object.entries(S);
  return { ok: true, total: all.length, done: v.filter(([, x]) => x.st === "done").length, running: v.filter(([, x]) => x.st === "run").map(([k]) => k),
    errors: Object.fromEntries(v.filter(([, x]) => x.st === "err").map(([k, x]) => [k, x.err])), left: all.filter((x) => S[x.key]?.st !== "done").length };
}
export async function bjjReset(k: string) { await sql`delete from ama_os.cache where key = ${"bjjg:" + k}`; return { ok: true }; }
/** From the scheduled refresh: keep writing until both courses are done (stops by itself). */
export async function bjjTick() {
  if (!(await (await import("./costguard.ts")).buildersOn())) return null; // 22 Dec 2026 (bill review): off switch
  await bjjLayoutRun(8).catch((e) => console.log("bjj layout " + String(e).slice(0, 120))); // designed pages for what's written
  const S = await states(); if (bjjItems().every((x) => S[x.key]?.st === "done")) return null;
  const busy = Object.values(S).filter((x) => x.st === "run" && Date.now() - x.at < 9 * 60000).length; if (busy >= 12) return null;
  return await bjjRun(6);
}

// ---- Designed pages (14 Dec 2026, Mark: "design these with a similar design to Little Dragons, Dragons, Ninjas ... relevant for BJJ") ----
// Each written piece is also turned into page data (JSON) that site/bjjpages.js draws in the same look as the Taekwondo pages: a coloured
// header band with the AMA logo and the BJJ mascot, the mission bar, timed blocks down the side, tier cards, scripts and footers.
// Kept in ama_os.cache "bjjlay:<programme>|<ord>" with a hash of the text, so a rewritten piece gets new pages.
const LAYOUT_SYSTEM = `You turn one AMA curriculum piece (plain text) into page data for a designer. Keep every word of the text; do not add or drop content. Split it into the pages it already has (look for the footer lines "page N").
Reply with JSON only, this shape:
{"pages":[{"name":"<short page name, e.g. Class plan, Teaching tools, Set-up, Mat Chat, Coach's Corner, Overview, Parent Pack, Take-home>",
 "title":"<page heading>", "sub":"<line under the heading>", "chips":["<small pills like Depth week, Up to 30 · 3 tiers, 45 min · Ages 5–12>"],
 "banner":{"label":"<e.g. BJJ MISSION or CONCEPT OF THE WEEK>","text":"<the line>"} or null,
 "meta":"<one line: Main skill: ... · Equipment: ...>" or "",
 "items":[ ITEM, ... ],
 "foot":["<left footer>","<right footer>"]}]}
ITEM is one of:
 {"t":"timed","time":"0–3","mins":"3 MIN","title":"...","body":"...","say":"<script without the word Say:>"|"","list":["..."],"tiers":[{"name":"Beginner|Intermediate|Advanced","belts":"...","body":"...","goal":"<without Goal:>"}],"why":"<without Why this game:>"|""}
 {"t":"card","num":<1,2,3 or null>,"title":"...","body":"...","say":"...","list":["..."]}
 {"t":"tiers","title":"...","tiers":[same as above]}
 {"t":"table","title":"...","head":["..."],"rows":[["..."]]}
 {"t":"callout","tone":"yellow|blue|green","title":"...","body":"..."}
 {"t":"grid","title":"...","cells":["<bingo or tick squares>"],"note":"..."}
 {"t":"checks","title":"...","list":["<tick-box lines>"]}
Use "timed" for every minute-by-minute block of a class plan, "tiers" or the timed block's tiers for Beginner / Intermediate / Advanced columns, "table" for anything laid out in rows (stripe tables, weeks tables, pairings), "grid" for bingo cards, "checks" for home training tick lists, "callout" for challenges, tips, notes and "Check with Mark before sending" drafts, "card" for everything else. Empty fields may be left out.`;
async function sha(t: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function layoutOne(r: Row) {
  const k = "bjjlay:" + r.programme + "|" + r.ord, h = await sha(String(r.body));
  try {
    const key0 = await key("ANTHROPIC_API_KEY"); if (!key0) throw new Error("No AI key set up.");
    const res = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(330000),
      headers: { "x-api-key": key0, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 24000, system: LAYOUT_SYSTEM, messages: [{ role: "user", content: "Programme: " + r.programme + " · " + r.kind + " · " + r.title + "\n\n" + r.body }] }) });
    const j = await res.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
    if (!res.ok) throw new Error(j.error?.message ?? "AI " + res.status);
    const t = (j.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join(""), m = t.match(/\{[\s\S]*\}/);
    const L = m ? JSON.parse(m[0]) as { pages?: unknown[] } : null; if (!L || !Array.isArray(L.pages) || !L.pages.length) throw new Error("no pages");
    await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ h, pages: L.pages } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  } catch (e) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ h: "", err: String((e as Error).message ?? e).slice(0, 160), at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
}
/** Lay out pieces that are written but have no (or out of date) page data; n at a time in the background. */
export async function bjjLayoutRun(n = 6) {
  // 27 Dec 2026 (CPU limit): this runs every 5 minutes, so the database gives each text's fingerprint (the same one sha() makes) and whether its
  // pages are there; the texts and pages themselves (over 7 MB) stay where they are, except the texts about to be laid out.
  const rows = await sql`select programme, kind, ord, title, left(encode(sha256(convert_to(body, 'UTF8')), 'hex'), 16) as h from ama_os.instr_course where source = ${SRC} order by programme, ord`;
  const L = await sql`select key, (data - 'pages') || jsonb_build_object('pages', jsonb_typeof(data->'pages') is not distinct from 'array') as data from ama_os.cache where key like 'bjjlay:%'`, have: Record<string, Row> = {}; for (const x of L) have[String(x.key).slice(7)] = x.data as Row;
  const todo: Row[] = [];
  for (const r of rows) { const d = have[r.programme + "|" + r.ord]; if (d && d.run && Date.now() - Number(d.run) < 9 * 60000) continue;
    if (d && d.h && d.h === r.h) continue; if (d && d.err && Date.now() - Number(d.at) < 10 * 60000) continue;
    if (d && d.err === "too long" && (!d.bh || d.bh === r.h)) continue; // 16 Dec 2026: too long fails the same way every time; not tried again until the text changes
    todo.push(r); if (todo.length >= Math.min(8, n)) break; }
  for (const r of [...todo]) { const x = (await sql`select body from ama_os.instr_course where source = ${SRC} and programme = ${String(r.programme)} and ord = ${Number(r.ord)} limit 1`)[0]; if (x) r.body = x.body; else todo.splice(todo.indexOf(r), 1); } // gone since the list was read: nothing to lay out
  for (const r of todo) await sql`insert into ama_os.cache (key, data, at) values (${"bjjlay:" + r.programme + "|" + r.ord}, ${sql.json({ h: "", run: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  const job = Promise.all(todo.map(layoutOne));
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(job); else await job;
  const done = L.filter((x) => (x.data as Row).pages).length;
  return { ok: true, started: todo.length, laidOut: done, written: rows.length };
}
export async function bjjLayoutOf(programme: string, ord: number) {
  const r = await sql`select data from ama_os.cache where key = ${"bjjlay:" + programme + "|" + ord}`; const d = r[0]?.data as Row | undefined;
  return d && d.pages ? d.pages : null;
}
