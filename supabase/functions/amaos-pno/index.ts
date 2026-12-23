// amaos-pno (23 Dec 2026): the public side of Parents' Night Out, in place of the hub's doPost kinds pnoinfo, pnobook and pnoref.
// The booking page (site/pno/valentines-2027.html) posts here. No sign-in (deployed with --no-verify-jwt). Same requests and answers as the hub.
// While the night isn't open (ama_os.pno_nights.open), pnobook only takes TEST bookings from a ?preview=1 page. See _shared/pno.ts.
import { sql } from "../_shared/amaos.ts";
import { pnoBook, pnoInfo, pnoRef } from "../_shared/pno.ts";

type Row = Record<string, unknown>;
const HEAD = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEAD });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...HEAD, "content-type": "application/json" } });
  try {
    const b = await req.text().then((t) => JSON.parse(t || "{}")).catch(() => ({})) as Row, kind = String(b.kind ?? b.act ?? "");
    if (kind === "pnoinfo") return json(await pnoInfo());
    if (kind === "pnoref") return json(await pnoRef(b.ref));
    if (kind === "pnobook") {
      if (String(b.website ?? "")) return json({ ok: false, error: "Please try again." }); // spam trap
      const k = "pnobk_" + String(b.mobile ?? "").replace(/\D/g, "").slice(-9); // at most 5 bookings from one mobile in 10 minutes
      const n = await sql`insert into ama_os.cache (key, data, at) values (${k}, '{"n": 1}'::jsonb, now())
        on conflict (key) do update set data = case when ama_os.cache.at > now() - interval '10 minutes' then jsonb_build_object('n', coalesce((ama_os.cache.data->>'n')::int, 0) + 1) else '{"n": 1}'::jsonb end,
          at = case when ama_os.cache.at > now() - interval '10 minutes' then ama_os.cache.at else now() end returning (data->>'n')::int as n`;
      if (Number(n[0]?.n) > 5) return json({ ok: false, error: "Too many bookings from this mobile in a short time. Please call us on (02) 9569 1943." });
      return json(await pnoBook(b));
    }
    return json({ ok: false, error: "Unknown request" });
  } catch (e) {
    console.log("amaos-pno " + String((e as Error).stack ?? e).slice(0, 400));
    return json({ ok: false, error: "Something went wrong. Please call us on (02) 9569 1943." });
  }
});
