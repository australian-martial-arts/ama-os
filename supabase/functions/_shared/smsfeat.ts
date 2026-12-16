// 10 Dec 2026 (Mark): Settings > SMS features. Every text AMA sends, by system: the full message, Mark's edits, the on/off he wants
// at go-live, AI rewrites and AI recommendations for texts AMA doesn't send yet. Nothing here sends a message: the whole set goes live
// together later (each text then moves from the hub to AMA OS and is switched off in the hub at the same moment).
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const SMS_EDIT = ["mark", "tate"]; // who can change wording and switches (Mark's OK is the approval)

const RULES = `AMA (Australian Martial Arts Academy) text message rules:
- Warm, clear, professional AMA voice for families; plain and practical for staff. Australian spelling.
- NO emoji (they make texts cost much more). Plain characters only.
- Aim for one SMS (160 characters); never more than two (306). Shorter is better.
- Keep every placeholder in square brackets exactly as written, e.g. [first], [child], [school], [link]. Don't invent new facts, prices, dates or offers.
- One clear next step (reply, book, sign). Sign off "AMA [school]" or "AMA" where it fits.
- Never offer discounts (AMA fees are never discounted). Never mention holds in retention or win-back messages.
- Grading messages never tell families how many more classes a student needs.
- AMA branding only (no other company names). Don't describe the program as "just taekwondo".`;

