// 29 Dec 2026: the one-off "no 6pm class today" text to Concord families: exact words, today only, one per mobile, Concord only.
import { assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const X = await import("../../functions/_shared/xmashours.ts");
Deno.test("Concord 6pm text", () => {
  assertEquals(X.c6Text("Stephanie"), "Hi Stephanie, AMA Concord has no 6pm class today (Tuesday 29 December) due to our Christmas and New Year closures. Classes are on from 4pm to 6pm only. Christmas opening hours: https://ama-os.train-ama.com/christmas/concord/ Any questions, just reply to this message. AMA team");
  assertEquals([X.c6Open("2026-12-29", "14:35"), X.c6Open("2026-12-29", "17:30"), X.c6Open("2026-12-29", "09:59"), X.c6Open("2026-12-30", "14:35"), X.c6Open("2027-12-29", "14:35")], [true, false, false, false, false]);
  assertEquals(X.c6List([{ school: "Concord", Mobile: "+61400000001", Parent: "Sally-Anne Test" }, { school: "Concord", Mobile: "0400 000 001", Parent: "Other" }, { school: "Sydenham", Mobile: "0400000002", Parent: "No" }, { school: "Concord", Mobile: "0298765432", Parent: "Landline" }, { school: "Concord", Mobile: "0400000003", Parent: "" }]),
    [{ mobile: "0400000001", first: "Sally-Anne" }, { mobile: "0400000003", first: "" }]);
});
