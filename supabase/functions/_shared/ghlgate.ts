// 26 Dec 2026 (Tate: "Fix GHL rate limits"): GHL lets one location make only so many requests in a burst, shared by AMA OS, the hub and the
// Toolkit. When AMA OS asked too fast, GHL answered 429 and the text, call and enquiry checks failed (a few times an hour). Every GHL request
// from AMA OS now goes through this gate: at most 6 at once per running function, and a 429 waits (as GHL asks, at most 4 seconds) and tries
// again, twice at most. A request GHL refused with 429 was not acted on, so trying it again can't send anything twice.
const real = globalThis.fetch.bind(globalThis);
const MAX = 6, waiting: (() => void)[] = [];
let busy = 0;
const take = () => busy < MAX ? (busy++, Promise.resolve()) : new Promise<void>((ok) => waiting.push(() => { busy++; ok(); }));
const give = () => { busy--; const w = waiting.shift(); if (w) w(); };
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
export const ghlGate = { refused: 0, retried: 0 };
const g = globalThis as unknown as { __ghlGate?: boolean };
if (!g.__ghlGate) {
  g.__ghlGate = true;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes("leadconnectorhq.com") || input instanceof Request || (init?.body != null && typeof init.body !== "string")) return await real(input, init);
    for (let i = 0; ; i++) {
      await take(); let r: Response; try { r = await real(input, init); } finally { give(); }
      if (r.status !== 429) return r;
      if (i >= 2 || init?.signal?.aborted) { ghlGate.refused++; console.log("GHL 429 after " + (i + 1) + " tries: " + new URL(url).pathname); return r; }
      ghlGate.retried++;
      const ra = Number(r.headers.get("retry-after")); await r.body?.cancel().catch(() => {});
      await sleep(Math.min(ra > 0 ? ra * 1000 : 1200 * (i + 1) + Math.random() * 800, 4000));
    }
  };
}
