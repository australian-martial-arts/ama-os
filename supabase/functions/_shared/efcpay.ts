// 2 Jan 2027 (Tate): the family's payment link that doesn't expire (site/pay/?c=<contact>). EFC ends its own links after 7 days, so the
// texts and emails carry this link instead (GHL field efc_link, same workflow, same wording). When it's opened:
//   - EFC says the payments are set up: say so, never a second sign-up;
//   - the EFC link is still good: go to it;
//   - it has ended, or its first debit day has passed: a fresh EFC link on the same agreed terms, then go to it;
//   - a newer recommendation was sent: back to the joining form; over 60 days old, or the office took it over: contact AMA.
// Nothing is made unless EFC has just said there is no live membership and the sign-up isn't complete, so nobody is billed twice.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite } from "./efc.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const listOf = (b: unknown): Row[] => { if (Array.isArray(b)) return b as Row[]; const o = (b ?? {}) as Row; for (const k of ["records", "items", "data", "subscriptions"]) if (Array.isArray(o[k])) return o[k] as Row[]; return []; };
export const PAY_URL = "https://ama-os.train-ama.com/pay/?c=";
export const PAY_DAYS = 60;
const MARGIN = 30 * 60e3; // a link about to end isn't worth opening
const sydDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** The switch: off | test (only families with "test" in their name) | on. */
export async function payLinkOn(isTest: boolean) {
  const v = s((await sql`select value from ama_os.settings where key = 'join_pay_link'`.catch(() => []))[0]?.value);
  return v === "on" || (v === "test" && isTest);
}
/** The same agreed terms for a fresh link. Amounts never change; a first debit day that has passed becomes today. */
export function freshTerms(terms: Row, now: Date): Row { const t = sydDate(now); return { ...terms, firstPaymentDate: s(terms.firstPaymentDate) > t ? s(terms.firstPaymentDate) : t }; }

export type Job = { id: number; at: Date; status: string; url: string; expires: Date | null; terms: Row };
export type Io = {
  job: () => Promise<Job | null>; changed: (since: Date) => Promise<"" | "form" | "office">; manual: () => Promise<boolean>;
  signup: () => Promise<{ code: number; state: string }>; live: () => Promise<boolean | null>; // null: EFC didn't answer
  claim: (id: number) => Promise<boolean>; make: (terms: Row) => Promise<{ url: string; expires: string }>;
  save: (id: number, url: string, expires: string, terms: Row) => Promise<void>; release: (id: number) => Promise<void>; wait: () => Promise<void>; now: () => Date;
};
export type Opened = { state: "go"; url: string; made?: boolean } | { state: "done" | "form" | "closed" | "busy" | "none" };

export async function openPay(io: Io): Promise<Opened> {
  const j = await io.job(); if (!j) return { state: "none" };
  const ch = await io.changed(j.at); if (ch) return { state: ch === "form" ? "form" : "closed" };
  if (j.status === "done" || j.status === "partial") return { state: "done" };
  const good = (x: Job) => !!x.url && !!x.expires && x.expires.getTime() - io.now().getTime() > MARGIN && s(x.terms.firstPaymentDate) >= sydDate(io.now());
  const su = await io.signup().catch(() => ({ code: 0, state: "" }));
  if (su.state === "complete") return { state: "done" };
  if (good(j) && su.state !== "lapsed") return { state: "go", url: j.url };
  if (io.now().getTime() - j.at.getTime() > PAY_DAYS * 864e5) return { state: "closed" };
  if (await io.manual()) return { state: "closed" };
  if (![200, 401, 404].includes(su.code)) return { state: "busy" }; // EFC didn't answer (no sign-up on record reads as 404, or 401 from its second address)
  const live = await io.live(); if (live === null) return { state: "busy" }; if (live) return { state: "closed" }; // set up by hand: never a second one
  if (!(await io.claim(j.id))) { // opened twice at once: use the one being made
    for (let i = 0; i < 8; i++) { await io.wait(); const k = await io.job(); if (k && k.id === j.id && k.url !== j.url && good(k)) return { state: "go", url: k.url }; }
    return { state: "busy" };
  }
  try {
    const k = await io.job(); if (!k || k.id !== j.id) return { state: "busy" };
    if (k.url !== j.url && good(k)) return { state: "go", url: k.url }; // made between the first look and the claim
    const terms = freshTerms(j.terms, io.now()), m = await io.make(terms);
    await io.save(j.id, m.url, m.expires, terms);
    return { state: "go", url: m.url, made: true };
  } finally { await io.release(j.id).catch(() => {}); }
}

