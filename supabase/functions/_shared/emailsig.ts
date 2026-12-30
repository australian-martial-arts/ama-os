// 30 Dec 2026 (Tate: "make these for all the teachers when replying to emails on AMA OS"): the email signature card, added when an
// email is sent from AMA OS's Email tab. Built for whoever is signed in: first name, optional pronouns, their role (from Staff levels,
// or what they set themselves), AMA's number, the Google review link for their school, the website and AMA's social pages.
// Pictures are PNGs on the AMA OS site (site/img/sig/), as mail apps don't show SVG. Tables and inline styles only, for Gmail and Outlook.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const SIG_ON = (first: string) => ["mark", "tate"].includes(first.toLowerCase()); // preview: Mark and Tate, then everyone once Mark OKs it
const IMG = "https://ama-os.train-ama.com/img/sig/", GREEN = "#0b5a3c", LIGHT = "#1f8a5b", PHONE = "(02) 9569 1943", SITE = "https://www.australianmartialarts.com.au";
const REVIEW: Record<string, string> = {
  Marrickville: "https://search.google.com/local/writereview?placeid=ChIJAYmrgGmwEmsRV7zK2w9Miy4", Auburn: "https://search.google.com/local/writereview?placeid=ChIJX1fvSbC8EmsR5fewOuSa0UU",
  Concord: "https://search.google.com/local/writereview?placeid=ChIJ_1KBrl-7EmsRgCfAcR7MEy0", Sydenham: "https://search.google.com/local/writereview?placeid=ChIJs3whOlGxEmsR8u2rjx1XQ_Q",
  Sylvania: "https://search.google.com/local/writereview?placeid=ChIJe1eOWDy5EmsRD7i2KMXCnfI",
};
const SOCIAL: [string, string, string][] = [["fb", "Facebook", "https://www.facebook.com/australianmartialarts"], ["ig", "Instagram", "https://www.instagram.com/australian_martial_arts/"],
  ["yt", "YouTube", "https://www.youtube.com/@australianmartialarts"], ["tt", "TikTok", "https://www.tiktok.com/@australianmartialarts"], ["li", "LinkedIn", "https://www.linkedin.com/company/australian-martial-arts/"]];
const ROLE_ORDER = ["Head Instructor", "Senior Instructor", "Instructor", "Administrator", "Reception"], SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Sig = { name: string; pronouns: string; title: string; school: string; auto: { title: string; school: string } };

/** What Staff levels says: their top role and first school. */
async function fromLevels(name: string) {
  const nm = name.toLowerCase(), first = nm.split(/\s+/)[0];
  const rows = await tab("Staff levels", "Deputy ID").catch(() => [] as Row[]);
  const on = (v: unknown) => v === true || /^true$/i.test(s(v));
  let r = rows.find((x) => s(x.Name).toLowerCase() === nm);
  if (!r) { const f = rows.filter((x) => s(x.Name).toLowerCase().split(/\s+/)[0] === first); if (f.length === 1) r = f[0]; }
  const role = r ? ROLE_ORDER.find((x) => on(r!["Can do: " + x])) ?? "" : "";
  return { title: role === "Reception" ? "Front Desk" : role, school: r ? SCHOOLS.find((x) => on(r!["Works at: " + x])) ?? "" : "" };
}
export async function sigFor(name: string, first: string): Promise<Sig> {
  const [auto, set] = await Promise.all([fromLevels(name), sql`select value from ama_os.settings where key = ${"email_sig:" + first.toLowerCase()}`.catch(() => [])]);
  let o: Row = {}; try { o = JSON.parse(s(set[0]?.value) || "{}"); } catch { /* none set */ }
  const fn = first ? first[0].toUpperCase() + first.slice(1) : "";
  return { name: s(o.name) || fn, pronouns: s(o.pronouns), title: s(o.title) || auto.title || "Australian Martial Arts", school: SCHOOLS.includes(s(o.school)) ? s(o.school) : auto.school, auto };
}
export async function sigSave(first: string, by: string, b: Row) {
  const v = { name: s(b.name).slice(0, 40), pronouns: s(b.pronouns).slice(0, 20), title: s(b.title).slice(0, 50), school: SCHOOLS.includes(s(b.school)) ? s(b.school) : "" };
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values (${"email_sig:" + first.toLowerCase()}, ${JSON.stringify(v)}, ${by}, now())
    on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  return v;
}

/** The card as HTML (goes under "Kind regards,"). */
export function sigHtml(g: Sig): string {
  const review = REVIEW[g.school] ?? REVIEW.Marrickville, f = "font-family:Arial,Helvetica,sans-serif;";
  const btn = (href: string, label: string, solid: boolean) => `<a href="${href}" target="_blank" style="${f}display:inline-block;font-size:14px;font-weight:bold;text-decoration:none;padding:9px 16px;border-radius:4px;border:2px solid ${GREEN};${solid ? `background:${GREEN};color:#ffffff;` : `background:#ffffff;color:${GREEN};`}">${label}</a>`;
  return `<table cellpadding="0" cellspacing="0" border="0" style="${f}margin-top:12px;border-collapse:collapse"><tr><td style="padding:0 14px 0 0;vertical-align:middle">` +
    `<img src="${IMG}logo.png" width="84" height="92" alt="Australian Martial Arts Academy" style="display:block;border:0"></td>` +
    `<td style="border-left:3px solid ${GREEN};padding:2px 0 2px 14px;vertical-align:middle;${f}font-size:14px;line-height:1.4;color:#222222">` +
    `<div style="font-size:18px;font-weight:bold;color:${GREEN}">${esc(g.name)}${g.pronouns ? ` <span style="font-size:12px;font-weight:normal;color:#555555">(${esc(g.pronouns)})</span>` : ""}</div>` +
    `<div style="font-weight:bold;color:${LIGHT}">${esc(g.title)}</div><div>Australian Martial Arts Academy</div>` +
    `<div>P <a href="tel:+61295691943" style="color:#222222;text-decoration:none">${PHONE}</a></div></td></tr>` +
    `<tr><td colspan="2" style="padding:12px 0 0 0">${btn(review, "&#9733; Leave us a review", true)}&nbsp;&nbsp;${btn(SITE, "Visit our website", false)}</td></tr>` +
    `<tr><td colspan="2" style="padding:10px 0 0 0;${f}font-size:12px;color:#555555">` +
    SOCIAL.map(([k, alt, href]) => `<a href="${href}" target="_blank" style="text-decoration:none"><img src="${IMG}${k}.png" width="28" height="28" alt="${alt}" style="border:0;vertical-align:middle"></a>&nbsp;`).join("") +
    `&nbsp;&nbsp;<span style="vertical-align:middle">Est. 1982</span></td></tr></table>`;
}
/** The plain-text version, for mail apps that show text only. */
export function sigText(g: Sig): string {
  return "\n" + g.name + (g.pronouns ? " (" + g.pronouns + ")" : "") + "\n" + g.title + "\nAustralian Martial Arts Academy\nP " + PHONE + "\n" + SITE + "\nLeave us a review: " + (REVIEW[g.school] ?? REVIEW.Marrickville);
}
/** Takes off the old typed sign-off ("first name / Australian Martial Arts") after "Kind regards," so it isn't there twice. */
export function stripOldSig(body: string, first: string): string {
  const re = new RegExp("(\\n\\s*(?:kind regards|regards|thanks|cheers),?)\\s*\\n\\s*" + first.replace(/[^A-Za-z-]/g, "") + "\\s*\\n\\s*Australian Martial Arts\\s*$", "i");
  return body.replace(/\s+$/, "").replace(re, "$1");
}
