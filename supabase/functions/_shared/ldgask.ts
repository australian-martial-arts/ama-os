// 27 Dec 2026 (Tate: "do the 13 hub timers"): "Ask their instructor" on the Little Dragons grading lists (hub ldgAsk_, ldgAskTick_, ldgNotNow_).
// The instructor gets a text; YES nominates the child (Mark, Sarah or Hakan still approve), NO takes them off this grading's list, anything
// else shows on the child's card. Texts go to AMA instructors only: families' grading texts are the Toolkit's. Off until ldg_asks is AMA OS's.
import { AU } from "./au.ts";
import { inbound } from "./clock.ts";
import { deliver, owns, sendSms, staffMobile } from "./send.ts";
import { cap, claim, DAY, load, m9, now$, queue, type Row, s, save, TZ, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

export const LDG = { ymd: "2026-12-10", dayShort: "Thu 10 Dec at Marrickville", belts: ["Yellow", "Orange", "Going for master belt", "Other colour"] }; // change both for the next Little Dragons grading (wave3.ts LDG.day too)
export type Ask = { n: number; school: string; mid: string; name: string; cur: string; belt: string; inst: string; mob: string; mk: string; usual: string; by: string; at: number; status: "asked" | "yes" | "no" | "reply"; numbered: boolean; seen?: number; reply?: string; replyAt?: number };
export const askText = (a: Pick<Ask, "inst" | "name" | "school" | "usual" | "belt" | "numbered" | "n" | "by">) => "Hi " + a.inst.split(" ")[0] + ", quick one for the Little Dragons grading on " + LDG.dayShort + ". Is " + a.name + " (" + a.school + (a.usual ? ", " + a.usual : "") + ") ready to grade into Dragons for " + a.belt + " belt? Reply " +
  (a.numbered ? "YES " + a.n + " or NO " + a.n : "YES or NO") + ". Thanks, " + a.by + ", AMA";
/** Which open question a reply answers, and how. Marks it (and only it); returns the one answered, if any. */
export function read(L: Ask[], body: string, at: number): Ask | null {
  const t = body.trim(), m = /^(yes|yep|yeah|ya|y|ready|no|nope|nah|n|not yet|not ready)\b\W*(\d+)?/.exec(t.toLowerCase()), open = L.filter((a) => a.status === "asked");
  const x = m?.[2] ? open.find((a) => String(a.n) === m[2]) : open.length === 1 ? open[0] : open.find((a) => !a.numbered); L.forEach((a) => { a.seen = at; });
  if (!x) { open.forEach((a) => { a.reply = t.slice(0, 200); a.replyAt = at; }); return null; }
  x.reply = t.slice(0, 200); x.replyAt = at; x.status = !m ? "reply" : /^(yes|yep|yeah|ya|y|ready)$/.test(m[1]) ? "yes" : "no"; return x;
}
const all = async () => (await load<{ asks: Ask[] }>("ldg_asks"))?.asks ?? [], keep = (L: Ask[]) => save("ldg_asks", { asks: L.slice(-400) });

export async function ldgAsk(who: { name: string }, b: Row): Promise<Row> {
  const inst = s(b.inst); if (!inst) return { ok: false, error: "Pick an instructor." }; if (!b.school || !b.mid) return { ok: false, error: "Missing student" };
  if (ymd() > LDG.ymd) return { ok: false, error: "The next Little Dragons grading date isn't in AMA OS yet, so the text would have the old date. Tate can add it." };
  const mob = await staffMobile(inst); if (!mob) return { ok: false, error: "No mobile in Deputy for " + inst + "." };
  const L = await all(), mk = m9(mob), at = Math.floor(Date.now() / 1000), a: Ask = { n: Math.max(1000, ...L.map((x) => x.n)) + 1, school: s(b.school), mid: s(b.mid), name: s(b.name), cur: s(b.current), belt: b.belt === "Orange" ? "Orange" : "Yellow", inst, mob, mk, usual: s(b.usual).split(";")[0].trim().slice(0, 60), by: cap(who.name), at, status: "asked",
    numbered: L.some((x) => x.mk === mk && x.status === "asked" && at - x.at < 4 * 86400) }; // from 1001, so a number never matches one of the hub's
  const t = askText(a); if (!/^sent/.test(await deliver("ldgask:" + a.n, { flow: "ldgask", record: a.school + "|" + a.mid, kind: "ask", channel: "sms", to: mob, body: t }, () => sendSms(mob, t)))) return { ok: false, error: "The text did not send." };
  await keep([...L, a]); await queue("Activity log", "Staff", who.name, "add", { When: now$(), Area: "Grading", Action: "Asked instructor (Little Dragons)", "Family / ref": a.name, Detail: inst });
  return { ok: true, n: a.n, inst };
}
/** AMA OS's questions and answers on the hub's list of who could grade (its own come through as they are). */
export async function ldgMerge(r: Row): Promise<Row> {
  if (!r?.ok || !(await owns("ldgask"))) return r; const asks = { ...((r.asks ?? {}) as Record<string, Row>) }, f = AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  for (const a of await all()) asks[a.school + "|" + a.mid] = { n: a.n, inst: a.inst, status: a.status, reply: a.reply ?? "", at: f.format(new Date(a.at * 1000)).replace(/,/g, "") }; return { ...r, asks };
}
async function nominate(a: Ask) {
  const ex = (await tab("LD grading", "ID", true)).find((r) => s(r["School"]) === a.school && s(r["Member ID"]) === a.mid && !/withdrawn|declined/.test(s(r["Status"]))), note = "Instructor said yes by text";
  if (ex) { if (!/approved/.test(s(ex["Status"]))) await queue("LD grading", "ID", s(ex["ID"]), "set", { "Going for": a.belt, Note: note }, a.inst); return; } // approved already: nothing to change
  const { membersSaved } = await import("./efc.ts"), e = ((await membersSaved({}).catch(() => null))?.rows ?? []).find((m) => s(m["Member ID"]) === a.mid) ?? {} as Row, id = "LD" + new Date().toISOString().replace(/\D/g, "").slice(4, 14) + Math.floor(Math.random() * 90 + 10);
  await queue("LD grading", "ID", id, "add", { ID: id, "Nominated at": now$(), "Nominated by": a.inst, School: a.school, "Member ID": a.mid, Reference: e["Reference"] ?? "", Student: e["Student"] || a.name, Age: e["Age"] ?? "", "Current belt": a.cur, "Going for": a.belt, "Other belt": "", Note: note, Status: "nominated" }, a.inst);
}
/** Every 10 minutes: read the answers (questions up to 4 days old). `notNow` tells the list, which is still the hub's. */
export async function askTick(notNow: (a: Ask) => Promise<unknown>): Promise<Row> {
  if (!(await owns("ldgask"))) return { off: true }; if (!(await claim("ldgask_run", 8))) return { busy: true };
  const L = await all(), now = Date.now() / 1000, open = L.filter((a) => a.status === "asked" && now - a.at < 4 * DAY / 1000), out: string[] = [];
  for (const mk of new Set(open.map((a) => a.mk))) {
    const Q = open.filter((a) => a.mk === mk).sort((x, y) => x.at - y.at); let since = Math.max(...Q.map((a) => a.seen ?? a.at));
    for (let i = 0; i < 5; i++) { const r = await inbound(Q[0].mob, since).catch(() => null); if (!r) break; since = r.at; const x = read(Q, r.body, r.at); if (!x) continue;
      if (x.status === "yes") await nominate(x); else if (x.status === "no") await notNow(x).catch((e) => console.log("ldg not now " + s(e).slice(0, 100))); out.push(x.name + ": " + x.status); }
  }
  if (open.length) { const cur = await all(), by = new Map(open.map((a) => [a.n, a])); await keep(cur.map((a) => by.get(a.n) ?? a)); } // questions asked while this ran are kept
  return { ok: true, open: open.length, out };
}
