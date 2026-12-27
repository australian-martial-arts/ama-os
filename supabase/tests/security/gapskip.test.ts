// 27 Dec 2026: "Not needed" on What Kate couldn't answer (gapskip.ts)
import { assertEquals } from "jsr:@std/assert@1";
import { type Skip, skipEdit, skipFor } from "../../functions/_shared/gapskip.ts";
const on = (q: string, keys: string[] = []) => skipEdit([], { op: "skip", q, keys }, "Tate", "now")!;
Deno.test("not needed hides the same question, whatever the punctuation, and no other", () => {
  const l = on("What time does the student's current class start?");
  assertEquals(skipFor({ q: "What time does the student’s current class start", ids: ["9"] }, l)?.by, "Tate");
  assertEquals(skipFor({ q: "Can memberships be paid in cash?", ids: ["1"] }, l), undefined);
});
Deno.test("reworded group of the same calls stays hidden; a new call shows it again", () => {
  const l = on("Pay in cash?", ["1|cash ok", "2|can i pay cash"]);
  assertEquals(!!skipFor({ q: "Can memberships be paid in cash?", ids: ["1", "2"], keys: ["1|cash ok", "2|can i pay cash"] }, l), true);
  assertEquals(!!skipFor({ q: "Can memberships be paid in cash?", ids: ["1", "3"], keys: ["1|cash ok", "3|cash"] }, l), false);
});
Deno.test("put back, twice pressed, and bad input", () => {
  const l: Skip[] = on("Pay in cash?");
  assertEquals(skipEdit(l, { op: "skip", q: "pay in cash" }, "Mark", "later")!.length, 1);
  assertEquals(skipEdit(l, { op: "back", q: "Pay in cash?" }, "Tate", "now"), []);
  assertEquals(skipEdit(l, { op: "back", q: "Other" }, "Tate", "now"), null);
  assertEquals(skipEdit(l, { op: "skip", q: " ?" }, "Tate", "now"), null);
});
