// 29 Dec 2026 (Tate: "the backup key has space"): the monthly spend limit moves to the backup key; an ordinary rate limit doesn't.
import { assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.env.set("ANTHROPIC_API_KEY_BACKUP", "backup-test");
const { claudeFetch } = await import("../../functions/_shared/claude.ts"), real = globalThis.fetch;
async function run(status: number, message: string) {
  const used: string[] = [];
  globalThis.fetch = ((_u: string, i: RequestInit) => { const k = new Headers(i.headers).get("x-api-key") ?? ""; used.push(k);
    return Promise.resolve(k === "backup-test" ? Response.json({ content: [] }) : Response.json({ type: "error", error: { message } }, { status })); }) as typeof fetch;
  try { const r = await claudeFetch("https://api.anthropic.com/v1/models", { headers: { "x-api-key": "main-test" } }); return [r.status, used.length]; } finally { globalThis.fetch = real; }
}
Deno.test({ name: "Claude's monthly spend limit uses the backup key", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  assertEquals(await run(400, "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), [200, 2]);
  assertEquals(await run(400, "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."), [200, 2]);
  assertEquals(await run(400, "Your credit balance is too low to access the Anthropic API."), [200, 2]);
  assertEquals(await run(429, "This request would exceed your organization's rate limit of 50 requests per minute"), [429, 1], "too many at once isn't doubled");
  assertEquals(await run(400, "messages: at least one message is required"), [400, 1]);
} });
