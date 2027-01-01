// 2 Jan 2027 (Tate): the designed cancellation emails say exactly what the plain ones say, and can't be broken by what somebody typed.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { cxDetails, cxMail, cxSample } from "../../functions/_shared/cxflow.ts";
import { holdSample } from "../../functions/_shared/holdflow.ts";
import { famHtml } from "../../functions/_shared/cxmail.ts";
const flat = (h: string) => h.replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ");
for (const k of ["link", "signed", "earlystop"]) Deno.test("cancellation email '" + k + "' has every line of the plain email", () => {
  const x = cxSample(k)!, h = flat(x.html); for (const l of x.text.split("\n").map((t) => t.replace(/^• /, "").trim()).filter(Boolean)) { const m = /^(Notice started|Payments continue until|Last class|Final payment): (.+)$/.exec(l); assert(m ? x.html.includes(m[1] + "<br>") && h.includes(m[2]) : h.includes(l), l); }
});
Deno.test("what staff typed can't put code in the email; no link means no button", () => {
  const d = cxDetails({ "Account holder": "<b>Bo</b> X", Students: '<img src=x onerror="a">', "Trains at": "Concord", "Taken by": "Sam" }), h = famHtml(cxMail("link", d, { url: 'javascript:alert(1)' }));
  assert(!/<b>Bo|<img src=x|href="javascript/.test(h)); assert(h.includes("starts on the day you sign")); assertEquals(cxSample("other"), null);
});
for (const k of ["link", "remind", "signed"]) Deno.test("hold email '" + k + "' (new and extension) has every line of the plain email", () => {
  const L = holdSample(k); assertEquals(L.length, 2); for (const x of L) { const h = flat(x.html); assertEquals((x.html.match(/Check and sign<\/a>/g) ?? []).length, k === "signed" ? 0 : 1);
    assertEquals(x.m.blocks.filter((b) => "rows" in b).length, 1); for (const l of x.text.split("\n").filter(Boolean)) { const m = /^(Extension starts|Hold starts|Hold ends and billing restarts): (.+)$/.exec(l); assert(m ? x.html.includes(m[1] + "<br>") && h.includes(m[2]) : h.includes(l), l); } }
});
Deno.test("event and offer emails have every line of the plain email, and the hub's copy of the design draws them the same", async () => {
  const { EVENT_SAMPLES, eventSample, offerText } = await import("../../functions/_shared/eventmail.ts"), code = Deno.readTextFileSync(new URL("../../../apps-script/Code.gs", import.meta.url));
  const a = code.indexOf("function famMail_("), fam = new Function(code.slice(a, code.indexOf("// ==== famMail_ end")) + "return famMail_;")() as (m: unknown) => string;
  const H: Record<string, unknown> = { "hub:campemail": { button: "Open", box: /save their spot|^New to AMA/ }, "hub:offeremail": { button: "Complete your order" } };
  for (const k of EVENT_SAMPLES) { const x = (await eventSample(k))!, h = flat(x.html); for (const l of x.text.split("\n").filter(Boolean)) { const m = /^([^:]{1,60}): (.+)$/.exec(l); assert(h.includes(l) || (m && h.includes(m[1]) && h.toLowerCase().includes(m[2].toLowerCase())), k + ": " + l); }
    if (H[k]) assertEquals(fam({ subject: x.m.subject, label: x.m.label, title: x.m.title, school: x.m.school, text: x.text, ...H[k] as object }), x.html); }
  const f = code.slice(code.indexOf("function spkFinishEmail_("), code.indexOf("function spkVoucher_(")), fin = new Function("SPK", "spkFirst_", "spkEsc_", "famMail_", "Logger", f + "return spkFinishEmail_;")({ site: "https://train.australianmartialarts.com.au/" }, () => "Morgan", String, fam, { log() {} });
  const c = { name: "New Year", endText: "10 January", checkout: "new-year-checkout" }, r = fin(c, {}); assertEquals(r.text, offerText(c, "Morgan")); assertEquals(r.html, (await eventSample("hub:offeremail"))!.html);
  for (const k of ["amaSso_", "Black-belt-prep-system", "cbSkipSync", "'cbreply'", "'bbcalls'", "'bbcallout'", "AMA_SSO_SECRET", "CB_SKIP_KEY", "CB_REPLY_KEY", "PREP_HUB_KEY"]) assert(code.includes(k), k);
});
