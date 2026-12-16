// 16 Dec 2026 (Tate): "Clean up" on the hold and cancellation forms. Tidies what a staff member typed (spelling, grammar, punctuation,
// clear sentences) without adding facts. Box "family" is shown to the family when they sign, so it stays in the family's own voice and
// is written plainly and kindly; box "staff" is for staff only. Australian English, no emoji. The staff member sees the result and can
// keep or change it before anything is saved.
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

const s = (v: unknown) => String(v ?? "").trim();
const RULES: Record<string, string> = {
  family: "This text is shown to the family on the form they sign, under 'What you told us'. It records what the parent told AMA staff. Keep it in the parent's own voice (first person if it already is, otherwise neutral), keep every fact, date and name exactly, and do not add anything they did not say. No staff jargon, no internal notes.",
  staff: "This is a staff-only note for AMA managers. Keep every fact, date, name and amount exactly. Short, clear sentences; dot points are fine if there are several separate items. Do not add anything that is not in the text.",
};

export async function tidyText(b: Record<string, unknown>) {
  const text = s(b.text).slice(0, 4000), box = s(b.box) === "family" ? "family" : "staff", form = s(b.form) === "cancel" ? "cancellation" : "hold";
  if (text.length < 3) return { ok: false, error: "Type something first." };
  const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key is set up." };
  const system = "You tidy short notes typed by staff at AMA (Australian Martial Arts), a martial arts school in Sydney, on a membership " + form +
    " form. Fix spelling, grammar and punctuation and make it read clearly. Australian English. No emoji. Do not invent or soften facts. " + RULES[box] +
    " Reply with the tidied text only: no preamble, no quotes, no explanation.";
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(30000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1200, system, messages: [{ role: "user", content: text }] }) });
  const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) return { ok: false, error: "The AI couldn't tidy it just now. " + s(j.error?.message).slice(0, 120) };
  const out = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim().replace(/^["“]|["”]$/g, "");
  return out ? { ok: true, text: out } : { ok: false, error: "The AI didn't answer." };
}
