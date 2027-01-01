// 27 Dec 2026 (Tate: "configure the new Sydenham phone so it shows GHL contacts"): a Grandstream XML phonebook (GRP2601 at Sydenham)
// built from GHL contacts (Tate chose the auto-updating feed, 27 Dec 2026, knowing it puts family contacts behind a secret-key address), so the desk phone shows who is calling and staff can look families up. The phone downloads
// <server path>/phonebook.xml every few hours from amaos-sync/pb/<PHONEBOOK_KEY>/phonebook.xml (key in ama_os.connections, never in the repo).
// Staff come first, then the most recently updated GHL contacts with a phone number (the GRP2601 holds 2000).
import { sql } from "./amaos.ts";
import { cachedNow, GHL_LOCATION } from "./ghl.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const MAX = 2000;
const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** +61412345678 / 61412345678 -> 0412345678; landlines +612... -> 02...; anything else as it came */
export function local(p: string) { const d = p.replace(/[^\d+]/g, ""); if (/^\+?61\d{9}$/.test(d)) return "0" + d.replace(/^\+?61/, ""); return d.replace(/^\+/, "00"); }

async function ghlContacts(): Promise<{ first: string; last: string; phone: string }[]> {
  const tok = await secretKey("GHL_TOKEN"), out: { first: string; last: string; phone: string }[] = [];
  let searchAfter: unknown = undefined;
  for (let i = 0; i < 40 && out.length < MAX * 1.2; i++) {
    const body: Row = { locationId: GHL_LOCATION, pageLimit: 100, sort: [{ field: "dateUpdated", direction: "desc" }], filters: [{ field: "phone", operator: "exists" }] };
    if (searchAfter) body.searchAfter = searchAfter; else body.page = 1;
    const r = await fetch("https://services.leadconnectorhq.com/contacts/search", { method: "POST", signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + tok, Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("GHL search " + r.status + " " + (await r.text()).slice(0, 120));
    const cs = ((await r.json()).contacts ?? []) as Row[];
    for (const c of cs) { const ph = s(c.phone); if (ph) out.push({ first: s(c.firstName ?? c.firstNameRaw), last: s(c.lastName ?? c.lastNameRaw), phone: ph }); }
    if (cs.length < 100) break;
    searchAfter = (cs[cs.length - 1] as Row).searchAfter; if (!searchAfter) break;
  }
  return out;
}

async function build(): Promise<{ xml: string; yxml: string; count: number; at: string }> {
  const staff = (await sql`select name, phone from ama_os.staff where coalesce(phone, '') <> '' and active`)
    .map((x) => { const n = s(x.name).split(/\s+/); return { first: n[0] ?? "", last: (n.slice(1).join(" ") + " (AMA staff)").trim(), phone: s(x.phone) }; });
  const seen = new Set<string>(), rows: { first: string; last: string; phone: string }[] = [];
  for (const c of [...staff, ...await ghlContacts()]) {
    const ph = local(c.phone); if (ph.length < 8 || seen.has(ph)) continue; seen.add(ph);
    if (!c.first && !c.last) continue;
    rows.push({ ...c, phone: ph }); if (rows.length >= MAX) break;
  }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<AddressBook>\n' + rows.map((c) =>
    `<Contact><FirstName>${esc(c.first || c.last)}</FirstName><LastName>${esc(c.first ? c.last : "")}</LastName><Phone type="Mobile"><phonenumber>${esc(c.phone)}</phonenumber><accountindex>1</accountindex></Phone></Contact>`).join("\n") + "\n</AddressBook>\n";
  // 2 Jan 2027 (Tate: the Marrickville Yealink T54Ws, 301 and 302): the same list in Yealink's remote phone book format
  const yxml = '<?xml version="1.0" encoding="UTF-8"?>\n<YealinkIPPhoneDirectory>\n' + rows.map((c) =>
    `<DirectoryEntry><Name>${esc([c.first, c.last].filter(Boolean).join(" "))}</Name><Telephone>${esc(c.phone)}</Telephone></DirectoryEntry>`).join("\n") + "\n</YealinkIPPhoneDirectory>\n";
  return { xml, yxml, count: rows.length, at: new Date().toISOString() };
}
/** The phonebook, renewed every 6 hours (an older copy is served at once and renewed behind it). */
export async function phonebook() { const pb = await cachedNow("phonebook_xml", 6 * 3600, build); return pb.yxml ? pb : await build(); }
export async function phonebookKeyOk(given: string) {
  const want = s((await sql`select value from ama_os.connections where name = 'PHONEBOOK_KEY'`)[0]?.value);
  if (!want || given.length !== want.length) return false; let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ given.charCodeAt(i); return d === 0;
}
/** For Mark or Tate setting up the phone: the phonebook address (made once) and how many contacts it holds. */
export async function phonebookSetup() {
  let k = s((await sql`select value from ama_os.connections where name = 'PHONEBOOK_KEY'`)[0]?.value);
  if (!k) { const b = crypto.getRandomValues(new Uint8Array(24)); k = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    await sql`insert into ama_os.connections (name, value, set_by) values ('PHONEBOOK_KEY', ${k}, 'AMA OS') on conflict (name) do nothing`;
    k = s((await sql`select value from ama_os.connections where name = 'PHONEBOOK_KEY'`)[0]?.value); }
  const pb = await phonebook(), host = (Deno.env.get("SUPABASE_URL") ?? "").replace(/^https?:\/\//, "");
  return { ok: true, path: host + "/functions/v1/amaos-sync/pb/" + k, count: pb.count, at: pb.at };
}
