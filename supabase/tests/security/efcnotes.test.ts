import { assertEquals } from "jsr:@std/assert@1";
import { same, splitOf, stillPays } from "../../functions/_shared/efcnotes.ts";
import { splitOk } from "../../functions/_shared/gates.ts";
Deno.test("payment notes: skipped when the family's payments changed", () => {
  const e = { a: ["p1|70"], b: [] as string[] };
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 70 }]], ["b", []]])), true);
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 75 }]]])), false);
  assertEquals(same(e, new Map([["a", []]])), false);
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 70 }]], ["b", [{ i: "p2", a: 48 }]]])), false);
});
Deno.test("payment notes: a stored note back into each student's items", () => {
  const o = splitOf('EFC payments, 30 Dec 2026\nBob Sample: Kickstarter $50 pw, BBC $20 pw\nKai Sample: Once a week $30.50 pw\nFamily total: $100.50 pw\nPaid as $201 a fortnight on Bob Sample\'s account (EFC label: "KS: 2 pw, BBC").\nSplit is an estimate, EFC only stores the total.', false);
  assertEquals(o.kids, [{ name: "Bob Sample", items: [{ name: "Kickstarter", amt: 50 }, { name: "BBC", amt: 20 }], week: 70 }, { name: "Kai Sample", items: [{ name: "Once a week", amt: 30.5 }], week: 30.5 }]);
  assertEquals([o.asOf, o.week, o.how], ["30 Dec 2026", 100.5, "Split is an estimate, EFC only stores the total."]);
  assertEquals(o.paid.startsWith("Paid as $201"), true);
});
Deno.test("payment notes: the family page only warns on a real change", () => {
  const b = 'Paid as $70 a week on Bob\'s account (EFC label: "KS + BBC").', e = { a: ["p1|70"] }, n = (i: string, a: number, d: string) => new Map([["a", [{ i, a, d }]]]);
  assertEquals([stillPays(b, e, n("p1", 70, "KS + BBC")), stillPays(b, e, n("p2", 70, "KS + BBC ")), stillPays(b, e, n("p1", 75, "KS + BBC")), stillPays(b, e, n("p1", 70, "Gold")), stillPays(b, e, new Map())], [true, true, false, false, false]);
});
Deno.test("what they pay for: admins and up only, and only with the family page", () => {
  const ok = (role: string, perms: string[]) => splitOk({ role, perms });
  assertEquals([ok("admin", ["s.family"]), ok("full", ["admin"]), ok("instructor", ["admin"])], [true, true, true]);
  assertEquals([ok("admin", []), ok("junior", ["s.family"]), ok("instructor", ["s.family"]), ok("marketing", ["s.family"])], [false, false, false, false]);
});
