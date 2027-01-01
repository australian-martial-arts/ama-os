import { assert, assertEquals } from "jsr:@std/assert@1";
import { manualMail, recMail, signedMail, staffHtml, staffText } from "../../functions/_shared/staffmail.ts";
Deno.test("staff emails: typed-in text can't add HTML or unsafe links", () => {
  const h = staffHtml(recMail({ name: "<img src=x onerror=1>", phone: "0400\"><b>", email: "a@b.co\"><i>", students: [{ name: "<script>1</script>" }], link: { text: "x", url: "javascript:1" } }, { by: "Sam", why: "<a href=1>" }));
  assert(!/<img|<script|<a href=1|javascript:|<i>|<b>/.test(h));
});
Deno.test("staff emails: skipped answers are left out; medical and no-photo are always clear", () => {
  const r = recMail({ name: "A B" }, { by: "Sam", whyNow: ".", promo: "None" }); assert(!/Why now|Promotion|undefined/.test(staffHtml(r) + staffText(r)));
  const s = staffText(signedMail({ name: "A B", school: "Concord" }, { photoNo: true })); assert(/Medical: None given/.test(s) && /Don't use photos or video/.test(s));
  assertEquals(signedMail({ name: "A B", school: "Concord" }, {}).subject, "Joining form signed: A B, Concord");
});
Deno.test("staff emails: the on-the-spot fees are asked for only when the start is more than 2 weeks away", () => {
  const T = (far: boolean) => staffText(manualMail({ name: "A B" }, { start: "Mon 1 Feb", far, fees: "$205.00" }));
  assert(/Take the joining and uniform fees \(\$205\.00\) now/.test(T(true)) && !/Take the joining/.test(T(false)));
});