/** Has this family set their payment up? null when EFC didn't answer. Only reads. (joinflow.ts asks before every reminder.) */
export async function payState(cid: string): Promise<boolean | null> {
  const r = (await sql`select status, school, head from ama_os.join_enrol where cid = ${cid} and status <> 'replaced' order by id desc limit 1`)[0] as Row | undefined;
  if (!r || !s(r.head)) return false; if (/^(done|partial)$/.test(s(r.status))) return true;
  try { const p = "/version/1/locations/" + await efcLoc(s(r.school)) + "/members/" + s(r.head), a = await efcGetFull(s(r.school), p + "/sign-up");
    if (a.code === 200 && s((a.body as Row)?.state) === "complete") return true; if (![200, 401, 404].includes(a.code)) return null;
    const b = await efcGetFull(s(r.school), p + "/subscriptions"); return b.code !== 200 ? null : listOf(b.body).some((y) => y.cancelled !== true && !s(y.cancelledOn) && !s(y.endDate));
  } catch { return null; }
}
/** The family opened their link. Never throws. */
export async function payOpen(cid: string, manual: () => Promise<boolean>): Promise<Opened> {
  let r: Row | undefined, loc = "";
  const M = async () => { if (!loc) loc = await efcLoc(s(r!.school)); return "/version/1/locations/" + loc + "/members/" + s(r!.head); };
  try {
    return await openPay({
      job: async () => { r = (await sql`select id, at, status, school, head, url, expires, terms from ama_os.join_enrol where cid = ${cid} and status <> 'replaced' order by id desc limit 1`)[0] as Row | undefined;
        return r && r.url ? { id: Number(r.id), at: new Date(r.at as string), status: s(r.status), url: s(r.url), expires: r.expires ? new Date(r.expires as string) : null, terms: (r.terms ?? {}) as Row } : null; },
      changed: async (since) => { // a recommendation sent since: the new form first; once that's in and no link was made, it's with the office
        const a = (await sql`select max(at) as at from ama_os.audit where action = 'recsend' and detail->>'cid' = ${cid} and at > ${since}`)[0]?.at; if (!a) return "";
        return (await sql`select 1 from ama_os.joins where cid = ${cid} and result like 'ok%' and at > ${a} limit 1`).length ? "office" : "form"; },
      manual,
      signup: async () => { const x = await efcGetFull(s(r!.school), (await M()) + "/sign-up"); return { code: x.code, state: x.code === 200 ? s((x.body as Row)?.state) : "" }; },
      live: async () => { const x = await efcGetFull(s(r!.school), (await M()) + "/subscriptions"); return x.code !== 200 ? null : listOf(x.body).some((y) => y.cancelled !== true && !s(y.cancelledOn) && !s(y.endDate)); },
      claim: async (id) => (await sql`update ama_os.join_enrol set renewing = now() where id = ${id} and (renewing is null or renewing < now() - interval '90 seconds') returning id`).length > 0,
      make: async (terms) => { const x = await efcWrite(s(r!.school), "POST", (await M()) + "/sign-up", terms, { "Idempotency-Key": crypto.randomUUID() }), url = s(x.body?.url), expires = s(x.body?.expiresAt);
        if (x.code < 200 || x.code >= 300 || !/^https:\/\//.test(url)) throw new Error("EFC sign-up " + x.code + " " + s(x.text).slice(0, 160)); return { url, expires: expires || new Date(Date.now() + 6 * 864e5).toISOString() }; },
      save: async (id, url, expires, terms) => { await sql`update ama_os.join_enrol set url = ${url}, expires = ${expires}, terms = ${sql.json(terms as never)}, status = 'waiting' where id = ${id}`;
        await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (payment link)', 'joinpaylink', ${sql.json({ cid, job: id, result: "ok", expires, terms } as never)})`.catch(() => {}); },
      release: async (id) => { await sql`update ama_os.join_enrol set renewing = null where id = ${id}`; },
      wait: () => new Promise((ok) => setTimeout(ok, 1500)), now: () => new Date(),
    });
  } catch (e) { const error = String((e as Error).message ?? e).slice(0, 240); console.log("pay open " + cid + " " + error);
    await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (payment link)', 'joinpaylink', ${sql.json({ cid, result: "failed", error } as never)})`.catch(() => {}); return { state: "busy" }; }
}
