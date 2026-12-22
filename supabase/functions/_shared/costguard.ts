// 22 Dec 2026 (bill review, limits approved by Tate): spending limits on everything that costs money per use, checked on the server.
// The numbers are defaults; settings 'cost_limits' (a JSON object with any of these keys) overrides them without a deploy.
// Every *_on is an off switch for that paid feature.
import { sql } from "./amaos.ts";
export { aiCtx, aiWho } from "./aictx.ts";

export const LIMITS = {
  ai_on: true,              // every Claude call
  ai_staff_hour: 30,        // Claude calls per staff member per hour
  ai_staff_day_usd: 10,     // per staff member per day (US$)
  ai_app_day_usd: 40,       // the whole app per day (US$); normal use is under $1
  builders_on: true,        // the BJJ / Black Belt Club / paths course builders
  builder_tries: 3,         // tries per piece, then it waits for a person
  mh_ai_on: true,           // Member Hub video check
  mh_ai_child_day: 3, mh_ai_day: 100,
  textcode_num_day: 10, textcode_ip_hour: 10, textcode_day: 300, // Member Hub sign-in texts
  kate_links_day: 50,       // texts Kate sends in a day
  tv_file_mb: 50,           // TV media upload size
  sms_max_segments: 4,      // automated texts (approved at 3; 4 because one real Kate booking-link text, with the camp days on the link, was 4 parts)
};
export type Limits = typeof LIMITS;
let cache: { at: number; v: Limits } | null = null;
export async function limits(): Promise<Limits> {
  if (cache && Date.now() - cache.at < 60_000) return cache.v;
  let o: Partial<Limits> = {};
  try { const r = await sql`select value from ama_os.settings where key = 'cost_limits'`; const v = r[0]?.value; o = (typeof v === "string" ? JSON.parse(v) : v) ?? {}; } catch (_) { /* defaults */ }
  const v = { ...LIMITS } as Record<string, unknown>;
  for (const k of Object.keys(LIMITS)) { const x = (o as Record<string, unknown>)[k]; if (typeof x === typeof (LIMITS as Record<string, unknown>)[k]) v[k] = x; }
  cache = { at: Date.now(), v: v as Limits }; return cache.v;
}
export function clearLimitsCache() { cache = null; }


// US$ per million tokens [in, out]; cache reads at 10% of input, cache writes at 125%
const PRICE: Record<string, [number, number]> = { haiku: [0.10, 0.50], sonnet: [2, 10], opus: [4, 20], fable: [8, 40] };
export const priceOf = (m: string) => PRICE[/haiku/.test(m) ? "haiku" : /opus/.test(m) ? "opus" : /fable|mythos/.test(m) ? "fable" : "sonnet"];
const usd = () => sql`(case when model ~ 'haiku' then 0.10 when model ~ 'opus' then 4 when model ~ 'fable|mythos' then 8 else 2 end * (in_tok + cache_read * 0.1 + cache_write * 1.25)
  + case when model ~ 'haiku' then 0.50 when model ~ 'opus' then 20 when model ~ 'fable|mythos' then 40 else 10 end * out_tok) / 1e6`;

/** Before a Claude call: null to go ahead, or the message to show. Sydney day. */
export async function aiAllowed(who: string): Promise<string | null> {
  const L = await limits();
  if (!L.ai_on) return "AI is switched off just now. Ask Tate.";
  const day = sql`at >= (date_trunc('day', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney')`;
  const [a] = await sql`select coalesce(sum(${usd()}), 0)::float as d from ama_os.ai_usage where ${day}`;
  if (Number(a.d) >= L.ai_app_day_usd) return "AI limit for today reached for the whole of AMA OS. It starts again tomorrow. Ask Tate if it's urgent.";
  if (!who) return null;
  const [m] = await sql`select coalesce(sum(${usd()}) filter (where ${day}), 0)::float as d, count(*) filter (where at > now() - interval '1 hour')::int as h
    from ama_os.ai_usage where who = ${who} and at > now() - interval '1 day'`;
  if (Number(m.h) >= L.ai_staff_hour) return "You've reached the AI limit for this hour (" + L.ai_staff_hour + " requests). Try again a bit later.";
  if (Number(m.d) >= L.ai_staff_day_usd) return "You've reached your AI limit for today. It starts again tomorrow. Ask Tate if it's urgent.";
  return null;
}

/** SMS segments: 160 / 153 per part in plain text, 70 / 67 with emoji or other non-GSM characters. */
export function smsSegments(t: string) {
  const gsm = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/.test(t);
  const n = t.length + (gsm ? (t.match(/[\^{}\\[~\]|€]/g) || []).length : 0); // UTF-16 units: an emoji takes 2
  return gsm ? (n <= 160 ? 1 : Math.ceil(n / 153)) : (n <= 70 ? 1 : Math.ceil(n / 67));
}

/** Course builders (BJJ, Black Belt Club, training paths): may this piece be tried again automatically? Counts the try.
 * After builder_tries tries it waits for a person (a manual "run this piece again" resets it). False when builders are switched off. */
export async function builderOk(key: string): Promise<boolean> {
  const L = await limits(); if (!L.builders_on) return false;
  const r = await sql`insert into ama_os.cache (key, data, at) values (${"aitries:" + key}, '1'::jsonb, now())
    on conflict (key) do update set data = to_jsonb(coalesce((ama_os.cache.data #>> '{}')::int, 0) + 1), at = now() returning (data #>> '{}')::int as n`;
  return Number(r[0]?.n) <= L.builder_tries;
}
export async function builderReset(key: string) { await sql`delete from ama_os.cache where key = ${"aitries:" + key}`; }
export async function buildersOn() { return (await limits()).builders_on; }
