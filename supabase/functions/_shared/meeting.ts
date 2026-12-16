// 12 Dec 2026 (Mark: "can we incorporate 'start meeting' that records the meeting using AI, does a transcript, notes, action items etc."
// and "i already have summary AI can we integrate that?"). The meeting is recorded in Summary AI (iPhone app, no way in for other
// systems), so its transcript comes in pasted or as its PDF. Claude turns it into notes by section, decisions, actions with owners and
// due dates, and a follow-up email draft. Nothing is saved to the meeting's notes or actions until someone ticks it on the page.
// Audio (optional) is kept 30 days in a private bucket. Search covers every meeting's notes, decisions, actions and transcripts.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, any>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney", BUCKET = "amaos-exec-audio";
const PEOPLE = ["Mark", "Hakan", "Sarah", "Busra", "Phu", "Ridvan", "Laurie", "Tate", "Bianca"];
const okDate = (m: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(m)) ? s(m) : "";

export async function meetingGet(b: Row) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  const r = (await sql`select meeting::text, started_at, started_by, timing, length(transcript) as tlen, left(transcript, 400) as tstart, source, ai, ai_at, audio_path, audio_until from ama_os.exec_meetings where meeting = ${m}`)[0];
  let audio = "";
  if (r && r.audio_path && r.audio_until && new Date(r.audio_until) > new Date()) audio = await signed(r.audio_path, 3600);
  return { ok: true, meeting: m, row: r ?? null, audio };
}

export async function meetingStart(who: { name: string }, b: Row) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  if (b.reset) { await sql`update ama_os.exec_meetings set started_at = null, started_by = '', timing = '[]', updated_by = ${who.name}, updated_at = now() where meeting = ${m}`; return { ok: true, reset: true }; } // 12 Dec 2026: Mark's test run
  await sql`insert into ama_os.exec_meetings (meeting, started_at, started_by, updated_by) values (${m}, now(), ${who.name}, ${who.name})
    on conflict (meeting) do update set started_at = coalesce(ama_os.exec_meetings.started_at, now()), started_by = case when ama_os.exec_meetings.started_by = '' then excluded.started_by else ama_os.exec_meetings.started_by end, updated_at = now()`;
  return { ok: true };
}

export async function meetingTiming(who: { name: string }, b: Row) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  const t = Array.isArray(b.timing) ? (b.timing as Row[]).slice(0, 40).map((x) => ({ k: s(x.k).slice(0, 40), l: s(x.l).slice(0, 80), secs: Math.max(0, Math.round(Number(x.secs) || 0)) })) : [];
  await sql`insert into ama_os.exec_meetings (meeting, timing, updated_by) values (${m}, ${sql.json(t as never)}, ${who.name})
    on conflict (meeting) do update set timing = excluded.timing, updated_by = excluded.updated_by, updated_at = now()`;
  return { ok: true };
}

async function ai(content: unknown[], max = 6000): Promise<string> {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: max, messages: [{ role: "user", content }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "The AI didn't answer.");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim();
}
const jsonIn = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch (_) { return null; } };

function prompt(m: string, sections: Row[], open: Row[]) {
  return `You are taking the notes for AMA (Australian Martial Arts) Monday executive meeting of ${m}. The team: ${PEOPLE.join(", ")} (Ridvan is the Grand Master).
Below is the meeting transcript (from the Summary AI app; speaker labels may be generic like "Speaker 1", work out who is who from context where you can, otherwise leave owner blank).

Write in plain Australian English, short sentences, no emoji, no jargon. Only include what was actually said. Do not invent numbers, names or dates.

The meeting page has these sections (key: title):
${sections.map((x) => "- " + s(x.k) + ": " + s(x.l)).join("\n")}

Open actions carried over from earlier meetings (id: action, owner):
${open.map((a) => "- " + s(a.id) + ": " + s(a.action) + (a.owner ? " (" + s(a.owner) + ")" : "")).join("\n") || "- none"}

Reply with ONLY a JSON object, no other text:
{"summary": "3 to 6 sentences: what the meeting covered and the main outcomes",
 "sections": [{"k": "<section key from the list above>", "text": "the notes for that section, as short bullet lines starting with '- '"}],
 "decisions": ["one line per decision agreed"],
 "actions": [{"action": "what needs doing, starting with a verb", "owner": "first name from the team or empty", "due": "YYYY-MM-DD if a day was said, else empty", "quote": "a few words from the transcript showing where it came from"}],
 "updates": [{"id": "<open action id>", "status": "done|in progress|waiting|dropped", "note": "what was said about it"}],
 "questions": ["anything left unanswered that needs following up"],
 "email": {"subject": "Executive meeting ${m}: notes and actions", "text": "a short follow-up email to the team from Mark: summary, decisions, then actions with owners and due dates. Plain text, use **bold** for headings."}}
Leave out sections nothing was said about.`;
}

