// amaos-camp (22 Dec 2026, Tate: "put it all in OS"): the public side of the holiday camp, in place of the hub's doPost kinds
// campinfo, campbook and campref (the summer camp page, site/camp/summer-2027.html, posts here once its CAMP_ON_AMAOS is true).
// No sign-in (deployed with --no-verify-jwt). The same requests and answers as the hub:
//   campinfo  {}                         the camp days, themes, how busy each day is (never numbers), prices
//   campref   {ref}                      a friend's link: the inviting family's children (first names) and days
//   campbook  {first, last, mobile, ...} a booking: a Square payment link (the booking is made once Square has the payment)
//   campstaff {t, save?, yes?}           a staff member's camp availability from their personal AMA OS link
// While the camp switch (ama_os.settings camp_native) is OFF, campbook is refused ("not live"): the hub still takes the bookings.
// campinfo and campref then answer from the hub's copy, and nothing is written.
import { sql } from "../_shared/amaos.ts";
import { campBook, campInfo, campOn, campRef, campStaffPublic } from "../_shared/camp.ts";

type Row = Record<string, unknown>;
const HEAD = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" }; // public, no cookies (as the hub's URL)
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEAD });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...HEAD, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Row, kind = String(b.kind ?? b.act ?? "");
    if (kind === "campinfo") return json(await campInfo());
    if (kind === "campref") return json(await campRef(b.ref));
    if (kind === "campstaff") { if (!(await campOn())) return json({ ok: false, error: "This link is not active yet. Ask Busra." }); return json(await campStaffPublic(b)); }
    if (kind === "campbook") {
      if (!(await campOn())) return json({ ok: false, notLive: true, error: "Online booking isn't open here yet. Please call us on (02) 9569 1943." });
      if (String(b.website ?? "")) return json({ ok: false, error: "Please try again." }); // spam trap (as the hub)
      const k = "campbk_" + String(b.mobile ?? "").replace(/\D/g, "").slice(-9); // at most 5 bookings from one mobile in 10 minutes (as the hub)
      const n = await sql`insert into ama_os.cache (key, data, at) values (${k}, '{"n": 1}'::jsonb, now())
        on conflict (key) do update set data = case when ama_os.cache.at > now() - interval '10 minutes' then jsonb_build_object('n', coalesce((ama_os.cache.data->>'n')::int, 0) + 1) else '{"n": 1}'::jsonb end,
          at = case when ama_os.cache.at > now() - interval '10 minutes' then ama_os.cache.at else now() end returning (data->>'n')::int as n`;
      if (Number(n[0]?.n) > 5) return json({ ok: false, error: "Too many bookings from this mobile in a short time. Please call us on (02) 9569 1943." });
      return json(await campBook(b));
    }
    return json({ ok: false, error: "Unknown request" });
  } catch (e) {
    console.log("amaos-camp " + String((e as Error).stack ?? e).slice(0, 400));
    return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) });
  }
});
