// 11 Dec 2026 (Mark): AMA T&Cs. The published terms are what families see and sign (joining form, hold, cancellation and membership
// change agreements). Editing happens on a working copy; nothing reaches families until Mark or Sarah press Publish, which makes a
// new version (year-based: 2026.3, then 2027.1 ...) kept for ever. Every manager and owner can read the page.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const SECTIONS: [string, string][] = [["joining", "Joining"], ["holds", "Holds"], ["cancels", "Cancelling"], ["changes", "Membership changes"]];
const SEC = SECTIONS.map((x) => x[0]);
export const EDITORS = ["mark", "sarah"];
export type Item = { section: string; title: string; body: string };

let cache: { at: number; version: string; items: Item[] } | null = null;
/** The published terms (cached for a minute). */
export async function published(force = false) {
  if (!force && cache && Date.now() - cache.at < 60000) return cache;
  const r = await sql`select version, snapshot from ama_os.terms_versions order by published_at desc limit 1`;
  if (!r.length) return cache;
  cache = { at: Date.now(), version: s(r[0].version), items: (r[0].snapshot ?? []) as Item[] };
  return cache;
}
/** Load the published terms before building any agreement (the sync helpers below read this copy). */
export async function warmTerms() { try { await published(); } catch (e) { console.log("terms warm " + e); } }
/** One section as a paragraph for an agreement: "Title. Body ... (Membership terms v2026.3)". Falls back to the text built in. */
export function termsText(section: string, fallback: string) {
  const it = (cache?.items ?? []).filter((i) => i.section === section);
  if (!it.length) return fallback;
  return it.map((i) => i.title.replace(/[.:]\s*$/, "") + ". " + i.body).join(" ") + " (Membership terms v" + cache!.version + ")";
}
/** The joining form's terms, one line each, plus the version. */
export async function joiningTerms(fallback: string[], fallbackVersion: string) {
  const p = await published().catch(() => null);
  const it = (p?.items ?? []).filter((i) => i.section === "joining");
  return it.length ? { version: p!.version, lines: it.map((i) => i.title.replace(/[.:]\s*$/, "") + ". " + i.body) } : { version: fallbackVersion, lines: fallback };
}

function nextVersion(all: string[]) {
  const y = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric" }).format(new Date());
  const n = all.filter((v) => v.startsWith(y + ".")).map((v) => Number(v.split(".")[1]) || 0);
  return y + "." + ((n.length ? Math.max(...n) : 0) + 1);
}
const draftOf = async () => (await sql`select id, section, ord, title, body, active, updated_by, updated_at from ama_os.terms order by section, ord, id`) as Row[];
const snapOf = (d: Row[]) => SEC.flatMap((sec) => d.filter((x) => x.section === sec && x.active).sort((a, b) => Number(a.ord) - Number(b.ord)).map((x) => ({ section: sec, title: s(x.title), body: s(x.body) })));

/** The page: the working copy, what's published, whether they differ, the version list and AI suggestions. */
export async function termsPage(me: { first: string }) {
  const [d, v, sg] = await Promise.all([draftOf(), sql`select version, published_at, published_by, note, snapshot from ama_os.terms_versions order by published_at desc`,
    sql`select id, section, title, body, why from ama_os.terms_suggestions where status = 'new' order by id`]);
  const live = (v[0]?.snapshot ?? []) as Item[];
  const key = (x: Item) => x.section + "\u0001" + x.title + "\u0001" + x.body; // jsonb reorders keys, so compare the values
  const changed = snapOf(d).map(key).join("\u0002") !== SEC.flatMap((sec) => live.filter((x) => x.section === sec)).map(key).join("\u0002");
  return { ok: true, canEdit: EDITORS.includes(me.first), sections: SECTIONS, items: d, version: s(v[0]?.version), publishedAt: v[0]?.published_at ?? null, publishedBy: s(v[0]?.published_by),
    changed, next: nextVersion((v as Row[]).map((x) => s(x.version))), versions: (v as Row[]).map((x) => ({ version: x.version, at: x.published_at, by: x.published_by, note: x.note, count: ((x.snapshot ?? []) as Item[]).length })),
    suggestions: sg };
}