export async function meetingAi(who: { name: string }, b: Row, openActions: Row[]) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  const sections = (Array.isArray(b.sections) ? b.sections as Row[] : []).slice(0, 40);
  let text = s(b.text).trim(), source = text ? "paste" : "";
  const pdf = s(b.pdf); // base64, Summary AI's PDF export
  if (!text && !pdf) { const r = (await sql`select transcript, source from ama_os.exec_meetings where meeting = ${m}`)[0]; text = s(r?.transcript); source = s(r?.source); }
  if (!text && !pdf) return { ok: false, error: "Paste the transcript or add Summary AI's PDF first." };
  if (pdf && pdf.length > 30_000_000) return { ok: false, error: "That PDF is too big (over about 20 MB)." };
  const content: unknown[] = [];
  if (pdf) { content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } }); source = "pdf"; }
  else content.push({ type: "text", text: "TRANSCRIPT:\n" + text.slice(0, 400_000) });
  content.push({ type: "text", text: prompt(m, sections, openActions) + (pdf ? "\n\nAlso include \"transcript\": the full transcript text from the PDF, word for word." : "") });
  const out = jsonIn(await ai(content, pdf ? 16000 : 6000));
  if (!out) return { ok: false, error: "The AI's answer couldn't be read. Try again." };
  if (pdf && out.transcript) { text = s(out.transcript); delete out.transcript; }
  const valid = new Set(sections.map((x) => s(x.k)));
  out.sections = (Array.isArray(out.sections) ? out.sections : []).filter((x: Row) => valid.has(s(x.k)));
  out.actions = (Array.isArray(out.actions) ? out.actions : []).map((a: Row) => ({ action: s(a.action).slice(0, 400), owner: PEOPLE.find((p) => p.toLowerCase() === s(a.owner).trim().toLowerCase()) ?? "", due: okDate(a.due), quote: s(a.quote).slice(0, 200) })).filter((a: Row) => a.action);
  await sql`insert into ama_os.exec_meetings (meeting, transcript, source, ai, ai_at, updated_by) values (${m}, ${text}, ${source}, ${sql.json(out as never)}, now(), ${who.name})
    on conflict (meeting) do update set transcript = case when excluded.transcript <> '' then excluded.transcript else ama_os.exec_meetings.transcript end, source = excluded.source, ai = excluded.ai, ai_at = now(), updated_by = excluded.updated_by, updated_at = now()`;
  return { ok: true, ai: out, tlen: text.length };
}

export async function meetingSearch(q: string, tab: (src: string, k: string) => Promise<Row[]>) {
  const words = s(q).toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8); if (!words.length) return { ok: true, hits: [] };
  const has = (t: string) => { const l = t.toLowerCase(); return words.every((w) => l.includes(w)); };
  const snip = (t: string) => { const l = t.toLowerCase(), i = Math.max(0, l.indexOf(words[0]) - 80); return (i ? "…" : "") + t.slice(i, i + 260).replace(/\s+/g, " ") + (t.length > i + 260 ? "…" : ""); };
  const hits: Row[] = [], clean = (v: unknown) => s(v).replace(/^'/, "");
  for (const n of await tab("Exec notes", "_none")) { const t = s(n["Text"]); if (t && has(t)) hits.push({ meeting: clean(n["Meeting"]), kind: /^meeting:decisions/.test(s(n["Section"])) ? "Decision" : "Notes", where: s(n["Section"]), text: snip(t) }); }
  for (const a of await tab("Exec actions", "ID")) { const t = s(a["Action"]) + " " + s(a["Notes"]); if (has(t)) hits.push({ meeting: clean(a["Meeting"]), kind: "Action", where: s(a["Owner"]) + " · " + (s(a["Status"]) || "open"), text: snip(t) }); }
  const tq = words.join(" & ");
  for (const r of await sql`select meeting::text as m, transcript from ama_os.exec_meetings where transcript <> '' and to_tsvector('english', transcript) @@ plainto_tsquery('english', ${s(q)}) order by meeting desc limit 20`.catch(() => [])) {
    const t = s(r.transcript); if (has(t)) hits.push({ meeting: s(r.m), kind: "Transcript", where: "", text: snip(t) }); }
  void tq;
  hits.sort((a, b) => s(b.meeting).localeCompare(s(a.meeting)) || (a.kind === "Decision" ? -1 : 1));
  return { ok: true, hits: hits.slice(0, 80) };
}

