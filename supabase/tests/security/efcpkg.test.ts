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

import { signupBody } from "../../functions/_shared/efcpkg.ts";
Deno.test("a test sign-up never asks EFC to send, and keeps only the terms given", () => {
  const b = signupBody({ packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", fee: "0", firstDate: "2027-01-05", first: "", following: "35", send: { channel: "sms" } });
  assertEquals(b, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", signUpFee: 0, firstPaymentDate: "2027-01-05", followingPaymentAmount: 35 });
  assertEquals("send" in b, false);
});
Deno.test("bad terms are refused before EFC is asked", () => {
  for (const x of [{ packageId: "nope" }, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", fee: "-1" }, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", firstDate: "5/1/27" }]) {
    let threw = false; try { signupBody(x); } catch { threw = true; } assertEquals(threw, true);
  }
});

import { listOf } from "../../functions/_shared/efcpkg.ts";
Deno.test("EFC's paged lists (records) are read", () => {
  assertEquals(listOf({ records: [{ id: "a" }], nextCursor: "" }).length, 1);
  assertEquals(listOf([{ id: "a" }, { id: "b" }]).length, 2);
});
