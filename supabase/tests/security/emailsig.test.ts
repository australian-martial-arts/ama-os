// 30 Dec 2026: the email signature card (_shared/emailsig.ts)
import { assert, assertEquals } from "jsr:@std/assert@1";
import { sigHtml, sigText, stripOldSig } from "../../functions/_shared/emailsig.ts";
const g = { name: "Tate", pronouns: "He/Him", title: "Instructor", school: "Sydenham", auto: { title: "Instructor", school: "Sydenham" } };
Deno.test("signature: old typed sign-off comes off, Kind regards stays", () => {
  assertEquals(stripOldSig("Hi Sam,\n\nSee you Tuesday.\n\nKind regards,\nTate\nAustralian Martial Arts\n", "Tate"), "Hi Sam,\n\nSee you Tuesday.\n\nKind regards,");
  assertEquals(stripOldSig("Hi\n\nKind regards,", "Tate"), "Hi\n\nKind regards,");
});
Deno.test("signature: card has the person, their school's review link, no script, names escaped", () => {
  const h = sigHtml({ ...g, name: "<b>T</b>" });
  assert(h.includes("&lt;b&gt;T&lt;/b&gt;")); assert(h.includes("ChIJs3whOlGxEmsR8u2rjx1XQ_Q")); assert(h.includes("(He/Him)")); assert(!/<script|<svg/i.test(h));
  assert(sigText(g).includes("P (02) 9569 1943"));
});
