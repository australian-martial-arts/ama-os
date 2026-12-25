// 23 Dec 2026 (Mark: "let's get it done"): the after-trial thank-you text (9am, attended yesterday, no recommendation yet) and the
// Close the sale day 7 email and day 14 text (10am), hub s3Thanks_ / s3Chase_, sent by AMA OS once "Close the sale texts" is switched to
// AMA OS in Automations (the hub stops at the same moment: AMAOS_OWNS closesale). Same words and email as the hub (copied below as they
// are). The hub kept its own record of what it sent, which AMA OS cannot see, so for anything from before the switch AMA OS checks the hub's
// GHL notes first (nothing is sent twice).
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { deliver, ghlPost, owns, sendSms, sendEmailHtml } from "./send.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const dayOf = (v: unknown) => { const t = str(v); return /^\d{4}-\d{2}-\d{2}T/.test(t) ? ymd(new Date(t)) : t.slice(0, 10); };
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(str(v));
const JOIN = "https://ama-os.train-ama.com/join/";

// ---- the hub's words (Code.gs, copied) ----
function s3First_(s: unknown) { return String(s || '').trim().split(' ')[0]; }
function s3Join_(arr: string[]) { arr = arr.filter(String); return arr.length < 2 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]; }
// "Gianna Khoury — Kickstarter, Leon Khoury — Kickstarter" -> kids "Gianna and Leon", plan "the Kickstarter membership"
function s3Students_(s: unknown) {
  const parts = String(s || '').split(/,\s*(?=[^,]+\s[—-]\s)/).map(function (p: string) { const m = p.split(/\s[—-]\s/); return { kid: s3First_(m[0]), plan: String(m[1] || '').trim() }; }).filter(function (x: { kid: string }) { return x.kid; });
  const kids = s3Join_(parts.map(function (x: { kid: string }) { return x.kid; }));
  const plans = parts.map(function (x: { plan: string }) { return x.plan; }).filter(String), same = plans.length && plans.every(function (p: string) { return p === plans[0]; });
  const plan = !plans.length ? '' : same ? 'the ' + plans[0] + ' membership' : s3Join_(parts.filter(function (x: { plan: string }) { return x.plan; }).map(function (x: { plan: string; kid: string }) { return x.plan + ' for ' + x.kid; }));
  return { kids: kids, plan: plan };
}
export function s3ThanksText_(first: string, kids: string, loc: string) { return 'Hi ' + (first || 'there') + ', it was great having ' + (kids || 'you') + ' on the mat yesterday! Any questions about classes or memberships, just reply here. AMA ' + loc; }
export function s3Day14Text_(first: string, kids: string, loc: string) { return 'Hi ' + (first || 'there') + ', should we keep ' + (kids ? kids + "'s" : 'your') + " place open? Reply YES and we'll call you, or NO and we'll close it off. AMA " + loc; }
export function s3Day7Subject_(kids: string, loc: string) { return (kids ? kids + "'s" : 'Your') + ' place at AMA ' + loc; }
export function s3Day7Email_(first: string, kids: string, loc: string, by: string, plan: string, link: string) {
  const E = (x: unknown) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const meta = '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">' +
    '<style>body{margin:0;padding:0;background:#E9E6DE;width:100% !important;-webkit-text-size-adjust:100%;}.wrap{width:100% !important;max-width:600px !important;}@media (max-width:620px){.pad{padding-left:24px !important;padding-right:24px !important;}.hero-title{font-size:32px !important;}}</style>';
  const rec = (by ? E(s3First_(by)) + ' recommended ' : 'The instructor recommended ') + (plan ? '<b>' + E(plan) + '</b>' : 'a membership') + ' as the best fit.';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' + meta + '</head><body style="margin:0;padding:0;background:#E9E6DE;">' + meta +
    '<div style="display:none;max-height:0;overflow:hidden;">' + E((kids || 'Your') + (kids ? "'s" : '') + ' recommendation is still here. Joining takes about 2 minutes.') + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9E6DE;"><tr><td align="center" style="padding:20px 10px;">' +
    '<table role="presentation" class="wrap" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;">' +
    '<tr><td align="center" style="background:#0E0E0E;padding:26px 40px 22px;"><img src="' + 'https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png' + '" width="72" alt="Australian Martial Arts Academy" style="display:block;width:72px;height:auto;border:0;">' +
    '<div style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:600;font-size:15px;letter-spacing:4px;color:#FFFFFF;padding-top:12px;">AUSTRALIAN MARTIAL ARTS ACADEMY</div>' +
    '<div style="font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:10px;letter-spacing:3px;color:#FFD200;padding-top:6px;">' + E(loc.toUpperCase()) + '</div></td></tr>' +
    '<tr><td style="padding:0;"><img src="https://www.australianmartialarts.com.au/wp-content/uploads/2026/09/Martial-arts-atudent-girl-at-marrickville-australian-martial-arts-academy.png" width="600" alt="A focused AMA student in class" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>' +
    '<tr><td class="pad" style="background:#0E0E0E;padding:28px 40px 32px;"><div style="font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:12px;letter-spacing:3px;color:#FFD200;">YOUR RECOMMENDATION</div>' +
    '<div class="hero-title" style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:700;font-size:40px;line-height:1.05;text-transform:uppercase;color:#FFFFFF;padding-top:10px;">' + E(kids ? kids + "'s place is still here." : 'Your place is still here.') + '</div></td></tr>' +
    '<tr><td class="pad" style="padding:36px 40px 0;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.65;color:#2B2B2B;">' +
    '<p style="margin:0 0 16px;">Hi ' + E(first || 'there') + ',</p>' +
    '<p style="margin:0 0 16px;">Thanks again for bringing ' + E(kids || 'yourself') + ' to try a class. ' + rec + '</p>' +
    '<p style="margin:0 0 24px;">If you\'d like to go ahead, it takes about 2 minutes:</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#FFD200" style="background:#FFD200;">' +
    '<a href="' + E(link) + '" style="display:block;padding:20px 24px;font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:700;font-size:20px;letter-spacing:2px;color:#0E0E0E;text-decoration:none;">JOIN NOW &rarr;</a></td></tr></table>' +
    '<p style="margin:24px 0 0;">If something\'s holding you back (days, times or cost), reply and tell us. There\'s often an option that works.</p></td></tr>' +
    '<tr><td class="pad" style="padding:30px 40px 40px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.65;color:#2B2B2B;">' +
    '<p style="margin:0 0 18px;">Or call us on <a href="tel:0295691943" style="color:#0B6A35;">' + '02 9569 1943' + '</a>.</p>' +
    '<p style="margin:0;font-weight:bold;color:#1A1A1A;">The AMA team</p><p style="margin:0;font-size:14px;color:#555555;">Australian Martial Arts Academy</p></td></tr>' +
    '<tr><td class="pad" style="background:#0E0E0E;padding:30px 40px;font-family:Arial,Helvetica,sans-serif;"><div style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-size:13px;letter-spacing:3px;color:#FFD200;">MARRICKVILLE &middot; SYDENHAM &middot; CONCORD &middot; AUBURN &middot; SYLVANIA</div>' +
    '<div style="height:1px;background:#2A2A2A;margin:16px 0;line-height:1px;font-size:1px;">&nbsp;</div><div style="font-size:11px;line-height:1.6;color:#8A8A8A;"><a href="https://www.australianmartialarts.com.au" style="color:#8A8A8A;">australianmartialarts.com.au</a> &middot; ' + '02 9569 1943' + '<br>You\'re receiving this because you tried a class at Australian Martial Arts Academy.</div></td></tr>' +
    '</table></td></tr></table></body></html>';
}

