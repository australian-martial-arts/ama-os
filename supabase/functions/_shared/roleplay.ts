// AI role-play call practice (14 Dec 2026, Mark's feature list: "AI role-play calls"). A staff member practises a real AMA call with
// Claude playing the parent (a new enquiry, the booking call, the trial confirmation, a price objection, a hold, a cancellation, a failed
// payment, a win-back, an absent student). At the end Claude scores the call against the AMA Playbook's checklist for that call, with what
// went well, what to change and the line to use next time. Practice only: nothing is sent to anyone. Preview: Mark and Tate first.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { PB } from "./pbdata.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const pb = (id: string) => Object.values(PB).flat().find((x) => x.id === id);
export const RP_USERS = ["mark", "tate"];
export const SCEN: { id: string; t: string; pb: string; you: string; parent: string; opener: string }[] = [
  { id: "enquiry", t: "New enquiry: speed to lead", pb: "speed", you: "You are calling a parent who filled in the website form 3 minutes ago.", parent: "Sarah, mum of Leo (6). Filled in the form on her phone at work. A bit rushed, interested but hasn't decided; asks what age groups you have and whether he needs any experience.", opener: "Hello, Sarah speaking?" },
  { id: "booking", t: "The trial booking call", pb: "trialcall", you: "The parent is happy to book. Find the right class and book the trial.", parent: "Daniel, dad of twins Mia and Noah (8). Works shifts, wants a weekday after 4:30. Wonders if the twins can be in the same class and what to wear.", opener: "Yeah hi, it's Daniel. You rang about the martial arts?" },
  { id: "confirm", t: "24-hour trial confirmation", pb: "confirm", you: "Call the day before the trial to confirm and set it up.", parent: "Priya, mum of Arjun (5). Arjun is shy and might get nervous. She forgot the exact time and isn't sure where to park.", opener: "Hello?" },
  { id: "price", t: "Objection: it's too expensive", pb: "objections", you: "After the trial, the parent says the price is too much.", parent: "Michelle, mum of Ava (9). Ava loved the trial. Michelle is comparing with a cheaper club down the road and says it's a lot per week. She is open if she sees the value.", opener: "Look, she really enjoyed it, but honestly it's a lot more than we were expecting." },
  { id: "think", t: "Objection: we'll think about it", pb: "objections", you: "Follow-up call two days after the trial.", parent: "Tom, dad of Zac (7). Zac enjoyed it. Tom says they'll think about it; the real reason is that Saturday sport clashes and he isn't sure about the commitment.", opener: "Oh hi. Yeah, we're still thinking about it, to be honest." },
  { id: "hold", t: "A family wants to put it on hold", pb: "hold", you: "A parent rings to put their child's membership on hold.", parent: "Jess, mum of Ruby (10). Says Ruby is busy with school. The real reason: Ruby got upset after struggling in the last two classes. Jess would stay if Ruby felt supported.", opener: "Hi, I need to put Ruby's membership on hold for a while please." },
  { id: "cancel", t: "A family wants to cancel", pb: "cancel", you: "A parent rings to cancel.", parent: "Mark (not the owner), dad of Ethan (11). Says money is tight. Ethan wants to keep going. Mark is firm at first but would listen to an option that fits the budget.", opener: "Yeah, I'm ringing to cancel Ethan's membership." },
  { id: "failpay", t: "A failed payment", pb: "failpay", you: "Call about a payment that didn't go through.", parent: "Lisa, mum of Chloe (6). Card expired. A bit embarrassed and defensive at first. Happy to sort it once she knows how.", opener: "Hello, Lisa here." },
  { id: "winback", t: "Win-back: a family who left", pb: "winback", you: "Call a family who stopped 4 months ago.", parent: "Nathan, dad of Liam (12). They stopped because of football season. Season is over. Liam misses his friends at AMA but is worried he's fallen behind.", opener: "Hi, who's this?" },
  { id: "absent", t: "Absent student", pb: "absent", you: "The student has missed two weeks. Call the parent.", parent: "Amira, mum of Yusuf (8). He's been sick and then lost his routine. She feels a bit guilty. Would come back with a nudge and a clear class to come to.", opener: "Oh hello, yes?" },
];
const MODEL = "claude-sonnet-5-5";
async function claude(system: string, messages: { role: string; content: string }[], max = 600) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(90000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: max, system, messages }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "AI " + r.status);
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim();
}
type Sess = { id: string; scen: string; who: string; level: string; turns: { r: "staff" | "parent"; t: string }[]; at: number; score?: Row };
const ck = (id: string) => "rp_" + id;
async function load(id: string, who: string) { const r = await sql`select data from ama_os.cache where key = ${ck(id)}`; const x = r[0]?.data as Sess | undefined; return x && x.who === who ? x : null; }
const save = (x: Sess) => sql`insert into ama_os.cache (key, data, at) values (${ck(x.id)}, ${sql.json(x as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
function parentSystem(sc: typeof SCEN[number], level: string) {
  return `You are role-playing a parent on a phone call with a staff member at AMA (Australian Martial Arts Academy, a martial arts school in Sydney for kids and adults). This is training practice for the staff member.
