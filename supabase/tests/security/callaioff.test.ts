// 29 Dec 2026: calls keep being tried while the AI is off; a real fault still counts as a try.
import { assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const { aiOff } = await import("../../functions/_shared/callai.ts");
Deno.test("the AI being off doesn't use up a call's tries", () => {
  for (const m of ["AI 400 You have reached your specified API usage limits. You will regain access on 2027-01-01", "AI 400 Your credit balance is too low", "AI 429 Too many", "AI 529 Overloaded"]) assertEquals(aiOff(m), true, m);
  for (const m of ["AI 400 prompt is too long", "AI 401 invalid x-api-key", "Unexpected end of JSON input", "GHL 500 x"]) assertEquals(aiOff(m), false, m);
});
