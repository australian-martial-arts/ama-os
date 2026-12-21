// 21 Dec 2026 (Tate: "can u read names from review and try link"): Google doesn't say who left a review, but it emails info@ each time
// ("Sydney left a review for Australian Martial Arts Academy", or "you got 5 new reviews"). This reads those emails (all of Gmail, not only
// the inbox), keeps each reviewer's name in ama_os.cache 'gbp_reviews', and lets the sign-out page skip the review ask for a family whose
// parent's name matches a reviewer. Read only: nothing is sent, nothing in Gmail changes.
import { sql } from "./amaos.ts";
import { g, hdr, parts } from "./gmail.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export type GbpReview = { name: string; at: string; id: string };
const KEY = "gbp_reviews";

const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|td|h\d|li)>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/[\u200b-\u200d\u2060\ufeff\u034f]/g, "")
  .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
const NAME = /^[\p{Lu}][\p{L}'’.-]*(?: [\p{L}][\p{L}'’.-]*){0,3}$/u;
const NOT_NAME = /^(customer|encourage|google|reply|review|reviews|respond|see|view|go to|manage|your|you|australian|business|profile|new|star|stars|read|\d)/i;

/** The reviewer names in one of Google's review emails: the subject's first name, made longer by a full name in the body that starts with it. */
export function namesIn(subject: string, text: string): string[] {
  const lines = strip(text).split("\n"), out: string[] = [];
  const one = subject.match(/^(.+?) left a review for /i);
  if (one) { const first = one[1].trim(); const full = lines.find((l) => NAME.test(l) && l.toLowerCase().startsWith(first.toLowerCase() + " ") && l.length < 50);
    out.push(full || first); return out; }
  // a summary email ("you got 5 new reviews"): each review starts with the reviewer's name on a line of its own, then the stars or the words
  for (let i = 0; i < lines.length; i++) { const l = lines[i];
    if (l.length < 40 && NAME.test(l) && !NOT_NAME.test(l) && /[★☆]|star|^\d\/5|\breview/i.test(s(lines[i + 1]) + " " + s(lines[i + 2]))) out.push(l); }
  return [...new Set(out)];
}

/** Read Google's review emails into the cache (new ones only). Runs from the email timer once an hour. */
export async function reviewScan(force = false) {
  const c = await sql`select data, at from ama_os.cache where key = ${KEY}`;
  const have = (c[0]?.data ?? { list: [], seen: [] }) as { list: GbpReview[]; seen: string[]; sample?: string[] };
  if (!force && c[0] && Date.now() - new Date(c[0].at as string).getTime() < 3600_000) return { ok: true, skip: "ran within the hour", n: have.list.length };
  const seen = new Set(have.seen), list = [...have.list], sample = have.sample ?? [];
  let page = "", added = 0;
  for (let n = 0; n < 6; n++) {
    const r = await g("/messages?maxResults=100&q=" + encodeURIComponent("from:businessprofile-noreply@google.com review") + (page ? "&pageToken=" + page : ""));
    const ids = ((r.messages ?? []) as Row[]).map((m) => s(m.id)).filter((id) => !seen.has(id));
    for (const id of ids) {
      const m = await g("/messages/" + id + "?format=full"), out = { text: "", html: "", files: [] as Row[] }; parts(m.payload as Row, out);
      const subj = hdr(m, "Subject"), at = new Date(Number(m.internalDate) || Date.now()).toISOString(), body = out.html || out.text;
      if (/review/i.test(subj) && sample.length < 3) sample.push(subj + "\n" + strip(body).slice(0, 1200));
      for (const name of /review/i.test(subj) ? namesIn(subj, body) : []) { list.push({ name, at, id }); added++; }
      seen.add(id);
    }
    page = s(r.nextPageToken); if (!page) break;
  }
  await sql`insert into ama_os.cache (key, data, at) values (${KEY}, ${sql.json({ list, seen: [...seen], sample } as never)}, now())
    on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, n: list.length, added };
}

const words = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z' -]/g, " ").split(/\s+/).filter(Boolean);
/** Has someone with this name left AMA a Google review? Only a first and last name both matching counts ("Sydney" alone matches nobody),
 * and a reviewer who shows a last initial ("Sydney K.") matches a last name starting with it. */
export async function reviewedAs(name: string): Promise<string> {
  const w = words(name); if (w.length < 2) return "";
  const c = await sql`select data from ama_os.cache where key = ${KEY}`; const list = ((c[0]?.data as Row)?.list ?? []) as GbpReview[];
  const first = w[0], last = w[w.length - 1];
  for (const r of list) { const x = words(r.name); if (x.length < 2 || x[0] !== first) continue;
    const xl = x[x.length - 1].replace(/\.$/, ""); if (xl === last || (xl.length === 1 && last.startsWith(xl))) return r.name; }
  return "";
}
