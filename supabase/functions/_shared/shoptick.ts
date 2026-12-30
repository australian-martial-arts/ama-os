// 27 Dec 2026 (Tate: "do the 13 hub timers"): the shop's card sales and the website stock list (hub shopSweep_, shopWebTick_ and the Sell
// screen's own calls). A paid sale is finished once: marked Paid, stock down, stock log, a note on the family in GHL. Stock comes from the
// website once an hour. Stripe only: the Checkout page takes the card, AMA OS never sees it, and nothing here refunds. One owner at a time:
// everything goes to the hub until the automation shop_checks is AMA OS's, and the hub then only shows a sale's status.
import { sql } from "./amaos.ts";
import { contactByPhone, ghlPost, owns } from "./send.ts";
import { key } from "./keys.ts";
import { at, claim, DAY, err, now$, queue, type Row, s, TZ } from "./tick.ts";
import { tab } from "./wave1.ts";

const LOCS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"], TRACKED = ["Marrickville", "Sydenham"], DONE = "https://australianmartialarts.com.au/", TAB = "Shop sales";
const usd = (n: unknown) => "$" + (Number(n) || 0).toFixed(2), r2 = (n: number) => Math.round(n * 100) / 100, plain = (v: unknown) => s(v).replace(/^'/, "");
type Line = { sku: string; item: string; opt: string; n: number; price: number };
const linesOf = (r: Row): Line[] => { try { const L = typeof r["Lines"] === "string" ? JSON.parse(s(r["Lines"]) || "[]") : r["Lines"]; return Array.isArray(L) ? L : []; } catch { return []; } };
const out = (r: Row) => ({ id: s(r["Sale ID"]), t: at(r["Created"]), staff: s(r["Staff"]), loc: s(r["Location"]), family: s(r["Family"]), mobile: plain(r["Mobile"]), items: s(r["Items"]), lines: linesOf(r), total: Number(r["Total"]) || 0, gst: Number(r["GST"]) || 0, status: s(r["Status"]), paidAt: at(r["Paid at"]) });
/** Stripe's form encoding: a[b][0][c]=1. */
export function form(o: Row, pre = "", L: string[] = []): string[] { for (const [k, v] of Object.entries(o)) { if (v === undefined || v === null) continue; const n = pre ? pre + "[" + k + "]" : k; if (typeof v === "object") form(v as Row, n, L); else L.push(encodeURIComponent(n) + "=" + encodeURIComponent(String(v))); } return L; }
export async function stripe(method: string, path: string, params?: Row, once?: string): Promise<{ ok: boolean; body: Row; error?: string }> {
  const k = await key("STRIPE_SECRET_KEY"); if (!k) return { ok: false, body: {}, error: "The Stripe key isn't set up in AMA OS yet." };
  try { const r = await fetch("https://api.stripe.com/v1" + path, { method, signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + k, ...(params ? { "content-type": "application/x-www-form-urlencoded" } : {}), ...(once ? { "Idempotency-Key": once } : {}) }, body: params ? form(params).join("&") : undefined }), j = await r.json().catch(() => ({})) as Row;
    return r.ok ? { ok: true, body: j } : { ok: false, body: {}, error: "Stripe: " + (s((j.error as Row)?.message) || "error " + r.status).slice(0, 200) }; } catch { return { ok: false, body: {}, error: "Stripe could not be reached." }; }
}
const sales = () => tab(TAB, "Sale ID", true), sale = async (id: string) => id ? (await sales()).find((r) => s(r["Sale ID"]) === id) : undefined;

