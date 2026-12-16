// Email designer (14 Dec 2026, Mark: "people can ask for an email design and it will be done in there to match our branding"): Claude
// writes a family email in AMA's own look (the one the Christmas break emails use) from a short brief, or changes an existing one
// ("make the heading shorter", "add a button to book"). Runs in the background (a long email takes a minute or two) and the screen
// picks it up. Nothing is sent: the design lands in the Family emails editor for a test and a check first.
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

const MODEL = "claude-opus-5-5";
// AMA's email look, taken from the Christmas break 2026 emails Mark approved. The AI copies this frame and these styles.
export const BRAND = `AMA family email style (copy it exactly):
- Australian Martial Arts Academy (AMA). Schools: Marrickville, Sydenham, Concord, Auburn, Sylvania. Phone 02 9569 1943 (tel:0295691943). Website https://www.australianmartialarts.com.au
- Colours: AMA green #0B6A35 (hero band, buttons, links), black #0E0E0E (top bar, footer), yellow #FFD200 (small capitals labels on dark, callout boxes), white #FFFFFF card, page #E9E6DE, soft panel #F3F2EE, body text #2B2B2B, muted #555 / #8A8A8A, light green text on green #DCEFE3.
- Fonts: headings Oswald,'Arial Narrow',Arial,sans-serif (bold, uppercase, letter-spaced labels); body Arial,Helvetica,sans-serif 15-17px, line-height 1.55-1.6.
- Logo: https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png at 48px wide in the black top bar.
- Layout: email-safe tables only (role="presentation"), inline styles, 600px max width card centred on #E9E6DE, a .pad class with a phone media query, a hidden preheader. No web fonts link, no scripts, no forms, no background images, no images except the logo unless the brief gives an image URL.
- Voice: warm, clear, short sentences, Australian spelling, plain words, AMA's own voice. No emoji. No "you don't have an X problem, you have a Y problem" style contrasts. Never mention other businesses or brands.
- Personalising: greet with {{contact.first_name}} ("Hi {{contact.first_name}},"). Where the school name belongs, write {{school}} (it becomes each family's school). Don't add an unsubscribe line: AMA OS adds one at the bottom.

The frame (keep the top bar, the hero band, the yellow callout style, the questions line and the footer; fill the middle with the content):
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<title>TITLE</title>
<style>body{margin:0;padding:0;background:#E9E6DE;width:100% !important;-webkit-text-size-adjust:100%;}.wrap{width:100% !important;max-width:600px !important;}@media (max-width:620px){.pad{padding-left:18px !important;padding-right:18px !important;}.hero-title{font-size:38px !important;}.btn a{display:block !important;}}</style></head>
<body style="margin:0;padding:0;background:#E9E6DE;">
<div style="display:none;max-height:0;overflow:hidden;">PREHEADER</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9E6DE;"><tr><td align="center" style="padding:20px 10px;">
<table role="presentation" class="wrap" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;">
<tr><td class="pad" style="background:#0E0E0E;padding:22px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
 <td width="56" valign="middle"><img src="https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png" width="48" alt="AMA" style="display:block;width:48px;height:auto;border:0;"></td>
 <td valign="middle" style="font-family:Oswald,'Arial Narrow',Arial,sans-serif;font-weight:600;font-size:13px;letter-spacing:3px;color:#FFFFFF;padding-left:12px;">AUSTRALIAN MARTIAL ARTS ACADEMY<div style="font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:3px;color:#FFD200;padding-top:4px;">{{school}}</div></td>
</tr></table></td></tr>
<tr><td class="pad" style="background:#0B6A35;padding:40px 36px 38px;">
 <div style="font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:12px;letter-spacing:4px;color:#FFD200;">SMALL LABEL</div>
 <div class="hero-title" style="font-family:Oswald,'Arial Narrow',Arial,sans-serif;font-weight:700;font-size:46px;line-height:1.0;text-transform:uppercase;color:#FFFFFF;padding-top:12px;">Big<br>heading.</div>
 <div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#DCEFE3;padding-top:16px;">One line that sums it up.</div>
</td></tr>
<tr><td class="pad" style="padding:34px 36px 4px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.6;color:#2B2B2B;"><p style="margin:0;">Hi {{contact.first_name}}, ...</p></td></tr>
<!-- content rows here. A button: --><tr><td class="pad btn" style="padding:24px 36px 0;"><a href="URL" style="display:inline-block;background:#0B6A35;color:#FFFFFF;font-family:Oswald,'Arial Narrow',Arial,sans-serif;font-weight:700;font-size:16px;letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:14px 28px;">BUTTON TEXT</a></td></tr>
<tr><td class="pad" style="padding:30px 36px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFD200;"><tr><td align="center" style="padding:24px 22px;font-family:Arial,Helvetica,sans-serif;">
 <div style="font-family:Oswald,'Arial Narrow',Arial,sans-serif;font-weight:700;font-size:26px;letter-spacing:2px;color:#0E0E0E;">CALLOUT</div>
 <div style="font-size:15px;line-height:1.5;color:#2B2B2B;padding-top:6px;">Callout line.</div>
</td></tr></table></td></tr>
<tr><td class="pad" style="padding:26px 36px 36px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#555;"><p style="margin:0;">Questions? Reply to this email or call <a href="tel:0295691943" style="color:#0B6A35;font-weight:bold;">02 9569 1943</a>.</p></td></tr>
<tr><td class="pad" align="center" style="background:#0E0E0E;padding:26px 36px;font-family:Arial,Helvetica,sans-serif;">
 <div style="font-family:Oswald,'Arial Narrow',Arial,sans-serif;font-size:12px;letter-spacing:3px;color:#FFD200;line-height:1.8;">MARRICKVILLE &middot; SYDENHAM &middot; CONCORD &middot; AUBURN &middot; SYLVANIA</div>
 <div style="font-size:11px;color:#8A8A8A;padding-top:10px;"><a href="https://www.australianmartialarts.com.au" style="color:#8A8A8A;">australianmartialarts.com.au</a></div>
</td></tr>
</table></td></tr></table></body></html>`;

