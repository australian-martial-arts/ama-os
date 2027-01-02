import { assertEquals } from "jsr:@std/assert@1";
import { mains, whose } from "../../functions/_shared/famsubs.ts";
const sub = (name: string, o = {}) => ({ id: name, name, amt: 100, freq: "week", start: "2026-01-01", end: "", next: "", nextAmt: 0, live: true, ...o });
// the first person holds the membership; the rest have none unless given
const fam = (label: string, names: string[], splits: [string, string[]][] = [], changed = false) => { const kids = names.map((name, i) => ({ mid: String(i), name: name + " Test", subs: i ? [] : [sub(label)] }));
  const w = whose(kids, [], splits.length ? [{ changed, kids: splits.map(([n, L]) => ({ name: n + " Test", items: L.map((name) => ({ name })) })) }] : []);
  return kids.map((k) => { const x = w.get(k.mid)!; return x.subs.map((y) => y.name + (y.by ? " @" + y.by.split(" ")[0] : "")).join("|") || (x.pays.length ? "pays " + x.pays.join() : x.ask ? "ask" : "-"); }); };
Deno.test("how many memberships a label holds", () => {
  for (const [t, n] of [["3 X Kickstarter (Michael, Annette, Aaron)", 3], ["2x Kickstarter + 2x BBC", 2], ["Kickstarter X2", 2], ["1xwk, Kickstarter + 2bbc", 2], ["2x 1pw", 2], ["KS (K) + 3x 1pw", 4], ["Once Per Week X 2", 2], ["Kickstarter X2 (44,48) + bbc", 2], ["Unlimited X 3", 3], ["2x Once Per Week $27 Each + 2x BBC", 2], ["BBC", 0], ["Online Sign Up", 0], ["2x 1 Per Fortnight", 2], ["2 X 1/wk  (Carolina & John)", 2], ["Kickstarter 4x", 4], ["2x Kickstarer", 2], ["One Class Per Week X2", 2]] as [string, number][]) assertEquals([t, mains(t)], [t, n]);
});
Deno.test("names in the label: everyone it is for", () => {
  assertEquals(fam("3 X Kickstarter (Michael, Annette, Aaron)", ["Annette", "Michael", "Aaron"]), ["Kickstarter", "Kickstarter @Annette", "Kickstarter @Annette"]);
  assertEquals(fam("Kickstarter(Adele) + Once Per Week (Giulia)", ["Adele", "Giulia"]), ["Kickstarter", "Once Per Week @Adele"]);
  assertEquals(fam("Cruz (Kickstarter + BBC + JXT) + Lolo (Once Per Week + BBC)", ["Cruz", "Lolo"]), ["Kickstarter + BBC + JXT", "Once Per Week + BBC @Cruz"]);
  assertEquals(fam("Marisa Kickstarter", ["Pamela", "Marisa"]), ["pays Marisa", "Kickstarter @Pamela"]);
  assertEquals(fam("Jonny KS + BBC And Yasmin Gold", ["Jonny", "Yasmin"])[1], "Jonny KS + BBC And Yasmin Gold @Jonny"); // too messy to split, so EFC's own words
  assertEquals(fam("David 1 per week", ["Tali", "David"]), ["pays David", "1 per week @Tali"]);
  assertEquals(fam("1x Kickstarter (leon)", ["Leon", "Liana"]), ["1x Kickstarter (leon)", "-"]);
});
Deno.test("only a count: shown for all when it matches the family, otherwise not guessed", () => {
  assertEquals(fam("Kickstarter X2", ["A", "B"]), ["Kickstarter", "Kickstarter @A"]);
  assertEquals(fam("2x Kickstarter + 1x BBC (Ann)", ["Ann", "Bo"]), ["2x Kickstarter + 1x BBC (Ann)", "2x Kickstarter + 1x BBC (Ann) @Ann"]);
  assertEquals(fam("2x Kickstarter", ["Ann", "Bo", "Cy"]), ["2x Kickstarter", "ask", "ask"]);
  assertEquals(fam("Kickstarter", ["Ann", "Bo"]), ["Kickstarter", "-"]); assertEquals(fam("Online Sign Up", ["Ann", "Bo"]), ["Online Sign Up", "-"]);
});
Deno.test("the worked-out breakdown comes first, unless the payments changed since", () => {
  const S: [string, string[]][] = [["Ann", ["Kickstarter", "BBC"]], ["Bo", ["Kickstarter"]]];
  assertEquals(fam("2x Kickstarter + 1x BBC (Ann)", ["Ann", "Bo"], S), ["Kickstarter + Black Belt Club", "Kickstarter @Ann"]);
  assertEquals(fam("2x Kickstarter", ["Ann", "Bo", "Cy"], S), ["Kickstarter + Black Belt Club", "Kickstarter @Ann", "-"]);
  assertEquals(fam("Kickstarter", ["Ann", "Bo"], [["Bo", ["Kickstarter"]]]), ["pays Bo", "Kickstarter @Ann"]);
  assertEquals(fam("2x Kickstarter", ["Ann", "Bo", "Cy"], S, true), ["2x Kickstarter", "ask", "ask"]);
});
Deno.test("someone with their own keeps it, and a parent's account that doesn't train covers the students", () => {
  const kids = [{ mid: "1", name: "Ava Test", subs: [sub("Old", { live: false })] }, { mid: "2", name: "Leo Test", subs: [] }, { mid: "3", name: "Max Test", subs: [sub("Teens")] }];
  const deb = (name: string, enrolled = false, o = {}) => { const w = whose(kids, [{ name: "Deb Test", enrolled, from: ["1", "2", "3"], subs: [sub(name, o)] }]); return [...w.values()].map((x) => x.subs.filter((y) => y.live).map((y) => y.name + (y.by ? "@" + y.by : "")).join()); };
  assertEquals(deb("Ava and Leo"), ["Ava and Leo@Deb Test", "Ava and Leo@Deb Test", "Teens"]); assertEquals(deb("Family plan"), ["Family plan@Deb Test", "Family plan@Deb Test", "Teens"]);
  assertEquals(deb("Adults", true), ["", "", "Teens"]); assertEquals(deb("Ava", false, { live: false }), ["", "", "Teens"]);
  assertEquals(whose(kids, []).get("1")!.subs.length, 1); // the ended one stays
});