Who you are: ${sc.parent}
Difficulty: ${level === "hard" ? "hard: push back more, be busier and harder to pin down, only give in to a genuinely good answer" : level === "easy" ? "easy: friendly and quick to agree when the staff member does the basics" : "normal: realistic; respond well to good questions and empathy, push back on pressure or vague answers"}.
Rules: stay in character as the parent the whole time. Reply only with what the parent says out loud, 1 to 3 short sentences, natural spoken Australian English, no stage directions, no emoji. Never coach the staff member or mention training. Don't reveal your real reason unless they ask good questions. If they book or agree a clear next step that suits you, agree and wrap up politely. Don't invent AMA prices or policies; if asked something only AMA would know, ask them.`;
}
export async function rpScenarios() { return { ok: true, list: SCEN.map((x) => ({ id: x.id, t: x.t, you: x.you })) }; }
export async function rpStart(me: { first: string }, b: Row) {
  const sc = SCEN.find((x) => x.id === s(b.scen)); if (!sc) return { ok: false, error: "Pick a call." };
  const x: Sess = { id: crypto.randomUUID().slice(0, 12), scen: sc.id, who: me.first, level: ["easy", "hard"].includes(s(b.level)) ? s(b.level) : "normal", turns: [{ r: "parent", t: sc.opener }], at: Date.now() };
  await save(x); return { ok: true, id: x.id, you: sc.you, t: sc.t, parent: sc.opener };
}
export async function rpSay(me: { first: string }, b: Row) {
  const x = await load(s(b.id), me.first); if (!x) return { ok: false, error: "That practice call has ended. Start a new one." };
  const text = s(b.text).trim().slice(0, 800); if (!text) return { ok: false, error: "Say something first." };
  if (x.turns.length > 60) return { ok: false, error: "That's a long call. Finish it to get your score." };
  x.turns.push({ r: "staff", t: text });
  const sc = SCEN.find((y) => y.id === x.scen)!;
  // the call is framed from the parent's side: the staff member's lines are the "user", the parent's are the "assistant"
  const msgs = [{ role: "user", content: "(The phone rings and you answer.)" }, ...x.turns.map((t) => ({ role: t.r === "parent" ? "assistant" : "user", content: t.t }))];
  const reply = (await claude(parentSystem(sc, x.level), msgs, 300)).replace(/\p{Extended_Pictographic}/gu, "").replace(/^\(.*?\)\s*/, "");
  x.turns.push({ r: "parent", t: reply }); await save(x);
  return { ok: true, parent: reply };
}
export async function rpEnd(me: { first: string; name: string }, b: Row) {
  const x = await load(s(b.id), me.first); if (!x) return { ok: false, error: "That practice call has ended." };
  if (x.score) return { ok: true, score: x.score };
  const sc = SCEN.find((y) => y.id === x.scen)!, e = pb(sc.pb);
  if (x.turns.filter((t) => t.r === "staff").length < 2) return { ok: false, error: "Have a bit more of the call first." };
  const sys = `You are AMA's call coach. Score a staff member's practice phone call against the AMA Playbook entry for this call. Be specific, kind and direct, in plain Australian English, no emoji. Quote their actual words when you praise or correct. Output ONLY JSON: {"score": 0-100, "summary": one sentence, "checks": [{"item": checklist item from the Playbook, "done": true|false, "note": short}], "well": [2-3 short points], "change": [2-3 short points], "line": "one better line they could say next time, in AMA's words"}`;
  const user = `PLAYBOOK ENTRY: ${JSON.stringify(e)}\nSCENARIO: ${sc.t}. ${sc.you} The parent: ${sc.parent}\nDIFFICULTY: ${x.level}\n\nTHE CALL:\n${x.turns.map((t) => (t.r === "staff" ? "STAFF: " : "PARENT: ") + t.t).join("\n")}`;
  const txt = await claude(sys, [{ role: "user", content: user }], 1500), a = txt.indexOf("{"), z = txt.lastIndexOf("}");
  let sco: Row; try { sco = JSON.parse(txt.slice(a, z + 1)); } catch (_) { return { ok: false, error: "The coach couldn't score that one. Try Finish again." }; }
  sco.score = Math.max(0, Math.min(100, Math.round(Number(sco.score) || 0))); x.score = sco; await save(x);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"call practice"}, ${sql.json({ scen: x.scen, level: x.level, score: sco.score, turns: x.turns.length } as never)})`.catch(() => {});
  return { ok: true, score: sco };
}
/** The person's practice history (from the audit log): scenario, score, when. */
export async function rpHistory(me: { name: string }) {
  const r = await sql`select at, detail from ama_os.audit where actor = ${me.name} and action = 'call practice' order by at desc limit 30`.catch(() => []);
  return { ok: true, list: r.map((x) => ({ at: x.at, ...(x.detail as Row) })) };
}