type Design = { id: string; by: string; at: number; brief: string; st: "working" | "done" | "failed"; html?: string; subject?: string; note?: string; error?: string };
const KEY = (id: string) => "fmdesign_" + id;

async function claude(system: string, user: string) {
  const k = await secretKey("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(280000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 32000, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string }; stop_reason?: string };
  if (!r.ok) throw new Error(j.error?.message ?? "The AI didn't answer.");
  if (j.stop_reason === "max_tokens") throw new Error("The email came out too long. Ask for a shorter one.");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => String(c.text ?? "")).join("\n").trim();
}
const SYSTEM = "You design marketing and information emails for AMA's families. " + BRAND +
  "\n\nReply in exactly this form and nothing else:\nSUBJECT: <a short subject line, no emoji>\nNOTE: <one sentence for the staff member on what you made or changed>\n<the complete HTML email, starting with <!DOCTYPE html>>";

/** Start a design (or a change to one). Returns at once; the screen asks fmDesignGet until it's done. */
export async function fmDesignStart(me: { name: string }, b: Record<string, unknown>) {
  const brief = String(b.brief ?? "").trim().slice(0, 4000), cur = String(b.html ?? "").slice(0, 120000);
  if (brief.length < 8) return { ok: false, error: "Say what the email is about (a sentence or two is enough)." };
  const id = "DS" + Date.now().toString(36).toUpperCase(), d: Design = { id, by: me.name, at: Date.now(), brief, st: "working" };
  await sql`insert into ama_os.cache (key, data, at) values (${KEY(id)}, ${sql.json(d as never)}, now())`;
  const user = cur ? "Here is the current email. Change it as asked, keep everything else as it is, and keep AMA's style.\n\nWhat to change: " + brief + "\n\nThe current email:\n" + cur
    : "Write this email: " + brief + (b.facts ? "\n\nFacts to use exactly (dates, times, prices, links): " + String(b.facts).slice(0, 3000) : "");
  const job = (async () => {
    try {
      const out = await claude(SYSTEM, user), i = out.search(/<!DOCTYPE html>|<html/i);
      if (i < 0) throw new Error("The AI didn't return an email. Try again.");
      d.html = out.slice(i).replace(/```\s*$/, "").trim(); d.subject = (/^SUBJECT:\s*(.+)$/m.exec(out.slice(0, i)) ?? [])[1]?.trim() ?? ""; d.note = (/^NOTE:\s*(.+)$/m.exec(out.slice(0, i)) ?? [])[1]?.trim() ?? "";
      d.html = d.html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+\s*=\s*"[^"]*"/gi, ""); d.st = "done";
    } catch (e) { d.st = "failed"; d.error = String((e as Error).message ?? e).slice(0, 200); }
    await sql`update ama_os.cache set data = ${sql.json(d as never)}, at = now() where key = ${KEY(id)}`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"family email designed by AI"}, ${sql.json({ id, brief: brief.slice(0, 300), change: !!cur, ok: d.st === "done" } as never)})`;
  })();
  const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(job); else await job;
  return { ok: true, id };
}
export async function fmDesignGet(id: string) {
  const r = await sql`select data from ama_os.cache where key = ${KEY(String(id))}`; if (!r.length) return { ok: false, error: "Not found." };
  const d = r[0].data as Design;
  if (d.st === "working" && Date.now() - d.at > 6 * 60000) return { ok: true, st: "failed", error: "That took too long. Try again (a shorter brief helps)." };
  return { ok: true, st: d.st, html: d.html, subject: d.subject, note: d.note, error: d.error };
}
