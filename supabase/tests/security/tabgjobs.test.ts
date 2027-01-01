// The hub's Google jobs in AMA OS (gjobs.ts): what they would write. Made-up people; no database, no Google.
import { assert, assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://x@localhost:1/x");
const G = await import("../../functions/_shared/gjobs.ts");
const NOW = new Date("2026-12-27T01:00:00Z");

Deno.test("calendar: words as the hub's, adds, changes and takes away only its own future events", () => {
  const c = { name: "Sam Test", phone: "+61400000000", email: "", tags: ["promo_1"] }, w = G.calWords("e1", "Dragons", c);
  assertEquals(w, { title: "Sam Test - Dragons", desc: "Trial booking from GoHighLevel.\nPhone: +61400000000\nPromo: member gets free uniform on joining.\n[ghl:e1]" });
  const at = (h: number) => new Date(NOW.getTime() + h * 36e5).toISOString(), ev = (id: string, h: number) => ({ id, ...G.calWords(id, "Dragons", c), start: at(h), end: at(h + 1) });
  const have = [{ ...ev("e1", 2), id: "g1" }, { ...ev("e2", 3), id: "g2" }, { ...ev("e3", 4), id: "g3" }, { ...ev("e4", -1), id: "g4" }, { id: "own", title: "Staff lunch", desc: "", start: at(5), end: at(6) }, { ...ev("e1", 2), id: "g5" }];
  const d = G.calDiff([ev("e1", 2), ev("e2", 9), ev("e9", 5)], have, NOW.getTime());
  assertEquals([d.same, d.add.map((x) => x.id), d.change.map((x) => x.id), d.remove.map((x) => x.id)], [1, ["e9"], ["g2"], ["g3", "g5"]]); // moved e2, cancelled e3, the double g5; e4 has started, the lunch isn't ours
  assertEquals([d.dup, G.calSafe(23 - 16, 16 - 16)], [1, true]); // only the double is a copy, and copies never trip the safety stop
  assert(G.calSafe(10, 3) && G.calSafe(4, 4)); assert(!G.calSafe(20, 15));
});
Deno.test("grading sheet: read as the hub reads it", () => {
  const r = G.gnParse({ Gradings: [["School", "Month", "Year", "Total graded", "Note"], ["Concord", "Sep", "2025", "40", ""], ["Concord", "Sep", "2025", "41", "fixed"], ["", "", "", ""]], Targets: [["School", "Base", "Stretch", "Why"], ["Concord", "10%", "20%", "x"]], "Booking log": [["Date"], ["2026-12-01", "Dec 2026", "Concord", "5", "12"]] });
  assertEquals(r.hist, [{ school: "Concord", month: "Sep", season: "Sep", year: 2025, total: 41, note: "fixed", ord: 20253 }]);
  assertEquals(r.targets.concord, { base: 0.1, stretch: 0.2, why: "x" }); assertEquals(r.log[0].ord, 20264);
});
Deno.test("grading sheet: results only after the day, only when the Toolkit has them, to the right row", () => {
  const T = { Gradings: [["School", "Month", "Year", "Total graded", "White", "Yellow", "Note"], ["Auburn", "Dec", "2026", "9", "", "", ""]] }, k = { location: "West", programme: "Taekwondo", date: "2026-12-11" };
  assertEquals(G.gnResults({ colour: [{ ...k, belt_from: "White Belt" }] }, T, NOW).rows, []);
  assertEquals(G.gnResults({ colour: [{ ...k, date: "2026-12-27", passed: true }] }, T, NOW).rows, []);
  const u = G.gnResults({ colour: [{ ...k, belt_from: "White Belt", passed: true }, { ...k, belt_from: "Yellow Belt", passed: false }] }, T, NOW).rows;
  assertEquals([u.length, u[0].keys, u[0].vals["Total graded"], u[0].vals.white, u[0].vals.yellow, u[0].sig], [1, [["School", "Auburn"], ["Month", "Dec"], ["Year", 2026]], 1, 1, 0, "1/2"]);
  assertEquals(G.gnFind(T.Gradings, u[0].keys), { row: 2, there: true }); assertEquals(G.gnFind(T.Gradings, [["School", "Concord"]]), { row: 3, there: false });
});
Deno.test("signed forms: only a file on a signed record, never for instructors", async () => {
  const id = "abcdefghijklmnopqrstuvwxyz", tab = (n: string) => Promise.resolve(n === "Holds" ? [{ "Agreement PDF": "https://drive.google.com/file/d/" + id + "/view", "Signed at": "" }] : []);
  assertEquals((await G.docOpen({ hubRole: "instructor" }, { fileId: id }, tab)).ok, false);
  assertEquals((await G.docOpen({ hubRole: "full" }, { fileId: id }, tab)).error, "That file is not a signed form.");
  assertEquals((await G.docOpen({ hubRole: "full" }, { fileId: "../../x" }, tab)).error, "No file.");
});
