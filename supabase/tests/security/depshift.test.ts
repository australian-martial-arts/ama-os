// 2 Jan 2027 (Tate): the shift card's clocked in or not, from Deputy.
import { assertEquals } from "jsr:@std/assert@1";
import { clockOf, liveOf } from "../../functions/_shared/depshift.ts";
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