/** A paid sale, once only however many screens and timers see it. */
async function finish(r: Row, sess: Row): Promise<string> {
  const id = s(r["Sale ID"]), loc = s(r["Location"]), who = s(r["Staff"]) || "Shop", n = await sql.begin(async (tx) => {
    if (!(await tx`insert into ama_os.cache (key, data, at) values (${"shop_paid:" + id}, '{}'::jsonb, now()) on conflict (key) do nothing returning 1`).length) return null;
    const put = (t: string, col: string, rec: string, op: string, f: Row) => tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${rec}, ${col}, ${op}, ${tx.json(f as never)}, ${who})`; let msg = "Not tracked at " + loc;
    if (TRACKED.includes(loc)) { await tx`select pg_advisory_xact_lock(84017)`; const map = new Map((await tab("Stock", "SKU", true)).map((x) => [s(x["SKU"]), x])), sets: Record<string, number> = {}; let c = 0; // the same lock as stock changes on the Stock screen
      for (const l of linesOf(r)) { const x = map.get(l.sku); if (!x) continue; const now = (sets[l.sku] ?? (Number(x[loc]) || 0)) - l.n; sets[l.sku] = now; c++;
        await put("Stock log", "SKU", l.sku, "add", { When: now$(), Who: who, SKU: l.sku, Item: x["Item"], Option: x["Option"], Location: loc, Change: -l.n, Reason: "Sold", Note: "Shop sale " + id, After: now }); }
      for (const [k, v] of Object.entries(sets)) await put("Stock", "SKU", k, "set", { [loc]: v }); msg = "Yes (" + c + " line" + (c === 1 ? "" : "s") + ")"; }
    await put(TAB, "Sale ID", id, "set", { Status: "Paid", "Paid at": now$(), Payment: s(sess.payment_intent), "Stock updated": msg }); return msg;
  });
  if (n === null) return "Paid"; let note = "No mobile"; const mob = plain(r["Mobile"]);
  try { if (mob) { const cid = await contactByPhone(mob);
    note = !cid ? "No GHL contact" : (await ghlPost("/contacts/" + cid + "/notes", { body: "Shop sale " + id + " PAID " + usd(r["Total"]) + " (incl. GST " + usd(r["GST"]) + ") by card through AMA OS (Stripe) at " + loc + ": " + s(r["Items"]) + ". Staff: " + who + "." })).ok ? "Added" : "Failed"; } } catch { note = "Failed"; }
  await queue(TAB, "Sale ID", id, "set", { "GHL note": note }, who); await activity(who, "Shop", "Sale paid", id, s(r["Family"]) + " " + usd(r["Total"])); return "Paid";
}
const activity = (who: string, area: string, action: string, ref: string, detail: string) => queue("Activity log", "Staff", who, "add", { When: now$(), Area: area, Action: action, "Family / ref": ref, Detail: detail });
/** What Stripe says about a waiting sale; finishes it when it has been paid. */
export async function check(r: Row): Promise<string> {
  const st = s(r["Status"]), sid = s(r["Session ID"]); if (st !== "Pending" || !sid) return st; const x = await stripe("GET", "/checkout/sessions/" + encodeURIComponent(sid)); if (!x.ok) return "Pending";
  if (x.body.payment_status === "paid" || x.body.payment_status === "no_payment_required") return await finish(r, x.body);
  if (x.body.status === "expired") { await queue(TAB, "Sale ID", s(r["Sale ID"]), "set", { Status: "Expired" }); return "Expired"; } return "Pending";
}
/** The Sell screen, once AMA OS owns it: null = the hub answers. */
export async function shop(kind: string, who: { name: string; role: string }, b: Row): Promise<Row | null> {
  if (!["shopsales", "shopstatus", "shopcancel", "shopcheckout"].includes(kind) || !(await owns("shoptick"))) return null;
  if (kind !== "shopstatus" && /^instructor$/i.test(who.role)) return { ok: false, error: "Not available on the instructor view." };
  if (kind === "shopsales") {
    const L = (await sales()).filter((r) => at(r["Created"]) > Date.now() - 14 * DAY); await Promise.all(L.filter((r) => s(r["Status"]) === "Pending" && Date.now() - at(r["Created"]) < 3 * 36e5).map(async (r) => { r["Status"] = await check(r).catch(() => "Pending"); }));
    return { ok: true, keyReady: !!(await key("STRIPE_SECRET_KEY")), isMark: /^mark\b/i.test(who.name), locs: LOCS, sales: L.map(out).sort((x, y) => y.t - x.t).slice(0, 60) };
  }
  if (kind === "shopcheckout") return await checkout(who, b);
  const r = await sale(s(b.id)); if (!r) return { ok: false, error: "Sale not found." }; let st = await check(r);
  if (kind === "shopstatus") return { ok: true, status: st, sale: out({ ...r, Status: st }) };
  if (st !== "Pending") return { ok: true, status: st }; const x = await stripe("POST", "/checkout/sessions/" + encodeURIComponent(s(r["Session ID"])) + "/expire"); st = await check(r); // paid at the same moment: it stays a sale
  if (st === "Paid") return { ok: true, status: st }; if (!x.ok) return { ok: false, error: "Not cancelled: " + x.error }; // never call it cancelled while the family can still pay
  await queue(TAB, "Sale ID", s(b.id), "set", { Status: "Cancelled" }, who.name); await activity(who.name, "Shop", "Cancelled a sale", s(b.id), s(r["Family"])); return { ok: true, status: "Cancelled", stripe: true };
}
/** Prices always come from the stock list, never from the screen. */
export function basket(stock: Row[], asked: unknown): Line[] {
  const map = new Map(stock.filter((r) => s(r["Active"]).toLowerCase() !== "no").map((r) => [s(r["SKU"]), r]));
  return (Array.isArray(asked) ? asked as Row[] : []).slice(0, 30).flatMap((l) => { const r = map.get(s(l?.sku)), n = Math.round(Number(l?.n)), price = r2(Number(r?.["Price"]) || 0); return !r || !isFinite(n) || n < 1 || n > 20 || price <= 0 ? [] : [{ sku: s(r["SKU"]), item: s(r["Item"]), opt: plain(r["Option"]), n, price }]; });
}
async function checkout(who: { name: string }, b: Row): Promise<Row> {
  const loc = LOCS.includes(s(b.loc)) ? s(b.loc) : ""; if (!loc) return { ok: false, error: "Pick the school." };
  const fam = (b.family ?? {}) as Row, name = s(fam.title).slice(0, 120), mob = s(fam.mobile).replace(/[^\d+]/g, "").slice(0, 16); if (!name) return { ok: false, error: "Pick the family first (or type their name)." };
  const L = basket(await tab("Stock", "SKU", true), b.lines); if (!L.length) return { ok: false, error: "Add at least one item with a price." };
  const total = r2(L.reduce((a, l) => a + l.price * l.n, 0)), gst = r2(total / 11), id = "S" + new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()).replace(/-/g, "").slice(2) + "-" + crypto.randomUUID().slice(0, 4).toUpperCase(), items = L.map((l) => l.item + (l.opt ? " (" + l.opt + ")" : "") + " x" + l.n).join(", ");
  const x = await stripe("POST", "/checkout/sessions", { mode: "payment", line_items: Object.fromEntries(L.map((l, i) => [i, { quantity: l.n, price_data: { currency: "aud", unit_amount: Math.round(l.price * 100), product_data: { name: l.item + (l.opt ? " - " + l.opt : ""), description: "Price includes GST" } } }])),
    success_url: DONE, cancel_url: DONE, expires_at: Math.floor(Date.now() / 1000) + 31 * 60, client_reference_id: id, submit_type: "pay", metadata: { sale: id, family: name.slice(0, 100), school: loc, staff: s(who.name).slice(0, 60), gst: gst.toFixed(2) },
    payment_intent_data: { description: "AMA shop " + id + " - " + loc + " - " + name.slice(0, 60) + " (incl. GST " + usd(gst) + ")", metadata: { sale: id } } }, "ama-shop-" + id);
  if (!x.ok) return { ok: false, error: x.error };
  await queue(TAB, "Sale ID", id, "add", { "Sale ID": id, Created: now$(), Staff: who.name, Location: loc, Family: name, "Family key": s(fam.key).slice(0, 300), Mobile: mob ? "'" + mob : "", Items: items, Lines: JSON.stringify(L), Total: total, GST: gst, Status: "Pending", "Session ID": s(x.body.id) }, who.name);
  await activity(who.name, "Shop", "Started a sale", id, name + " " + usd(total)); return { ok: true, id, url: s(x.body.url), total, gst, items };
}

// ---------------- Items and prices from the website, once an hour ----------------
const API = "https://australianmartialarts.com.au/wp-json/wc/store/v1/products";
export const decode = (v: unknown) => s(v).replace(/&#0?38;|&amp;/g, "&").replace(/&#8211;|&ndash;/g, "-").replace(/&#039;|&#8217;/g, "'").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().replace(/\.$/, "");
const catOf = (name: string, cats: string) => { const t = (name + " " + cats).toLowerCase(); return /uniform/.test(t) ? "Uniforms" : /shirt|hoodie|hat|headband|clothing/.test(t) ? "T-shirts and hoodies" : /bag|backpack/.test(t) ? "Bags" : "Equipment"; };
const NEW_PRICE: [RegExp, number][] = [[/uniform/, 130], [/t[- ]?shirt/, 40], [/hoodie/, 70], [/string bag/, 20], [/^ama backpack/, 45], [/gloves/, 39], [/sword/, 70], [/kick pad/, 45]];
const newPrice = (name: string, web: number) => /anniversary/i.test(name) ? web : NEW_PRICE.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? web;
export type Web = { id: string; item: string; opt: string; price: number; cat: string };
type P = Row & { prices?: Row; variations?: { id: unknown; attributes?: Row[] }[]; attributes?: Row[]; categories?: Row[] };
const priceOf = (p: P) => Number(p.prices?.price) / Math.pow(10, Number(p.prices?.currency_minor_unit) || 2);
export function webItems(all: P[]): { items: Web[]; vary: Web[] } {
  const items: Web[] = [], vary: Web[] = [];
  for (const p of all) { const item = decode(p.name).replace(/\s*\([^)]*size[^)]*\)/ig, "").replace(/\s+size\s+\S+$/i, "").trim(), cat = catOf(item, (p.categories ?? []).map((c) => decode(c.name)).join(" ")), price = priceOf(p);
    if (!p.variations?.length) { items.push({ id: s(p.id), item, opt: "", price, cat }); continue; } const T: Record<string, string> = {}; for (const a of p.attributes ?? []) for (const t of (a.terms ?? []) as Row[]) T[a.name + "|" + t.slug] = s(t.name);
    for (const v of p.variations) { const o = { id: s(v.id), item, opt: decode((v.attributes ?? []).map((a) => T[a.name + "|" + a.value] || s(a.value)).join(" / ")).replace(/^(Kids|Adults)\s*-\s*/i, "$1 "), price, cat }; items.push(o); vary.push(o); } }
  return { items, vary };
}
const norm = (v: unknown) => plain(v).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
/** What the website changes in the stock list. An item counted on a shelf is never hidden, and Mark's own price stays until the website's moves. */
export function webDiff(stock: Row[], web: Web[]) {
  const byId = new Map(stock.filter((r) => s(r["Web ID"])).map((r) => [s(r["Web ID"]), r])), byName = new Map<string, Row>(); for (const r of stock) { const k = norm(r["Item"]) + "|" + norm(r["Option"]); if (!byName.has(k)) byName.set(k, r); }
  const used = new Set<Row>(), sets: { sku: string; f: Row }[] = [], adds: Row[] = [], hide: string[] = []; let priced = 0;
  for (const w of web) { let r = byId.get(w.id) ?? byName.get(norm(w.item) + "|" + norm(w.opt)); if (r && used.has(r)) r = undefined;
    if (r) { used.add(r); const last = s(r["Web price"]) === "" ? null : Number(r["Web price"]), f: Row = {}; if (s(r["Web ID"]) !== w.id) f["Web ID"] = w.id; if (s(r["Active"]).toLowerCase() === "no") f["Active"] = "Yes"; if (last !== null && last !== w.price) { f["Price"] = w.price; priced++; } if (last !== w.price) f["Web price"] = w.price; if (Object.keys(f).length) sets.push({ sku: s(r["SKU"]), f }); continue; }
    adds.push({ SKU: (w.item + (w.opt ? "-" + w.opt : "")).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70), Category: w.cat, Item: w.item, Option: /^[\d/.-]+$/.test(w.opt) ? "'" + w.opt : w.opt, Price: newPrice(w.item, w.price), "Reorder at": 1, Marrickville: 0, Sydenham: 0, "Marrickville counted": "", "Sydenham counted": "", Active: "Yes", "Web ID": w.id, "Web price": w.price }); }
  if (used.size * 2 >= byId.size) for (const r of stock) if (!used.has(r) && s(r["Category"]) !== "Belts" && s(r["Active"]).toLowerCase() !== "no" && !TRACKED.some((l) => s(r[l + " counted"]) && Number(r[l]) > 0)) hide.push(s(r["SKU"])); // half the list missing is a website fault, not a clear-out
  return { sets, adds, hide, priced };
}
async function website() {
  const all: P[] = [], get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error("website " + r.status); return await r.json(); };
  for (let p = 1; p <= 5; p++) { const j = await get(API + "?per_page=100&page=" + p) as P[]; all.push(...j); if (j.length < 100) break; } const W = webItems(all); let missed = 0;
  for (let i = 0; i < W.vary.length; i += 10) await Promise.all(W.vary.slice(i, i + 10).map(async (o) => { const n = await get(API + "/" + o.id).then(priceOf).catch(() => 0); if (n > 0) o.price = n; else { missed++; o.id = ""; } })); // no price for that size: leave it alone this hour
  if (missed > W.vary.length / 4) throw new Error("the website didn't answer for " + missed + " sizes"); return { items: W.items, missed };
}
async function webSync(preview: boolean) {
  const { items, missed } = await website(); if (!items.length) throw new Error("The website returned no products."); const stock = await tab("Stock", "SKU", true), d = webDiff(stock, items.filter((x) => x.id)), have = new Set(stock.map((r) => s(r["SKU"]))), adds = d.adds.filter((a) => !have.has(s(a.SKU)) && have.add(s(a.SKU))), hide = missed ? [] : d.hide;
  if (!preview) { for (const x of d.sets) await queue("Stock", "SKU", x.sku, "set", x.f); for (const a of adds) await queue("Stock", "SKU", s(a.SKU), "add", a); for (const k of hide) await queue("Stock", "SKU", k, "set", { Active: "No" });
    if (adds.length || hide.length || d.priced) await activity("AMA OS", "Stock", "Synced with website", items.length + " website items", adds.length + " added, " + hide.length + " hidden, " + d.priced + " price changes"); }
  return { web: items.length, changed: d.sets.length, added: adds.length, hidden: hide.length, priced: d.priced, ...(preview ? { adds: adds.map((a) => a.SKU).slice(0, 20), hide: hide.slice(0, 20) } : {}) };
}
/** Every 10 minutes. */
export async function shopTick(o: { preview?: boolean } = {}): Promise<Row> {
  const wait = async () => (await sales()).filter((r) => s(r["Status"]) === "Pending" && Date.now() - at(r["Created"]) < 26 * 36e5).slice(0, 15);
  if (o.preview) { const last = (await sales()).filter((r) => s(r["Session ID"])).pop(), x = last ? await stripe("GET", "/checkout/sessions/" + encodeURIComponent(s(last["Session ID"]))) : null; // can AMA OS's Stripe key read the hub's sales?
    return { ok: true, stripe: !x ? "no sale to try" : x.ok ? "reads the hub's sales" : x.error, waiting: (await wait()).length, website: await webSync(true).catch((e) => err(e)) }; }
  if (!(await owns("shoptick"))) return { off: true }; if (!(await claim("shoptick_run", 8))) return { busy: true }; const res: Row = { ok: true }, st: Record<string, number> = {};
  for (const r of await wait()) { const k = await check(r).catch(() => "Pending"); st[k] = (st[k] ?? 0) + 1; } res.sales = st;
  if (await claim("shopweb_run", 55)) res.website = await webSync(false).catch((e) => err(e)); return res;
}
