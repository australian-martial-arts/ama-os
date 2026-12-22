// H1, H2, M1, M2, H4 (security review, 22 Dec 2026): the permission checks and the file-type check, on fake staff.
import { assert, assertEquals } from "jsr:@std/assert@1";
Deno.env.set("AMA_OS_DB_URL", "postgres://postgres@localhost:54329/postgres");
const G = await import("../../functions/_shared/gates.ts");
const F = await import("../../functions/_shared/filesafe.ts");
const instructor = { first: "jo", perms: ["s.myday", "s.today"] }, mark = { first: "mark", perms: [] }, impostor = { first: "mark?", perms: ["s.myday"] };

Deno.test("H1: an instructor can write a family email but not send one", () => {
  assert(G.famMailOk(instructor, "save")); assert(G.famMailOk(instructor, "test"));
  for (const op of ["send", "resend", "stop", "suppress", "design", "refresh"]) assert(!G.famMailOk(instructor, op), op);
  assert(G.famMailOk(mark, "send")); assert(G.famMailOk({ first: "jo", perms: ["fammail"] }, "send")); assert(!G.famMailOk(impostor, "send"));
});
Deno.test("H2: script texts only go to Australian mobiles", () => {
  assert(G.scriptSmsOk("0412 345 678")); assert(G.scriptSmsOk("+61412345678"));
  for (const n of ["", "1900123456", "+14155550100", "0298765432", "0412345678; 0400000000"]) assert(!G.scriptSmsOk(n), n);
});
Deno.test("M1/M2: family details and KPI/GHL changes", () => {
  assert(!G.familyOk(instructor)); assert(G.familyOk({ perms: ["s.family"] })); assert(G.familyOk({ perms: ["admin"] }));
  assert(!G.mgmtOk(instructor)); assert(!G.mgmtOk(impostor)); assert(G.mgmtOk(mark));
});
Deno.test("H4: a file's type comes from its bytes, never from the browser", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assertEquals(F.sniffMime(png), "image/png");
  assertEquals(F.sniffMime(new TextEncoder().encode('<svg onload="alert(1)">')), "application/octet-stream");
  assertEquals(F.sniffMime(new TextEncoder().encode("<html><script>")), "application/octet-stream");
  assertEquals(F.safeName('../../x" onerror="a.png'), ".._.._x onerror=a.png");
});
