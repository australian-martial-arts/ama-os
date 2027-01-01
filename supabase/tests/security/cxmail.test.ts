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
