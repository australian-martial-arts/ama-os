// 2 Jan 2027 (Tate): the shift card's clocked in or not, from Deputy.
import { assertEquals } from "jsr:@std/assert@1";
import { breakOf, clockOf, liveOf, othersHere, rosterBreak, teamClock } from "../../functions/_shared/depshift.ts";
const T = (h: number, m = 0) => Date.UTC(2027, 0, 1, h, m) / 1000, I = (h: number, m = 0) => new Date(T(h, m) * 1000).toISOString();
const ro = [{ Id: 1, Employee: 34, StartTime: T(21), EndTime: T(25, 40), MatchedByTimesheet: 9 }, { Id: 2, Employee: 32, StartTime: T(21, 30), EndTime: T(24, 45) }, { Id: 3, Employee: 32, StartTime: T(25, 15), EndTime: T(29, 45) }];
Deno.test("clocked in early on the tablet shows as clocked in, and only for that person", () => {
  const d = { ro, ts: [{ Id: 9, Employee: 34, Roster: 1, StartTime: T(20, 39), EndTime: T(25, 19), IsInProgress: true }] };
  const c = clockOf(d, 34, I(21), I(25, 40), T(21, 9)); assertEquals([c.clock_in, c.clock_out, c.id], [I(20, 39), null, 9]); assertEquals(clockOf(d, 32, I(21, 30), I(24, 45), T(22)).clock_in, null); assertEquals(liveOf(d, 32), null);
});
Deno.test("two shifts in a day: each timesheet counts for its own shift", () => {
  const d = { ro, ts: [{ Id: 10, Employee: 32, Roster: 2, StartTime: T(21, 8), EndTime: T(24, 45), IsInProgress: false }] };
  assertEquals(clockOf(d, 32, I(21, 30), I(24, 45), T(25)).clock_out, I(24, 45)); assertEquals(clockOf(d, 32, I(25, 15), I(29, 45), T(25)).clock_in, null);
});
Deno.test("no roster link: matched by its times; discarded ones never count; back after a break is clocked in", () => {
  const t = { Id: 11, Employee: 34, StartTime: T(21), EndTime: 0, IsInProgress: true };
  assertEquals(clockOf({ ro: [], ts: [t] }, 34, I(21), I(25), T(22)).clock_in, I(21)); assertEquals(clockOf({ ro: [], ts: [{ ...t, Discarded: true }] }, 34, I(21), I(25), T(22)).clock_in, null);
  const two = clockOf({ ro: [], ts: [{ ...t, Id: 12, StartTime: T(23) }, { ...t, IsInProgress: false, EndTime: T(22) }] }, 34, I(21), I(25), T(24)); assertEquals([two.clock_in, two.clock_out, two.arrived], [I(23), null, I(21)]);
});
Deno.test("breaks: the ways Deputy keeps them, and a planned break isn't a taken one", () => {
  const n = T(24), a = n - 3600, B = (o: Record<string, unknown>, m: Record<string, unknown>) => ({ Slots: [{ blnEmptySlot: false, strType: "B", ...o, mixedActivity: m }] }), f = (t: Record<string, unknown>) => { const b = breakOf(t, n); return [b.on, b.mins, b.paid]; };
  for (const t of [{}, { Slots: [], MealbreakSlots: "" }, { MealbreakSlots: {} }, { MealbreakSlots: [] }, { MealbreakSlots: null }, B({ intUnixStart: a, intUnixEnd: n + 60 }, { intState: 0 }), B({ intStart: 0, intEnd: 1800 }, { intState: 3 })]) assertEquals(f(t), [false, 0, false], JSON.stringify(t));
  assertEquals(f({ MealbreakSlots: { [a]: "OUT", [a + 1800]: "IN" } }), [false, 30, false]); assertEquals(f({ MealbreakSlots: JSON.stringify({ [n - 600]: "OUT" }) }), [true, 10, false]); assertEquals(f({ MealbreakSlots: `${a}-${a + 1200}` }), [false, 20, false]);
  assertEquals(f({ ...B({ intUnixStart: a, intUnixEnd: a + 1800 }, { intState: 2, strBreakType: "M" }), MealbreakSlots: { [a]: "OUT", [a + 1800]: "IN" } }), [false, 30, false], "kept twice, counted once");
  assertEquals(f({ MealbreakSlots: { [a]: "OUT", [n + 90]: "IN" } })[0], false, "Deputy's clock ahead of ours: still finished"); assertEquals(f({ MealbreakSlots: `${n - 300}-${n + 1500}` }), [true, 5, false]);
  assertEquals(f(B({ intUnixStart: n - 300, intUnixEnd: n + 1500 }, { intState: 1 })), [true, 5, false]); assertEquals(f(B({ intStart: 0, intEnd: 1800 }, { intState: 4 })), [false, 30, false]); assertEquals(f(B({ intUnixStart: a, intUnixEnd: a + 600 }, { intState: 2, strBreakType: "R" })), [false, 0, true]);
  assertEquals([rosterBreak({ StartTime: a, EndTime: n, TotalTime: 0.5 }), rosterBreak({ StartTime: a, EndTime: n, TotalTime: 1 }), rosterBreak({ StartTime: a, EndTime: n }), rosterBreak(null)], [30, 0, 0, 0]);
});

