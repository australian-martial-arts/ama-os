// The joining form's emergency contact under Other contacts in EFC (_shared/efccontact.ts). Invented people and a stand-in EFC household.
import { assertEquals, assertMatch } from "jsr:@std/assert@1";
import { readEmergency, saveEmergency } from "../../functions/_shared/efccontact.ts";
Deno.test("the form's line is read into name, relationship and phone", () => {
  assertEquals(readEmergency("Kim Ng (Grandparent) 0400 000 002"), { first: "Kim", last: "Ng", rel: "Grandparent", phone: "0400000002" });
  assertEquals(readEmergency("Anna Maria De Souza (Aunt or uncle) +61 400 000 002"), { first: "Anna", last: "Maria De Souza", rel: "Aunt or uncle", phone: "0400000002" });
  assertEquals(readEmergency("Nan - 02 9000 0001"), { first: "Nan", last: "Emergency contact", rel: "", phone: "0290000001" }); assertEquals(readEmergency("Jo Lee (Other) +64 21 000 0001")?.phone, "+64210000001");
  for (const x of ["", "Kim Ng", "0400 000 002", "Kim 1234"]) assertEquals(readEmergency(x), null, x);
});
type C = Record<string, unknown>; const E = readEmergency("Kim Ng (Grandparent) 0400 000 002")!;
function house(start: C[], fail = 0) { // the person is shared, the ticks are each member's own
  const people = start.map((c, i) => ({ id: "c" + i, ...c })), own: Record<string, C> = {}, writes: string[] = []; const F = ["relationship", "emergency", "collect", "messages"];
  const view = (m: string, p: C) => ({ ...p, ...Object.fromEntries(F.map((k) => [k, k === "relationship" ? null : false])), ...(own[m + p.id] ?? {}) });
  const put = (m: string, p: C, b: C) => { own[m + p.id] = Object.fromEntries(F.map((k) => [k, b[k] ?? (k === "relationship" ? null : false)])); };
  return { people, own, writes, view, get: (u: string) => { const [, m, , c] = u.split("/"); return Promise.resolve({ code: fail || 200, body: c ? view(m, people.find((p) => p.id === c)!) : people.map((p) => view(m, p)) }); },
    write: (w: string, u: string, b0: unknown) => { const b = b0 as C, [, m, , c] = u.split("/"); writes.push(w); let p = people.find((x) => x.id === c) as C; if (!p) { p = { id: "c" + people.length }; people.push(p as never); } for (const k of ["firstName", "lastName", "email", "telephoneMobile", "town"]) p[k] = b[k] ?? null; put(m, p, b); return Promise.resolve({ code: 200, body: p }); } };
}
Deno.test("added once for the household, ticked on each student, and never twice", async () => {
  const h = house([]), go = (m: string) => saveEmergency(h.get, h.write, m, E, "0400 000 001");
  assertEquals([await go("a"), await go("b"), await go("a")], ["added", "ticked", "there"]); assertEquals(h.people.length, 1); assertEquals(h.writes, ["POST", "PUT"]);
  for (const m of ["a", "b"]) { const c = h.view(m, h.people[0]) as C; assertEquals([c.firstName, c.lastName, c.telephoneMobile, c.relationship, c.emergency, c.collect, c.messages], ["Kim", "Ng", "0400000002", "Grandparent", true, false, false]); }
});
Deno.test("someone already a contact keeps everything they had", async () => {
  const h = house([{ firstName: "Kim", lastName: "Ng", email: "kim@example.com", telephoneMobile: "0400 000 002", town: "Concord" }]); h.own["ac0"] = { relationship: "Nan", emergency: false, collect: true, messages: true };
  assertEquals(await saveEmergency(h.get, h.write, "a", E, ""), "ticked"); const c = h.view("a", h.people[0]) as C; assertEquals([c.email, c.telephoneMobile, c.town, c.relationship, c.emergency, c.collect, c.messages], ["kim@example.com", "0400 000 002", "Concord", "Nan", true, true, true]);
  const two = house([{ firstName: "Pat", lastName: "Ng", telephoneMobile: "0400000002" }]); assertEquals(await saveEmergency(two.get, two.write, "a", E, ""), "added", "a shared number isn't the same person"); assertEquals(two.people.length, 2);
});
Deno.test("the parent isn't added as their own emergency contact, and EFC failing is reported, not thrown", async () => {
  const h = house([]); assertMatch(await saveEmergency(h.get, h.write, "a", E, "+61 400 000 002"), /same number/); assertEquals(h.writes, []);
  const d = house([], 500); assertMatch(await saveEmergency(d.get, d.write, "a", E, ""), /^failed/); assertEquals(d.writes, []); assertMatch(await saveEmergency(() => Promise.reject(new Error("timeout")), d.write, "a", E, ""), /^failed: timeout/);
});
