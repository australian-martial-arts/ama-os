// 15 Dec 2026 (Mark: Black Belt Club and Masters Club 2027 lesson plans from the Beyond Black Belt grading sheets; "all content being
// assessed needs to be covered in lessons every 6 months"; colour belts get their pattern before each of the 4 colour gradings; black
// belts grade every 6 months; BBC weapons Levels 1-3, Masters Club Levels 4-5 plus double chuck and double sword; Masters Club "same as
// BBC but everything taken up a level"; mixed ages; 40 minutes, some 45). Writes both courses into ama_os.instr_course (source
// 'bbc-2027') in the same shape as the Taekwondo kids courses: overview, Start Here guides, a year map, a month pack per month and a
// lesson plan per week. Claude writes each piece from the grading sheets (bbcspec.ts) and the week's row of the year map, then lays it
// out as designed pages (the same page drawer as BJJ). Runs in the background from the scheduled refresh. Only Mark and Tate see these
// courses until Mark approves them. 15 Dec 2026 (Mark): Chodan bo is the final colour belt before black belt; lessons follow AMA's
// rotating formats (6 stations, 1 whole-class then 3 rotations, 4 stations, rarely a whole-class seminar); Blue and Purple learn Pal-Jang early;
// weapon routines are named, never described; 4th Dan and above added, with AMA's reading notes so nothing is vague.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { BBC_FACTS, BBC_FLAGS, BBC_WEEKS, MC_FACTS, MC_WEEKS, SYL_BBC, SYL_MC } from "./bbcspec.ts"; // BBC_FLAGS = AMA's reading notes for the 4th and 5th Dan sheets
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
type Item = { key: string; programme: string; kind: string; month: number; week: number; ord: number; title: string; body?: string; brief?: string; sample?: string[] };
const SRC = "bbc-2027", MODEL = "claude-opus-5-5";
export const BBC_PROGS = ["Black Belt Club", "Masters Club"];
export const isBbcProg = (p: unknown) => BBC_PROGS.includes(String(p));
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isB = (p: string) => p === "Black Belt Club";
const weeks = (p: string) => (isB(p) ? BBC_WEEKS : MC_WEEKS) as unknown as Row[];
const TIERS: Record<string, string[]> = { "Black Belt Club": ["Colour belts", "Chodan bo and 1st Dan", "1st Dan Level 1 and 2nd Dan"], "Masters Club": ["Open: 1st and 2nd Dan", "2nd Dan Level 1 and 2", "3rd Dan and up"] };
const FOOT: Record<string, string> = { "Black Belt Club": "Australian Martial Arts Academy · Black Belt Club Curriculum 2027", "Masters Club": "Australian Martial Arts Academy · Masters Club Curriculum 2027" };

