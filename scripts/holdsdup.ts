// 16 Dec 2026: which open holds and cancellations AMA OS flags as "Possible duplicate" (ids only).
import { holdList } from "../supabase/functions/_shared/holds.ts";
import { cancelList } from "../supabase/functions/_shared/wave1.ts";
const h = await holdList(), c = await cancelList();
console.log("DUPS holds " + h.items.length + " " + JSON.stringify(h.items.filter((x: Record<string, unknown>) => x.dupOf).map((x: Record<string, unknown>) => x.id + ">" + (x.dupOf as string[]).join("/"))));
console.log("DUPS cancels " + c.items.length + " " + JSON.stringify(c.items.filter((x: Record<string, unknown>) => x.dupOf).map((x: Record<string, unknown>) => x.id + ">" + (x.dupOf as string[]).join("/"))));
Deno.exit(0);