export async function decisionsLog(tab: (src: string, k: string) => Promise<Row[]>) {
  const out: Row[] = [];
  for (const n of await tab("Exec notes", "_none")) if (s(n["Section"]) === "meeting:decisions" && s(n["Text"]).trim()) out.push({ meeting: s(n["Meeting"]).replace(/^'/, ""), text: s(n["Text"]), by: s(n["Updated by"]) });
  out.sort((a, b) => s(b.meeting).localeCompare(s(a.meeting)));
  return { ok: true, items: out.slice(0, 60) };
}

// ---------- audio: the browser uploads straight to a private bucket with a one-time link; kept 30 days ----------
async function store(path: string, init: RequestInit) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return await fetch(url + "/storage/v1" + path, { ...init, headers: { apikey: k, Authorization: "Bearer " + k, ...(init.headers ?? {}) } });
}
let bucketOk = false;
async function bucket() { if (bucketOk) return; await store("/bucket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: 500 * 1024 * 1024 }) }).catch(() => null); bucketOk = true; }
async function signed(path: string, secs: number) {
  const r = await store("/object/sign/" + BUCKET + "/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn: secs }) });
  const j = await r.json().catch(() => ({})) as Row; return j.signedURL ? (Deno.env.get("SUPABASE_URL") ?? "") + "/storage/v1" + s(j.signedURL) : "";
}
export async function audioUploadLink(who: { name: string }, b: Row) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  const ext = (s(b.name).match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "m4a").toLowerCase(); if (!["m4a", "mp3", "wav", "aac", "mp4", "webm", "ogg", "caf"].includes(ext)) return { ok: false, error: "That isn't an audio file." };
  await bucket();
  const path = m + "/" + Date.now() + "." + ext;
  const r = await store("/object/upload/sign/" + BUCKET + "/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const j = await r.json().catch(() => ({})) as Row; if (!j.url) return { ok: false, error: "Couldn't get an upload link." };
  await sql`insert into ama_os.exec_meetings (meeting, audio_path, audio_until, updated_by) values (${m}, ${path}, now() + interval '30 days', ${who.name})
    on conflict (meeting) do update set audio_path = excluded.audio_path, audio_until = excluded.audio_until, updated_by = excluded.updated_by, updated_at = now()`;
  return { ok: true, url: (Deno.env.get("SUPABASE_URL") ?? "") + "/storage/v1" + s(j.url), path };
}
export async function audioTidy() { // daily: delete audio past its 30 days
  const old = await sql`select meeting, audio_path from ama_os.exec_meetings where audio_path <> '' and audio_until < now() limit 20`;
  for (const r of old) { const x = await store("/object/" + BUCKET, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefixes: [s(r.audio_path)] }) }).catch(() => null);
    if (x && x.ok) await sql`update ama_os.exec_meetings set audio_path = '', audio_until = null where meeting = ${r.meeting}`; }
  return old.length;
}
export { TZ };

// ---------- 12 Dec 2026 (Mark: "can i have all those suggestions?") ----------
const FIRSTS = ["mark", "hakan", "sarah", "busra", "phu", "ridvan", "laurie"];
export async function meetingExtras(m: string) {
  const r = (await sql`select attendance, brief, brief_at from ama_os.exec_meetings where meeting = ${m}`)[0];
  const revisit = await sql`select id, meeting::text as meeting, text, due::text as due, done_at, done_by, created_by from ama_os.exec_revisit where (done_at is null and due <= ${m}::date) or meeting = ${m}::date order by due, id`;
  return { attendance: r?.attendance ?? {}, brief: r?.brief ?? null, briefAt: r?.brief_at ?? null, revisit };
}
export async function meetingAttend(who: { name: string }, b: Row) {
  const m = okDate(b.meeting); if (!m) return { ok: false, error: "No meeting." };
  const a: Record<string, string> = {}; for (const [k, v] of Object.entries((b.attendance ?? {}) as Row)) if (["here", "apology", "away"].includes(s(v))) a[s(k).slice(0, 40)] = s(v);
  await sql`insert into ama_os.exec_meetings (meeting, attendance, updated_by) values (${m}, ${sql.json(a as never)}, ${who.name})
    on conflict (meeting) do update set attendance = excluded.attendance, updated_by = excluded.updated_by, updated_at = now()`;
  return { ok: true };
}
export async function meetingRevisit(who: { name: string }, b: Row) {
  if (b.op === "add") { const m = okDate(b.meeting), d = okDate(b.due), t = s(b.text).trim().slice(0, 400); if (!m || !d || !t) return { ok: false, error: "Write the decision and choose a date." };
    await sql`insert into ama_os.exec_revisit (meeting, text, due, created_by) values (${m}, ${t}, ${d}, ${who.name})`; return { ok: true }; }
  if (b.op === "done") { await sql`update ama_os.exec_revisit set done_at = now(), done_by = ${who.name} where id = ${Number(b.id) || 0}`; return { ok: true }; }
  if (b.op === "later") { const d = okDate(b.due); if (!d) return { ok: false, error: "Choose a date." }; await sql`update ama_os.exec_revisit set due = ${d} where id = ${Number(b.id) || 0}`; return { ok: true }; }
  return { ok: false, error: "Unknown." };
}
/** An action's owner gets it on their AMA OS to-do list too (only if they already have one, so their hub list still comes across). */
export async function meetingTodo(owner: string, text: string) {
  const f = s(owner).trim().toLowerCase().split(/\s+/)[0]; if (!f || f === "everyone") return { ok: true, added: false };
  const st = await sql`select name from ama_os.staff where lower(split_part(name, ' ', 1)) = ${f} and coalesce(active, true) limit 2`.catch(() => [] as Row[]);
  if (st.length !== 1) return { ok: true, added: false };
  const k = "todo_" + s(st[0].name).toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40);
  return await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${k}))`;
    const have = await tx`select data from ama_os.cache where key = ${k}`; if (!have.length) return { ok: true, added: false };
    const list = (((have[0].data as Row).items ?? []) as Row[]); list.push({ id: crypto.randomUUID().slice(0, 8), text: ("Exec meeting: " + s(text)).slice(0, 200), at: Date.now(), done: 0 });
    await tx`update ama_os.cache set data = ${tx.json({ items: list.slice(-60) } as never)}, at = now() where key = ${k}`; return { ok: true, added: true };
  });
}

/** Week on week: the last 7 days against the 7 before and the 4-week average (from AMA OS's management numbers). */
export function weekOnWeek(trend: Row[]) {
  if (!Array.isArray(trend) || trend.length < 5) return [];
  const L = trend.length, cur = trend[L - 1], prev = trend[L - 2], last4 = trend.slice(L - 5, L - 1);
  const M: [string, string, boolean][] = [["enquiries", "Enquiries", true], ["booked", "Trials booked", true], ["attended", "Trials attended", true], ["enrolled", "New students", true], ["cancelled", "Stops", false], ["net", "Net students", true], ["newWeekly", "New $ a week", true], ["lostWeekly", "Lost $ a week", false]];
  return M.map(([k, l, up]) => { const v = Number(cur[k]) || 0, p = Number(prev[k]) || 0, a = Math.round(10 * last4.reduce((x, r) => x + (Number(r[k]) || 0), 0) / 4) / 10;
    const flag = a >= 3 && (v >= a * 1.5 || v <= a * 0.5) ? (v > a === up ? "good" : "watch") : ""; return { k, label: l, now: v, prev: p, avg4: a, flag, up, week: s(cur.label), series: trend.slice(-8).map((r) => Number(r[k]) || 0) }; });
}

export async function meetingBrief(who: { name: string }, m: string, g: Row, wow: Row[], fresh: boolean) {
  if (!fresh) { const r = (await sql`select brief, brief_at from ama_os.exec_meetings where meeting = ${m}`)[0]; if (r?.brief) return { ok: true, brief: r.brief, at: r.brief_at, saved: true }; }
  const notes = ((g.notes ?? []) as Row[]).filter((n) => s(n.text).trim() && !/^items:/.test(s(n.section))).map((n) => "[" + s(n.section) + "] " + s(n.text).slice(0, 2500)).join("\n");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const acts = ((g.actions ?? []) as Row[]).filter((a) => !["done", "dropped"].includes(s(a.status))).map((a) => "- " + s(a.action) + " (" + (s(a.owner) || "no owner") + (a.due ? ", due " + s(a.due) + (s(a.due) < today ? " OVERDUE" : "") : "") + ", from " + s(a.meeting) + ", " + s(a.status) + ")").join("\n");
  const rv = (await meetingExtras(m)).revisit.filter((x) => !x.done_at).map((x) => "- " + s(x.text) + " (decided " + s(x.meeting) + ")").join("\n");
  const nums = wow.map((w) => `${w.label}: ${w.now} (week before ${w.prev}, 4-week average ${w.avg4})${w.flag ? " FLAG " + w.flag : ""}`).join("\n");
  const prompt = `You are preparing the one-page brief for AMA (Australian Martial Arts) Monday executive meeting of ${m}, for Mark (owner). Plain Australian English, short, no emoji, no jargon, no padding. Only use what is below; never invent numbers or facts.

