// 17 Dec 2026 (Tate: "go thru the open texts shouldnt be that high and sort them out, not replying but check what has already been
// sorted and close them"). Each open conversation is looked at once per new message (ama_os.sms_tidy).
// By rule: the family never texted (AMA-only messages), or a staff member replied after the family's last text -> closed.
// Otherwise Claude reads the last messages and closes it only when nothing is left for AMA to do (a thank-you, a confirmation "yes"
// to a reminder, STOP, spam or a sales pitch, wrong number, "already done"); any open question or request stays open.
// Nothing is sent to anyone. Closed ones are done by "AMA OS tidy" and reopen as usual when the family texts again.
// 17 Dec 2026 (Tate: "close sorted texts every day automatically"): now nightly, 1am to 5am Sydney time, on open conversations quiet
// for a day that haven't been looked at since their last message. The row in sms_tidy is updated each time it's looked at.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));
const WHO = "AMA OS tidy";
const sydHour = () => Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
const STAFF = sql`(right(regexp_replace(t.phone, '\\D', '', 'g'), 9) in (select right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) from ama_os.staff where length(regexp_replace(coalesce(phone, ''), '\\D', '', 'g')) >= 9) or t.name ilike '%(staff)%')`;

const SYSTEM = "You help tidy the shared text inbox of AMA (Australian Martial Arts), a martial arts school in Sydney. You are shown the last messages of one conversation " +
  "between AMA and a family, a lead or someone else (IN = them, AMA = a staff member, AMA AUTO = an automatic or bulk text). Nobody will reply from this; you only decide whether the " +
  "conversation can be closed because nothing is left for AMA to do. Close (sorted: true) when the last thing they sent needs nothing more: thanks, ok, a like or emoji, a goodbye; " +
  "YES or NO or a confirmation answering an automatic reminder or confirmation request; STOP or unsubscribe; spam, a sales pitch or supplier offer, a scam, a link with no question; " +
  "a wrong number; they say it is already done or sorted; a message clearly answered later in the conversation; a picture or file with no question that only acknowledges. " +
  "Keep open (sorted: false) when they asked a question, asked for something (a booking, trial, hold, cancellation, refund, a call back, information, prices), raised a problem or complaint, " +
  "said a child is away or hurt without any reply, or when you are not sure. Reply with JSON only: {\"sorted\": true or false, \"why\": \"a few words\"}.";

async function judge(msgs: Row[]) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key");
  const text = msgs.map((m) => (s(m.dir) === "in" ? "IN" : m.auto ? "AMA AUTO" : "AMA") + " (" + s(m.at).slice(0, 10) + "): " +
    (s(m.body).trim() || (Array.isArray(m.files) && (m.files as unknown[]).length ? "[picture or file]" : "[empty]")).slice(0, 700)).join("\n");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(60000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 2000, system: SYSTEM, messages: [{ role: "user", content: text }] }) });
  const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error("AI " + r.status + " " + s(j.error?.message).slice(0, 100));
  const out = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("").trim();
  if (!out) throw new Error("AI gave no answer (" + s(j.stop_reason) + ")");
  const m = out.match(/\{[\s\S]*\}/); const v = JSON.parse(m ? m[0] : out) as Row;
  return { sorted: v.sorted === true, why: s(v.why).slice(0, 200) };
}

async function close(id: string, rule: string, why: string, lastAt: unknown) {
  await sql`update ama_os.sms_threads set status = 'done', done_by = ${WHO}, done_at = now(), updated_at = now() where id = ${id} and status = 'open' and last_at <= ${lastAt as string}`;
  await sql`insert into ama_os.sms_tidy (conv_id, closed, rule, why, last_at) values (${id}, true, ${rule}, ${why}, ${lastAt as string})
    on conflict (conv_id) do update set at = now(), closed = true, rule = excluded.rule, why = excluded.why, last_at = excluded.last_at`;
}

/** Each minute until done: the rule cases in one go, then up to `max` conversations read by AI. */
export async function tidyTick(max = 40) {
  const h = sydHour(); if (h < 1 || h >= 5) return [];
  const base = sql`t.n > 0 and t.status = 'open' and t.last_at < now() - interval '1 day' and not ${STAFF} and not exists (select 1 from ama_os.sms_tidy d where d.conv_id = t.id and d.last_at >= t.last_at)`;
  const out: string[] = [];
  // by rule: AMA-only conversations, and ones a staff member answered after the family's last text
  const ruled = await sql`select t.id, t.last_at,
      (select max(at) from ama_os.sms_messages where conv_id = t.id and dir = 'in') lin,
      (select max(at) from ama_os.sms_messages where conv_id = t.id and dir <> 'in' and not coalesce(auto, false)) lhuman
    from ama_os.sms_threads t where ${base} and not t.last_in limit 2000`;
  let r1 = 0, r2 = 0;
  for (const c of ruled) {
    if (!c.lin) { await close(s(c.id), "rule", "only AMA messages, the family never texted", c.last_at); r1++; }
    else if (c.lhuman && new Date(c.lhuman as string) > new Date(c.lin as string)) { await close(s(c.id), "rule", "a staff member replied after their last text", c.last_at); r2++; }
  }
  if (r1 + r2) out.push("rule closed " + r1 + " AMA-only, " + r2 + " answered");
  // the rest: AI
  const due = await sql`select t.id, t.last_at from ama_os.sms_threads t where ${base} order by t.last_at desc limit ${max}`;
  let closed = 0, kept = 0, err = 0;
  const one = async (c: Row) => {
    const id = s(c.id);
    try {
      const msgs = (await sql`select dir, body, at, auto, files from ama_os.sms_messages where conv_id = ${id} order by at desc limit 10`).reverse();
      if (!msgs.length) { await sql`insert into ama_os.sms_tidy (conv_id, closed, rule, why, last_at) values (${id}, false, 'skip', 'no messages here', ${c.last_at as string}) on conflict (conv_id) do update set at = now(), closed = false, rule = 'skip', why = 'no messages here', last_at = excluded.last_at`; return; }
      const v = await judge(msgs);
      if (v.sorted) { await close(id, "ai", v.why, c.last_at); closed++; }
      else { await sql`insert into ama_os.sms_tidy (conv_id, closed, rule, why, last_at) values (${id}, false, 'ai', ${v.why}, ${c.last_at as string})
        on conflict (conv_id) do update set at = now(), closed = false, rule = 'ai', why = excluded.why, last_at = excluded.last_at`; kept++; }
    } catch (e) { err++; console.log("tidy " + id + " " + String((e as Error)?.message ?? e).slice(0, 120)); }
  };
  for (let i = 0; i < due.length; i += 8) await Promise.all(due.slice(i, i + 8).map(one));
  if (due.length) out.push("ai closed " + closed + ", kept " + kept + (err ? ", errors " + err : ""));
  return out;
}
