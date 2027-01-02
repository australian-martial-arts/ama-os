import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { changeStop, planOf } from "../../functions/_shared/mcplan.ts";
import { rungsFor } from "../../functions/_shared/oldrates.ts";
import type { Look } from "../../functions/_shared/recexist.ts";

const sam = { id: "a", name: "Sam Lee", cur: "Kickstarter", now: 48, next: "Gold", to: 55 }, ava = { id: "b", name: "Ava Lee", cur: "Kickstarter", now: 48, next: "", to: "" };
const pay = { mid: "a", who: "Sam Lee", label: "2x kickstarter", amount: 96, freq: "week", week: 96, next: "", end: "2027-06-10", on: false };
const kid = (id: string, name: string) => ({ id, name, dob: "", tier: "K", week: 48, what: "", guess: false });
const look = (o: Record<string, unknown> = {}) => ({ ok: true, school: "Concord", kids: [kid("a", "Sam Lee"), kid("b", "Ava Lee")], pays: [pay], week: 96, clear: true, next: "", until: "", ...o }) as Look;

Deno.test("change: one person moves, everyone else keeps their rate, and it all adds up", () => {
  const p = planOf([sam, ava], "a week"); assert(p.ok);
  assertEquals([p.students, p.current, p.next, p.was, p.week, p.price, p.billing], ["Sam Lee", "Kickstarter", "Gold", 96, 103, "Sam Lee $55.00 + Ava Lee $48.00 = $103.00", "a week"]);
  const f = planOf([sam], "a fortnight"); assert(f.ok); assertEquals([f.price, f.billing], ["$110.00", "a fortnight"]);
  const two = planOf([sam, { ...ava, next: "Unlimited", to: 80 }], "a week"); assert(two.ok); assertEquals([two.students, two.current, two.next], ["Sam Lee and Ava Lee", "Kickstarter", "Gold (Sam) and Unlimited (Ava)"]);
});
Deno.test("change: nothing missing or made up", () => {
  for (const [w, re] of [[[], /Find the family/], [[ava], /Pick who/], [[{ ...sam, to: "" }], /new price for Sam/], [[{ ...sam, to: "abc" }], /new price/], [[{ ...sam, to: -5 }], /new price/], [[{ ...sam, now: "" }], /pays now/], [[{ ...sam, cur: "" }], /is on now/], ["x", /Find the family/]] as [unknown, RegExp][]) {
    const p = planOf(w, "a week"); assert(!p.ok); assertMatch(p.error, re); }
});
Deno.test("change: not sent until EFC shows the old payment cancelled", () => {
  const p = planOf([sam, ava], "a week"); assert(p.ok); const go = (l: Look, start = "2027-06-10", who = p.who, was = p.was) => changeStop(who, was, l, start);
  assertEquals(go(look()), "");
  assertMatch(go(look({ clear: false, pays: [{ ...pay, on: true }] })), /still on\. Cancel it/);
  assertMatch(go(look({ pays: [], week: 0 })), /no payment/);
  assertMatch(go({ ok: false, error: "Nobody in EFC has this mobile." }), /Nobody/);
  assertMatch(go(look({ kids: [kid("a", "Sam Lee"), kid("b", "Ava Lee"), kid("c", "Jo Lee")] })), /Jo Lee trains now/);
  assertMatch(go(look({ kids: [kid("a", "Sam Lee")] })), /Ava Lee isn't a current member/);
  assertMatch(go(look({ week: 90 })), /adds up to \$96\.00, but EFC took \$90\.00/);
  assertMatch(go(look({ until: "2027-06-20" })), /runs to 20\/06\/2027/);
});

// the browser's price finder, the same file both forms load
const g = globalThis as unknown as { window: unknown; AMA_THEN: (k: unknown, to: string, r: unknown) => { week: number; by: string; est?: boolean } | null }; g.window = g;
(0, eval)(await Deno.readTextFile(new URL("../../../site/oldrates.js", import.meta.url)));
Deno.test("old prices: an upgrade is priced from the sheet they joined on, never today's", () => {
  const R = rungsFor("Marrickville"), A = rungsFor("Auburn"), at = (school: unknown, tier: string, week: number, since: string, to: string, what = "") => { const r = g.AMA_THEN({ tier, week, since, what }, to, school); return r && [r.week, r.by]; };
  assertEquals(at(R, "K", 48, "2022-10-14", "G"), [55, "rate"]); assertEquals(at(R, "K", 48, "2022-10-14", "U"), [80, "rate"]);
  assertEquals(at(R, "K", 36, "2022-10-14", "G"), [41.25, "rate"], "third family member, 25% off"); assertEquals(at(R, "K", 36, "2021-05-01", "G"), [43, "rate"], "third on the 2021 sheet");
  assertEquals(at(R, "K", 44, "2021-05-01", "G"), [50, "rate"]); assertEquals(at(A, "K", 39, "2024-03-01", "G"), [45, "rate"]); assertEquals(at(A, "K", 39, "2024-03-01", "U"), [51, "rate"]);
  assertEquals(at(R, "G", 55, "2023-05-01", "K"), [48, "rate"], "down as well as up"); assertEquals(at(R, "K", 53, "2026-02-01", "G"), [59, "rate"]);
  assertEquals(at(R, "K", 48, "2017-02-01", "G"), [55, "rate"], "the sheet they're on, whenever they started"); assertEquals(at(R, "K", 44, "2016-02-01", "G"), [50, "rate"]);
  assertEquals(at(R, "W", 25, "2016-02-01", "K"), [42.5, "rate"]); assertEquals(at(R, "K", 42.5, "2016-02-01", "G"), [47.5, "rate"]); assertEquals(at(R, "K", 42.5, "2016-02-01", "U"), [80, "rate"]); assertEquals(at(R, "K", 46, "2018-05-01", "G"), [50, "date"]); assertEquals(at(R, "K", 47.5, "2023-05-01", "G"), [55, "date"]);
  assertEquals(at(R, "K", 53, "2026-02-01", "U"), [80, "rate"]); assertEquals(at(R, "K", 48, "2023-05-01", "W"), [25, "rate"]); assertEquals(at(R, "K", 44, "2021-05-01", "W"), [25, "rate"]);
  assertEquals(at(R, "W", 25, "2023-05-01", "K"), [48, "rate"]); assertEquals(at(R, "W", 25, "2020-05-01", "K"), [44, "rate"], "$25 on both lists: the day they joined decides"); assertEquals(at(A, "K", 43, "2026-02-01", "U"), [51, "rate"]); assertEquals(at(R, "W", 35, "2026-10-01", "K"), [59, "rate"]); assertEquals(at(A, "K", 49, "2026-10-01", "P"), [69, "rate"]); assertEquals(at(A, "K", 49, "2026-10-01", "U"), [109, "rate"], "Auburn has its own list");
  assertEquals(at(A, "K", 36, "2022-08-01", "G"), [48, "rate"]); assertEquals(at(A, "K", 39, "2025-04-01", "W"), [25, "rate"]); assertEquals(at(A, "K", 36, "2022-05-01", "U"), [51, "rate"]); assertEquals(at(A, "K", 36, "2022-05-01", "P"), null, "not on their list: staff type it"); assertEquals(g.AMA_THEN({ tier: "K", week: 53, since: "2026-02-01" }, "G", R)!.est, true); assertEquals(g.AMA_THEN({ tier: "K", week: 48, since: "2023-02-01" }, "G", R)!.est, false);
  assertEquals(at(R, "K", 63, "2023-05-01", "G", "Kickstarter $48 + Black Belt Club $15"), null); assertEquals(at(R, "K", 48, "2023-05-01", "K"), null);
});
Deno.test("change: an extra on its own is a change, and long names of extras aren't cut off", () => {
  const next = "Kickstarter + Black Belt Club + Kickboxing + Tricking + X-treme Team", p = planOf([{ ...sam, next, to: 113 }, ava], "a week"); assert(p.ok); assertEquals([p.next, p.week], [next, 161]);
});
