// 8 Dec 2026 (Mark): "Add missed class" and the attendance history on a family's page, done by AMA OS (was the hub's efcAttRoute_).
// members: the family's students (EFC live, by mobile) + upgrade programmes from their EFC subscriptions; history: a student's EFC
// bookings this year; classes: a school's EFC timetable for a day; add: book the class and mark present (full-access EFC keys).
// Every add is logged on the hub's "Attendance added" tab through the outbox. Writes never throw after EFC has been written.
import { cached } from "./ghl.ts";
import { efcCanWrite, efcGet, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { key as secretKey } from "./keys.ts";
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const schoolOf = (x: unknown) => { const t = s(x); if (/marrick/i.test(t)) return "Marrickville"; if (/concord/i.test(t)) return "Concord"; if (/syden/i.test(t)) return "Sydenham"; if (/auburn|west/i.test(t)) return "Auburn"; if (/sylvan/i.test(t)) return "Sylvania"; return ""; };
const hasRead = async (school: string) => !!school && !!(await secretKey("EFC_KEY_" + school.toUpperCase()));

/** Upgrade programmes named in a subscription description (the hub's efcUsePerWeek_ "ups"). */
function upsOf(desc: string) {
  const d = desc.toLowerCase().replace(/\s+/g, " "), out: string[] = [];
  if (/(?<![a-z])bbc(?![a-z])|black belt club/.test(d)) out.push("Black Belt Club");
  if (/(?<![a-z])mc(?![a-z])|masters? club/.test(d)) out.push("Masters Club");
  return out;
}
export async function subsUps(school: string, id: string) {
  return await cached("efcsubs_" + id, 3600, async () => {
    const r = await efcGet(school, "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id) + "/subscriptions");
    if (r.code !== 200) throw new Error("EFC " + r.code);
    const today = ymdOf(new Date());
    return (Array.isArray(r.body) ? r.body as Row[] : []).filter((x) => !x.cancelled && (!x.endDate || s(x.endDate).slice(0, 10) >= today)).flatMap((x) => upsOf(s(x.description)));
  }).catch(() => [] as string[]);
}

export async function efcAtt(me: { name: string }, b: Row, tab: Tab): Promise<Row | null> {
  const act = s(b.act), who = s(me.name);
  if (act === "members") {
    const m9 = s(b.mobile).replace(/\D/g, "").slice(-9); if (m9.length !== 9) return { ok: false, error: "No mobile for this family." };
    const list = (await tab("EFC live", "Member ID")).filter((r) => s(r["Mobile"]).replace(/\D/g, "").slice(-9) === m9)
      .map((r) => ({ id: r["Member ID"], name: r["Student"], school: r["School"], groups: r["Groups"], last: r["Last attended"] }));
    const ups: string[] = []; (await Promise.all(list.map((x) => subsUps(schoolOf(x.school), s(x.id))))).flat().forEach((u) => { if (!ups.includes(u)) ups.push(u); });
    return { ok: true, members: list, ups, schools: await Promise.all(SCHOOLS.map(async (n) => ({ name: n, write: await efcCanWrite(n) }))) };
  }
  if (act === "history") {
    const hs = schoolOf(b.school), hm = s(b.memberId);
    if (!hs || !(await hasRead(hs)) || !/^[0-9a-f-]{36}$/i.test(hm)) return { ok: false, error: "Student not found in EFC." };
    const tdy = ymdOf(new Date()), from = /^\d{4}-\d{2}-\d{2}$/.test(s(b.from)) ? s(b.from) : tdy.slice(0, 4) + "-01-01", to = /^\d{4}-\d{2}-\d{2}$/.test(s(b.to)) ? s(b.to) : tdy;
    const [hr, added] = await Promise.all([efcGet(hs, "/version/1/locations/" + await efcLoc(hs) + "/members/" + encodeURIComponent(hm) + "/bookings?startDate=" + from + "&endDate=" + to), addedBy()]);
    if (hr.code !== 200 || !Array.isArray(hr.body)) return { ok: false, error: "EFC did not return attendance (" + (hr.code || "no answer") + ")." };
    type Bk = { id?: string; status?: string; attended?: boolean; checkIn?: { status?: string } | null; date?: string; startTime?: string; bookable?: { name?: string; startTime?: string; programme?: { name?: string } } };
    const rows = (hr.body as Bk[]).filter((x) => x.status !== "cancelled").map((x) => { const bk = x.bookable || {}; const here = !!(x.attended || (x.checkIn && x.checkIn.status === "present"));
      return { d: s(x.date).slice(0, 10), t: s(x.startTime || bk.startTime).slice(0, 5), n: bk.name || "", p: bk.programme?.name || "", a: here, s: x.checkIn?.status || x.status || "", by: added[s(x.id)] || "" }; });
    rows.sort((a, c) => (c.d + c.t).localeCompare(a.d + a.t));
    return { ok: true, from, to, rows };
  }
  const school = schoolOf(b.school), ymd = s(b.date).slice(0, 10);
  if (!school || !(await hasRead(school))) return { ok: false, error: "Choose a school." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return { ok: false, error: "Choose a date." };
  if (ymd > ymdOf(new Date())) return { ok: false, error: "You can only add classes for today or earlier." };
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  if (act === "classes") {
    const [r, bk] = await Promise.all([efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd),
      b.memberId ? efcGet(school, L + "/members/" + encodeURIComponent(s(b.memberId)) + "/bookings?startDate=" + ymd + "&endDate=" + ymd) : Promise.resolve({ code: 0, body: null })]);
    if (r.code !== 200 || !Array.isArray(r.body)) return { ok: false, error: "EFC did not return the timetable (" + (r.code || "no answer") + ")." };
    const booked: Record<string, string> = {};
    (Array.isArray(bk.body) ? bk.body as Row[] : []).forEach((x) => { const bb = x.bookable as Row | undefined, ck = x.checkIn as Row | null; if (bb && x.status !== "cancelled") booked[s(bb.id)] = x.attended || (ck && ck.status === "present") ? "present" : "booked"; });
    const list = (r.body as Row[]).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === ymd).map((x) => ({ id: x.id, name: x.name, desc: x.description || "", prog: s((x.programme as Row)?.name),
      groups: ((x.groups as Row[]) || []).map((g) => g.name).join(", "), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5), state: booked[s(x.id)] || "" }));
    list.sort((a, c) => a.start.localeCompare(c.start) || s(a.name).localeCompare(s(c.name)));
    return { ok: true, classes: list, write: await efcCanWrite(school) };
  }
  if (act === "add") {
    if (!(await efcCanWrite(school))) return { ok: false, error: "AMA OS can't write to EFC for " + school + " yet. Add it in EFC for now." };
    const mid = s(b.memberId), ids = ((b.sessions as unknown[]) || []).map(String).filter(Boolean).slice(0, 6), reason = s(b.reason).slice(0, 200);
    if (!/^[0-9a-f-]{36}$/i.test(mid) || !ids.length) return { ok: false, error: "Choose the student and at least one class." };
    const info = (b.info || {}) as Record<string, { name?: string; time?: string }>, out: Row[] = [];
    for (const sid of ids) {
      const ci = info[sid] || {}; let res = "", bid = "";
      try {
        const bk = await efcWrite(school, "post", L + "/calendar/sessions/" + encodeURIComponent(sid) + "/" + ymd + "/bookings", { memberId: mid });
        if (bk.code >= 200 && bk.code < 300 && bk.body?.id) {
          bid = s(bk.body.id);
          const ckS = schoolOf(b.ckSchool) || school, ck = await efcWrite(ckS, "post", "/version/1/locations/" + await efcLoc(ckS) + "/calendar/bookings/" + encodeURIComponent(bid) + "/checkin?date=" + ymd);
          res = ck.code >= 200 && ck.code < 300 ? "Added and marked present" : "Booked, but EFC did not mark present (" + ck.code + " " + ck.text + ")";
        } else res = "EFC refused (" + (bk.code || "") + " " + s(bk.body?.detail || bk.body?.title || bk.text).slice(0, 160) + ")";
      } catch (e) { res = bid ? "Booked, but marking present failed (" + String((e as Error).message ?? e).slice(0, 80) + ")" : "Not added (" + String((e as Error).message ?? e).slice(0, 80) + ")"; }
      out.push({ id: sid, name: ci.name || "", ok: /^Added/.test(res), result: res });
      // 30 Dec 2026: a day older than 3 days isn't read from EFC again, so the class goes into AMA OS's copy here (make-up classes, usual classes)
      if (/^Added/.test(res)) await sql`insert into ama_os.efc_classes (school, ymd, session_id, member_id, name, start) values (${school}, ${ymd}, ${sid}, ${mid}, ${s(ci.name)}, ${/^\d{2}:\d{2}/.exec(s(ci.time))?.[0] ?? ""}) on conflict do nothing`.catch((e) => console.log("efcatt copy: " + e));
      await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Attendance added', ${bid || "-"}, 'Booking ID', 'add',
        ${sql.json({ "Added at": { $date: new Date().toISOString() }, "Added by": who, "School": school, "Student": s(b.student), "Member ID": mid, "Class": ci.name || "", "Class date": { $day: ymd }, "Class time": ci.time || "", "Session ID": sid, "Reason": reason, "Result": res } as never)}, ${who})`.catch((e) => console.log("efcatt log: " + e));
    }
    await sql`delete from ama_os.cache where key = ${"liveatt_" + school + "_" + ymd}`.catch(() => {});
    return { ok: true, results: out };
  }
  return null; // anything else: the hub
}

/** Booking ID -> "who: reason", from the hub's "Attendance added" tab plus adds AMA OS has not copied across yet. */
async function addedBy() {
  const o: Record<string, string> = {};
  for (const r of await sql`select data from ama_os.mirror where source = 'Attendance added'`) { const d = r.data as Row; if (d["Booking ID"]) o[s(d["Booking ID"])] = s(d["Added by"]) + (d["Reason"] ? ": " + s(d["Reason"]) : ""); }
  for (const r of await sql`select record_id, fields from ama_os.hub_outbox where tab = 'Attendance added' and op = 'add' and done_at is null`) { const d = r.fields as Row; if (r.record_id && r.record_id !== "-") o[s(r.record_id)] = s(d["Added by"]) + (d["Reason"] ? ": " + s(d["Reason"]) : ""); }
  return o;
}