async function contact(cid: string) { const { ghl } = await import("./ghl.ts"); const r = await ghl("/contacts/" + cid).catch(() => null) as Row | null; return ((r && (r.contact as Row)) || {}) as Row; }
async function note(cid: string, body: string) { await ghlPost("/contacts/" + cid + "/notes", { body }).catch(() => {}); }
// 26 Dec 2026 (Mark: "I want the OS taking over"): families already part-way through when AMA OS took over still get their next
// message: the hub left a GHL note each time it sent one, so AMA OS checks those notes and never sends the same step twice.
async function hubSent(cid: string, re: RegExp) {
  const { ghl } = await import("./ghl.ts"); const r = await ghl("/contacts/" + cid + "/notes").catch(() => null) as { notes?: Row[] } | null;
  if (!r) return true; // can't tell: don't risk a second send
  return (r.notes ?? []).some((n) => re.test(str(n.body)));
}
async function since() { const r = await sql`select moved_at from ama_os.automations where key = 'close_sale_texts'`; const t = r[0]?.moved_at ? ymd(new Date(r[0].moved_at as string)) : ""; return t; }

export async function s3Tick(hubPost: (b: Row) => Promise<Row>, force = false) {
  if (!(await owns("closesale"))) return { ok: true, skipped: "the hub sends these" };
  const now = new Date(), h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now)), from = await since(), out: string[] = [];
  if (force || (h >= 9 && h < 20)) { // thank-you after an attended trial with no recommendation
    const y = ymd(new Date(now.getTime() - 24 * 3600e3));
    {
      const enr = new Set((await sql`select data->>'Contact ID' as c from ama_os.mirror where source = 'Enrolments'`).map((r) => str(r.c)).filter(Boolean));
      for (const r of await tab("Trial follow-up", "Event ID")) {
        const id = str(r["Event ID"]), cid = str(r["Contact ID"]);
        if (!id || !cid || dayOf(r["Trial date"]) !== y || r["Attended"] !== "Attended" || str(r["Recommendation sent"]) === "Yes") continue;
        if (enr.has(cid) || isTest(r["Parent"]) || isTest(r["Child"])) continue;
        const key = "s3t:" + id;
        if ((await sql`select 1 from ama_os.flow_sends where key = ${key}`).length) continue;
        if (y < from && await hubSent(cid, /^Thank-you text after the trial/)) continue;
        const c = await contact(cid); if (!str(c.phone)) continue;
        const kids = s3Join_(str(r["Child"]).split(/\s*&\s*/).map(s3First_).filter((k2) => k2 && k2.toLowerCase() !== str(c.firstName).toLowerCase()));
        const t = s3ThanksText_(str(c.firstName), kids, str(r["Location"]));
        const res = await deliver(key, { flow: "closesale", record: id, kind: "thanks", channel: "sms", to: str(c.phone), body: t }, () => sendSms(c.phone, t));
        if (/^sent/.test(res) || /^failed/.test(res)) await note(cid, "Thank-you text after the trial (no recommendation yet) " + (/^sent/.test(res) ? "sent" : "NOT sent") + ": " + t);
        out.push("thanks " + res.slice(0, 12));
      }
    }
  }
  if (force || (h >= 10 && h < 20)) { // day 7 email and day 14 text on Close the sale
    const L = await (await import("./wave1.ts")).chaseList({ name: "Stage 3", first: "stage" }, hubPost) as { items?: Row[] };
    for (const it of L.items ?? []) {
      if (it.backlog || !it.cid) continue;
      const age = Number(it.age), recDay = ymd(new Date(Date.now() - age * 864e5)), before = recDay < from; // recommendations from before the switch: checked against the hub's notes
      const st = s3Students_(it.students), loc = str(it.school), cid = str(it.cid), opp = str(it.opp);
      if (age >= 7 && age < 10) {
        const key = "s3e:" + opp; if ((await sql`select 1 from ama_os.flow_sends where key = ${key}`).length) continue;
        if (before && await hubSent(cid, /^Day 7 email/)) continue;
        const c = await contact(cid), first = str(c.firstName), subj = s3Day7Subject_(st.kids, loc);
        const res = !str(c.email) ? "no email" : await deliver(key, { flow: "closesale", record: opp, kind: "day7", channel: "email", to: str(c.email), subject: subj, body: subj },
          () => sendEmailHtml(cid, str(c.email), subj, s3Day7Email_(first, st.kids, loc, str(it.by), st.plan, JOIN + "?c=" + cid), subj));
        await note(cid, 'Day 7 email "' + subj + '" ' + (str(c.email) ? (/^sent/.test(res) ? "sent" : "NOT sent") : "not sent (no email)"));
        out.push("day7 " + res.slice(0, 12));
      }
      if (age >= 14 && age < 17) {
        const key = "s3s:" + opp; if ((await sql`select 1 from ama_os.flow_sends where key = ${key}`).length) continue;
        if (before && await hubSent(cid, /^Day 14 text/)) continue;
        const c = await contact(cid); if (!str(c.phone)) continue;
        const t = s3Day14Text_(str(c.firstName), st.kids, loc);
        const res = await deliver(key, { flow: "closesale", record: opp, kind: "day14", channel: "sms", to: str(c.phone), body: t }, () => sendSms(c.phone, t));
        await note(cid, "Day 14 text " + (/^sent/.test(res) ? "sent" : "NOT sent") + ": " + t);
        out.push("day14 " + res.slice(0, 12));
      }
    }
  }
  return { ok: true, n: out.length, out };
}
