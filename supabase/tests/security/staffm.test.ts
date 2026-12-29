// 29 Dec 2026: Staff management in AMA OS (_shared/staffm.ts): the parts that don't need the sheet or Deputy
import { assertEquals } from "jsr:@std/assert@1";
import { dateOf, meOf, profilesFrom, recordsFrom, relFrom } from "../../functions/_shared/staffm.ts";

Deno.test("staff management: sheet dates in any of the hub's formats", () => {
  assertEquals([dateOf("2026-12-29"), dateOf("29/12/2026 14:03:00"), dateOf("1/2/2027"), dateOf("")], ["2026-12-29", "2026-12-29", "2027-02-01", ""]);
});
Deno.test("staff management: profiles and records read like the hub (row numbers, blank rows skipped, Open by default)", () => {
  const P = profilesFrom([["Deputy id"], ["12", "Ann Lee", "7", "Mark L", "Instructor", "1/2/2025", "2027-01-10", "", "", "note"], [""], ["13", "Bo"]]);
  assertEquals([P[12].row, P[12].mgr, P[12].start, P[12].wwcc, P[13].row, P[13].mgr], [2, 7, "2025-02-01", "2027-01-10", 4, 0]);
  const R = recordsFrom([["Id"], ["SR1", "29/12/2026 10:00:00", "12", "Ann Lee", "PIP", "t", "d", "", "2027-01-05", "Mark", ""], ["", "x"]]);
  assertEquals(R.length, 1); assertEquals([R[0].row, R[0].sid, R[0].at, R[0].status, R[0].due], [2, 12, "2026-12-29", "Open", "2027-01-05"]);
});
Deno.test("staff management: who is signed in (full name, else the only person with that first name)", () => {
  const people = [{ id: 1, name: "Tate Heggaton-Klenner" }, { id: 2, name: "Sam A" }, { id: 3, name: "Sam B" }];
  assertEquals(meOf("Tate", people)?.id, 1); assertEquals(meOf("Sam B", people)?.id, 3); assertEquals(meOf("Sam", people), null);
});
Deno.test("staff management: late and missed clock-ons, managers skipped", () => {
  const now = 1_800_000_000, names = { "5": "Ann Lee", "6": "Mark L" };
  const ro = [{ Employee: 5, StartTime: now - 86400 }, { Employee: 5, StartTime: now - 2 * 86400 }, { Employee: 6, StartTime: now - 86400 }];
  const ts = [{ Id: 1, Employee: 5, StartTime: now - 86400 + 600 }];
  const r = relFrom(ro, ts, [], names, now);
  assertEquals([r["5"].shifts, r["5"].late30, r["5"].none30, r["6"]], [2, 1, 1, undefined]);
});
Deno.test("staff management: uploaded file names are made safe", async () => {
  const { fileName } = await import("../../functions/_shared/staffm.ts");
  assertEquals([fileName("../a/b:c?.pdf"), fileName(""), fileName("WWCC  card.jpg")], [".. a b c .pdf", "file", "WWCC card.jpg"]);
});