/** Changes by Mark or Sarah: save, add, move, retire / restore, publish, version (read one), suggest, suggestion (add / dismiss). */
export async function termsAct(me: { first: string; name: string }, b: Row) {
  const op = s(b.op);
  if (op === "version") { const r = await sql`select version, published_at, published_by, note, snapshot from ama_os.terms_versions where version = ${s(b.version)}`; return r.length ? { ok: true, v: r[0] } : { ok: false, error: "No such version" }; }
  if (!EDITORS.includes(me.first)) return { ok: false, error: "Only Mark and Sarah can change the T&Cs." };
  const id = Number(b.id) || 0, by = me.name;
  const clean = (t: unknown, n: number) => s(t).replace(/\r/g, "").slice(0, n);
  if (op === "save") {
    const title = clean(b.title, 120), body = clean(b.body, 3000); if (!title || !body) return { ok: false, error: "A term needs a title and wording." };
    await sql`update ama_os.terms set title = ${title}, body = ${body}, updated_by = ${by}, updated_at = now() where id = ${id}`; return { ok: true };
  }
  if (op === "add") {
    const sec = s(b.section); if (!SEC.includes(sec)) return { ok: false, error: "Pick a section" };
    const title = clean(b.title, 120) || "New term", body = clean(b.body, 3000) || "Wording to come.";
    const m = await sql`select coalesce(max(ord), 0) + 1 n from ama_os.terms where section = ${sec}`;
    const r = await sql`insert into ama_os.terms (section, ord, title, body, updated_by) values (${sec}, ${m[0].n}, ${title}, ${body}, ${by}) returning id`;
    if (b.suggestion) await sql`update ama_os.terms_suggestions set status = 'added' where id = ${Number(b.suggestion) || 0}`;
    return { ok: true, id: r[0].id };
  }
  if (op === "move") {
    const r = await sql`select id, section, ord from ama_os.terms where id = ${id}`; if (!r.length) return { ok: false, error: "Not found" };
    const sib = await sql`select id, ord from ama_os.terms where section = ${r[0].section} order by ord, id` as Row[];
    const i = sib.findIndex((x) => Number(x.id) === id), j = i + (s(b.dir) === "up" ? -1 : 1); if (j < 0 || j >= sib.length) return { ok: true };
    [sib[i], sib[j]] = [sib[j], sib[i]];
    for (let k = 0; k < sib.length; k++) await sql`update ama_os.terms set ord = ${k + 1} where id = ${Number(sib[k].id)}`;
    return { ok: true };
  }
  if (op === "retire" || op === "restore") { await sql`update ama_os.terms set active = ${op === "restore"}, updated_by = ${by}, updated_at = now() where id = ${id}`; return { ok: true }; }
  if (op === "publish") {
    const d = await draftOf(), snap = snapOf(d); if (!snap.some((x) => x.section === "joining")) return { ok: false, error: "The joining terms can't be empty." };
    const vs = (await sql`select version from ama_os.terms_versions`).map((x) => s(x.version)), version = nextVersion(vs);
    await sql`insert into ama_os.terms_versions (version, published_by, note, snapshot) values (${version}, ${by}, ${clean(b.note, 300)}, ${sql.json(snap as never)})`;
    await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'terms publish', ${sql.json({ version, terms: snap.length } as never)})`;
    cache = null; return { ok: true, version };
  }
  if (op === "suggestion") { await sql`update ama_os.terms_suggestions set status = ${s(b.status) === "added" ? "added" : "dismissed"} where id = ${id}`; return { ok: true }; }
  if (op === "suggest") {
    const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key set up." };
    const d = snapOf(await draftOf());
    const prompt = "You help Australian Martial Arts Academy (AMA), a martial arts school in Sydney, NSW, Australia, with kids' and adult programs paid weekly by direct debit through a billing provider, review its membership terms and conditions.\n\n" +
      "Here are AMA's current terms, by section (joining = the joining form; holds = membership holds; cancels = cancelling; changes = changing membership):\n" +
      d.map((x) => "[" + x.section + "] " + x.title + ": " + x.body).join("\n") +
      "\n\nSuggest up to 8 terms AMA does not have but a well-run martial arts school in Australia usually would (for example: injuries and medical disclosure, behaviour and safety, grading fees, privacy and how personal information is used, closures and public holidays, transfers between schools, minimum ages, uniform and equipment). " +
      "Do not repeat anything already covered. Write each in plain, friendly Australian English in AMA's voice, fair to families, avoiding anything likely to be an unfair contract term under the Australian Consumer Law. " +
      "Also flag any current term that could be unclear or could be seen as unfair, as a suggestion with section set to the same section and title starting with \"Review: \".\n\n" +
      'Reply with JSON only: [{"section":"joining|holds|cancels|changes","title":"short title","body":"the wording","why":"one sentence on why AMA should have this"}]';
    const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 3000, messages: [{ role: "user", content: prompt }] }) });
    const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
    if (!r.ok) return { ok: false, error: j.error?.message ?? "The AI didn't answer." };
    const t = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n"), m = t.match(/\[[\s\S]*\]/);
    let list: Row[] = []; try { list = m ? JSON.parse(m[0]) : []; } catch (_) { list = []; }
    list = list.filter((x) => SEC.includes(s(x.section)) && s(x.title) && s(x.body)).slice(0, 10);
    if (!list.length) return { ok: false, error: "No suggestions came back. Try again." };
    await sql`update ama_os.terms_suggestions set status = 'dismissed' where status = 'new'`;
    for (const x of list) await sql`insert into ama_os.terms_suggestions (section, title, body, why) values (${s(x.section)}, ${s(x.title).slice(0, 120)}, ${s(x.body).slice(0, 3000)}, ${s(x.why).slice(0, 400)})`;
    return { ok: true, n: list.length };
  }
  return { ok: false, error: "Unknown request" };
}
