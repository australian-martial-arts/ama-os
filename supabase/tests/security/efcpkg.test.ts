// 29 Dec 2026: the package check reads the recommendation page's package links and tidies EFC's packages
import { assertEquals } from "jsr:@std/assert@1";
import { pageIds, tidyPkg } from "../../functions/_shared/efcpkg.ts";

Deno.test("reads every package link on the real recommendation page", () => {
  const ids = pageIds(Deno.readTextFileSync(new URL("../../../site/recommend/index.html", import.meta.url)));
  assertEquals(Object.keys(ids).length, 69);
  assertEquals(ids["W,W,W,W"], "8df56343-1218-4425-9045-4b816da3178d");
});
Deno.test("a package is tidied whatever extra fields EFC sends", () => {
  const p = tidyPkg({ id: "ABC", name: "Kickstarter", type: "enrolment", signUpFee: 75, programmes: [{ name: "Kids" }], subscription: { frequency: "weekly", followingAmount: 59, extra: { x: 1 } } });
  assertEquals(p, { id: "abc", name: "Kickstarter", type: "enrolment", fee: 75, trialWeeks: null, programmes: ["Kids"], sub: { frequency: "weekly", followingAmount: 59 } });
});
