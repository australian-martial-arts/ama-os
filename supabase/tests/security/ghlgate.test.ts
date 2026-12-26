// 26 Dec 2026: the GHL gate (no network: a fake GHL that says 429 first)
import { assertEquals } from "jsr:@std/assert@1";
let calls = 0, inFlight = 0, most = 0, mode = "429once";
globalThis.fetch = (async (input: string | URL | Request) => {
  const u = String(input instanceof Request ? input.url : input);
  if (!u.includes("leadconnectorhq")) return new Response("other");
  calls++; inFlight++; most = Math.max(most, inFlight); await new Promise((r) => setTimeout(r, 20)); inFlight--;
  if (mode === "429once" && calls === 1) return new Response("slow down", { status: 429, headers: { "retry-after": "0" } });
  if (mode === "always") return new Response("slow down", { status: 429 });
  return new Response("{}", { status: 200 });
}) as typeof fetch;
const { ghlGate } = await import("../../functions/_shared/ghlgate.ts");
Deno.test("a 429 is tried again and then works", async () => {
  const r = await fetch("https://services.leadconnectorhq.com/conversations/search");
  assertEquals([r.status, calls, ghlGate.retried], [200, 2, 1]);
});
Deno.test("no more than 6 at once", async () => {
  mode = "ok"; calls = 0; most = 0;
  await Promise.all(Array.from({ length: 20 }, () => fetch("https://services.leadconnectorhq.com/contacts/x")));
  assertEquals([calls, most <= 6], [20, true]);
});
Deno.test("gives up after 3 tries, other sites untouched", async () => {
  mode = "always"; calls = 0;
  assertEquals((await fetch("https://services.leadconnectorhq.com/forms/submissions")).status, 429);
  assertEquals(calls, 3);
  assertEquals(await (await fetch("https://example.com/")).text(), "other");
});
