// 29 Dec 2026 (Tate: joining form payment links): read only. What each school's EFC sells (GET …/packages, EFC API 26 Nov 2026),
// whether AMA OS's EFC keys may read it, and whether the package IDs the recommendation page links to are real.
// Step one of making each family's sign-up link with the agreed terms (POST …/members/{id}/sign-up). Creates and sends nothing.
import { efcGetFull, efcLoc, SCHOOLS } from "./efc.ts";
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** The package IDs in the recommendation page's builder table (PKG, used for every school but Marrickville). */
export function pageIds(html: string) {
  const t = html.replace(/\\"/g, '"'), m = /PKG\s*=\s*\{([\s\S]*?)\}/.exec(t); if (!m) return {} as Record<string, string>;
  const out: Record<string, string> = {};
  for (const x of m[1].matchAll(/"([A-Z](?:,[A-Z])*)"\s*:\s*"([0-9a-f-]{36})"/gi)) out[x[1]] = x[2].toLowerCase();
  return out;
}
/** A package as staff need to see it, whatever extra fields EFC adds. */
export function tidyPkg(p: Row) {
  const sub = (p.subscription ?? null) as Row | null;
  return { id: s(p.id ?? p.packageId).toLowerCase(), name: s(p.name ?? p.title ?? p.description), type: s(p.type), fee: p.signUpFee ?? null,
    trialWeeks: p.trialDurationWeeks ?? null, programmes: ((p.programmes ?? []) as Row[]).map((x) => s(x.name ?? x.title ?? x.id)).filter(Boolean),
    sub: sub ? Object.fromEntries(Object.entries(sub).filter(([, v]) => v !== null && typeof v !== "object")) : null };
}
const listOf = (b: unknown): Row[] => Array.isArray(b) ? b as Row[] : Array.isArray((b as Row)?.items) ? (b as Row).items as Row[] : Array.isArray((b as Row)?.packages) ? (b as Row).packages as Row[] : [];

export async function efcPackages() {
  const page = await fetch("https://ama-os.australianmartialarts.com.au/recommend/", { signal: AbortSignal.timeout(15000) }).then((r) => r.ok ? r.text() : "").catch(() => "");
  const want = pageIds(page), wantIds = new Set(Object.values(want));
  const schools = await Promise.all(SCHOOLS.map(async (school) => {
    try {
      const loc = await efcLoc(school);
      const r = await efcGetFull(school, "/version/1/locations/" + loc + "/packages");
      if (r.code !== 200) { const b = (r.body ?? {}) as Row; return { school, ok: false, code: r.code, error: s(b.title ?? b.error ?? b.message ?? b.detail ?? b.code) || (r.code === 0 ? "no EFC key saved" : "EFC said " + r.code) }; }
      const pk = listOf(r.body).map(tidyPkg), have = new Set(pk.map((p) => p.id));
      return { school, ok: true, count: pk.length, packages: pk, pageFound: [...wantIds].filter((x) => have.has(x)).length, pageMissing: Object.entries(want).filter(([, id]) => !have.has(id)).map(([k]) => k) };
    } catch (e) { return { school, ok: false, code: 0, error: s((e as Error).message).slice(0, 160) }; }
  }));
  const out = { ok: true, at: new Date().toISOString(), pageCombos: Object.keys(want).length, schools };
  // the last result is kept, so Tate (and Claude) can read what EFC answered without a screenshot
  await sql`insert into ama_os.cache (key, data, at) values ('efc_pkg_check', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  return out;
}
