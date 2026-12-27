// 21 Dec 2026 (Tate): Kate learns from what she couldn't answer. From the weekly report, Tate or Mark types an answer once; Mark approves it (one he adds
// himself counts as approved); from then on Kate gets it with "Find classes" (answers_say). Kept in ama_os.settings 'voice_answers'. Removing keeps the record.
import { sql } from "./amaos.ts";
import { type Skip, skipEdit } from "./gapskip.ts";
type Row = Record<string, unknown>;
export type Answer = { id: string; q: string; a: string; by: string; at: string; ok_by?: string; ok_at?: string; off?: string };
const s = (v: unknown) => String(v ?? "").trim(), now = () => new Date().toISOString();
async function all(): Promise<Answer[]> { const r = await sql`select value from ama_os.settings where key = 'voice_answers'`; try { const v = JSON.parse(s(r[0]?.value) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
/** For Kate: approved answers only. */
export async function answersFor(): Promise<{ answers_say: string }> {
  try { const on = (await all()).filter((x) => x.ok_at && !x.off);
    return { answers_say: on.length ? "Answers AMA has added, word for word (use one only if it fits what they asked): " + on.map((x) => "Q: " + x.q + " A: " + x.a).join(" | ") : "" };
  } catch (e) { console.log("answers: " + e); return { answers_say: "" }; }
}
export async function answersEdit(me: { first: string; name: string }, b: Row) {
  const isMark = me.first === "mark";
  if (["add", "ok", "off"].includes(s(b.op))) {
    const q = s(b.q).replace(/\s+/g, " ").slice(0, 200), a = s(b.a).replace(/\s+/g, " ").slice(0, 600);
    if (b.op === "add" && (!q || a.length < 3)) return { ok: false, error: "Type the answer first." };
    if (b.op === "ok" && !isMark) return { ok: false, error: "Only Mark can approve an answer." };
    const done = await sql.begin(async (tx) => { // one change at a time
      await tx`insert into ama_os.settings (key, value, set_by) values ('voice_answers', '[]', ${me.name}) on conflict (key) do nothing`;
      const list = JSON.parse(s((await tx`select value from ama_os.settings where key = 'voice_answers' for update`)[0]?.value) || "[]") as Answer[];
      if (b.op === "add") { const old = list.find((x) => !x.off && x.q.toLowerCase() === q.toLowerCase()); if (old) old.off = now() + " replaced by " + me.name;
        list.push({ id: crypto.randomUUID().slice(0, 8), q, a, by: me.name, at: now(), ...(isMark ? { ok_by: me.name, ok_at: now() } : {}) }); }
      else { const x = list.find((y) => y.id === s(b.id) && !y.off); if (!x) return false; if (b.op === "ok") { x.ok_by = me.name; x.ok_at = now(); } else x.off = now() + " " + me.name; }
      await tx`update ama_os.settings set value = ${JSON.stringify(list)}, set_by = ${me.name}, set_at = now() where key = 'voice_answers'`; return true; });
    if (!done) return { ok: false, error: "That answer is no longer on the list." };
  }
  return { ok: true, mark: isMark, answers: (await all()).filter((x) => !x.off).sort((x, y) => (x.ok_at ? 1 : 0) - (y.ok_at ? 1 : 0) || y.at.localeCompare(x.at)) };
}
/** 27 Dec 2026 (Tate): questions that don't need an answer (gapskip.ts). */
export async function skips(): Promise<Skip[]> { try { const v = JSON.parse(s((await sql`select value from ama_os.settings where key = 'voice_gaps_skip'`)[0]?.value) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { console.log("gap skips: " + e); return []; } }
export async function skipSave(me: { name: string }, b: Row) {
  const done = await sql.begin(async (tx) => { // one change at a time
    await tx`insert into ama_os.settings (key, value, set_by) values ('voice_gaps_skip', '[]', ${me.name}) on conflict (key) do nothing`;
    const list = skipEdit(JSON.parse(s((await tx`select value from ama_os.settings where key = 'voice_gaps_skip' for update`)[0]?.value) || "[]") as Skip[], b, me.name, now()); if (!list) return false;
    await tx`update ama_os.settings set value = ${JSON.stringify(list)}, set_by = ${me.name}, set_at = now() where key = 'voice_gaps_skip'`; return true; });
  return done ? { ok: true } : { ok: false, error: "That question is no longer on the list. Reload the page." };
}
