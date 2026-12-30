import { assertEquals } from "jsr:@std/assert@1";
import { same } from "../../functions/_shared/efcnotes.ts";
Deno.test("payment notes: skipped when the family's payments changed", () => {
  const e = { a: ["p1|70"], b: [] as string[] };
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 70 }]], ["b", []]])), true);
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 75 }]]])), false);
  assertEquals(same(e, new Map([["a", []]])), false);
  assertEquals(same(e, new Map([["a", [{ i: "p1", a: 70 }]], ["b", [{ i: "p2", a: 48 }]]])), false);
});