Deno.test("clocked in without a shift: shown once, only at this school, only while clocked in, never someone already on the card", () => {
  const now = T(22), t = (Id: number, Employee: number, u: number, o = {}) => ({ Id, Employee, OperationalUnit: u, StartTime: T(21, 5), EndTime: 0, IsInProgress: true, ...o });
  const R = [{ Id: 5, Employee: 70, OperationalUnit: 1, StartTime: T(21), EndTime: T(25) }, { Id: 6, Employee: 71, OperationalUnit: 2, StartTime: T(21), EndTime: T(25) }];
  const d = { ro: R, ts: [t(1, 60, 1), t(2, 60, 1), t(3, 61, 2), t(4, 62, 1, { IsInProgress: false, EndTime: T(21, 30) }), t(5, 63, 1, { Discarded: true }), t(6, 34, 1), t(7, 70, 1, { Roster: 5 }), t(8, 71, 1)] };
  const L = othersHere(d, [34], (u) => Number(u) === 1, now);
  assertEquals(L.map((o) => [o.emp, o.rostered, o.start, o.end]), [[60, false, I(21, 5), null], [70, true, I(21), I(25)], [71, false, I(21, 5), null]], "a shift at another school isn't a shift here");
  assertEquals(othersHere({ ro: [], ts: [] }, [], () => true, now), []);
});

Deno.test("two schools in a day: clocked in at the first doesn't show on the second school's card", () => {
  const R = [{ Id: 1, Employee: 7, OperationalUnit: 1, StartTime: T(21), EndTime: T(25) }, { Id: 2, Employee: 7, OperationalUnit: 2, StartTime: T(25, 15), EndTime: T(29) }];
  const a = { Id: 1, Employee: 7, OperationalUnit: 1, StartTime: T(20, 55), EndTime: 0, IsInProgress: true }, at = (u: number) => (x: unknown) => Number(x) === u;
  for (const t of [{ ...a, Roster: 1 }, a]) for (const now of [T(22), T(25, 5)]) { const d = { ro: R, ts: [t] };
    assertEquals(teamClock(d, 7, I(21), I(25), at(1), now), { in: true, arrived: I(20, 55) }); assertEquals(teamClock(d, 7, I(25, 15), I(29), at(2), now), { in: false, arrived: null }); }
  const d = { ro: R, ts: [{ ...a, Roster: 1, IsInProgress: false, EndTime: T(25) }, { ...a, Id: 2, Roster: 2, OperationalUnit: 2, StartTime: T(25, 10) }] };
  assertEquals([teamClock(d, 7, I(21), I(25), at(1), T(26)).in, teamClock(d, 7, I(25, 15), I(29), at(2), T(26))], [false, { in: true, arrived: I(25, 10) }]);
});
