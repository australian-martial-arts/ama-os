// 21 Dec 2026 (Tate): Kate's summary for staff, without a webhook while the caller waits. When Kate offers to put a caller through, AMA OS writes the
// summary onto the caller's GHL contact (custom field "AMA call brief"). The Phone call workflow plays it as the whisper, and "Came from Kate?" checks
// it isn't empty. It is cleared once staff answer, and by the every-minute job 3 minutes after it was written.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
const LOC = "mJHWOMMUzCTf7U6UVESA", BASE = "https://services.leadconnectorhq.com", NAME = "AMA call brief";
const s = (v: unknown) => String(v ?? "").trim(), d9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
type Set = { cid: string; at: number };
const H = async () => ({ Authorization: "Bearer " + await key("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" });
async function get(k: string) { return (await sql`select data from ama_os.cache where key = ${k}`)[0]?.data as Record<string, unknown> | undefined; }
async function put(k: string, v: unknown) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
/** The contact custom field's id, made the first time. */
export async function briefField(): Promise<string> {
  const had = s((await get("ghl_brief_field"))?.id); if (had) return had;
  const h = await H(), r = await fetch(BASE + "/locations/" + LOC + "/customFields?model=contact", { headers: h, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("GHL custom fields " + r.status);
  let id = s(((await r.json()).customFields ?? []).find((f: { name?: string }) => s(f.name).toLowerCase() === NAME.toLowerCase())?.id);
  if (!id) { const c = await fetch(BASE + "/locations/" + LOC + "/customFields", { method: "POST", headers: h, signal: AbortSignal.timeout(10000), body: JSON.stringify({ name: NAME, dataType: "TEXT", model: "contact", placeholder: "Set by AMA OS for a few minutes when Kate puts a caller through" }) });
    if (!c.ok) throw new Error("GHL make custom field " + c.status + " " + (await c.text()).slice(0, 120)); id = s((await c.json()).customField?.id); }
  if (id) await put("ghl_brief_field", { id }); return id;
}
async function contactFor(mobile: string): Promise<string> {
  const r = await fetch(BASE + "/contacts/search/duplicate?locationId=" + LOC + "&number=" + encodeURIComponent("+61" + d9(mobile)), { headers: await H(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("GHL contact " + r.status); return s((await r.json()).contact?.id);
}
async function write(cid: string, text: string) {
  const r = await fetch(BASE + "/contacts/" + cid, { method: "PUT", headers: await H(), signal: AbortSignal.timeout(8000), body: JSON.stringify({ customFields: [{ id: await briefField(), field_value: text }] }) });
  if (!r.ok) throw new Error("GHL contact update " + r.status + " " + (await r.text()).slice(0, 120));
}
const listOf = async () => (((await get("ghl_brief_set"))?.list ?? []) as Set[]);
export async function briefSet(mobile: string, text: string) {
  if (d9(mobile).length < 9 || !text) return; const cid = await contactFor(mobile); if (!cid) { console.log("call brief: no GHL contact"); return; }
  await write(cid, text.slice(0, 400)); await put("ghl_brief_set", { list: [...(await listOf()).filter((x) => x.cid !== cid), { cid, at: Date.now() }] });
}
/** Clears one caller's (they were answered) or every one older than 3 minutes. */
export async function briefClear(mobile?: string) {
  const list = await listOf(); if (!list.length) return;
  const cid = mobile && d9(mobile).length === 9 ? await contactFor(mobile).catch(() => "") : "";
  const go = list.filter((x) => (cid && x.cid === cid) || Date.now() - x.at > 3 * 60000), keep: Set[] = [];
  for (const x of go) await write(x.cid, "").catch((e) => { console.log("call brief clear: " + String(e).slice(0, 120)); if (Date.now() - x.at < 3600000) keep.push(x); });
  await put("ghl_brief_set", { list: [...list.filter((x) => !go.includes(x)), ...keep] });
}
