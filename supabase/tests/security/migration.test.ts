// 2 Jan 2027: the "Moving to AMA OS" bar adds up, and a hub timer only counts once every job in it has moved.
import { assertEquals as eq } from "jsr:@std/assert@1";
import { MIGRATION as M, migNow } from "../../functions/_shared/migration.ts";
Deno.test("moving to AMA OS bar", () => {
  eq(M.actions.native + M.actions.viaHub + M.actions.hubOnly, M.actions.total); eq(M.viaKinds.length, M.actions.viaHub);
  const r = (keys: string, owner = "amaos") => keys.split(" ").map((key) => ({ key, owner })), none = migNow(r("cancel_care efc_use stars", "hub"), [], false, false);
  eq([none.actions, none.automations, none.timers.moved], [M.actions, { moved: 0, total: 3 }, 0]);
  eq(migNow([...r("cancel_care"), ...r("efc_use", "hub")], [], false, false).timers.moved, 0); eq(migNow(r("cancel_care efc_use"), [], false, false).timers.moved, 1);
  const all = migNow([...r("rec_log"), ...r("stars", "hub")], ["pno", "not one of ours"], true, true);
  eq(all.actions.native - M.actions.native, 7); eq(all.actions.native + all.actions.viaHub + all.actions.hubOnly, M.actions.total); eq(all.automations, { moved: 2, total: 2 }); eq(all.timers.moved, 1);
});
