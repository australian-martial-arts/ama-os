// 2 Jan 2027 (Tate: "make the cancelation form emails pretty too"): the three cancellation emails families get (link to sign, signed copy, early
// stop), in AMA's family email look (maildesign.ts BRAND). Only draws them: the words are cxflow.ts's own, and the plain text still goes along.
// Used only while the setting cxmail_design is 'on' (Mark sees family emails first); otherwise they go as plain text, as before.
// The hold emails (holdflow.ts) use the same look through fromText, with their own setting holdmail_design.
import { sql } from "./amaos.ts";
// ---- design start (scripts/hubmail.mjs copies from here to "design end" into the hub: apps-script/Code.gs famMail_)
type V = unknown;
const s = (v: V) => String(v ?? "").trim();
const esc = (v: V) => s(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const A = "font-family:Arial,Helvetica,sans-serif;", O = "font-family:Oswald,'Arial Narrow',Arial,sans-serif;", G = "#0B6A35";
export type Block = { p: string } | { button: string; url: string } | { rows: [string, string][] } | { box: string };
export type FamMail = { subject: string; label: string; title: string; school: string; blocks: Block[] };

const lines = (t: string) => esc(t).replace(/\n/g, "<br>").replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:${G};word-break:break-all">${u}</a>`).replace(/\(?02\)? 9569 1943/g, (p) => `<a href="tel:0295691943" style="color:${G};font-weight:bold;white-space:nowrap;text-decoration:none">${p}</a>`);
const row = (inner: string, top = 18) => `<tr><td class="pad" style="${A}padding:${top}px 36px 0;font-size:16px;line-height:1.6;color:#2B2B2B">${inner}</td></tr>`;
function block(b: Block): string {
  if ("p" in b) return row(lines(b.p));
  if ("button" in b) { if (!/^https:\/\/[^\s"<>]+$/.test(b.url)) return row(esc(b.url)); // a preview has no link yet
    return `<tr><td class="pad btn" style="padding:24px 36px 0"><a href="${esc(b.url)}" style="${O}display:inline-block;background:${G};color:#FFFFFF;font-weight:700;font-size:17px;line-height:22px;text-align:center;text-decoration:none;padding:15px 30px">${esc(b.button)}</a></td></tr>` +
      `<tr><td class="pad" style="${A}padding:12px 36px 0;font-size:13px;line-height:1.5;color:#555555">Button not working? Open this link:<br><a href="${esc(b.url)}" style="color:${G};word-break:break-all">${esc(b.url)}</a></td></tr>`; }
  if ("box" in b) return `<tr><td class="pad" style="padding:22px 36px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${A}background:#F3F2EE;padding:16px 18px;font-size:16px;line-height:1.6;color:#2B2B2B">${lines(b.box)}</td></tr></table></td></tr>`;
  return `<tr><td class="pad" style="padding:22px 36px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F3F2EE">${b.rows.map(([k, v], i) =>
    `<tr><td style="${A}padding:14px 18px;${i ? "border-top:1px solid #DDDAD1;" : ""}font-size:14px;line-height:1.5;color:#555555">${esc(k)}<br>${v.length > 48 ? `<span style="font-size:16px;color:#0E0E0E">${esc(v)}</span>` : `<strong style="font-size:18px;color:#0E0E0E">${esc(v)}</strong>`}</td></tr>`).join("")}</table></td></tr>`;
}
export function famHtml(m: FamMail): string {
  const pre = m.blocks.filter((b): b is { p: string } => "p" in b).slice(1, 2).map((b) => b.p).join(" ");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title>` +
    `<style>@media (max-width:620px){.pad{padding-left:20px !important;padding-right:20px !important}.hero{font-size:30px !important}.btn a{display:block !important}}</style></head>` +
    `<body style="margin:0;padding:0;background:#E9E6DE"><div style="display:none;max-height:0;overflow:hidden">${esc(pre)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9E6DE"><tr><td align="center" style="padding:20px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#FFFFFF">` +
    `<tr><td class="pad" style="background:#0E0E0E;padding:20px 36px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="48" valign="middle"><img src="https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png" width="48" alt="AMA" style="display:block;width:48px;height:auto;border:0"></td>` +
    `<td valign="middle" style="${A}padding-left:14px;font-size:15px;line-height:21px;font-weight:bold;color:#FFFFFF">Australian Martial Arts Academy${m.school ? `<br><span style="font-size:13px;font-weight:normal;color:#FFD200">${esc(m.school)}</span>` : ""}</td></tr></table></td></tr>` +
    `<tr><td class="pad" style="background:${G};padding:28px 36px 30px"><div style="${A}font-size:14px;line-height:20px;font-weight:bold;color:#FFD200">${esc(m.label)}</div><div class="hero" style="${O}padding-top:6px;font-size:36px;line-height:1.15;font-weight:700;color:#FFFFFF">${esc(m.title)}</div></td></tr>` +
    `<tr><td style="height:12px;line-height:12px;font-size:0">&nbsp;</td></tr>` + m.blocks.map(block).join("") + `<tr><td style="height:36px;line-height:36px;font-size:0">&nbsp;</td></tr>` +
    `<tr><td class="pad" align="center" style="${A}background:#0E0E0E;padding:22px 36px;font-size:13px;line-height:1.7;color:#BDBDBD"><span style="color:#FFD200">Marrickville, Sydenham, Concord, Auburn, Sylvania</span><br><a href="https://www.australianmartialarts.com.au" style="color:#BDBDBD">australianmartialarts.com.au</a></td></tr></table></td></tr></table></body></html>`;
}
/** A plain email as designed blocks, word for word: a link on its own (or "Do this: link") becomes the button, a list of "Name: value" lines
 *  a clear box, and any line matching box stands out. */
export function fromText(text: string, button: string, box?: RegExp, other = ""): Block[] {
  return text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).flatMap((p) => box?.test(p) ? p.split("\n") : [p]).map((p): Block => {
    const u = /^(?:([A-Z][^:.!?]{2,40}): )?(https:\/\/\S+)$/.exec(p); if (u) return { button: u[1] || button, url: u[2] };
    const L = p.split("\n"), r = L.map((l) => /^([^:]{1,60}): (.+)$/.exec(l));
    return L.length > 1 && r[0] ? { rows: r.map((m, i) => m ? [m[1], m[2][0].toUpperCase() + m[2].slice(1)] : [other, L[i]]) } : box?.test(p) ? { box: p } : { p };
  });
}
// ---- design end
/** { html } while the setting is 'on'; {} (plain text, as before) otherwise or if anything goes wrong. */
export async function designedIf(setting: string, make: () => FamMail): Promise<{ html?: string }> {
  try { const r = await sql`select value from ama_os.settings where key = ${setting}`; return s(r[0]?.value) === "on" ? { html: famHtml(make()) } : {}; } catch (e) { console.log(setting + " " + String(e).slice(0, 150)); return {}; }
}
