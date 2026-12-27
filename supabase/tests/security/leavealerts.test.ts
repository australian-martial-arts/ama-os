// Leave and cover alerts (leavealerts.ts): the hub's words, who is told and when. Made-up people; nothing is sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const L = await import("../../functions/_shared/leavealerts.ts"), LINK = "https://train.australianmartialarts.com.au/admin";
const need = (o = {}) => ({ id: 5, when: "Wed 3 Feb 4:00pm–7:00pm", school: "Sydenham", role: "Instructor", reason: "Open shift (no one rostered)", hoursAway: 60, cands: [{ name: "Tom Test", hrs: 6 }], ...o });
Deno.test("leave request: one day, a range, and the comment", () => {
  assertEquals(L.leaveText({ DateStart: "2027-02-03T00:00:00+11:00", DateEnd: "2027-02-03T00:00:00+11:00", Comment: " Dentist " }, "tom test", "Annual leave"), 'New leave request: Tom, Wed 3 Feb (Annual leave): "Dentist". Approve or decline in the hub: Payroll & Rostering, Leave. ' + LINK);
  assert(L.leaveText({ DateStart: "2027-02-03", DateEnd: "2027-02-05" }, "Tom", "").includes("Tom, Wed 3 Feb to Fri 5 Feb (leave). Approve")); });
Deno.test("cover: Busra at 3 days, the manager and Busra at 24 hours, each once", () => {
  const run = (o = {}, d: string[] = []) => L.coverAlerts([need(o)], new Set(d), () => 2), a = run()[0];
  assertEquals([a.kind, a.to], ["Cover alert (3 days)", ["busra"]]); assertEquals(a.text, "Shift needs cover: Wed 3 Feb 4:00pm–7:00pm at Sydenham (Instructor), open shift (no one rostered). Options: Tom (6h this wk). Assign in the hub: Payroll & Rostering, Leave. " + LINK);
  assertEquals(run({ hoursAway: 80 }), []); assertEquals(run({}, ["Cover alert (3 days)|5"]), []);
  const b = run({ hoursAway: 20, cands: [] }, ["Cover alert (3 days)|5"])[0]; assertEquals(b.to, ["phu", "busra"]); assert(b.text.includes("No one ticked for this role and school is free. Please sort cover or let Busra know."));
  assert(L.forPerson("busra", b.text).includes("Please sort cover. Assign")); assertEquals(run({ hoursAway: 20 }, ["Cover alert (24h)|5"]), []); });
Deno.test("Grand Master's text and his answer", () => {
  assertEquals(L.headText("Hakan", "2027-02-03", "2027-02-05", "Annual leave", "Trip"), "Hi Grand Master, Hakan would like to request leave from Wed 3 Feb to Fri 5 Feb (Annual leave): 'Trip'. Reply YES to approve or NO to decline. Thank you.");
  assertEquals(["Yes", "ok thanks", "No", "not now", "who is this", "nobody told me", "yesterday?"].map(L.answer), ["yes", "yes", "no", "no", "", "", ""]); });
