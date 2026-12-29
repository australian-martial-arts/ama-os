// 29 Dec 2026 (Tate: joining form payment links): read only. What each school's EFC sells (GET …/packages, EFC API 26 Nov 2026),
// whether AMA OS's EFC keys may read it, and whether the package IDs the recommendation page links to are real.
// Step one of making each family's sign-up link with the agreed terms (POST …/members/{id}/sign-up). Creates and sends nothing.
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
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
export const listOf = (b: unknown): Row[] => { if (Array.isArray(b)) return b as Row[]; const o = (b ?? {}) as Row; // EFC pages its lists under "records"
  for (const k of ["records", "items", "packages", "members", "data"]) if (Array.isArray(o[k])) return o[k] as Row[]; return []; };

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

/** 29 Dec 2026 (Tate): TEST ONLY. Makes one EFC sign-up link with agreed terms for a member found by mobile, and only when that
 *  member's name contains "test", so it can never reach a real family. EFC's own send option is never used: the link comes back here
 *  and nothing is texted or emailed. Each call withdraws that member's earlier link (EFC's rule). */
export function signupBody(b: Row) {
  const out: Row = { packageId: s(b.packageId) };
  if (b.fee !== undefined && b.fee !== "") out.signUpFee = Number(b.fee);
  if (s(b.firstDate)) out.firstPaymentDate = s(b.firstDate);
  if (b.first !== undefined && b.first !== "") out.firstPaymentAmount = Number(b.first);
  if (b.following !== undefined && b.following !== "") out.followingPaymentAmount = Number(b.following);
  for (const k of ["signUpFee", "firstPaymentAmount", "followingPaymentAmount"]) if (k in out && !(Number.isFinite(out[k]) && (out[k] as number) >= 0)) throw new Error(k + " must be a number, 0 or more.");
  if (out.firstPaymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(out.firstPaymentDate as string)) throw new Error("First payment date as YYYY-MM-DD.");
  if (!/^[0-9a-f-]{36}$/i.test(out.packageId as string)) throw new Error("Pick a package.");
  return out; // never a "send" block
}
export async function signupTest(by: string, b: Row) {
  const school = s(b.school); if (!SCHOOLS.includes(school)) return { ok: false, error: "Pick a school." };
  const tel = s(b.mobile).replace(/[^\d+]/g, ""); if (tel.replace(/\D/g, "").length < 9) return { ok: false, error: "The test member's mobile." };
  let body: Row; try { body = signupBody(b); } catch (e) { return { ok: false, error: (e as Error).message }; }
  const loc = await efcLoc(school);
  const q = await efcGetFull(school, "/version/1/locations/" + loc + "/members/query?telephone=" + encodeURIComponent(tel) + "&pageSize=10");
  if (q.code !== 200) return { ok: false, error: "EFC member search said " + q.code };
  const all = listOf(q.body);
  const nm0 = (m: Row) => s(m.name ?? [m.firstName, m.lastName].filter(Boolean).join(" "));
  await sql`insert into ama_os.cache (key, data, at) values ('efc_signup_search', ${sql.json({ school, found: all.length, names: all.map(nm0), keys: Object.keys((q.body ?? {}) as Row) } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  const nm = (m: Row) => s(m.name ?? [m.firstName, m.lastName].filter(Boolean).join(" "));
  const tests = all.filter((m) => /test/i.test(nm(m)));
  if (!tests.length) return { ok: false, error: all.length ? "That mobile belongs to " + all.length + " EFC record(s) and none has \"test\" in its name, so nothing was made." : "No EFC member at " + school + " has that mobile." };
  const pick = tests.length > 1 ? tests.find((x) => s(x.id ?? x.memberId) === s(b.memberId)) : tests[0];
  if (!pick) return { ok: false, error: "More than one test record has that mobile: pick one.", choices: tests.map((x) => ({ id: s(x.id ?? x.memberId), name: nm(x) })) };
  const m = pick, id = s(m.id ?? m.memberId);
  const r = await efcWrite(school, "POST", "/version/1/locations/" + loc + "/members/" + id + "/sign-up", body, { "Idempotency-Key": crypto.randomUUID() });
  const got = (r.body ?? {}) as Row;
  await sql`insert into ama_os.cache (key, data, at) values ('efc_signup_test', ${sql.json({ by, school, member: nm(m), sent: body, code: r.code, answer: got, text: r.code >= 300 ? r.text : "" } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  if (r.code < 200 || r.code >= 300) return { ok: false, code: r.code, error: s(got.title ?? got.error ?? got.message ?? got.detail) || r.text || "EFC said " + r.code, member: nm(m) };
  const st = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + id + "/sign-up");
  return { ok: true, member: nm(m), url: s(got.url), expiresAt: s(got.expiresAt), sentTo: got.sentTo ?? null, sent: body, state: st.code === 200 ? st.body : null };
}

/** 29 Dec 2026 (Tate): read only. What enrolling each child needs: EFC's programmes and groups at each school, and the programmes
 *  (with classes per week) of the four single packages the recommendation tool uses (1 Per Week, Kickstarter, Gold, Unlimited).
 *  Kept in cache efc_catalog. */
export async function efcCatalog() {
  const page = await fetch("https://ama-os.australianmartialarts.com.au/recommend/", { signal: AbortSignal.timeout(15000) }).then((r) => r.ok ? r.text() : "").catch(() => "");
  const want = pageIds(page), singles: Record<string, string> = {};
  for (const k of ["W", "K", "G", "U"]) if (want[k]) singles[k] = want[k];
  const schools = await Promise.all(SCHOOLS.map(async (school) => {
    try {
      const loc = await efcLoc(school), base = "/version/1/locations/" + loc;
      const [pr, gr] = await Promise.all([efcGetFull(school, base + "/programmes"), efcGetFull(school, base + "/groups")]);
      const programmes = listOf(pr.body).map((p) => ({ id: s(p.id), name: s(p.name) }));
      const groups = listOf(gr.body).map((g) => ({ ...g }));
      const pk: Record<string, unknown> = {};
      for (const [k, id] of Object.entries(singles)) { const r = await efcGetFull(school, base + "/packages/" + id); pk[k] = r.code === 200 ? { name: s((r.body as Row)?.name), programmes: (r.body as Row)?.programmes } : { code: r.code }; }
      return { school, ok: pr.code === 200, codes: { programmes: pr.code, groups: gr.code }, programmes, groups, singles: pk };
    } catch (e) { return { school, ok: false, error: s((e as Error).message).slice(0, 160) }; }
  }));
  const out = { ok: true, at: new Date().toISOString(), schools };
  await sql`insert into ama_os.cache (key, data, at) values ('efc_catalog', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  return out;
}

/** 29 Dec 2026 (Tate): TEST ONLY. Does ending a membership in EFC (enrolment/expire) stop its payments? EFC's API can't cancel a
 *  subscription, so this finds out. For the one EFC record with this mobile whose name contains "test": reads its subscriptions;
 *  with go, ends the membership as of today, then reads them again (straight away and a few seconds later). Kept in cache efc_end_test. */
export async function endTest(by: string, b: Row) {
  const school = s(b.school); if (!SCHOOLS.includes(school)) return { ok: false, error: "Pick a school." };
  const tel = s(b.mobile).replace(/[^\d+]/g, ""); if (tel.replace(/\D/g, "").length < 9) return { ok: false, error: "The test member's mobile." };
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const q = await efcGetFull(school, L + "/members/query?telephone=" + encodeURIComponent(tel) + "&pageSize=10");
  if (q.code !== 200) return { ok: false, error: "EFC member search said " + q.code };
  const nm = (m: Row) => s(m.name ?? [m.firstName, m.lastName].filter(Boolean).join(" "));
  const tests = listOf(q.body).filter((m) => /test/i.test(nm(m)));
  if (!tests.length) return { ok: false, error: "No EFC record with that mobile has \"test\" in its name." };
  const pick = tests.length > 1 ? tests.find((x) => s(x.id ?? x.memberId) === s(b.memberId)) : tests[0];
  if (!pick) return { ok: false, error: "More than one test record has that mobile: pick one.", choices: tests.map((x) => ({ id: s(x.id ?? x.memberId), name: nm(x) })) };
  const m = pick, id = s(m.id ?? m.memberId), M = L + "/members/" + id;
  const look = async () => {
    const [sub, en, su] = await Promise.all([efcGetFull(school, M + "/subscriptions"), efcGetFull(school, M + "/enrolment"), efcGetFull(school, M + "/sign-up")]);
    const subs = listOf(sub.body).map((x) => ({ id: s(x.id), status: s(x.status ?? x.state), startDate: s(x.startDate), endDate: s(x.endDate), cancelledOn: s(x.cancelledOn ?? x.cancelledAt), cancelled: x.cancelled === true, amount: x.amount ?? x.paymentAmount ?? x.followingPaymentAmount ?? null, next: s(x.nextPaymentDate ?? x.nextInvoiceDate), raw: x }));
    return { subs, subsCode: sub.code, enrolment: en.code === 200 ? en.body : en.code, signUp: su.code === 200 ? su.body : su.code };
  };
  const before = await look();
  const out: Row = { by, school, member: nm(m), memberId: id, at: new Date().toISOString(), before };
  if (b.go) {
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
    const r = await efcWrite(school, "PUT", M + "/enrolment/expire", { expiredOn: day, expiryReason: "AMA OS test: does ending a membership stop its payments" }, { "Idempotency-Key": crypto.randomUUID() });
    out.expire = { code: r.code, text: r.code >= 300 ? s(r.text).slice(0, 300) : "" };
    out.after = await look();
    await new Promise((res) => setTimeout(res, 8000));
    out.after8s = await look();
    await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'efc end test', ${sql.json({ school, member: nm(m), memberId: id, expire: out.expire } as never)})`.catch(() => {});
  }
  await sql`insert into ama_os.cache (key, data, at) values ('efc_end_test', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  const live = (x: { subs: { endDate: string; cancelledOn: string; cancelled: boolean; status: string; next: string }[] }) => x.subs.filter((s0) => !s0.cancelled && !s0.endDate && !s0.cancelledOn && !/cancel|ended|expired/i.test(s0.status)).length;
  return { ok: true, member: nm(m), subscriptions: before.subs.length, liveBefore: live(before), ...(b.go ? { expire: out.expire, liveAfter: live(out.after8s as never), after: (out.after8s as { subs: Row[] }).subs.map((x) => ({ status: x.cancelled ? "cancelled" : x.status, endDate: x.endDate, cancelledOn: x.cancelledOn, next: x.next })) } : { subs: before.subs.map((x) => ({ status: x.status, startDate: x.startDate, endDate: x.endDate, amount: x.amount, next: x.next })) }) };
}
