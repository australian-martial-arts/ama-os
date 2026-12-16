// 14 Dec 2026 (Mark's list): two My Day helpers. Preview on Mark's and Tate's logins first.
// 1. Opening and wrap-up checklists: the AMA Playbook's "Opening the school" and "Closing the school" steps as tick lists in My Day,
//    kept per person, per school, per day (so a manager can see a school was opened and closed properly).
// 2. Ask AMA OS: a help assistant. Claude answers "how do I…" questions from the AMA Playbook and the team help guide, in AMA's words,
//    and offers a button to the AMA OS screen that does it.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { PB } from "./pbdata.ts";
import { HELP_DOCS } from "./helpdocs.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const DT_USERS = ["mark", "tate"], DT_ALL = true; // 15 Dec 2026 (Mark): open to everyone with My Day
const syd = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
const SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
const pbe = (id: string) => Object.values(PB).flat().find((x) => x.id === id);
export function lists() {
  return ["open", "close"].map((id) => { const e = pbe(id); return { id, t: id === "open" ? "Opening checklist" : "Wrap-up checklist", when: s(e?.when), items: [...(e?.steps ?? [])] }; });
}
const ck = (first: string, d: string) => "daychk_" + first + "_" + d;
export async function chkGet(first: string, b: Row) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? s(b.date) : syd(), r = await sql`select data from ama_os.cache where key = ${ck(first, d)}`;
  return { ok: true, date: d, schools: SCHOOLS, lists: lists(), ticks: (r[0]?.data ?? {}) as Row };
}
export async function chkTick(me: { first: string; name: string }, b: Row) {
  const d = syd(), list = s(b.list), school = SCHOOLS.includes(s(b.school)) ? s(b.school) : "", i = Math.floor(Number(b.i));
  const L = lists().find((x) => x.id === list); if (!L || !school || !(i >= 0 && i < L.items.length)) return { ok: false, error: "Bad tick." };
  const k = ck(me.first, d), r = await sql`select data from ama_os.cache where key = ${k}`, T = (r[0]?.data ?? {}) as Record<string, Record<string, number>>;
  const slot = (T[school + "|" + list] ??= {}); if (b.on) slot[String(i)] = Date.now(); else delete slot[String(i)];
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(T as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  if (Object.keys(slot).length === L.items.length) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${list === "open" ? "school opened (checklist)" : "school closed (checklist)"}, ${sql.json({ school, date: d } as never)})`.catch(() => {});
  return { ok: true, ticks: T };
}

// ---- Ask AMA OS
const strip = (h: string) => h.replace(/<li>/g, "\n- ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
type Doc = { src: string; t: string; body: string };
let DOCS: Doc[] | null = null;
function docs(): Doc[] {
  if (DOCS) return DOCS;
  DOCS = [
    ...Object.entries(PB).flatMap(([sec, a]) => a.map((x) => ({ src: "Playbook: " + sec, t: x.t, body: `Who: ${x.who}\nWhen: ${x.when}\nWhy: ${x.why}\nSteps:\n- ${x.steps.join("\n- ")}${x.script ? "\nScript: " + x.script : ""}${x.check ? "\nCheck: " + x.check.join("; ") : ""}` }))),
    ...HELP_DOCS.map((x) => ({ src: "Team help guide: " + s(x.h2), t: s(x.t), body: strip(s(x.html)) })),
  ];
  return DOCS;
}
const STOP = new Set("a an the and or to of in on for is it do i how what when where who can my we our you with at be this that if from".split(" "));
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, ""));
function top(q: string, n: number) {
  const Q = new Set(words(q)); if (!Q.size) return [];
  return docs().map((d) => { const T = words(d.t), B = words(d.body); let sc = 0; for (const w of T) if (Q.has(w)) sc += 3; for (const w of B) if (Q.has(w)) sc += 1; return { d, sc: sc / Math.sqrt(10 + B.length / 20) }; })
    .filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, n).map((x) => x.d);
}
export async function ask(me: { first: string; role: string }, b: Row) {
  const q = s(b.q).trim().slice(0, 600); if (q.length < 3) return { ok: false, error: "Ask a question first." };
  const screens = ((b.screens ?? []) as Row[]).slice(0, 160).map((x) => ({ id: s(x.id).slice(0, 30), l: s(x.l).slice(0, 50) })).filter((x) => x.id && x.l);
  const hist = ((b.hist ?? []) as Row[]).slice(-6).map((x) => ({ role: s(x.r) === "me" ? "user" : "assistant", content: s(x.t).slice(0, 1500) }));
  const found = top(q + " " + hist.filter((h) => h.role === "user").map((h) => h.content).join(" "), 10);
  const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key set up." };
  const system = `You are "Ask AMA OS", the help assistant inside AMA OS, the staff system of AMA (Australian Martial Arts Academy, Sydney). Answer staff questions about how AMA works and how to do things, using ONLY the reference notes given (the AMA Playbook and the team help guide). Plain, warm Australian English, short: 2 to 6 sentences or a few steps. No emoji. If the notes don't cover it, say so plainly and suggest asking their manager or Mark; never invent policies, prices or steps. The help guide was written for the old hub; where it names a hub screen, point to the matching AMA OS screen from the screen list if there is one. The person is ${me.first} (${me.role || "staff"}).
Output ONLY JSON: {"answer": text (use \\n for line breaks, "- " for steps), "go": [up to 2 screen ids from the list that do this], "from": [titles of the notes you used]}
AMA OS SCREENS: ${JSON.stringify(screens)}`;
  const user = `REFERENCE NOTES:\n${found.map((d) => `### ${d.t} (${d.src})\n${d.body.slice(0, 2500)}`).join("\n\n") || "(nothing matched)"}\n\nQUESTION: ${q}`;
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(60000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 900, system, messages: [...hist, { role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) return { ok: false, error: "Not available just now (" + s(j.error?.message).slice(0, 80) + ")." };
  const txt = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("").trim(), a = txt.indexOf("{"), z = txt.lastIndexOf("}");
  let o: Row = {}; try { o = JSON.parse(txt.slice(a, z + 1)); } catch (_) { o = { answer: txt }; }
  const ids = new Set(screens.map((x) => x.id));
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.first}, ${""}, ${"staff"}, ${"ask ama os"}, ${sql.json({ q: q.slice(0, 200), from: o.from ?? [] } as never)})`.catch(() => {});
  return { ok: true, answer: s(o.answer).replace(/\p{Extended_Pictographic}/gu, "").slice(0, 3000), go: ((o.go ?? []) as string[]).filter((x) => ids.has(x)).slice(0, 2), from: ((o.from ?? []) as string[]).slice(0, 4) };
}