function yearMap(p: string) {
  const L = ["2027 Year Map", "All 52 weeks", "Syllabus · Grading run-up · Grading", ""];
  for (const r of weeks(p)) {
    L.push("Week " + r.w + " · " + String(r.date).replace(/^Mon /, "") + " · " + r.value + " · " + r.phase + " · " + r.format);
    L.push(String(r.title)); L.push(String(r.main) + (r.fun ? " · Fun: " + r.fun : ""));
    if (r.colourBlock) L.push(String(r.colourBlock)); if (r.colourGrading) L.push(String(r.colourGrading)); if (r.bbEvent) L.push(String(r.bbEvent));
    L.push("");
  }
  L.push("Black belt gradings: Saturday 26 June and Saturday 4 December 2027 at Marrickville. Every item on every black belt sheet is taught in weeks 1-16 and again in weeks 26-39, then run through in the grading run-up (weeks 17-24 and 40-47).");
  if (isB(p)) L.push("Colour belt gradings: most locations weeks 12/13, 25, 37 and 48; Marrickville weeks 13, 26, 38 and 49. Colour belt pattern blocks: weeks 9-11, 22-24, 34-36 and 45-47.");
  L.push("", FOOT[p], "Start here · Year Map");
  return L.join("\n");
}
const INTRO: Record<string, string> = {
  "Black Belt Club": `Australian Martial Arts Academy (AMA) Black Belt Club curriculum, 2027 year. 52 weekly lessons for the Black Belt Club: colour belts on the black belt path (some Blue, more Purple, most Brown, Red, Red Two and Red Three) Chodan bo (the final colour belt before black belt) and black belts up to 2nd Dan, all in one class with adults, teens, Ninjas and a few Dragons training together.

Classes are 40 minutes (some 45) with three tiers: Colour belts; Chodan bo and 1st Dan; 1st Dan Level 1 and 2nd Dan. Each week uses one of AMA's lesson formats (6 station rotation; 1 whole-class activity then 3 rotations; 4 station rotation; now and then a whole-class seminar) and covers a syllabus block, a second block (self defence, one-steps, knife defence or the weapon of the week) and a fun element from AMA's list.

Chodan bo and black belts grade every 6 months (Saturday 26 June and Saturday 4 December 2027), so every item on every one of their sheets is taught in weeks 1-16 and again in weeks 26-39, with a grading run-up and mock grading in weeks 17-24 and 40-47. Colour belts grade 4 times a year and get a 3-week pattern block before each grading; Blue and Purple learn Pal-Jang early. BBC weapons are Levels 1 to 3 of the Kama, Bo Staff, Single Chuck and Single Sword.

---`,
  "Masters Club": `Australian Martial Arts Academy (AMA) Masters Club curriculum, 2027 year. 52 weekly lessons for the Masters Club: open to all black belts, mainly 2nd Dan and up, with the content pushed towards 2nd Dan Level 1 and up. It follows the Black Belt Club shape with everything taken up a level.

Classes are 40 minutes (some 45) with three tiers: Open (1st and 2nd Dan); 2nd Dan Level 1 and 2; 3rd Dan and up (the few 4th Dans and above train here, with a short line of their own in some weeks). Each week uses one of AMA's lesson formats (6 station rotation; 1 whole-class activity then 3 rotations; 4 station rotation; now and then a whole-class seminar) with a syllabus block, a second block and a fun element taken up a level.

Black belts grade every 6 months (Saturday 26 June and Saturday 4 December 2027), so every item on every sheet from 2nd Dan Level 1 to 5th Dan Level 5 is taught in weeks 1-16 and again in weeks 26-39, with a grading run-up and mock grading in weeks 17-24 and 40-47. 4th Dan and above grade on Saturday 27 November. Masters Club weapons are Levels 4 and 5 of all six weapons, Double Chuck and Double Sword Levels 1 to 3, and the 5th Dan continuous Level 1 to 5 routines.

---`,
};
const GUIDES: Record<string, [string, string][]> = {
  "Black Belt Club": [
    ["Program Guide", "How Black Belt Club works: who is in it (colour belts on the black belt path and Chodan bo to 2nd Dan), the 40-minute class formula with timings (and what to add in a 45-minute class), the three tiers, what's in each weekly lesson, how the year works (syllabus weeks, grading run-up, mock gradings, grading weeks, colour belt pattern blocks), the 12 monthly values, moving up to Masters Club at 2nd Dan Level 1."],
    ["Grading Sheets Reference", "Every grading sheet the class teaches, word for word from AMA's sheets: Chodan bo to 1st Dan, 1st Dan to 1st Dan Level 1, 1st Dan Level 1 to 2nd Dan, 2nd Dan to 2nd Dan Level 1, and a summary of the colour belt patterns (Brown first 5, Red first 7, Red Two first 9, Red Three first 12 moves of Pal-Jang Taeguk 8). Then a coverage table: which weeks teach each section in each half of the year."],
    ["Weapons Pathway", "The four BBC weapons and who learns what: Kama (Chodan bo), Bo Staff (1st Dan), Single Chuck and Single Sword (2nd Dan), Levels 1 to 3; colour belts taste Level 1. How to run a safe weapons block in a mixed-age class (spacing, checks, holding and carrying, training weapons). What comes next in Masters Club (Levels 4 and 5, Double Chuck, Double Sword)."],
    ["Fun Content Library", "Every fun element with how to run it in 10 minutes, the set-up, the safety rule and a version for Dragons, Ninjas, teens and adults: patterns challenges, colour belt pattern games, trampolines, breakfalls, crash mats, acro, foam boards, advanced self defence, circling self defence, advanced one-step, line attack one-step, knife defence drills, advanced kicks, combo kicks, pad kicks, group sparring, weapons; Hakan's cup kicking, creative form building, length flying side kicks, height kick challenges (tornados, jumping reverses), team synchronised routines, open hand and weapons team routines."],
    ["Teaching Mixed Ages", "Running adults, teens, Ninjas and a few Dragons in one class: pairing by size and age, three tiers on one floor, using senior black belts as helpers, holding the standard for black belts while keeping it fun for younger students, behaviour, talking to adults versus children."],
    ["Safety Rules", "Mat and equipment rules for this class: crash mats under every jump and acro, trampoline rules (one at a time, spotter, landing), weapon spacing and checks, training knives only, holding foam boards and pads, sparring gear and control, pairing (never an adult against a Dragon), injuries and who to tell."],
    ["Grading Run-up and Grading Day", "How the 8-week run-up works, how to run a mock grading and score it, essays (when candidates hand them in), the Saturday Black Belt Prep Sessions, what candidates bring on grading day, and how colour belt grading weeks run in this class."],
  ],
  "Masters Club": [
    ["Program Guide", "How Masters Club works: open to all black belts, aimed at 2nd Dan Level 1 and up; the 40-minute class formula with timings (and 45 minutes); the three tiers; 'same as BBC but everything up a level'; what's in each weekly lesson; how the year works (syllabus weeks, grading run-up, mock gradings, grading weeks); the 12 monthly values; senior black belts as leaders and helpers."],
    ["Grading Sheets Reference", "Every grading sheet the class teaches, word for word from AMA's sheets: 2nd Dan Level 1 to 2nd Dan Level 2, 2nd Dan Level 2 to 3rd Dan, 3rd Dan to 3rd Dan Level 1, 3rd Dan Level 1 to 3rd Dan Level 2, 3rd Dan Level 2 to 3rd Dan Level 3, 3rd Dan Level 3 to 4th Dan, 4th Dan to 4th Dan Level 1 through 4th Dan Level 4 to 5th Dan, and 5th Dan to 5th Dan Level 1 through 5th Dan Level 4 to 5th Dan Level 5, then AMA's reading notes for the 4th and 5th Dan sheets word for word. Then a coverage table: which weeks teach each section in each half of the year."],
    ["Weapons Pathway", "Masters Club weapons: Double Chuck and Double Sword Levels 1 to 3 (2nd Dan Level 1), Level 4 single weapons (3rd Dan), Level 4 double weapons and Kama (3rd Dan Level 1), Level 5 routines (choose 3 of 6, 3rd Dan Level 2), weapon defence of choice (3rd Dan Level 3). Safe weapons blocks with double weapons, team weapons routines."],
    ["Fun Content Library", "Every fun element taken up a level, with how to run it in 10 minutes, set-up and safety: trick kicks (540, 720, autobahn), height challenges, cup kicking at height, length flying side kicks over people, team synchronised open hand and weapons routines, creative form building, acro on crash mats, trampoline aerial kicks, circling self defence from any angle, line attack one-steps, contact group sparring."],
    ["Teaching Senior Black Belts", "Coaching 2nd and 3rd Dans: raising the standard, honest feedback, giving seniors leadership roles, mixed ages and sizes, keeping long-time students motivated, preparing them for 4th Dan."],
    ["Safety Rules", "Contact sparring only in full gear and with control, crash mats under every jump, trampoline rules, double weapon spacing, training knives, sticks and bats, rebreakable boards and holders, pairing by size and age, injuries and who to tell."],
    ["Grading Run-up and Grading Day", "How the 8-week run-up works, how to run and score a mock grading at Masters level, essays (2nd Dan Level 2 and 3rd Dan Level 3 candidates), the Saturday Black Belt Prep Sessions, grading day."],
  ],
};

