// 23 Dec 2026 (Tate): a conversation AMA has answered is not unread, even if the family's email was never opened in Gmail.
import { assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const W = await import("../../functions/_shared/emailwork.ts"), { GMAIL_BOX } = await import("../../functions/_shared/gmail.ts");
const m = (from: string, unread = false, draft = false) => ({ labelIds: [...(unread ? ["UNREAD"] : []), ...(draft ? ["DRAFT"] : [])], payload: { headers: [{ name: "From", value: from }] } });
const fam = "Tim Smith <tim@example.com>", us = "AMA Team <" + GMAIL_BOX + ">";
Deno.test("unread only counts what came after AMA's last reply", () => {
  assertEquals(W.threadUnread([m(fam, true), m(us)]), false, "answered from Gmail or the hub");
  assertEquals(W.threadUnread([m(fam, true)]), true);
  assertEquals(W.threadUnread([m(fam), m(us), m(fam, true)]), true, "the family wrote again");
  assertEquals(W.threadUnread([m(fam, true), m(us, false, true)]), true, "a draft is not a reply");
});