UPDATES WRITTEN BY THE TEAM (section keys: person:<name>, meeting:decisions, etc.):
${notes || "(none written yet)"}

OPEN ACTIONS:
${acts || "(none)"}

DECISIONS DUE TO BE REVISITED:
${rv || "(none)"}

NUMBERS, LAST 7 DAYS:
${nums || "(not available)"}

Reply with ONLY a JSON object:
{"headline": "one sentence: the week in a line",
 "discuss": ["the 3 to 6 things most worth the meeting's time, each one line, most important first"],
 "decide": ["decisions the meeting needs to make, each one line"],
 "risks": ["anything at risk or slipping: overdue actions, numbers going the wrong way, gaps in updates"],
 "numbers": ["2 to 4 one-line observations on the numbers worth saying out loud"],
 "missing": ["whose update is missing, if any (names)"]}`;
  const out = jsonIn(await ai([{ type: "text", text: prompt }], 3000));
  if (!out) return { ok: false, error: "The AI's answer couldn't be read. Try again." };
  out.wow = wow;
  await sql`insert into ama_os.exec_meetings (meeting, brief, brief_at, updated_by) values (${m}, ${sql.json(out as never)}, now(), ${who.name})
    on conflict (meeting) do update set brief = excluded.brief, brief_at = now(), updated_by = excluded.updated_by, updated_at = now()`;
  return { ok: true, brief: out, at: new Date().toISOString() };
}

/** Monday morning: a push to anyone in the meeting whose update isn't written yet. Off until Mark OKs the wording (records what it would send). */
export const REMIND = { title: "Executive meeting at 12pm", body: "Your update for today's executive meeting isn't in yet. Please add it in AMA OS before 11:30 so everyone can read it first." }; // 12 Dec 2026: sent once AMA OS owns exec_remind (Automations)
export async function meetingRemindTick(notesFor: (m: string) => Promise<Row[]>) {
  const now = new Date(), p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", hour: "numeric", hour12: false }).formatToParts(now).map((x) => [x.type, x.value]));
  if (p.weekday !== "Mon" || Number(p.hour) % 24 !== 9) return null;
  const m = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now), k = "meetremind_" + m;
  if ((await sql`select 1 from ama_os.cache where key = ${k}`).length) return null;
  const notes = await notesFor(m), have = new Set(notes.filter((n) => s(n.text).trim()).map((n) => s(n.section)));
  const to = FIRSTS.filter((f) => !have.has("person:" + f));
  let res: unknown = { off: true };
  const { canSend } = await import("./amaos.ts"), on = await canSend("exec_remind");
  if (on && to.length) { const P = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts");
    res = await P.notify(to, { title: REMIND.title, body: REMIND.body, url: "/#/exec", tag: "exec-remind" }).catch(() => ({ sent: [] as string[] }));
    const got = new Set((((res as { sent?: string[] }).sent) ?? []).map((x) => x.toLowerCase()));
    for (const f of to) if (!got.has(f)) { const mob = await staffMobile(f); if (mob) await sendSms(mob, REMIND.body + " https://ama-os.train-ama.com/#/exec").catch(() => ""); } }
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ to, on, res } as never)}, now()) on conflict (key) do nothing`;
  return to;
}