/** Every piece of both courses, in course order. */
export function bbcItems(): Item[] {
  const out: Item[] = [];
  for (const P of BBC_PROGS) {
    let ord = 0; const G = GUIDES[P];
    out.push({ key: P + "|intro", programme: P, kind: "intro", month: 0, week: 0, ord: ord++, title: P + " overview", body: INTRO[P] });
    out.push({ key: P + "|g|" + G[0][0], programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: G[0][0], brief: G[0][1], sample: ["Ninjas|guide|Program Guide"] });
    out.push({ key: P + "|g|Year Map", programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: "Year Map", body: yearMap(P) });
    for (const g of G.slice(1)) out.push({ key: P + "|g|" + g[0], programme: P, kind: "guide", month: 0, week: 0, ord: ord++, title: g[0], brief: g[1], sample: ["Ninjas|guide|Teaching 9-12 Year Olds"] });
    for (let m = 1; m <= 12; m++) {
      out.push({ key: P + "|m|" + m, programme: P, kind: "month", month: m, week: 0, ord: ord++, title: MON[m - 1] + " month pack", sample: ["Ninjas|month|2"] });
      for (const r of weeks(P).filter((x) => Number(x.month) === m)) out.push({ key: P + "|l|" + r.w, programme: P, kind: "lesson", month: m, week: Number(r.w), ord: ord++, title: String(r.title), sample: ["Ninjas|lesson|6"] });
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
const SYSTEM = `You write AMA's instructor curriculum. AMA is Australian Martial Arts Academy, a Taekwondo-based martial arts school in Sydney with five schools (Marrickville, Sydenham, Concord, Auburn, Sylvania).
You are writing AMA's Black Belt Club and Masters Club courses so they look and read exactly like AMA's Taekwondo kids courses. You are given the club's facts, AMA's own grading sheets (what students are tested on), the year map and a finished Taekwondo piece as the pattern.
Rules:
- Follow the pattern's layout exactly: the same kind of headings, timing lines ("0–4" then "4 MIN"), tier columns (the three tiers named in the task, with their belts underneath), "Say:" scripts, "Goal:" lines, "Why this game:" lines and the page footer lines. Plain text only, no markdown, no asterisks, no tables drawn with symbols.
- The grading sheets are what students are tested on. Teach exactly those techniques by their AMA names; never invent grading requirements, levels or routines. Every tier works its own sheet.
- Where a 4th or 5th Dan sheet item is vague, use AMA's reading notes exactly; never print a vague item (like "Structured in the air") on its own. Weapon routines are AMA's set routines that the team already knows: name the routine and level, never describe the moves.
- Every weekly class, Black Belt Club and Masters Club alike, MUST include kicks and MUST include a weapon element, whatever the week's main block is (Mark, 15 Dec 2026). Kicks: a kicking block or station with the kicks from each tier's grading sheet, by their AMA names. Weapon: a weapon block or station for each tier (its weapon routine named by routine and level, or weapon basics). Show both in the minute-by-minute plan and in the tier columns.
- Chodan bo is the final colour belt before black belt (they grade for 1st Dan at the black belt gradings). Blue and Purple belts learn Pal-Jang early.
- Mixed ages in one class (adults, teens, Ninjas, a few Dragons): give an age note where it matters, pair by size and age, keep it fun for the young ones and the standard high for black belts.
- Safety is non-negotiable: crash mats under jumps and acro, trampolines one at a time with a spotter, weapons spaced with checks, training knives only, boards and pads held properly, sparring in the right gear with control.
- Australian spelling, plain warm words, AMA's own voice. No emoji. Never mention other schools, brands or affiliations.
- Messages to members or families inside month packs are drafts: keep the pattern's "Check with Mark before sending" line.
- Write the full piece, complete, ready for an instructor to teach from. Reply with the text only.`;

function userFor(it: Item, samples: string[]) {
  const P = it.programme, B = isB(P), facts = B ? BBC_FACTS : MC_FACTS, syl = B ? SYL_BBC : SYL_MC, foot = FOOT[P], T = TIERS[P], W = weeks(P);
  const wk = (n: number) => W[n - 1];
  const months = it.month ? W.filter((x) => Number(x.month) === it.month) : [];
  let task = "";
  if (it.kind === "guide") task = `Write the Start Here guide "${it.title}" for ${P}. It should cover: ${it.brief}${it.title === "Grading Sheets Reference" ? " Copy the grading sheets word for word from the source; for the coverage table use the year map: " + JSON.stringify(W.map((r) => ({ w: r.w, phase: r.phase, title: r.title, main: r.main, second: r.second }))) : ""} Use the pattern guide's layout. End each page with the footer lines "${foot}" and "Start here · ${it.title} · page N".`;
  else if (it.kind === "month") task = `Write the ${it.title} for ${P} (month ${it.month}, value ${months[0]?.value}). Like the pattern: page 1 the month overview (why this value matters for black belts and black belt candidates, the month's syllabus focus, any gradings, prep sessions or pattern blocks this month, the weeks table with each week's title, phase, date, main block and fun element, four instructor tips) then page 2 the Member Pack (email to members and families and an SMS with no emoji, home training challenges for the month), marked "Check with Mark before sending". The weeks this month: ${JSON.stringify(months)}. Footer: "${foot}" and "Month ${it.month} · page N".`;
  else {
    const r = wk(it.week);
    task = `Write the full weekly lesson for ${P}, week ${it.week} "${it.title}". Week row: ${JSON.stringify(r)}. Neighbouring weeks for flow: ${JSON.stringify([it.week - 1, it.week + 1].filter((n) => n >= 1 && n <= 52).map((n) => ({ week: n, title: wk(n).title, phase: wk(n).phase })))}.
The three tiers, in this order: ${T.map((t, i) => `"${t}" (this week: ${r["tier" + (i + 1)]})`).join("; ")}.
Pages like the pattern: page 1 Class plan (header lines: "Week ${it.week} · ${it.title}", "${r.monthName} · ${r.value} · ${r.date}", "${r.phase}", a "BLACK BELT FOCUS" with a one-line pledge in quotes, "${r.format}", "Mixed ages · ${T.length} tiers", "40 min (45 min version)", main skill and equipment, then the minute-by-minute plan for 40 minutes in this week's format, "${r.format}": 0–4 bow in and warm-up (flexibility, and breakfalls when the lesson needs them); then ${String(r.format).startsWith("6 station") ? "six stations of 5 minutes (30 minutes) with a 10-second change signal: the main block, the second block and the fun element each get a station, plus a pattern station and two tier stations from the grading sheets; groups rotate together" : String(r.format).startsWith("4 station") ? "four stations of 7 minutes (28 minutes): main block, second block, fun element, and a pattern or grading sheet station" : String(r.format).startsWith("1 whole-class") ? "one whole-class activity (about 9 minutes, the main block or the fun element, everyone together), then three rotations of 6 minutes (second block, a tier station from the grading sheets, the fun element or main block)" : "a whole-class seminar in three activities of about 10 minutes (main block, second block, fun element), everyone together, tiers working their own version"}; last 4 minutes line-up, Black Belt Talk and bow out. For each station or activity: who runs it (instructor or senior black belt), each tier's version and goal. One line saying what to add in a 45-minute class (a minute more per station, or a longer fun element))${r.colourBlock ? ". This is a colour belt pattern block week: give the colour belts their own pattern station with an instructor: " + r.colourBlock : ""}${r.colourGrading ? ". " + r.colourGrading : ""}${r.bbEvent ? ". Mention: " + r.bbEvent : ""}${r.dan4 ? '. Very few 4th Dans and above train in this class: inside the "3rd Dan and up" tier add one short line for them only: ' + r.dan4 : ""};
page 2 Teaching tools (four word-for-word scripts, teaching order by tier, a table of what each grading sheet asks for in this week's blocks with the exact item names from the sheets, a "tick this week" check line per tier, common mistakes and fixes);
page 3 Set-up and safety (floor layout for this format's stations, equipment list, staffing and senior black belt helpers, pairing for mixed ages, safety notes for this week's fun element and weapons);
page 4 Black Belt Talk (a 3-minute talk on the month's value linked to the week's skill and to being a black belt, three questions, a weekly home challenge, what's coming next week${r.phase === "Grading run-up" || r.phase === "Grading week" ? ", grading countdown and what candidates must have ready" : ""}).
Footer on each page: "${foot}" then "Week ${it.week} · page N · <page name>".`;
  }
  return `CLUB FACTS:\n${facts}\n\nAMA READING NOTES:\n${BBC_FLAGS}\n\nAMA GRADING SHEETS FOR THIS CLUB (what students are tested on):\n${syl}\n\nTHE PATTERN (finished Taekwondo piece${samples.length > 1 ? "s" : ""}; copy the layout, not the content):\n${samples.join("\n\n=====\n\n")}\n\nTASK:\n${task}`;
}

async function ai(model: string, system: string, user: string, max: number) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(330000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: max, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error(j.error?.message ?? "AI " + r.status);
  if (j.stop_reason === "max_tokens") throw new Error("too long");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join("\n").trim();
}
type St = { st: "run" | "done" | "err" | "batch"; at: number; n?: number; err?: string; batch?: string };
async function states(): Promise<Record<string, St>> { const r = await sql`select key, data from ama_os.cache where key like 'bbcg:%'`; const o: Record<string, St> = {}; for (const x of r) o[String(x.key).slice(5)] = x.data as St; return o; }
const put = (k: string, v: St) => sql`insert into ama_os.cache (key, data, at) values (${"bbcg:" + k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
// 15 Dec 2026: with kicks and a weapon in every class some lessons ran past the length limit. Not part of the spec (so finished lessons are kept).
const KEEP_TIGHT = `\n\nLength: keep each piece tight and practical, about 3,500 to 5,000 words. Short lines, no repeated explanations; say a drill once and refer back to it. Always finish the whole piece.`;
async function saveBody(it: Item, body: string) {
  if (body.length < 400) throw new Error("came back too short");
  await sql`delete from ama_os.instr_course where source = ${SRC} and programme = ${it.programme} and ord = ${it.ord}`;
  await sql`insert into ama_os.instr_course (programme, kind, month, week, ord, title, body, source) values (${it.programme}, ${it.kind}, ${it.month}, ${it.week}, ${it.ord}, ${it.title}, ${body}, ${SRC})`;
  await put(it.key, { st: "done", at: Date.now(), n: body.length });
}
// 15 Dec 2026: the long pieces (every class with three tiers, kicks and a weapon) take longer to write than a background run may last, so they
// go to Anthropic's batch service (no time limit, half price): submitted here, collected by the next runs. custom_id = the piece's place in bbcItems.
async function batchSubmit(items: Item[]) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const all = bbcItems(), reqs = [];
  for (const it of items) reqs.push({ custom_id: "i" + all.findIndex((x) => x.key === it.key), params: { model: MODEL, max_tokens: 32000, system: SYSTEM + KEEP_TIGHT, messages: [{ role: "user", content: userFor(it, await Promise.all((it.sample ?? []).map(sampleText))) }] } });
  const r = await claudeFetch("https://api.anthropic.com/v1/messages/batches", { method: "POST", signal: AbortSignal.timeout(60000), headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ requests: reqs }) });
  const j = await r.json() as { id?: string; error?: { message?: string } }; if (!r.ok || !j.id) throw new Error(j.error?.message ?? "batch " + r.status);
  for (const it of items) await put(it.key, { st: "batch", at: Date.now(), batch: j.id });
  return j.id;
}
async function batchCollect() {
  const S = await states(), ids = [...new Set(Object.values(S).filter((x) => x.st === "batch" && x.batch).map((x) => String(x.batch)))]; if (!ids.length) return 0;
  const k = await key("ANTHROPIC_API_KEY"); if (!k) return 0; const H = { "x-api-key": k, "anthropic-version": "2023-06-01" }, all = bbcItems(); let n = 0;
  for (const id of ids) {
    const b = await (await claudeFetch("https://api.anthropic.com/v1/messages/batches/" + id, { headers: H, signal: AbortSignal.timeout(20000) })).json() as { processing_status?: string; results_url?: string };
    if (b.processing_status !== "ended" || !b.results_url) continue;
    const txt = await (await fetch(b.results_url, { headers: H, signal: AbortSignal.timeout(60000) })).text();
    for (const line of txt.split("\n")) { if (!line.trim()) continue; const x = JSON.parse(line) as { custom_id: string; result: { type: string; message?: { stop_reason?: string; content?: { type?: string; text?: string }[] }; error?: { message?: string } } };
      const it = all[Number(x.custom_id.slice(1))]; if (!it || S[it.key]?.batch !== id) continue;
      try { if (x.result.type !== "succeeded") throw new Error("batch: " + (x.result.error?.message ?? x.result.type));
        if (x.result.message?.stop_reason === "max_tokens") throw new Error("too long");
        await saveBody(it, (x.result.message?.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join("\n").trim()); n++;
      } catch (e) { await put(it.key, { st: "err", at: Date.now(), err: String((e as Error).message ?? e).slice(0, 160) }); } }
  }
  return n;
}
async function one(it: Item) {
  try {
    const body = it.body ?? await ai(MODEL, SYSTEM + KEEP_TIGHT, userFor(it, await Promise.all((it.sample ?? []).map(sampleText))), 32000);
    if (body.length < 400) throw new Error("came back too short");
    await sql`delete from ama_os.instr_course where source = ${SRC} and programme = ${it.programme} and ord = ${it.ord}`;
    await sql`insert into ama_os.instr_course (programme, kind, month, week, ord, title, body, source) values (${it.programme}, ${it.kind}, ${it.month}, ${it.week}, ${it.ord}, ${it.title}, ${body}, ${SRC})`;
    await put(it.key, { st: "done", at: Date.now(), n: body.length });
  } catch (e) { await put(it.key, { st: "err", at: Date.now(), err: String((e as Error).message ?? e).slice(0, 160) }); }
}
const bg = (job: Promise<unknown>) => { const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(job); else return job; };
/** Start the next n pieces in the background (only = one piece again). Errors are retried after 10 minutes. */
export async function bbcRun(n = 6, only?: string) {
  const S = await states(), all = bbcItems(), now = Date.now();
  const todo = all.filter((it) => { const x = S[it.key]; return only ? it.key === only : !(x && (x.st === "done" || x.st === "batch" || (x.st === "run" && now - x.at < 9 * 60000) || (x.st === "err" && now - x.at < 10 * 60000))); }).slice(0, Math.max(1, Math.min(40, n)));
  // 22 Dec 2026 (bill review): at most builder_tries automatic tries per piece, then it waits for a person; off switch builders_on
  { const CG = await import("./costguard.ts"); if (only) await CG.builderReset("bbc:" + only);
    const ok: typeof todo = []; for (const it of todo) if (it.body || await CG.builderOk("bbc:" + it.key)) ok.push(it); todo.length = 0; todo.push(...ok); }
  // pieces with their text already written (intros, year maps) are saved now; everything to be written goes to the batch service
  const fixed = todo.filter((it) => it.body), write = todo.filter((it) => !it.body);
  for (const it of fixed) await one(it);
  if (write.length) await batchSubmit(write).catch(async (e) => { console.log("bbc batch " + String(e).slice(0, 160)); for (const it of write) await put(it.key, { st: "err", at: Date.now(), err: String(e).slice(0, 160) }); });
  return { ...(await bbcStatus()), started: todo.map((x) => x.key) };
}
export async function bbcStatus() {
  const S = await states(), all = bbcItems(), v = Object.entries(S);
  return { ok: true, total: all.length, done: v.filter(([, x]) => x.st === "done").length, running: v.filter(([, x]) => x.st === "run").map(([k]) => k),
    errors: Object.fromEntries(v.filter(([, x]) => x.st === "err").map(([k, x]) => [k, x.err])), left: all.filter((x) => S[x.key]?.st !== "done").length, rewriteWaiting: await rewriteWaiting() };
}
async function specVer() { return await sha(JSON.stringify([BBC_WEEKS, MC_WEEKS, BBC_FACTS, MC_FACTS, BBC_FLAGS, SYL_BBC, SYL_MC, SYSTEM, String(userFor)])); }
/** 16 Dec 2026: is there a change to the instructions that the written course doesn't have yet? */
async function rewriteWaiting() { const r = await sql`select data->>'v' as v from ama_os.cache where key = 'bbcspecver'`; return !!r.length && String(r[0].v) !== await specVer(); }
/** 16 Dec 2026 (Tate): Mark or Tate OK a full rewrite after the instructions changed (every piece written again: costs API credit). */
export async function bbcRewrite() {
  if (!(await rewriteWaiting())) return { ok: true, rewrite: false, note: "Nothing has changed; the course is up to date." };
  await sql`delete from ama_os.cache where key like 'bbcg:%' or key like 'bbclay:%' or key = 'bbcspecnew'`;
  await sql`delete from ama_os.instr_course where source = ${SRC}`;
  await lput("bbcspecver", { v: await specVer() });
  console.log("bbc course: rewrite OK'd, writing again from the start");
  return { ok: true, rewrite: true };
}
export async function bbcReset(k: string) { await sql`delete from ama_os.cache where key = ${"bbcg:" + k}`; return { ok: true }; }
/** From the scheduled refresh: keep writing until both courses are done (stops by itself). */
export async function bbcTick() {
  if (!(await (await import("./costguard.ts")).buildersOn())) return null; // 22 Dec 2026 (bill review): off switch
  // 15 Dec 2026: when the year maps, facts or grading sheets change, the draft courses can be written again from the start.
  // 16 Dec 2026 (Tate, API credit): no longer by itself - a full rewrite (146 long Opus pieces) waits for Mark or Tate to OK it
  // (amaos-dash hub kind "bbcgen", op "rewrite"). Until then the course stays as written and the change is shown in the status.
  const ver = await specVer();
  const was = String(((await sql`select data from ama_os.cache where key = 'bbcspecver'`)[0]?.data as Row | undefined)?.v ?? "");
  if (!was) await lput("bbcspecver", { v: ver });
  else if (was !== ver && !(await sql`select 1 from ama_os.cache where key = 'bbcspecnew' and data->>'v' = ${ver}`).length) {
    await lput("bbcspecnew", { v: ver }); console.log("bbc course: instructions changed; a full rewrite waits for Mark or Tate to OK it");
  }
  // 15 Dec 2026: start the next lessons first (in the background), then design finished ones with the time left
  const got = await batchCollect().catch((e) => { console.log("bbc collect " + String(e).slice(0, 160)); return 0; }); if (got) console.log("bbc course: " + got + " pieces back from the batch service");
  const S = await states(), allDone = bbcItems().every((x) => S[x.key]?.st === "done");
  const busy = Object.values(S).filter((x) => x.st === "batch" || (x.st === "run" && Date.now() - x.at < 9 * 60000)).length;
  const r = allDone || busy >= 80 ? null : await bbcRun(Math.min(40, 80 - busy)); // 15 Dec 2026 (Mark: finish tonight): the batch service takes up to 40 a run
  await bbcLayoutRun(8).catch((e) => console.log("bbc layout " + String(e).slice(0, 120)));
  return r;
}

// ---- Designed pages: the same page data as the BJJ courses (site/bjjpages.js draws them in the club's colours) ----
const LAYOUT_SYSTEM = `You turn one AMA curriculum piece (plain text) into page data for a designer. Keep every word of the text; do not add or drop content. Split it into the pages it already has (look for the footer lines "page N").
Reply with JSON only, this shape:
{"pages":[{"name":"<short page name, e.g. Class plan, Teaching tools, Set-up and safety, Black Belt Talk, Overview, Member Pack>",
 "title":"<page heading>", "sub":"<line under the heading>", "chips":["<small pills like Grading run-up, Mixed ages · 3 tiers, 40 min (45 min version)>"],
 "banner":{"label":"<e.g. BLACK BELT FOCUS>","text":"<the line>"} or null,
 "meta":"<one line: Main skill: ... · Equipment: ...>" or "",
 "items":[ ITEM, ... ],
 "foot":["<left footer>","<right footer>"]}]}
ITEM is one of:
 {"t":"timed","time":"0–4","mins":"4 MIN","title":"...","body":"...","say":"<script without the word Say:>"|"","list":["..."],"tiers":[{"name":"<tier name exactly as in the text>","belts":"...","body":"...","goal":"<without Goal:>"}],"why":"<without Why this game:>"|""}
 {"t":"card","num":<1,2,3 or null>,"title":"...","body":"...","say":"...","list":["..."]}
 {"t":"tiers","title":"...","tiers":[same as above]}
 {"t":"table","title":"...","head":["..."],"rows":[["..."]]}
 {"t":"callout","tone":"yellow|blue|green","title":"...","body":"..."}
 {"t":"checks","title":"...","list":["<tick-box lines>"]}
Use "timed" for every minute-by-minute block of a class plan, "tiers" or the timed block's tiers for the three tier columns, "table" for anything laid out in rows (grading sheet tables, weeks tables, coverage tables), "checks" for tick lists, "callout" for challenges, tips, notes, grading reminders and "Check with Mark before sending" drafts, "card" for everything else. Empty fields may be left out.`;
async function sha(t: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""); }
const lput = (k: string, v: Row) => sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
async function layoutOne(r: Row) {
  const k = "bbclay:" + r.programme + "|" + r.ord, h = await sha(String(r.body));
  try {
    const t = await ai("claude-sonnet-5-5", LAYOUT_SYSTEM, "Programme: " + r.programme + " · " + r.kind + " · " + r.title + "\n\n" + r.body, 24000), m = t.match(/\{[\s\S]*\}/);
    const L = m ? JSON.parse(m[0]) as { pages?: unknown[] } : null; if (!L || !Array.isArray(L.pages) || !L.pages.length) throw new Error("no pages");
    await lput(k, { h, pages: L.pages });
  } catch (e) { await lput(k, { h: "", bh: h, err: String((e as Error).message ?? e).slice(0, 160), at: Date.now() }); } // bh: which text failed
}
export async function bbcLayoutRun(n = 6) {
  // 27 Dec 2026 (CPU limit): this runs every 5 minutes, so the database gives each text's fingerprint (the same one sha() makes) and whether its
  // pages are there; the texts and pages themselves (over 7 MB) stay where they are, except the texts about to be laid out.
  const rows = await sql`select programme, kind, ord, title, left(encode(sha256(convert_to(body, 'UTF8')), 'hex'), 16) as h from ama_os.instr_course where source = ${SRC} order by programme, ord`;
  const L = await sql`select key, (data - 'pages') || jsonb_build_object('pages', jsonb_typeof(data->'pages') is not distinct from 'array') as data from ama_os.cache where key like 'bbclay:%'`, have: Record<string, Row> = {}; for (const x of L) have[String(x.key).slice(7)] = x.data as Row;
  const todo: Row[] = [];
  for (const r of rows) { const d = have[r.programme + "|" + r.ord]; if (d && d.run && Date.now() - Number(d.run) < 9 * 60000) continue;
    if (d && d.h && d.h === r.h) continue; if (d && d.err && Date.now() - Number(d.at) < 10 * 60000) continue;
    if (d && d.err === "too long" && (!d.bh || d.bh === r.h)) continue; // 16 Dec 2026 (Tate, API credit): a piece too long to lay out fails the same way every time (each try paid for up to 24,000 tokens): not tried again until its text changes
    todo.push(r); if (todo.length >= Math.min(8, n)) break; }
  for (const r of [...todo]) { const x = (await sql`select body from ama_os.instr_course where source = ${SRC} and programme = ${String(r.programme)} and ord = ${Number(r.ord)} limit 1`)[0]; if (x) r.body = x.body; else todo.splice(todo.indexOf(r), 1); } // gone since the list was read: nothing to lay out
  for (const r of todo) await lput("bbclay:" + r.programme + "|" + r.ord, { h: "", run: Date.now() });
  await bg(Promise.all(todo.map(layoutOne)));
  return { ok: true, started: todo.length, laidOut: L.filter((x) => (x.data as Row).pages).length, written: rows.length };
}
export async function bbcLayoutOf(programme: string, ord: number) {
  const r = await sql`select data from ama_os.cache where key = ${"bbclay:" + programme + "|" + ord}`; const d = r[0]?.data as Row | undefined;
  return d && d.pages ? d.pages : null;
}
