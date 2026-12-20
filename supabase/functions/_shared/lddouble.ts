// 13 Dec 2026 (Tate): Little Dragons double class alert. Little Dragons run back to back; 5 minutes before the first class ends, the staff
// on now at that school (clocked in, from Deputy) and the Little Dragons teachers rostered there get a push: who is staying for the next class and who is going home. From EFC: present
// in the first class, booked or present in the second. Runs on the database's every-minute timer (amaos-dash efcnext); only while the
// "Little Dragons double class alert" tablet rule is on (on unless unticked). One push per class (remembered in ama_os.cache). Push only: no SMS, no email.
import { sql } from "./amaos.ts";
import { dayAt, members, mins, minsNow, s, ymdNow } from "./checkday.ts";
import { ldRostered, staffOnNow } from "./clockin.ts";
import { notify, notifyDblDevices } from "./push.ts";
import { SCHOOLS } from "./efc.ts";

const sydOff = () => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", timeZoneName: "longOffset" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value ?? "GMT+11:00"; return p.replace("GMT", "") || "+11:00"; };
const isLd = (n: unknown) => /little dragons?/i.test(s(n)) && !/grading/i.test(s(n));
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return ((h % 12) || 12) + ":" + String(m || 0).padStart(2, "0") + (h < 12 ? "am" : "pm"); };

/** The push text for one double class (also shown in Check-in tablets so Mark sees it before switching it on). */
export function ldText(first: { start: string }, next: { start: string }, staying: string[], going: string[]) {
  const nm = (a: string[]) => a.length ? a.join(", ") : "no one";
  return { title: "Little Dragons double: " + t12(first.start) + " class ends in 5 min",
    body: "Staying for " + t12(next.start) + " (" + staying.length + "): " + nm(staying) + ". Going home (" + going.length + "): " + nm(going) + "." };
}

/** 19 Dec 2026 (Tate): children moved by hand on the double class page, by first class: member id -> staying for the second class or not. */
export async function ldMoves(ymd: string, firstIds: string[]): Promise<Record<string, Record<string, boolean>>> {
  const out: Record<string, Record<string, boolean>> = {}; if (!firstIds.length) return out;
  for (const r of await sql`select first_id, member_id, stay from ama_os.ld_double_moves where ymd = ${ymd}::date and first_id = any(${firstIds})`) (out[s(r.first_id)] ??= {})[s(r.member_id)] = !!r.stay;
  return out;
}
/** Staying and going home for one double class: present in the first class, booked or present in the second, then any moves by hand. */
export function ldSplit(here: string[], next: Set<string> | Record<string, unknown>, moves: Record<string, boolean> = {}) {
  const has = (id: string) => next instanceof Set ? next.has(id) : id in next, stays = (id: string) => id in moves ? moves[id] : has(id);
  return { stay: here.filter(stays), go: here.filter((id) => !stays(id)), moved: here.filter((id) => id in moves && moves[id] !== has(id)) };
}

export async function ldDoubleTick() {
  const set = await sql`select rules from ama_os.checkin_settings where school = '*'`;
  if ((set[0]?.rules as Record<string, unknown> | undefined)?.ldPush === false) return { off: true }; // on unless unticked (Tate, 13 Dec 2026)
  const ymd = ymdNow(), now = minsNow(), out: unknown[] = [];
  for (const school of SCHOOLS) {
    // the timetable from the tablets' copy (any age today) so a quiet minute costs no EFC call; fresh bookings only when one is due
    const k = "checkin_day_" + school + "_" + ymd, hit = await sql`select data from ama_os.cache where key = ${k}`;
    let day = hit.length ? hit[0].data as Awaited<ReturnType<typeof dayAt>> : null;
    if (!day) { if (now % 15) continue; day = await dayAt(school).catch(() => null); if (!day) continue; } // no copy yet: look every 15 minutes
    const due = day.classes.filter((c) => isLd(c.name) && s(c.end) && mins(s(c.end)) - now <= 5 && mins(s(c.end)) - now >= 3)
      .map((c) => ({ c, n: day!.classes.find((x) => x !== c && isLd(x.name) && Math.abs(mins(s(x.start)) - mins(s(c.end))) <= 5) }))
      .filter((x) => x.n);
    if (!due.length) continue;
    const fresh = await dayAt(school, true).catch(() => day!), byId = new Map((await members()).map((m) => [s(m["Member ID"]), s(m["Student"]).split(" ")[0]]));
    for (const { c, n } of due) {
      const key = "lddbl_" + school + "_" + ymd + "_" + s(c.id), done = await sql`select 1 from ama_os.cache where key = ${key}`; if (done.length) continue;
      const here = Object.entries(fresh.booked[s(c.id)] ?? {}).filter(([, p]) => p).map(([id]) => id), next = new Set(Object.keys(fresh.booked[s(n!.id)] ?? {}));
      const name = (id: string) => byId.get(id) || "Someone";
      const sp = ldSplit(here, next, (await ldMoves(ymd, [s(c.id)]))[s(c.id)]), staying = sp.stay.map(name).sort(), going = sp.go.map(name).sort();
      await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json({ staying, going } as never)}, now()) on conflict (key) do nothing`;
      if (!here.length) { out.push({ school, cls: c.name, skipped: "nobody in" }); continue; }
      // clocked in at the school, plus the Little Dragons teachers rostered there across the two classes (Tate, 13 Dec 2026)
      const at = (hhmm: string) => { const [h, mi] = hhmm.split(":").map(Number); return Math.floor(new Date(ymd + "T" + String(h).padStart(2, "0") + ":" + String(mi || 0).padStart(2, "0") + ":00" + sydOff()).getTime() / 1000); };
      const [on, ros] = await Promise.all([staffOnNow(school).catch(() => [] as string[]), ldRostered(school, at(s(c.start)), at(s(n!.end || n!.start))).catch(() => [] as string[])]);
      const to = [...new Set([...on, ...ros])];
      const msg = ldText({ start: s(c.start) }, { start: s(n!.start) }, staying, going);
      const sent = to.length ? await notify(to, { ...msg, url: "/double/", tag: "lddbl-" + s(c.id) }).catch(() => null) : null;
      // 15 Dec 2026 (Tate): and every Double class app at that school that turned alerts on
      const dev = await notifyDblDevices(school, { ...msg, url: "/double/", tag: "lddbl-" + s(c.id) }).catch(() => null);
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('AMA OS', '', 'system', 'little dragons double class push', ${sql.json({ school, cls: c.name, start: c.start, staying: staying.length, going: going.length, to, rostered: ros, told: sent?.sent ?? [] } as never)})`.catch(() => {});
      out.push({ school, cls: c.name, to, told: sent?.sent ?? [], devices: dev?.sent ?? 0 });
    }
  }
  return { ld: out };
}
