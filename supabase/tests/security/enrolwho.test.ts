// Enrolling after payment never touches a profile that's already training, even if the payment is on it and the form had the wrong name (2 Jan 2027).
import { assertEquals } from "jsr:@std/assert@1";
Deno.test("a current member's classes are never replaced", async () => {
  for (const sc of ["CONCORD"]) { Deno.env.set("EFC_KEY_" + sc, "x"); Deno.env.set("EFC_API_KEY_" + sc, "x"); }
  const { enrolFamily } = await import("../../functions/_shared/efcenrol.ts"), real = globalThis.fetch, writes: string[] = [];
  const M: Record<string, Record<string, unknown>> = { sam: { id: "sam", firstName: "Sam", lastName: "Lee", status: "enrolled" }, lead: { id: "lead", firstName: "Jo", lastName: "Lee", status: "prospective" } };
  globalThis.fetch = ((u: string, o?: RequestInit) => { const p = new URL(String(u)).pathname, m = o?.method ?? "GET", J = (b: unknown) => Promise.resolve(new Response(JSON.stringify(b), { status: 200 })), id = p.split("/members/")[1]?.split("/")[0] ?? "";
    if (m !== "GET") { writes.push(m + " " + p.replace(/^.*\/members/, "")); return J({ id: "new" + writes.length }); }
    if (p.endsWith("/identity")) return J({ locations: [{ id: "L" }] }); if (p.endsWith("/programmes")) return J([{ id: "p1", name: "Taekwondo" }]); if (p.endsWith("/groups")) return J([]);
    if (p.endsWith("/query")) return J({ records: Object.values(M) }); if (p.endsWith("/enrolment")) return J({ status: M[id]?.status }); return J(M[id] ?? {}); }) as typeof fetch;
  try {
    const fam = { first: "Kim", last: "Lee", phone: "0400000001", email: "k@example.com" }, kid = (name: string) => ({ name, dob: "2016-01-01", code: "K", art: "Taekwondo" }), run = async (head: string, students: unknown[]) => { writes.length = 0; const r = await enrolFamily({ school: "Concord", head, data: { fam, students, start: "" } }, false) as unknown as { students?: { member: string; already?: boolean; created?: boolean }[]; wait?: string }; return r; };
    const old = globalThis.fetch; globalThis.fetch = ((u: string, o?: RequestInit) => String(u).endsWith("/sign-up") ? Promise.resolve(new Response('{"state":"complete"}', { status: 200 })) : old(u, o)) as typeof fetch;
    const wrong = await run("sam", [kid("Ben Lee"), kid("Sam Lee")]); assertEquals(writes.filter((w) => w.includes("/sam")), [], "the wrong name on the payer's profile changes nothing there");
    assertEquals(wrong.students!.map((x) => [x.member === "sam", !!x.already, !!x.created]), [[false, false, true], [true, true, false]]);
    const fresh = await run("lead", [kid("Jo Lee")]); assertEquals(fresh.students![0].member, "lead"); assertEquals(writes.some((w) => w === "PUT /lead/enrolment/enrol"), true, "an ordinary new student still is enrolled");
  } finally { globalThis.fetch = real; }
});