async function claude(prompt: string): Promise<string> {
  const k = await secretKey("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "AI didn't answer.");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n"); // the answer is in the text blocks
}
const jsonOf = (t: string) => { const m = t.match(/\{[\s\S]*\}|\[[\s\S]*\]/); return m ? JSON.parse(m[0]) : null; };

export async function smsFeatures(me: { name: string; first: string }, b: Row) {
  const op = s(b.op), canEdit = SMS_EDIT.includes(me.first);
  if (op === "list" || !op) {
    const list = await sql`select key, system, audience, name, trigger, hub_text, text, status, want_on, note, ai, custom, ord, edited_by, edited_at from ama_os.sms_features order by ord, key`;
    const live = (await sql`select live_at, live_by from ama_os.sms_live where id = 1`)[0] ?? {};
    return { ok: true, list, live, canEdit };
  }
  if (!canEdit) return { ok: false, error: "Only Mark can change SMS features." };
  const key = s(b.key), cur = key ? (await sql`select * from ama_os.sms_features where key = ${key}`)[0] : null;
  if (op !== "recommend" && op !== "addrec" && op !== "add" && !cur) return { ok: false, error: "That text wasn't found." };
  if (op === "save") {
    const t = s(b.text).trim(); if (!t) return { ok: false, error: "The message can't be empty." };
    await sql`update ama_os.sms_features set text = ${t === s(cur!.hub_text) ? null : t}, edited_by = ${me.name}, edited_at = now(), updated_at = now() where key = ${key}`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', '', 'sms wording', ${sql.json({ key } as never)})`.catch(() => {});
    return { ok: true };
  }
  if (op === "reset") { await sql`update ama_os.sms_features set text = null, edited_by = ${me.name}, edited_at = now(), updated_at = now() where key = ${key}`; return { ok: true }; }
  if (op === "toggle") { await sql`update ama_os.sms_features set want_on = ${!!b.on}, updated_at = now() where key = ${key}`; return { ok: true }; }
  if (op === "ai") {
    const c = cur!, base = s(b.text) || s(c.text) || s(c.hub_text);
    const out = await claude(`${RULES}\n\nThis text goes to ${c.audience === "staff" ? "AMA staff" : "AMA families"}.\nPart of AMA: ${c.system}. Message: ${c.name}. When it's sent: ${c.trigger}.\n\nCurrent wording:\n"""${base}"""\n\n` +
      `Write the best version of this text, following every rule. Keep its purpose. Then give two short alternatives with a different tone (one warmer, one shorter).\n` +
      `Reply with JSON only: {"text": "...", "why": "one or two sentences on what you changed and why", "alts": ["...", "..."]}`);
    const j = jsonOf(out); if (!j || !j.text) return { ok: false, error: "The AI answer couldn't be read. Try again." };
    const ai = { text: s(j.text), why: s(j.why), alts: (Array.isArray(j.alts) ? j.alts : []).map(s).slice(0, 2), at: new Date().toISOString() };
    await sql`update ama_os.sms_features set ai = ${sql.json(ai as never)}, updated_at = now() where key = ${key}`;
    return { ok: true, ai };
  }
  if (op === "recommend") {
    const have = await sql`select system, audience, name, trigger from ama_os.sms_features order by ord`;
    const out = await claude(`${RULES}\n\nAMA runs martial arts classes for kids (Little Dragons 3-5, Dragons 6-8, Ninjas 9-12), teens and adults at five Sydney schools, ` +
      `with free trials, memberships (rollover), holds, cancellations with 30 days' notice, gradings (sent by a separate system), birthday parties, holiday camps, ` +
      `Parents' Night Out, private lessons, referrals ($50 gift card for the referrer) and a Black Belt Club. Families check in to class; staff work shifts rostered in Deputy.\n\n` +
      `Texts AMA already sends:\n${have.map((h) => `- [${h.system}] ${h.name} (${h.audience}; ${h.trigger})`).join("\n")}\n\n` +
      `Recommend up to 8 NEW texts AMA doesn't send yet that would most help it keep families, fill classes or run the team, without sending families too many texts. ` +
      `Prefer gaps in the family journey. For each give the system (use an existing one where it fits), who it goes to, when it's sent, the wording, and why it's worth it.\n` +
      `Reply with JSON only: [{"system": "...", "audience": "families" or "staff", "name": "...", "trigger": "...", "text": "...", "why": "..."}]`);
    const j = jsonOf(out); if (!Array.isArray(j)) return { ok: false, error: "The AI answer couldn't be read. Try again." };
    const recs = j.slice(0, 8).map((r: Row) => ({ system: s(r.system), audience: s(r.audience) === "staff" ? "staff" : "families", name: s(r.name), trigger: s(r.trigger), text: s(r.text), why: s(r.why) }));
    await sql`insert into ama_os.cache (key, data, at) values ('sms_recommend', ${sql.json({ recs, at: new Date().toISOString() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { ok: true, recs };
  }
  if (op === "addrec") {
    const r = (b.rec ?? {}) as Row; if (!s(r.name) || !s(r.text)) return { ok: false, error: "Nothing to add." };
    const k = "rec_" + Date.now().toString(36);
    await sql`insert into ama_os.sms_features (key, system, audience, name, trigger, hub_text, status, want_on, note, custom, ord, edited_by, edited_at)
      values (${k}, ${s(r.system) || "Other"}, ${s(r.audience) === "staff" ? "staff" : "families"}, ${s(r.name)}, ${s(r.trigger)}, ${s(r.text)}, 'new', false, ${"Recommended: " + s(r.why).slice(0, 300)}, true, 900, ${me.name}, now())`;
    return { ok: true, key: k };
  }
  if (op === "add") { // 10 Dec 2026 (Mark): add a text of his own, in any section (or a new one)
    const sys = s(b.system).trim().slice(0, 60), name = s(b.name).trim().slice(0, 120), text = s(b.text).trim();
    if (!sys || !name || !text) return { ok: false, error: "Add a section, a name and the message." };
    const k = "own_" + Date.now().toString(36), o = (await sql`select coalesce(max(ord), 0) + 1 as o from ama_os.sms_features where system = ${sys}`)[0]?.o ?? 999;
    await sql`insert into ama_os.sms_features (key, system, audience, name, trigger, hub_text, status, want_on, note, custom, ord, edited_by, edited_at)
      values (${k}, ${sys}, ${s(b.audience) === "staff" ? "staff" : "families"}, ${name}, ${s(b.trigger).trim().slice(0, 200)}, ${text}, 'new', false, 'Added by ' || ${me.name}, true, ${Number(o)}, ${me.name}, now())`;
    return { ok: true, key: k };
  }
  if (op === "meta") { // rename a text, change when it's sent, who it goes to, or move it to another section
    const f: Row = {}; if (s(b.system).trim()) f.system = s(b.system).trim().slice(0, 60); if (s(b.name).trim()) f.name = s(b.name).trim().slice(0, 120);
    if (b.trigger !== undefined) f.trigger = s(b.trigger).trim().slice(0, 200); if (b.audience) f.audience = s(b.audience) === "staff" ? "staff" : "families";
    await sql`update ama_os.sms_features set ${sql(f)}, updated_at = now() where key = ${key}`; return { ok: true };
  }
  if (op === "remove") { if (!cur!.custom) return { ok: false, error: "Only texts you added can be removed (switch the others off instead)." }; await sql`delete from ama_os.sms_features where key = ${key} and custom`; return { ok: true }; }
  return { ok: false, error: "Unknown request." };
}
export async function smsRecommendLast() { const r = await sql`select data from ama_os.cache where key = 'sms_recommend'`; return (r[0]?.data ?? null) as Row | null; }
