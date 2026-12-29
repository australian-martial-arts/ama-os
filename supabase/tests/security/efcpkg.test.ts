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

import { termsOf, JF } from "../../functions/_shared/efcjoin.ts";
const PK = { "K,W": "11111111-1111-1111-1111-111111111111", "W": "22222222-2222-2222-2222-222222222222" };
const today = new Date("2026-12-29T02:00:00Z");
Deno.test("joining form link: agreed fee and weekly from the contact, a manager's edit wins over the recommendation", () => {
  const t = termsOf({ [JF.combo]: "W,K", [JF.weekly]: "$61.25", [JF.dueToday]: "$410.00", [JF.params]: "loc=Concord&w=70.00&u=410.00&m=" }, PK, today, "Concord");
  assertEquals(t, { ok: true, key: "K,W", promo: "", body: { packageId: PK["K,W"], signUpFee: 410, firstPaymentAmount: 61.25, followingPaymentAmount: 61.25 } });
});
Deno.test("joining form link: a promotion moves the first payment a week out; Nothing due today waives the fee", () => {
  const t = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "Nothing", [JF.promotion]: "Registration Week" }, PK, today, "Sydenham");
  assertEquals(t.ok && t.body, { packageId: PK.W, signUpFee: 0, firstPaymentAmount: 35, followingPaymentAmount: 35, firstPaymentDate: "2027-01-05" });
});
Deno.test("joining form link: existing families and unknown mixes keep the old way", () => {
  assertEquals(termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "0", [JF.summary]: "Existing family member: Yes (Smith)" }, PK, today, "Sydenham").ok, false);
  assertEquals(termsOf({ [JF.combo]: "U,U,U,U,U", [JF.weekly]: "35", [JF.dueToday]: "0" }, PK, today, "Sydenham").ok, false);
  assertEquals(termsOf({ [JF.combo]: "W", [JF.dueToday]: "0" }, PK, today, "Sydenham").ok, false);
});
