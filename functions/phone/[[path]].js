// 22 Dec 2026 (Tate): the Yealink desk phones' Sign In / Sign Out screens, at /phone/<key>/<step>/<arg>. A Yealink can only send what's typed
// in the web address; Supabase logs web addresses, so this moves the key and PIN into a POST body for amaos-phone. Never log the request here.
// Cloudflare Pages runs this for /phone/* only; every other page is still a plain file from site/.
const FN = 'https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/amaos-phone';
const HEAD = { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store' };

export async function onRequestGet({ request, params }) {
  const [key = '', step = '', arg = ''] = params.path || [];
  const pin = new URL(request.url).searchParams.get('pin') || '';
  try {
    const r = await fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, step, arg, pin }) });
    if (r.ok) return new Response(await r.text(), { headers: HEAD });
  } catch (_) { /* the message below */ }
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<YealinkIPPhoneTextScreen Beep="yes" Timeout="8">\n<Title>AMA OS</Title>\n<Text>AMA OS isn\'t answering. Try again in a minute.</Text>\n</YealinkIPPhoneTextScreen>', { headers: HEAD });
}
