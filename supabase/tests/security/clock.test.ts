// 27 Dec 2026 (Tate): the Deputy autopilot's rules run by AMA OS. Nothing real is sent: every text, log and Deputy change is caught here.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts"; testDb();
import { type Ctx, digestText, type EosState, eosAnswer, eosText, dpaReply, dpaRun, finishAt, geoRun, type Io, lateFrom, type Sheet, type Shift, type State, sydney, updType } from "../../functions/_shared/clock.ts";

const D = "2027-02-03", at = (h: number, m = 0) => sydney(D, h, m); // a Wednesday, summer time
const shift = (o: Partial<Shift> = {}): Shift => ({ Id: 1, Employee: 9, StartTime: at(16), EndTime: at(19), OperationalUnit: 5, TotalTime: 3, Published: true, ...o });
function world(ro: Shift[], ts: Sheet[], failDep = false) {
  const got: string[] = [], io: Io = { text: (_k, kind, _m, b) => Promise.resolve(got.push("TEXT " + kind + ": " + b)), tell: (_k, _n, f) => Promise.resolve(!!got.push("TELL " + f)), log: (a, _p, _s, _sh, ch, _w, _r, res) => Promise.resolve(got.push(`LOG ${a} | ${ch} | ${res}`)),
    upd: (b) => Promise.resolve(got.push("UPD " + b)), mobile: () => Promise.resolve("+61400000000"), dep: (p, b) => { if (failDep) throw new Error("Deputy 500"); got.push("DEPUTY " + p + " " + JSON.stringify(b)); return Promise.resolve(null); }, sheet: () => Promise.resolve(c.ts[0] ?? null) };
  const c: Ctx = { now: 0, dow: 3, since: 0, names: { 9: "Tom Smith", 7: "Sarah Boss" }, school: { 5: "Sylvania" }, ro, ts, io }, st: State = { day: D, p: {}, dg: 0, geo: {} };
  const run = async (n: number) => { c.now = n; got.length = 0; await dpaRun(st, c); return [...got]; }, reply = async (k: string, b: string, n: number) => { c.now = n; got.length = 0; await dpaReply(k, st.p[k], b, c); return [...got]; };
  return { c, st, run, reply, got };
}
Deno.test("Sydney times are right in summer and winter", () => { assertEquals(new Date(at(16) * 1000).toISOString(), "2027-02-03T05:00:00.000Z"); assertEquals(new Date(sydney("2027-07-03", 16, 0) * 1000).toISOString(), "2027-07-03T06:00:00.000Z"); });
Deno.test("not clocked on: one text at 5 min, the managers at 20, nothing twice", async () => {
  const w = world([shift()], []); assertEquals(await w.run(at(16, 4)), []);
  const a = await w.run(at(16, 5)); assertEquals(a[0], "TEXT in: Hi Tom, your 4pm shift at AMA Sylvania has started and you are not clocked on in Deputy. Reply 1 if you are here and forgot, 2 if you are running late, or 3 if you are not working this shift."); assertEquals(await w.run(at(16, 10)), []);
  const b = await w.run(at(16, 20)); assertEquals(b.slice(0, 4), ["TELL Phu", "TELL Mark", "TELL Hakan", "TELL Sarah"]); assertEquals(await w.run(at(16, 25)), []);
});
Deno.test("a shift from before AMA OS took over is left alone; so are managers and shifts clocked on in time", async () => {
  const w = world([shift()], []); w.c.since = at(16, 2); assertEquals(await w.run(at(16, 6)), []);
  assertEquals(await world([shift({ Employee: 7 })], []).run(at(16, 6)), []);
  assertEquals(await world([shift()], [{ Id: 3, Employee: 9, StartTime: at(16, 3), EndTime: 0, IsInProgress: true }]).run(at(16, 6)), []);
});
Deno.test("forgot: start set back only if they clocked on within 15 minutes", async () => {
  for (const [m, fixed] of [[12, true], [18, false]] as [number, boolean][]) {
    const w = world([shift()], []); await w.run(at(16, 5)); const r = await w.reply("in1", "1", at(16, 8)); assertStringIncludes(r.join("\n"), "TEXT in1w"); assert(!r.join().includes("DEPUTY"));
    w.c.ts = [{ Id: 3, Employee: 9, StartTime: at(16, m), EndTime: 0, IsInProgress: true }]; const o = (await w.run(at(16, 25))).join("\n");
    assertEquals(o.includes(`DEPUTY resource/Timesheet/3 {"StartTime":${at(16)}`), fixed); assertEquals(o.includes("Start not changed"), !fixed); assertEquals(await w.run(at(16, 30)), []);
  }
});
Deno.test("not working: taken off the roster; if Deputy refuses, nobody is told that it worked", async () => {
  const w = world([shift()], []); await w.run(at(16, 5)); const r = (await w.reply("in1", "3 sick", at(16, 8))).join("\n"); assertStringIncludes(r, 'DEPUTY supervise/roster/discard {"intRosterArray":[1]}'); assertStringIncludes(r, "TEXT in3: Thanks Tom, you have been taken off this shift");
  const f = world([shift()], [], true); await f.run(at(16, 5)); const g = (await f.reply("in1", "3", at(16, 8))).join("\n"); assert(!g.includes("TEXT in3")); assertStringIncludes(g, "please do it there");
});
Deno.test("still clocked on: asked once, clocked off at the time given, never after the rostered finish", async () => {
  const w = world([shift()], [{ Id: 3, Employee: 9, StartTime: at(16), EndTime: 0, IsInProgress: true }]); assertEquals(await w.run(at(19, 15)), []); assertStringIncludes((await w.run(at(19, 20)))[0], "TEXT out: Hi Tom, you are still clocked on");
  const r = (await w.reply("out1", "7:30", at(19, 40))).join("\n"); assertStringIncludes(r, `"EndTime":${at(19)}`); assertStringIncludes(r, "Needs checking"); assertStringIncludes(r, "clocked off at 7pm");
  for (const [t, u] of [["1", at(19)], ["done thanks", at(19)], ["6:45", at(18, 45)], ["645pm", at(18, 45)], ["1 6.30", at(18, 30)], ["dunno", 0], ["11pm", 0]] as [string, number][]) assertEquals(finishAt(t, shift(), at(19, 40)), u, t);
  const two = world([shift(), shift({ Id: 2, StartTime: at(19), EndTime: at(21) })], [{ Id: 3, Employee: 9, StartTime: at(16), EndTime: 0, IsInProgress: true }]); assertEquals(await two.run(at(19, 30)), []); // straight into another shift
});
Deno.test("away from the school, no rostered shift, and the 8pm text", async () => {
  const w = world([], [{ Id: 3, Employee: 9, StartTime: at(16), EndTime: 0, OperationalUnit: 5 }, { Id: 4, Employee: 9, StartTime: at(16), EndTime: 0, OperationalUnit: 5, Roster: 8 }]); w.c.now = at(16, 15); w.got.length = 0;
  const geo = [{ RecId: 4, Action: "TimesheetStart", Latitude: -33.90245, Longitude: 151.16048, Accuracy: 10 }]; await geoRun(w.st, w.c, geo); await geoRun(w.st, w.c, geo);
  assertEquals(w.got.filter((x) => x.startsWith("UPD")).length, 2); assertStringIncludes(w.got.join("\n"), "Deputy location check: Tom Smith clocked on for AMA Sylvania at 4pm about 14 km"); assertStringIncludes(w.got.join("\n"), "without a rostered shift");
  assertEquals(updType("X has not clocked on. You may need cover."), "Needs cover"); assertEquals(digestText([{ Result: "Fixed" }]), "");
  assertEquals(digestText([{ Result: "Fixed" }, { Result: "Needs checking", Person: "Tom Smith", School: "Sylvania", Action: "No-show alert" }]), "Deputy today: 1 to check: Tom (Sylvania, no-show alert). 1 sorted automatically. Details in AMA OS: Payroll & Rostering, Log.");
});
Deno.test("lateness counts only finished shifts over 5 minutes late in the last 30 days", () => {
  const n = at(22), ro = [shift(), shift({ Id: 2, StartTime: at(16) - 86400, EndTime: at(19) - 86400 }), shift({ Id: 3, StartTime: at(16) - 40 * 86400, EndTime: at(19) - 40 * 86400 })], ts = [6, 5].map((m, i) => ({ Id: i, Employee: 9, StartTime: at(16, m) - i * 86400, EndTime: 0 }));
  assertEquals(lateFrom(ro, ts, { 9: "Tom Smith" }, n)["9"].late30, 1);
});
Deno.test("end of shift: the hub's words once the last shift is 15 min over; OK, not in, and a note", async () => {
  const ts = [{ Id: 3, Employee: 9, StartTime: at(16, 2), EndTime: at(19), OperationalUnit: 5 }], w = world([shift(), shift({ Id: 2, Employee: 8 })], ts); w.c.names[8] = "Ana Lee"; w.c.io.sheet = () => Promise.resolve(null);
  w.c.now = at(19, 14); assertEquals(eosText("Sylvania", w.c), null); w.c.now = at(19, 15);
  assertEquals(eosText("Sylvania", w.c), { mgr: "phu", ids: [1, 2], txt: 'AMA Sylvania, Wed 3 Feb: Tom 4pm\u20137pm, clocked 4:02pm\u20137:00pm. Ana 4pm\u20137pm, NOT clocked on. Reply OK if correct, or tell us what happened, e.g. "Ana not in".' });
  const st = (): EosState => ({ day: D, s: { Sylvania: { sentAt: 1, mgr: "phu", ids: [1, 2] } } }), say = async (b: string) => { w.got.length = 0; const s = st(), r = await eosAnswer(["Sylvania"], s, b, w.c); assertEquals(s.s.Sylvania.done, 1); return [r, w.got.join("\n")]; };
  assertEquals((await say("Ok!"))[0], "Thanks, confirmed."); assert(!(await say("ok"))[1].includes("DEPUTY"));
  const [r, g] = await say("Ana not in"); assertEquals(r, "Thanks, updated: Ana not in."); assertStringIncludes(g, 'DEPUTY supervise/roster/discard {"intRosterArray":[2]}'); assert(!g.includes("[1]"));
  const [n, h] = await say("banana was sick"); assertEquals(n, "Thanks, Busra will check this."); assert(!h.includes("DEPUTY")); // a name inside another word changes nothing
});
