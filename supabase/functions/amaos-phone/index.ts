// amaos-phone (22 Dec 2026, Tate: "Record who's on"): the Sign In and Sign Out screens on the Yealink desk phones. Public (deployed with
// --no-verify-jwt): each phone's link carries its own random key, and signing in needs the person's AMA OS PIN (amaos-pin, with its lockouts).
// POST only, called by functions/phone/[[path]].js on Cloudflare, so the key and PIN stay in the body and out of Supabase's request logs.
import { phoneScreen } from "../_shared/phonedesk.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Use POST.", { status: 405 });
  const xml = (b: string) => new Response(b, { headers: { "content-type": "text/xml; charset=utf-8", "cache-control": "no-store" } });
  try { return xml(await phoneScreen(await req.json().catch(() => ({})))); }
  catch (e) {
    console.error("amaos-phone", String(e).slice(0, 160));
    return xml('<?xml version="1.0" encoding="UTF-8"?>\n<YealinkIPPhoneTextScreen Beep="yes" Timeout="8">\n<Title>AMA OS</Title>\n<Text>Something went wrong. Try again in a minute.</Text>\n</YealinkIPPhoneTextScreen>');
  }
});
