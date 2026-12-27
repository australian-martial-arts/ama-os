// amaos-bg: AMA OS's heavy background jobs (_shared/bgjobs.ts), away from the staff screens in amaos-dash (27 Dec 2026, "CPU Time exceeded").
// Only the database's timers call it (ama_os.refresh_call, with the refresh key). It has no staff or family screens and answers nothing else.
import { sha256, sql } from "../_shared/amaos.ts";
import { isBgJob } from "../_shared/hubcall.ts";

let keyHash = "", keyAt = 0, queue: Promise<unknown> = Promise.resolve();
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
Deno.serve(async (req) => {
  try {
    const rk = req.headers.get("x-amaos-refresh") ?? ""; if (req.method !== "POST" || !rk) return json({ ok: false, error: "Not allowed." }, 401);
    if (!keyHash || Date.now() - keyAt > 600000) { // kept in memory for 10 minutes, as in amaos-dash
      const want = await sql`select value from ama_os.connections where name = 'REFRESH_KEY'`;
      keyHash = want.length ? await sha256(String(want[0].value)) : ""; keyAt = Date.now();
    }
    if (!keyHash || (await sha256(rk)) !== keyHash) { keyHash = ""; return json({ ok: false, error: "Not allowed." }, 401); }
    const what = String((await req.json().catch(() => ({})) as { what?: string }).what ?? "");
    if (!isBgJob(what)) return json({ ok: false, error: "Not a background job." }, 400);
    // Answer at once and work in the background, one job after another, so the database's shared web-call queue is never held open.
    const job = (queue = queue.then(async () => {
      const t0 = Date.now(); await (await import("../_shared/bgjobs.ts")).bgRun(what); console.log(what + " done " + (Date.now() - t0) + "ms");
    }).catch((e) => console.error("background job", what, String(e))));
    (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(job);
    return json({ ok: true, started: what }, 202);
  } catch (e) { console.error("amaos-bg", String(e)); return json({ ok: false, error: "Something went wrong." }, 500); }
});
